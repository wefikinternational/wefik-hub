import * as dns from 'dns';
import * as https from 'https';
import * as net from 'net';

/**
 * Fetches a company logo (a URL typed in by an org admin) for the certificate PDF.
 * The URL is outside input, so the fetch is locked down: https only, no redirects,
 * the resolved address must be public (checked inside the socket's own DNS lookup, so a
 * re-resolving host cannot swap in an internal address), 2 MB, 5 s, PNG or JPEG only.
 */
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 5000;
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; buf: Buffer }>();

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === '::' || v6 === '::1') return true;
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6);
}

export function isPngOrJpeg(buf: Buffer) {
  const png = buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47;
  const jpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return png || jpeg;
}

const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...(options as dns.LookupOptions), all: false }, (err, address, family) => {
    if (err) return callback(err, '', 0);
    if (isPrivateAddress(String(address))) return callback(new Error('Logo host resolves to a private address'), '', 0);
    callback(null, address as string, family as number);
  });
};

export async function fetchPublicImage(rawUrl: string): Promise<Buffer> {
  const url = new URL(rawUrl);
  if (url.protocol !== 'https:') throw new Error('Logo URL must use https');
  if (url.username || url.password) throw new Error('Logo URL must not contain credentials');
  if (net.isIP(url.hostname.replace(/^\[|\]$/g, '')) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, ''))) {
    throw new Error('Logo host is a private address');
  }
  const hit = cache.get(url.href);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.buf;

  const buf = await new Promise<Buffer>((resolve, reject) => {
    const req = https.get(url, { lookup: safeLookup, timeout: TIMEOUT_MS, headers: { Accept: 'image/png,image/jpeg' } }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Logo fetch returned ${res.statusCode}`));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) {
          req.destroy(new Error('Logo is larger than 2 MB'));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Logo fetch timed out')));
    req.on('error', reject);
  });
  if (!isPngOrJpeg(buf)) throw new Error('Logo must be a PNG or JPEG image');
  cache.set(url.href, { at: Date.now(), buf });
  if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  return buf;
}
