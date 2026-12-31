import { describe, expect, it } from '@jest/globals';
import * as crypto from 'crypto';
import { decrypt, decryptBytes, encrypt, encryptBytes, makeUnlock, openMaster, readUnlock, sealMaster } from './vault-crypto';

const master = crypto.randomBytes(32), other = crypto.randomBytes(32);
describe('vault encryption', () => {
  it('gives the text back, and never the same cipher twice', () => {
    const a = encrypt(master, 'item1', 'Genius ₹ पासवर्ड'), b = encrypt(master, 'item1', 'Genius ₹ पासवर्ड');
    expect(decrypt(master, 'item1', a)).toBe('Genius ₹ पासवर्ड');
    expect(a).not.toBe(b);
    expect(a).not.toContain('Genius');
  });
  it('a value moved to another item, changed, or read with another key does not open', () => {
    const a = encrypt(master, 'item1', 'secret');
    expect(() => decrypt(master, 'item2', a)).toThrow();
    expect(() => decrypt(other, 'item1', a)).toThrow();
    const b = Buffer.from(a, 'base64'); b[b.length - 1] ^= 1;
    expect(() => decrypt(master, 'item1', b.toString('base64'))).toThrow();
  });
  it('files too', () => {
    const file = crypto.randomBytes(5000), box = encryptBytes(master, 'f1', file);
    expect(box.includes(file.subarray(0, 32))).toBe(false);
    expect(decryptBytes(master, 'f1', box).equals(file)).toBe(true);
  });
});

describe('master key', () => {
  it('opens with any one of the server secrets, so that changing one does not lose the vault', () => {
    const box = sealMaster(master, { a: 'one', b: 'two' });
    expect(openMaster(box, { a: 'one', b: 'two' })!.key.equals(master)).toBe(true);
    const r = openMaster(box, { a: 'CHANGED', b: 'two' })!;
    expect(r.key.equals(master)).toBe(true);
    expect(r.stale).toBe(true);
    expect(openMaster(box, { a: 'one', b: 'two' })!.stale).toBe(false);
  });
  it('gives nothing when all of them changed', () => {
    expect(openMaster(sealMaster(master, { a: 'one' }), { a: 'x', b: 'y' })).toBeNull();
  });
});

describe('unlocking for ten minutes', () => {
  const now = 1_800_000_000_000;
  it('counts for that person, that password and ten minutes', () => {
    const t = makeUnlock(master, 'u1', 'hash1', now);
    expect(readUnlock(master, t, 'u1', 'hash1', now + 9 * 60_000)).toBe(true);
    expect(readUnlock(master, t, 'u1', 'hash1', now + 11 * 60_000)).toBe(false);
    expect(readUnlock(master, t, 'u2', 'hash1', now)).toBe(false);
    expect(readUnlock(master, t, 'u1', 'hash2', now)).toBe(false);
    expect(readUnlock(master, 'nonsense', 'u1', 'hash1', now)).toBe(false);
    expect(readUnlock(master, undefined, 'u1', 'hash1', now)).toBe(false);
  });
  it('the time cannot be moved', () => {
    const [, sig] = makeUnlock(master, 'u1', 'h', now).split('.');
    expect(readUnlock(master, `${now + 9e9}.${sig}`, 'u1', 'h', now)).toBe(false);
  });
});
