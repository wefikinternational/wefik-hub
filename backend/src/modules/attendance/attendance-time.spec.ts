import { describe, it, expect } from '@jest/globals';
import { breakSeconds, workedMinutes, workedSeconds } from './attendance-time';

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

describe('pauses', () => {
  it('time stops at the pause', () => {
    expect(workedMinutes({ checkIn: t('09:00'), pausedAt: t('12:00') }, t('13:00'))).toBe(180);
  });
  it('after resuming, the pause is left out', () => {
    // 09:00-12:00 stored as seconds, resumed at 12:45
    expect(workedMinutes({ checkIn: t('09:00'), sessionStart: t('12:45'), workedSec: 3 * 3600, totalMinutes: 180 }, t('13:45'))).toBe(240);
  });
  it('the exact seconds win over the rounded minutes', () => {
    expect(workedSeconds({ checkIn: t('09:00'), sessionStart: t('10:00'), workedSec: 100, totalMinutes: 2 }, t('10:01'))).toBe(160);
  });
  it('a pause that began after the end of the period changes nothing', () => {
    expect(workedMinutes({ checkIn: t('09:00'), pausedAt: t('19:00') }, t('18:00'))).toBe(540);
  });
  it('the running break counts as break time', () => {
    expect(breakSeconds({ breakSec: 600, pausedAt: t('12:00') }, t('12:05'))).toBe(900);
    expect(breakSeconds({ breakSec: 600 }, t('12:05'))).toBe(600);
  });
});
