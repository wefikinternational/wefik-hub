import * as crypto from 'crypto';

/** Web Push without a library: message encryption (RFC 8291, aes128gcm) and the sender's signature (VAPID, RFC 8292). */
export type PushKeys = { publicKey: string; privateKey: string };

export function newKeyPair(): PushKeys {
  const e = crypto.createECDH('prime256v1');
  e.generateKeys();
  // Node leaves out leading zero bytes; the format needs all 32.
  return { publicKey: e.getPublicKey('base64url'), privateKey: Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32).toString('base64url') };
}

const hkdf = (secret: Buffer, salt: Buffer, info: Buffer | string, length: number) => Buffer.from(crypto.hkdfSync('sha256', secret, salt, Buffer.from(info as any), length));

export function encryptForDevice(text: string, p256dh: string, auth: string): Buffer {
  const device = Buffer.from(p256dh, 'base64url'), salt = crypto.randomBytes(16);
  const own = crypto.createECDH('prime256v1');
  const ownPublic = own.generateKeys();
  const ikm = hkdf(own.computeSecret(device), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), device, ownPublic]), 32);
  const cipher = crypto.createCipheriv('aes-128-gcm', hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([ownPublic.length]), ownPublic, body]);
}

export function vapidHeader(endpoint: string, keys: PushKeys, now = Math.floor(Date.now() / 1000)): string {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: 'mailto:info@wefik.in' })}`;
  const pub = Buffer.from(keys.publicKey, 'base64url');
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: keys.privateKey, x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  return `vapid t=${data}.${crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}, k=${keys.publicKey}`;
}

/** Returns the answer of the push service: 201 sent, 404 or 410 the device is gone. */
export async function sendPush(device: { endpoint: string; p256dh: string; auth: string }, text: string, keys: PushKeys): Promise<number> {
  const res = await fetch(device.endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { Authorization: vapidHeader(device.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(6 * 3600), Urgency: 'high' },
    body: new Uint8Array(encryptForDevice(text, device.p256dh, device.auth)),
  });
  await res.arrayBuffer().catch(() => null);
  return res.status;
}
