import * as crypto from 'crypto';

/**
 * Encryption of the vault and the notepad: AES-256-GCM with a key of its own for every item, derived from one master key.
 * The item's id is part of the seal, so a value copied to another item does not open.
 */
const keyFor = (master: Buffer, id: string) => Buffer.from(crypto.hkdfSync('sha256', master, Buffer.alloc(0), `item:${id}`, 32));

export function encryptBytes(master: Buffer, id: string, plain: Buffer): Buffer {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyFor(master, id), iv);
  c.setAAD(Buffer.from(id));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
export function decryptBytes(master: Buffer, id: string, box: Buffer): Buffer {
  const d = crypto.createDecipheriv('aes-256-gcm', keyFor(master, id), box.subarray(0, 12));
  d.setAAD(Buffer.from(id));
  d.setAuthTag(box.subarray(12, 28));
  return Buffer.concat([d.update(box.subarray(28)), d.final()]);
}
export const encrypt = (master: Buffer, id: string, text: string) => encryptBytes(master, id, Buffer.from(text, 'utf8')).toString('base64');
export const decrypt = (master: Buffer, id: string, box: string) => decryptBytes(master, id, Buffer.from(box, 'base64')).toString('utf8');

// ── The master key, wrapped once with each server secret ──
const wrapKey = (secret: string) => crypto.createHash('sha256').update(`vault-master:${secret}`).digest();
export function sealMaster(master: Buffer, secrets: Record<string, string>): string {
  const out: Record<string, string> = {};
  for (const [name, secret] of Object.entries(secrets)) if (secret) out[name] = encryptBytes(wrapKey(secret), 'master', master).toString('base64');
  return JSON.stringify(out);
}
/** `stale`: one of the secrets is new or changed, so the key should be wrapped again. */
export function openMaster(box: string, secrets: Record<string, string>): { key: Buffer; stale: boolean } | null {
  let parts: Record<string, string>;
  try { parts = JSON.parse(box); } catch { return null; }
  let key: Buffer | null = null, stale = false;
  for (const [name, secret] of Object.entries(secrets)) {
    if (!secret) continue;
    try { const k = decryptBytes(wrapKey(secret), 'master', Buffer.from(parts[name], 'base64')); key ??= k; } catch { stale = true; }
  }
  return key && { key, stale };
}

// ── "I typed my password": valid for ten minutes ──
export const UNLOCK_MS = 10 * 60_000;
const mark = (master: Buffer, until: number, userId: string, passwordHash: string) =>
  crypto.createHmac('sha256', master).update(`unlock:${until}:${userId}:${passwordHash}`).digest('base64url');
export const makeUnlock = (master: Buffer, userId: string, passwordHash: string, now = Date.now()) => `${now + UNLOCK_MS}.${mark(master, now + UNLOCK_MS, userId, passwordHash)}`;
export function readUnlock(master: Buffer, token: string | undefined, userId: string, passwordHash: string, now = Date.now()): boolean {
  const [until, sig] = String(token ?? '').split('.');
  const good = Buffer.from(mark(master, Number(until), userId, passwordHash)), given = Buffer.from(sig ?? '');
  return Number(until) > now && good.length === given.length && crypto.timingSafeEqual(good, given);
}
