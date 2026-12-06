import { describe, it, expect } from '@jest/globals';
import { workedMinutes } from './attendance-time';

const t = (hhmm: string) => new Date(`2026-12-01T${hhmm}:00Z`);

describe('workedMinutes', () => {
  it('is 0 without a check-in', () => {
    expect(workedMinutes({ checkIn: null }, t('18:00'))).toBe(0);
  });
  it('counts one session from check-in (no fixed break deducted)', () => {
    expect(workedMinutes({ checkIn: t('09:00') }, t('18:00'))).toBe(540);
  });
  it('ignores totalMinutes when there is no re-check-in', () => {
    expect(workedMinutes({ checkIn: t('09:00'), totalMinutes: 999 }, t('10:00'))).toBe(60);
  });
  it('adds only the current session after a re-check-in', () => {
    // 09:00-13:00 = 240 already stored; new session 14:00-18:00 = 240
    expect(workedMinutes({ checkIn: t('09:00'), sessionStart: t('14:00'), totalMinutes: 240 }, t('18:00'))).toBe(480);
  });
  it('never goes negative when the end is before the start (clock skew)', () => {
    expect(workedMinutes({ checkIn: t('10:00') }, t('09:00'))).toBe(0);
  });
});
