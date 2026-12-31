'use client';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, isSameDay } from 'date-fns';
import { Skeleton, StatCell, StatGrid } from '@/components/ui/primitives';
import AttendanceDetailsModal from '@/components/ui/AttendanceDetailsModal';
import FixSheet from '@/components/clock/FixSheet';
import { Btn } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import MonthPicker, { thisMonth } from './MonthPicker';
import { hours, inOut, kindOf, KINDS, minutesOf, onTimeRun, totals } from './days';
import { useWorkDays } from './useWorkDays';

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const key = (d: Date) => format(d, 'yyyy-MM-dd');

/** The person's own month as a calendar: when they came, when they left and how long they worked. */
export default function MyMonth({ me }: { me: any }) {
	const { user } = useAuth();
	const [m, setM] = useState(thisMonth);
	const [open, setOpen] = useState<{ date: Date; cell: any } | null>(null);
	const [fix, setFix] = useState<{ date: string; checkIn?: string | null; checkOut?: string | null } | null>(null);
	const workDay = useWorkDays();
	const mine = useQuery({
		queryKey: ['attendance-monthly-my', m.month, m.year],
		queryFn: () => api.get('/attendance/my', { params: m }).then(r => r.data.data || r.data),
		enabled: !!user?.employeeId,
	});
	const holidays = useQuery({ queryKey: ['holidays', m.year], queryFn: () => api.get('/leaves/holidays', { params: { year: m.year } }).then(r => r.data.data ?? r.data), staleTime: 600_000 });
	const leaves = useQuery({ queryKey: ['my-leaves'], queryFn: () => api.get('/leaves/my').then(r => r.data.data || r.data), enabled: !!user?.employeeId });

	const today = new Date();
	const days = useMemo(() => {
		const rec = new Map<string, any>((mine.data?.records ?? []).map((r: any) => [String(r.date).slice(0, 10), r]));
		const hol = new Map<string, string>((Array.isArray(holidays.data) ? holidays.data : []).filter((h: any) => !h.restricted).map((h: any) => [String(h.date).slice(0, 10), h.name]));
		const asked = Array.isArray(leaves.data) ? leaves.data : leaves.data?.requests ?? leaves.data?.leaves ?? [];
		const away = (k: string) => asked.find((l: any) => l.status === 'APPROVED' && String(l.fromDate).slice(0, 10) <= k && k <= String(l.toDate).slice(0, 10));
		const joined = me?.joiningDate ? String(me.joiningDate).slice(0, 10) : '';
		const now = key(new Date());
		return Array.from({ length: new Date(m.year, m.month, 0).getDate() }, (_, i) => {
			const date = new Date(m.year, m.month - 1, i + 1), k = key(date), r = rec.get(k);
			const status = (r?.status === 'ABSENT' && k === now && !r.checkIn ? null : r?.status) ?? (hol.has(k) ? 'HOLIDAY' : !workDay(date) ? 'WEEKEND' : away(k) ? 'ON_LEAVE' : k < now && k >= joined ? 'ABSENT' : null);
			return { date, note: hol.get(k), cell: { ...r, status, shiftName: r?.shift?.name ?? r?.shiftName } };
		});
	}, [mine.data, holidays.data, leaves.data, m, me?.joiningDate, workDay]);

	const cells = days.map(d => d.cell);
	const t = totals(cells);
	const run = onTimeRun(cells);
	const lead = (days[0].date.getDay() + 6) % 7;

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<MonthPicker value={m} onChange={setM} />
				<div className="flex flex-wrap items-center gap-2">{run >= 3 && <p className="area area-learning inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium">{run} days on time in a row</p>}<Btn variant="secondary" onClick={() => setFix({ date: key(new Date()) })}>Fix my time</Btn></div>
			</div>
			<StatGrid>
				<StatCell label="Days worked" value={t.came} hint={t.due ? `of ${t.due} so far` : undefined} accent />
				<StatCell label="Late" value={t.late} />
				<StatCell label="Absent" value={t.absent} hint={t.leave ? `${t.leave} on leave` : undefined} />
				<StatCell label="Average day" value={t.avg ? hours(t.avg) : '—'} />
			</StatGrid>

			{mine.isLoading ? <Skeleton className="h-96 rounded-2xl" /> : (
				<div className="rounded-2xl bg-surface p-2.5 sm:p-5">
					<div className="grid grid-cols-7 gap-1 sm:gap-2">
						{WEEK.map(w => <p key={w} className="pb-1 text-center text-[13px] font-medium text-fg-muted">{w}</p>)}
						{Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
						{days.map(({ date, cell, note }) => {
							const k = kindOf(cell), meta = KINDS[k], io = inOut(cell), min = minutesOf(cell), isToday = isSameDay(date, today), quiet = k === 'off' || k === 'none';
							const can = !!cell.id || k === 'absent';
							return (
								<button key={+date} type="button" disabled={!can} onClick={() => (!cell.id ? setFix({ date: key(date) }) : setOpen({ date, cell: { ...cell, date: `${key(date)}T00:00:00.000Z` } }))}
									aria-label={`${format(date, 'd MMMM')}: ${note ?? meta.label}${io ? `, ${io}` : ''}`}
									className={cn('flex aspect-square min-w-0 flex-col rounded-xl p-1.5 text-left transition-transform sm:aspect-auto sm:min-h-[104px] sm:rounded-2xl sm:p-3', quiet ? 'bg-surface-2' : meta.soft, can && 'hover:scale-[1.02]', isToday && 'ring-2 ring-brand-500')}>
									<span className={cn('text-[15px] font-semibold sm:text-[17px]', quiet && 'text-fg-muted')}>{date.getDate()}</span>
									{!quiet && <span className="mt-auto hidden truncate text-[14px] font-medium sm:block">{note ?? meta.label}</span>}
									{io && <span className="hidden truncate text-[13px] sm:block">{io}</span>}
									{min > 0 && <span aria-hidden className="mt-1.5 hidden h-1 overflow-hidden rounded-full bg-current/15 sm:block"><span className="block h-full rounded-full bg-current" style={{ width: `${Math.min(100, (min / 540) * 100)}%` }} /></span>}
								</button>
							);
						})}
					</div>
					<Legend kinds={['present', 'late', 'half', 'leave', 'absent', 'holiday']} className="mt-4 px-1 sm:hidden" soft />
				</div>
			)}
			{open && <AttendanceDetailsModal isOpen onClose={() => setOpen(null)} record={{ ...open.cell, employee: me }} user={{ ...me, isMe: true }} myEmployeeData={me} date={open.date} onFix={+today - +open.date < 31 * 86_400_000 ? () => { setFix({ date: key(open.date), checkIn: open.cell.checkIn, checkOut: open.cell.checkOut }); setOpen(null); } : undefined} />}
			{fix && <FixSheet day={fix} onClose={() => setFix(null)} />}
		</div>
	);
}

export function Legend({ kinds, className, soft }: { kinds: (keyof typeof KINDS)[]; className?: string; soft?: boolean }) {
	return (
		<ul className={cn('flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-fg-muted', className)} aria-label="What the colours mean">
			{kinds.map(k => <li key={k} className="flex items-center gap-2"><span aria-hidden className="grid h-4 w-4 place-items-center"><span className={cn('block rounded-[5px]', k !== 'off' && 'h-4 w-4', soft ? KINDS[k].soft : KINDS[k].block)} /></span>{KINDS[k].label}</li>)}
		</ul>
	);
}
