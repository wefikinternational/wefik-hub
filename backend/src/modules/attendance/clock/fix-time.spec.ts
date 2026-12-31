import { describe, expect, it } from '@jest/globals';
import { checkFix } from './fix-time';

const now = new Date('2027-01-08T12:00:00+05:30');
const fix = (date: string, from: string, to?: string) => checkFix({ date, requestedIn: from, requestedOut: to }, now);

describe('checkFix', () => {
  it('accepts a normal day', () => {
    expect(fix('2027-01-07', '2027-01-07T10:00:00+05:30', '2027-01-07T19:00:00+05:30')).toBeNull();
  });
  it('accepts a night shift that ends the next morning', () => {
    expect(fix('2027-01-06', '2027-01-06T22:00:00+05:30', '2027-01-07T06:00:00+05:30')).toBeNull();
  });
  it('refuses an end before the start, more than 24 hours, and times to come', () => {
    expect(fix('2027-01-07', '2027-01-07T19:00:00+05:30', '2027-01-07T10:00:00+05:30')).toMatch('after the start');
    expect(fix('2027-01-05', '2027-01-05T10:00:00+05:30', '2027-01-07T10:00:00+05:30')).toMatch('24 hours');
    expect(fix('2027-01-08', '2027-01-08T10:00:00+05:30', '2027-01-08T19:00:00+05:30')).toMatch('future');
  });
  it('refuses a start on another day than the one to fix', () => {
    expect(fix('2027-01-05', '2027-01-07T10:00:00+05:30')).toMatch('that day');
  });
  it('refuses days more than 31 days back', () => {
    expect(fix('2026-11-20', '2026-11-20T10:00:00+05:30')).toMatch('31 days');
  });
  it('needs at least one time', () => {
    expect(checkFix({ date: '2027-01-07' }, now)).toMatch('time');
  });
});
