import { describe, it, expect } from '@jest/globals';
import { APPROVAL_MINUTES, CODE_MINUTES, codeHash, makeCode, permitCheck } from './clock-permit';

const now = new Date('2027-01-04T04:00:00Z');
const ago = (min: number) => new Date(now.getTime() - min * 60_000);
const code = (over: object = {}) => ({ id: 'p1', status: 'APPROVED', kind: 'CODE', codeHash: codeHash('p1', '123456'), decidedAt: ago(1), attempts: 0, ...over });

describe('makeCode', () => {
  it('always has six digits', () => {
    for (let i = 0; i < 200; i++) expect(makeCode()).toMatch(/^\d{6}$/);
  });
});

describe('permitCheck', () => {
  it('no permission is needed when the rule says none', () => {
    expect(permitCheck('NONE', [], undefined, now)).toEqual({ ok: true });
  });
  it('a code rule without a code asks for one', () => {
    expect(permitCheck('CODE', [code()], undefined, now)).toMatchObject({ ok: false, reason: 'CODE_NEEDED' });
  });
  it('the right code opens the day', () => {
    expect(permitCheck('CODE', [code()], '123456', now)).toEqual({ ok: true, use: 'p1' });
  });
  it('spaces typed with the code do not matter', () => {
    expect(permitCheck('CODE', [code()], ' 123 456 ', now).ok).toBe(true);
  });
  it('a wrong code counts as a try', () => {
    expect(permitCheck('CODE', [code()], '000000', now)).toMatchObject({ ok: false, reason: 'CODE_WRONG', miss: 'p1' });
  });
  it('after five wrong tries even the right code is refused', () => {
    expect(permitCheck('CODE', [code({ attempts: 5 })], '123456', now)).toMatchObject({ ok: false, reason: 'CODE_ENDED' });
  });
  it('an old code is refused', () => {
    expect(permitCheck('CODE', [code({ decidedAt: ago(CODE_MINUTES + 1) })], '123456', now)).toMatchObject({ ok: false, reason: 'CODE_ENDED' });
  });
  it('a code belongs to its own permit: the same digits elsewhere do not match', () => {
    expect(codeHash('p1', '123456')).not.toBe(codeHash('p2', '123456'));
  });
  it('approval: asks first, then waits, then opens', () => {
    expect(permitCheck('APPROVAL', [], undefined, now)).toMatchObject({ ok: false, reason: 'ASK_FIRST' });
    expect(permitCheck('APPROVAL', [{ id: 'a', status: 'PENDING', kind: 'APPROVAL', attempts: 0 }], undefined, now)).toMatchObject({ ok: false, reason: 'WAITING' });
    expect(permitCheck('APPROVAL', [{ id: 'a', status: 'APPROVED', kind: 'APPROVAL', attempts: 0, decidedAt: ago(5) }], undefined, now)).toEqual({ ok: true, use: 'a' });
  });
  it('approval: declined and old approvals do not open', () => {
    expect(permitCheck('APPROVAL', [{ id: 'a', status: 'DECLINED', kind: 'APPROVAL', attempts: 0, decidedAt: ago(5) }], undefined, now)).toMatchObject({ ok: false, reason: 'DECLINED' });
    expect(permitCheck('APPROVAL', [{ id: 'a', status: 'APPROVED', kind: 'APPROVAL', attempts: 0, decidedAt: ago(APPROVAL_MINUTES + 1) }], undefined, now)).toMatchObject({ ok: false, reason: 'ASK_FIRST' });
  });
  it('a direct approval by HR also opens a day that asks for a code', () => {
    expect(permitCheck('CODE', [{ id: 'a', status: 'APPROVED', kind: 'APPROVAL', attempts: 0, decidedAt: ago(5) }], undefined, now)).toEqual({ ok: true, use: 'a' });
  });
  it('one permission a day: a used one still covers a second clock-in', () => {
    expect(permitCheck('CODE', [code({ status: 'USED', decidedAt: ago(300) })], undefined, now)).toEqual({ ok: true });
    expect(permitCheck('APPROVAL', [{ id: 'a', status: 'USED', kind: 'APPROVAL', attempts: 0, decidedAt: ago(300) }], undefined, now)).toEqual({ ok: true });
  });
});
