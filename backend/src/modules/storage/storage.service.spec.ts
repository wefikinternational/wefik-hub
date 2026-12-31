import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import * as crypto from 'crypto';
import { signedPath, StorageService } from './storage.service';

const realFetch = global.fetch, env = { ...process.env };
let sent: { url: string; body: any }[], answer: (url: string) => { status: number; body: any };
beforeEach(() => {
  sent = [];
  answer = (url) => ({ status: 200, body: url.endsWith('/upload') ? { public_id: 'orgs/o/attendance/x1', format: 'jpg', secure_url: 'https://x' } : { result: 'ok' } });
  Object.assign(process.env, { STORAGE_DRIVER: 's3', CLOUDINARY_URL: 'cloudinary://a:b@test123' });
  global.fetch = (async (url: any, init: any) => { sent.push({ url: String(url), body: init?.body && Object.fromEntries(init.body.entries()) }); const r = answer(String(url)); return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status }); }) as any;
});
afterEach(() => { global.fetch = realFetch; process.env = { ...env }; });
const keep = () => new StorageService().uploadPrivateImage(Buffer.from('jpeg'), 'orgs/o/attendance', 'image/jpeg');

describe('signedPath', () => {
  it('matches the example of Cloudinary’s own libraries (secret "b")', () => {
    expect(signedPath('image.jpg', 'b')).toBe('s----SjmNDA--');
  });
});

describe('private pictures', () => {
  it('go to Cloudinary as "authenticated", with a signature over exactly what is sent', async () => {
    const { key } = await keep();
    const b = sent[0].body;
    expect(sent[0].url).toBe('https://api.cloudinary.com/v1_1/test123/image/upload');
    expect(b.type).toBe('authenticated');
    expect(b.signature).toBe(crypto.createHash('sha1').update(`public_id=${b.public_id}&timestamp=${b.timestamp}&type=authenticated` + 'b').digest('hex'));
    expect(key).toBe('cloudinary-private:orgs/o/attendance/x1.jpg');
  });
  it('never get an open address', async () => {
    const { key } = await keep();
    expect(new StorageService().publicUrl(key)).toBeNull();
  });
  it('are read with a signed address', async () => {
    const { key } = await keep();
    await new StorageService().getBuffer(key);
    expect(sent[1].url).toBe(`https://res.cloudinary.com/test123/image/authenticated/${signedPath('orgs/o/attendance/x1.jpg', 'b')}/v1/orgs/o/attendance/x1.jpg`);
  });
  it('are deleted at Cloudinary, copies in its network too', async () => {
    const { key } = await keep();
    await new StorageService().delete(key);
    expect(sent[1].url).toMatch(/\/image\/destroy$/);
    expect(sent[1].body).toMatchObject({ public_id: 'orgs/o/attendance/x1', type: 'authenticated', invalidate: 'true' });
  });
  it('a picture that is already gone counts as deleted; a refusal does not', async () => {
    const { key } = await keep();
    answer = () => ({ status: 200, body: { result: 'not found' } });
    await new StorageService().delete(key);
    answer = () => ({ status: 500, body: {} });
    await expect(new StorageService().delete(key)).rejects.toThrow('not deleted');
  });
  it('are never kept on our own storage when Cloudinary is not connected', async () => {
    delete process.env.CLOUDINARY_URL;
    expect(new StorageService().keepsPrivateImages()).toBe(false);
    await expect(keep()).rejects.toThrow('Cloudinary');
    expect(sent).toHaveLength(0);
  });
});
