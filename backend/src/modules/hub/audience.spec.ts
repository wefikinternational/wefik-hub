import { describe, expect, it } from '@jest/globals';
import { audienceText, cleanAudience, inAudience } from './audience';

const asha = { id: 'asha', employmentType: 'INTERN', departmentId: 'sales' };
describe('audience', () => {
  it('everyone, kinds of staff, departments and single people', () => {
    expect(inAudience({ kind: 'ALL', targets: [] }, asha)).toBe(true);
    expect(inAudience({ kind: 'TYPE', targets: ['INTERN', 'TRAINEE'] }, asha)).toBe(true);
    expect(inAudience({ kind: 'TYPE', targets: ['FULL_TIME'] }, asha)).toBe(false);
    expect(inAudience({ kind: 'DEPARTMENT', targets: ['sales'] }, asha)).toBe(true);
    expect(inAudience({ kind: 'PERSON', targets: ['joy'] }, asha)).toBe(false);
    expect(inAudience({ kind: 'PERSON', targets: ['joy', 'asha'] }, asha)).toBe(true);
  });
  it('something unreadable is shown to nobody, except old notices without an audience', () => {
    expect(inAudience({ kind: 'WHATEVER', targets: ['asha'] } as any, asha)).toBe(false);
    expect(inAudience(null, asha)).toBe(true);
  });
  it('an account without an employee record sees only what is for everyone', () => {
    expect(inAudience({ kind: 'ALL', targets: [] }, null)).toBe(true);
    expect(inAudience({ kind: 'PERSON', targets: ['asha'] }, null)).toBe(false);
  });
  it('cleaning: a group without targets is refused, doubles go, everyone needs none', () => {
    expect(() => cleanAudience({ kind: 'DEPARTMENT', targets: [] })).toThrow('Choose');
    expect(cleanAudience({ kind: 'PERSON', targets: ['a', 'a', 'b'] })).toEqual({ kind: 'PERSON', targets: ['a', 'b'] });
    expect(cleanAudience({ kind: 'ALL', targets: ['x'] })).toEqual({ kind: 'ALL', targets: [] });
    expect(cleanAudience(undefined)).toEqual({ kind: 'ALL', targets: [] });
  });
});
