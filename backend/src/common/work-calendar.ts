/**
 * Working-day rules shared by payroll and reports (attendance.service and leaves.service
 * apply the same WorkPolicy rules).
 *
 * Dates in this codebase come in two shapes:
 *  - `@db.Date` columns (holiday, leave, attendance, joining/exit) arrive as UTC midnight;
 *  - loop dates built with `new Date(y, m, d)` / `setDate()` are local midnight.
 * On a server in India (TZ=Asia/Kolkata), local midnight is 18:30 UTC of the *previous* day, so
 * `toISOString().split('T')[0]` gives the wrong date for loop dates. `dayKey()` returns the calendar
 * date either shape stands for, so both can be compared safely.
 */

export type WorkPolicyLike = {
  workingDays?: string[] | null;
  weekendType?: string | null;
  offSaturdays?: number[] | null;
} | null | undefined;

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Calendar date (YYYY-MM-DD) a Date stands for: UTC parts for a date-only value, local parts otherwise. */
export function dayKey(d: Date): string {
  const dateOnly = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  return dateOnly
    ? `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Day of week (0 = Sunday) and day of month of a YYYY-MM-DD key, independent of the server time zone. */
function keyParts(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return { dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), dom: d };
}

/**
 * Is this a working day for the org?
 * Special working day > holiday > WorkPolicy (workingDays, and with ALTERNATE_SATURDAY the
 * Saturdays listed in offSaturdays (1st..5th) are off). No policy = Monday to Friday.
 */
export function isWorkDayKey(
  key: string,
  policy: WorkPolicyLike,
  holidays?: Set<string>,
  specials?: Set<string>,
): boolean {
  if (specials?.has(key)) return true;
  if (holidays?.has(key)) return false;
  const { dow, dom } = keyParts(key);
  if (!policy || !Array.isArray(policy.workingDays) || policy.workingDays.length === 0) {
    return dow !== 0 && dow !== 6;
  }
  const name = DAY_NAMES[dow];
  if (!policy.workingDays.map((x) => String(x).toUpperCase()).includes(name)) return false;
  if (name === 'SATURDAY' && policy.weekendType === 'ALTERNATE_SATURDAY') {
    const satIndex = Math.ceil(dom / 7);
    if ((policy.offSaturdays || []).includes(satIndex)) return false;
  }
  return true;
}

export const isWorkDate = (d: Date, policy: WorkPolicyLike, holidays?: Set<string>, specials?: Set<string>) =>
  isWorkDayKey(dayKey(d), policy, holidays, specials);

/** Every YYYY-MM-DD key from `fromKey` to `toKey` inclusive. */
export function eachDayKey(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  const [y, m, d] = fromKey.split('-').map(Number);
  const cur = new Date(Date.UTC(y, m - 1, d));
  for (let i = 0; i < 400; i++) {
    const k = `${cur.getUTCFullYear()}-${pad(cur.getUTCMonth() + 1)}-${pad(cur.getUTCDate())}`;
    if (k > toKey) break;
    out.push(k);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/**
 * First and last day of a month as date-only values (UTC midnight), for filtering `@db.Date` columns.
 * Prisma sends the UTC calendar date of a Date, so `new Date(y, m - 1, 1)` (local midnight) on an
 * IST server would mean the previous day and pull in the last day of the previous month.
 */
export function monthDateBounds(year: number, month: number): { from: Date; to: Date } {
  return { from: new Date(Date.UTC(year, month - 1, 1)), to: new Date(Date.UTC(year, month, 0)) };
}
