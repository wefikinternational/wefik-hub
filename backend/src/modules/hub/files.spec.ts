import { describe, expect, it } from '@jest/globals';
import { checkFile, isShown } from './files';

const f = (originalname: string, b: Buffer | string) => ({ originalname, buffer: Buffer.from(b as any) });
describe('files people send', () => {
  it('goes by the content, not by the name', () => {
    expect(checkFile(f('Offer.PDF', '%PDF-1.7 x'))).toEqual({ name: 'Offer.PDF', mime: 'application/pdf' });
    expect(() => checkFile(f('photo.jpg', '<html>'))).toThrow('cannot be used');
    expect(() => checkFile(f('page.html', '<html>'))).toThrow('cannot be used');
    expect(() => checkFile(f('x.constructor', 'x'))).toThrow('cannot be used');
    expect(() => checkFile(f('a.pdf', ''))).toThrow('empty');
  });
  it('keeps names in other scripts and drops tricks', () => {
    expect(checkFile(f(Buffer.from('ছুটি.pdf').toString('latin1'), '%PDF-')).name).toBe('ছুটি.pdf');
    expect(checkFile(f('../../a\u202Egpj.pdf', '%PDF-')).name).not.toMatch(/[/\u202E]/);
  });
  it('only pictures and PDF open in the browser', () => {
    expect([isShown('image/png'), isShown('application/pdf'), isShown('text/plain; charset=utf-8')]).toEqual([true, true, false]);
  });
});
