import { AttendanceStatus } from '@prisma/client';

type Day = {
  checkIn: Date | null;
  /** Start of the running session; empty on the first one, which starts at checkIn. */
  sessionStart?: Date | null;
  /** Worked before the running session, rounded. */
  totalMinutes?: number | null;
  /** The same in seconds; days recorded before pauses existed do not have it. */
  workedSec?: number | null;
  /** Set while the person is on a break. */
  pausedAt?: Date | null;
};
const seconds = (from: Date, to: Date) => Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000));

/**
 * Seconds worked on an attendance day up to `end`. The clock stands still from pausedAt on.
 * A new session (after a break or a second check-in) starts with what was worked before it.
 */
export function workedSeconds(rec: Day, end: Date): number {
  const start = rec.sessionStart ?? rec.checkIn;
  if (!start) return 0;
  const prior = rec.sessionStart ? rec.workedSec ?? (rec.totalMinutes ?? 0) * 60 : 0;
  const stop = rec.pausedAt && rec.pausedAt < end ? rec.pausedAt : end;
  return prior + seconds(start, stop);
}

export const workedMinutes = (rec: Day, end: Date): number => Math.round(workedSeconds(rec, end) / 60);

/** Seconds of breaks up to `end`, with the running one. */
export const breakSeconds = (rec: { breakSec?: number | null; pausedAt?: Date | null }, end: Date): number =>
  (rec.breakSec ?? 0) + (rec.pausedAt ? seconds(rec.pausedAt, end) : 0);

/** HR moves the start of a day that is still running: earlier sessions grow or shrink by the difference, breaks stay out. */
export function movedStart(before: Day, checkIn: Date) {
  if (!before.checkIn || !before.sessionStart) return { sessionStart: null, workedSec: null, totalMinutes: null };
  const prior = before.workedSec ?? (before.totalMinutes ?? 0) * 60;
  const workedSec = Math.max(0, prior + Math.round((before.checkIn.getTime() - checkIn.getTime()) / 1000));
  return { sessionStart: before.sessionStart, workedSec, totalMinutes: Math.round(workedSec / 60) };
}

/** What a finished working day counts as under the "short days" pay rule. */
export function dayStatus(policy: { enabled: boolean; absentThreshold: number; halfDayThreshold: number } | null | undefined, minutes: number) {
  if (policy?.enabled) {
    if (minutes / 60 <= policy.absentThreshold) return { status: AttendanceStatus.ABSENT, halfDay: false };
    if (minutes / 60 < policy.halfDayThreshold) return { status: AttendanceStatus.HALF_DAY, halfDay: true };
  }
  return { status: AttendanceStatus.PRESENT, halfDay: false };
}
