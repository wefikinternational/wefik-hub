import { describe, it, expect } from '@jest/globals';
import { DEFAULT_RULE, resolveClockRule } from './clock-rules';

const asha = { id: 'asha', employmentType: 'INTERN', departmentId: 'sales' };

describe('resolveClockRule', () => {
  it('without settings everybody takes a photo, needs no permission and can pause', () => {
    expect(resolveClockRule([], asha)).toEqual({ permission: 'NONE', photoIn: true, photoOut: true, pause: true, dayNote: false });
    expect(DEFAULT_RULE.pause).toBe(true);
  });
  it('the setting for the person beats department, type and everyone', () => {
    const rules = [
      { scope: 'PERSON', target: 'asha', permission: 'NONE' },
      { scope: 'ORG', target: '', permission: 'APPROVAL' },
      { scope: 'DEPARTMENT', target: 'sales', permission: 'CODE' },
      { scope: 'TYPE', target: 'INTERN', permission: 'APPROVAL' },
    ];
    expect(resolveClockRule(rules, asha).permission).toBe('NONE');
    expect(resolveClockRule(rules.slice(1), asha).permission).toBe('CODE');
    expect(resolveClockRule([rules[1], rules[3]], asha).permission).toBe('APPROVAL');
  });
  it('each field is decided on its own; an empty field is taken from the wider setting', () => {
    const rules = [
      { scope: 'ORG', target: '', photoIn: false, pause: false },
      { scope: 'PERSON', target: 'asha', permission: 'CODE', photoIn: null },
    ];
    expect(resolveClockRule(rules, asha)).toMatchObject({ permission: 'CODE', photoIn: false, pause: false });
  });
  it('settings of other people and groups do not count', () => {
    const rules = [{ scope: 'PERSON', target: 'joy', photoIn: false }, { scope: 'TYPE', target: 'FULL_TIME', photoOut: false }, { scope: 'DEPARTMENT', target: 'design', dayNote: true }];
    expect(resolveClockRule(rules, asha)).toEqual(DEFAULT_RULE);
  });
  it('photos can be stopped for one person only', () => {
    const rules = [{ scope: 'PERSON', target: 'asha', photoIn: false, photoOut: false }];
    expect(resolveClockRule(rules, asha)).toMatchObject({ photoIn: false, photoOut: false });
    expect(resolveClockRule(rules, { ...asha, id: 'joy' })).toMatchObject({ photoIn: true, photoOut: true });
  });
  it('a pause ends by itself after its last day', () => {
    const rules = [{ scope: 'PERSON', target: 'asha', photoOffUntil: new Date('2027-01-08T00:00:00Z') }];
    expect(resolveClockRule(rules, asha, new Date('2027-01-08T00:00:00Z'))).toMatchObject({ photoIn: false, photoOut: false });
    expect(resolveClockRule(rules, asha, new Date('2027-01-09T00:00:00Z'))).toMatchObject({ photoIn: true, photoOut: true });
  });
});
