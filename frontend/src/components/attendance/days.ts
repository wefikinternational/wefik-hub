import { format } from 'date-fns';

export type Kind = 'present' | 'late' | 'half' | 'absent' | 'leave' | 'holiday' | 'off' | 'conflict' | 'none';

/** What each kind of day is called and how it looks. The shapes differ too, so colour is never the only sign. */
export const KINDS: Record<Kind, { label: string; block: string; soft: string }> = {
	present: { label: 'Present', block: 'bg-[#8ec92b] dark:bg-[#7fb526]', soft: 'area area-learning' },
	late: { label: 'Late', block: 'bg-[#f3b13c] dark:bg-[#d99a2b]', soft: 'area area-time' },
	half: { label: 'Half day', block: 'bg-[linear-gradient(to_top,#8ec92b_50%,var(--surface-4)_50%)]', soft: 'area area-people' },
	leave: { label: 'On leave', block: 'bg-[#7db4ec] dark:bg-[#5a97d6]', soft: 'area area-leave' },
	absent: { label: 'Absent', block: 'border-2 border-[#e4574f] dark:border-[#f0766f]', soft: 'bg-red-50 text-red-700' },
	conflict: { label: 'Came in on leave', block: 'bg-[#7db4ec] ring-2 ring-[#f3b13c] ring-offset-1 ring-offset-surface', soft: 'area area-pay' },
	holiday: { label: 'Holiday', block: 'bg-[#cdbef5] dark:bg-[#7b67b8]', soft: 'area area-pay' },
	off: { label: 'Day off', block: 'h-1.5 w-1.5 rounded-full bg-line-strong', soft: 'text-fg-subtle' },
	none: { label: 'Nothing recorded', block: '', soft: 'text-fg-subtle' },
};

/** The server speaks in statuses and in short codes; both end up here. */
export function kindOf(cell: any): Kind {
	const s = cell?.status || cell?.code;
	switch (s) {
		case 'PRESENT': case 'P': return cell?.halfDay ? 'half' : cell?.lateMark ? 'late' : 'present';
		case 'LATE': case 'LT': return 'late';
		case 'PRESENT_ON_WEEKEND': case 'PW': case 'PRESENT_ON_HOLIDAY': case 'PH': return cell?.lateMark ? 'late' : 'present';
		case 'HALF_DAY': case 'HD': return 'half';
		case 'ON_LEAVE': case 'L': return 'leave';
		case 'ABSENT': case 'A': return 'absent';
		case 'PRESENT_ON_LEAVE': case 'PL': case 'PRESENT_ON_REJECTED_LEAVE': case 'PRL': return 'conflict';
		case 'HOLIDAY': case 'H': return 'holiday';
		case 'WEEKEND': case 'W': return 'off';
		default: return 'none';
	}
}

const time = (v: any) => { const d = v ? new Date(v) : null; return d && !isNaN(+d) ? format(d, 'h:mm') : null; };
export const inOut = (c: any) => { const a = time(c?.checkIn), b = time(c?.checkOut); return a ? `${a}${b ? ` to ${b}` : ''}` : null; };
export const minutesOf = (c: any): number => c?.totalMinutes || (c?.checkIn && c?.checkOut ? Math.max(0, (+new Date(c.checkOut) - +new Date(c.checkIn)) / 60_000) : 0);
export const hours = (min: number) => `${Math.floor(min / 60)} h${Math.round(min % 60) ? ` ${Math.round(min % 60)} min` : ''}`;

/** Somebody who has not come in yet today is not absent yet. */
export const settle = (cells: any[], isToday: (i: number) => boolean) => cells.map((c, i) => (isToday(i) && kindOf(c) === 'absent' && !c.recordId ? { ...c, status: null, code: null } : c));

/** Totals over the working days that have passed. Days off, holidays and days still to come do not count. */
export function totals(cells: any[]) {
	const n: Record<Kind, number> = { present: 0, late: 0, half: 0, absent: 0, leave: 0, holiday: 0, off: 0, conflict: 0, none: 0 };
	let min = 0, withTime = 0;
	for (const c of cells) { n[kindOf(c)]++; const m = minutesOf(c); if (m) { min += m; withTime++; } }
	const came = n.present + n.late + n.conflict + n.half;
	const due = n.present + n.late + n.half + n.absent;
	const worked = n.present + n.late + n.half * 0.5;
	return { ...n, came, due, pct: due ? Math.round((worked / due) * 100) : null, avg: withTime ? min / withTime : 0 };
}

/** How many of the last days worked were on time, in a row. */
export function onTimeRun(cells: any[]) {
	let run = 0;
	for (const c of [...cells].reverse()) { const k = kindOf(c); if (k === 'present' || k === 'half') run++; else if (k === 'late' || k === 'absent') break; }
	return run;
}
