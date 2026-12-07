import { describe, it, expect } from '@jest/globals';
import { dayKey, eachDayKey, isWorkDate, isWorkDayKey, monthDateBounds } from './work-calendar';

const sixDay = { workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'], weekendType: 'SATURDAY_SUNDAY', offSaturdays: [] };
const altSat = { workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'], weekendType: 'ALTERNATE_SATURDAY', offSaturdays: [2, 4] };
const fiveDay = { workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], weekendType: 'SATURDAY_SUNDAY', offSaturdays: [1, 2, 3, 4, 5] };

describe('dayKey', () => {
  it('reads a @db.Date value (UTC midnight) as its own date', () => {
    expect(dayKey(new Date(Date.UTC(2026, 11, 25)))).toBe('2026-12-25');
  });
  it('reads a local-midnight loop date as its local date (the bug: toISOString gave the day before in India)', () => {
    expect(dayKey(new Date(2026, 11, 26))).toBe('2026-12-26');
  });
  it('reads a timestamp as its local date', () => {
    expect(dayKey(new Date(2026, 11, 26, 15, 30))).toBe('2026-12-26');
  });
});

describe('isWorkDayKey', () => {
  // December 2026: 1st is a Tuesday; Saturdays are 5, 12, 19, 26; 25th is a Friday.
  it('defaults to Monday-Friday without a policy', () => {
    expect(isWorkDayKey('2026-12-04', null)).toBe(true);   // Fri
    expect(isWorkDayKey('2026-12-05', null)).toBe(false);  // Sat
    expect(isWorkDayKey('2026-12-06', null)).toBe(false);  // Sun
  });
  it('honours a six-day week (the payroll bug: it was always Monday-Friday)', () => {
    expect(isWorkDayKey('2026-12-05', sixDay)).toBe(true);
    expect(isWorkDayKey('2026-12-06', sixDay)).toBe(false);
  });
  it('honours alternate Saturdays (2nd and 4th off)', () => {
    expect(isWorkDayKey('2026-12-05', altSat)).toBe(true);   // 1st Sat
    expect(isWorkDayKey('2026-12-12', altSat)).toBe(false);  // 2nd Sat
    expect(isWorkDayKey('2026-12-19', altSat)).toBe(true);   // 3rd Sat
    expect(isWorkDayKey('2026-12-26', altSat)).toBe(false);  // 4th Sat
  });
  it('holiday makes a day off, a special working day overrides both holiday and weekend', () => {
    const hol = new Set(['2026-12-25']);
    expect(isWorkDayKey('2026-12-25', fiveDay, hol)).toBe(false);
    expect(isWorkDayKey('2026-12-26', fiveDay, hol)).toBe(false); // Sat, not the holiday
    expect(isWorkDayKey('2026-12-25', fiveDay, hol, new Set(['2026-12-25']))).toBe(true);
    expect(isWorkDayKey('2026-12-06', fiveDay, undefined, new Set(['2026-12-06']))).toBe(true);
  });
  it('a holiday from the DB lines up with the loop date of the same day', () => {
    const hol = new Set([dayKey(new Date(Date.UTC(2026, 11, 25)))]);
    expect(isWorkDate(new Date(2026, 11, 25), fiveDay, hol)).toBe(false);
    expect(isWorkDate(new Date(2026, 11, 24), fiveDay, hol)).toBe(true);
  });
});

describe('eachDayKey', () => {
  it('lists every day inclusive, across month ends', () => {
    expect(eachDayKey('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
  it('counts December 2026 working days', () => {
    const days = eachDayKey('2026-12-01', '2026-12-31');
    expect(days.filter((k) => isWorkDayKey(k, fiveDay)).length).toBe(23);
    expect(days.filter((k) => isWorkDayKey(k, sixDay)).length).toBe(27);
    expect(days.filter((k) => isWorkDayKey(k, altSat)).length).toBe(25);
  });
});

describe('monthDateBounds', () => {
  it('gives UTC-midnight first and last days, whatever the server time zone', () => {
    const { from, to } = monthDateBounds(2026, 12);
    expect(from.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(to.toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(dayKey(from)).toBe('2026-12-01');
    expect(dayKey(monthDateBounds(2028, 2).to)).toBe('2028-02-29');
  });
});
