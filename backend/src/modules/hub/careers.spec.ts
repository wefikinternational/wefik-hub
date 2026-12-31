import { afterEach, describe, expect, it, jest } from '@jest/globals';
import * as crypto from 'crypto';
import { CareersService } from './careers.service';

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const service = () => new CareersService({ organization: { findUnique: async () => ({ name: 'WEFIK' }) } } as any, {} as any) as any;
describe('the line to wefik.in', () => {
  const real = globalThis.fetch;
  afterEach(() => { globalThis.fetch = real; });
  it('confirms a word once, only while the question is under way, with the fingerprint of that question', async () => {
    const s = service(), seen: any[] = []; let word = '';
    globalThis.fetch = (async (_u: any, init: any) => { const b = JSON.parse(init.body); word = b.word; seen.push(s.confirm(b.word), s.confirm(b.word), sha(b.ask)); return Response.json({ jobs: [] }); }) as any;
    await s.website({ kind: 'jobs' });
    expect(seen[0]).toEqual({ confirmed: true, sha: seen[2] });
    expect(seen[1]).toEqual({ confirmed: false });
    expect(word).toMatch(/^[0-9a-f]{64}$/);
    expect(s.confirm('b'.repeat(64))).toEqual({ confirmed: false });
  });
  it('passes on what the website says about the request, and hides its inner errors', async () => {
    const s = service(); s.logger = { warn: jest.fn() };
    globalThis.fetch = (async () => Response.json({ error: 'Already applied.' }, { status: 409 })) as any;
    await expect(s.website({ kind: 'x' })).rejects.toThrow('Already applied.');
    globalThis.fetch = (async () => Response.json({ error: 'secret trace' }, { status: 500 })) as any;
    await expect(s.website({ kind: 'x' })).rejects.toThrow('does not answer right now');
    expect(s.words.size).toBe(0);
  });
});
