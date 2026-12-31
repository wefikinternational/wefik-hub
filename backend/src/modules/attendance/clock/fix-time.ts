const DAY = 86_400_000;
const localKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Checks the times a person asks for. Returns what is wrong in plain words, or null. */
export function checkFix(r: { date: string; requestedIn?: string | null; requestedOut?: string | null }, now = new Date()): string | null {
  const from = r.requestedIn ? new Date(r.requestedIn) : null, to = r.requestedOut ? new Date(r.requestedOut) : null;
  if ((!from && !to) || (from && isNaN(+from)) || (to && isNaN(+to))) return 'Enter the time you started or stopped';
  if ((from && from > now) || (to && to > now)) return 'The time cannot be in the future';
  if (+new Date(`${localKey(now)}T00:00:00Z`) - +new Date(`${r.date}T00:00:00Z`) > 31 * DAY) return 'You can ask for the last 31 days. For older days, talk to HR';
  if (from && localKey(from) !== r.date) return 'The start must be on that day';
  if (from && to && to <= from) return 'The end must be after the start';
  if (from && to && +to - +from > DAY) return 'A day cannot be longer than 24 hours';
  return null;
}
