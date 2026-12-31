import { describe, expect, it } from '@jest/globals';
import * as crypto from 'crypto';
import { encryptForDevice, newKeyPair, vapidHeader } from './web-push';
import { isPushService, seal, unseal } from './push.service';

describe('isPushService', () => {
  it('accepts the services of the browsers', () => {
    for (const u of ['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/Q1', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://db5p.notify.windows.com/w/?token=1']) expect(isPushService(u)).toBe(true);
  });
  it('refuses everything else, so that the server cannot be sent to inner addresses', () => {
    for (const u of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://evil.example/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com:8443/x', 'nonsense']) expect(isPushService(u)).toBe(false);
  });
});

describe('seal', () => {
  it('opens only with the same secret, and never shows the value', () => {
    const box = seal('private-key', 'secret-one');
    expect(box).not.toContain('private-key');
    expect(unseal(box, 'secret-one')).toBe('private-key');
    expect(unseal(box, 'secret-two')).toBeNull();
    expect(unseal('broken', 'secret-one')).toBeNull();
  });
});

/** What a browser does with an alert (RFC 8291), written separately from the sending side. */
function openOnDevice(body: Buffer, device: crypto.ECDH, auth: Buffer): string {
  const salt = body.subarray(0, 16), idLen = body[20], sender = body.subarray(21, 21 + idLen), data = body.subarray(21 + idLen);
  const hkdf = (secret: Buffer, s: Buffer, info: Buffer, n: number) => Buffer.from(crypto.hkdfSync('sha256', secret, s, info, n));
  const ikm = hkdf(device.computeSecret(sender), auth, Buffer.concat([Buffer.from('WebPush: info\0'), device.getPublicKey(), sender]), 32);
  const key = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = crypto.createDecipheriv('aes-128-gcm', key, nonce);
  d.setAuthTag(data.subarray(-16));
  const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  expect(plain[plain.length - 1]).toBe(2); // the mark of the last record
  return plain.subarray(0, -1).toString('utf8');
}

describe('web push', () => {
  it('only the device can read the alert, and it reads exactly what was sent', () => {
    const device = crypto.createECDH('prime256v1'); device.generateKeys();
    const auth = crypto.randomBytes(16), text = JSON.stringify({ title: 'You can start now ✓' });
    const body = encryptForDevice(text, device.getPublicKey('base64url'), auth.toString('base64url'));
    expect(body.toString('latin1')).not.toContain('start now');
    expect(openOnDevice(body, device, auth)).toBe(text);
  });
  it('signs who is sending, for the push service of that device', () => {
    const keys = newKeyPair();
    const h = vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, 1_800_000_000);
    const [, jwt, k] = h.match(/^vapid t=([^,]+), k=(.+)$/)!;
    const [head, claims, sig] = jwt.split('.');
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_800_000_000 + 12 * 3600, sub: 'mailto:info@wefik.in' });
    const pub = Buffer.from(k, 'base64url');
    expect(pub).toHaveLength(65);
    const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
    expect(crypto.verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'))).toBe(true);
  });
  it('every key pair fits together, also when the private key starts with a zero byte', () => {
    for (let i = 0; i < 1500; i++) {
      const k = newKeyPair(), e = crypto.createECDH('prime256v1'), d = Buffer.from(k.privateKey, 'base64url');
      expect(d).toHaveLength(32);
      e.setPrivateKey(d);
      expect(e.getPublicKey('base64url')).toBe(k.publicKey);
    }
  });
});
