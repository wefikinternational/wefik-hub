import { describe, expect, it } from '@jest/globals';
import { createCipheriv, randomBytes } from 'crypto';
import { LearningCertificatesService, isWefik, registerUrl } from './learning-certificates.service';
import { LearningLibraryService, libraryId, openLibrary } from './learning-library.service';
import { watchedFromStart, watchedInFull } from './learning.utils';

describe('course library', () => {
  it('opens only with the right key', () => {
    const key = randomBytes(32);
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([c.update(JSON.stringify({ courses: [{ slug: 'x' }] })), c.final()]).toString('base64');
    const file = { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data };
    expect(openLibrary(file, key.toString('base64'))).toEqual([{ slug: 'x' }]);
    expect(() => openLibrary(file, randomBytes(32).toString('base64'))).toThrow();
  });
  it('gives the same id every time, as a valid UUID', () => {
    expect(libraryId('o', 'cyber-safety', 'lesson', '1.1')).toBe(libraryId('o', 'cyber-safety', 'lesson', '1.1'));
    expect(libraryId('o', 'a')).not.toBe(libraryId('o', 'b'));
    expect(libraryId('o', 'a')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('confirms a word only if it was made here, and only once', () => {
    const svc = new LearningLibraryService({} as any, {} as any);
    (svc as any).words.set('w', Date.now() + 1000);
    expect([svc.confirm('other'), svc.confirm('w'), svc.confirm('w')]).toEqual([{ confirmed: false }, { confirmed: true }, { confirmed: false }]);
  });
});

describe('watching the whole video', () => {
  it('needs every part, with three seconds to spare', () => {
    expect(watchedInFull([[0, 297]], 300)).toBe(true);
    expect(watchedInFull([[0, 270]], 300)).toBe(false);
    expect(watchedInFull([[0, 100], [150, 300]], 300)).toBe(false);
    expect(watchedInFull([], 0)).toBe(false);
  });
  it('knows how far the learner has watched without a gap', () => {
    expect(watchedFromStart([[0, 40], [60, 90]])).toBe(40);
    expect(watchedFromStart([[30, 90]])).toBe(0);
    expect(watchedFromStart([])).toBe(0);
  });
});

describe('WEFIK certificate', () => {
  it('is only for WEFIK', () => {
    expect([isWefik('Wefik'), isWefik('WEFIK INTERNATIONAL LTD'), isWefik('Other Ltd'), isWefik(null)]).toEqual([true, true, false, false]);
  });
  it.each(['cyber-safety', null])('makes one page with a link to the register (%s)', async (slug) => {
    const pdf = await new LearningCertificatesService({} as any, {} as any).renderWefikPdf({
      slug, employeeName: 'Venkata Satya Narayana Murthy Subrahmanyam Chakravarthy', courseTitle: 'Cyber Safety for Everyone',
      completedAt: new Date('2026-12-31T10:00:00Z'), number: 'WFK-CRS-26-00001', verifyCode: 'K7M4QX',
    });
    const raw = pdf.toString('latin1');
    expect((raw.match(/\/Type \/Page(?!s)/g) ?? []).length).toBe(1);
    expect(raw).toContain(registerUrl('WFK-CRS-26-00001', 'K7M4QX'));
  });
});
