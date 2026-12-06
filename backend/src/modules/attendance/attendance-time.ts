/**
 * Minutes worked on an attendance day up to `end`.
 * One session: end - checkIn. After a re-check-in (sessionStart set), totalMinutes
 * already holds the earlier sessions, so only the current one is added.
 */
export function workedMinutes(
  rec: { checkIn: Date | null; sessionStart?: Date | null; totalMinutes?: number | null },
  end: Date,
): number {
  const start = rec.sessionStart ?? rec.checkIn;
  if (!start) return 0;
  const prior = rec.sessionStart ? rec.totalMinutes ?? 0 : 0;
  return prior + Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
}
