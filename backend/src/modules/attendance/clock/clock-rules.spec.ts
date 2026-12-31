import { describe, it, expect } from '@jest/globals';
import { DEFAULT_RULE, resolveClockRule } from './clock-rules';

const asha = { id: 'asha', employmentType: 'INTERN', departmentId: 'sales' };

describe('resolveClockRule', () => {
  it('without settings nothing is asked, and pausing is possible', () => {
    expect(resolveClockRule([], asha)).toEqual({ permission: 'NONE', photoIn: false, photoOut: false, pause: true, dayNote: false });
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
      { scope: 'ORG', target: '', photoIn: true, pause: false },
      { scope: 'PERSON', target: 'asha', permission: 'CODE', photoIn: null },
    ];
    expect(resolveClockRule(rules, asha)).toMatchObject({ permission: 'CODE', photoIn: true, pause: false });
  });
  it('settings of other people and groups do not count', () => {
    const rules = [{ scope: 'PERSON', target: 'joy', photoIn: true }, { scope: 'TYPE', target: 'FULL_TIME', photoOut: true }, { scope: 'DEPARTMENT', target: 'design', dayNote: true }];
    expect(resolveClockRule(rules, asha)).toEqual(DEFAULT_RULE);
  });
});
