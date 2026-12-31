'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Panel } from '@/components/ui/primitives';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';

const more = 'shrink-0 text-[14px] font-medium text-brand-600 hover:underline';
const Big = ({ n, children }: { n: React.ReactNode; children: React.ReactNode }) => <p className="text-[15px] text-fg-muted"><b className="mr-1.5 text-[34px] font-semibold tracking-[-0.03em] text-fg">{n}</b>{children}</p>;

/** Who is in, who is late and who is away. */
export function InToday({ data, managerId, link }: { data: any; managerId?: string; link: boolean }) {
	const list = useQuery({
		queryKey: ['attendance-today-list', managerId],
		queryFn: () => api.get('/attendance/today', { params: managerId ? { reportsToId: managerId } : {} }).then(r => r.data.data ?? r.data),
		refetchInterval: 60_000,
	});
	const att = data?.todayAttendance;
	const inside = (list.data?.recentActivity ?? []).filter((a: any) => a.checkIn).sort((a: any, b: any) => +new Date(a.checkIn) - +new Date(b.checkIn));
	const away: any[] = data?.onLeaveToday ?? [];
	const people = [
		...inside.slice(0, away.length ? 4 : 5).map((a: any) => ({ id: a.id, e: a.employee, text: `In at ${format(new Date(a.checkIn), 'h:mm')}`, late: a.lateMark })),
		...away.slice(0, 2).map((l: any) => ({ id: l.id, e: l.employee, text: 'On leave', late: false })),
	];
	return (
		<Panel title="In today" action={link && <Link className={more} href="/attendance?view=today">See everyone</Link>}>
			<Big n={att?.present ?? 0}>of {att?.total ?? 0} {att?.total === 1 ? 'person is' : 'people are'} in{att?.late ? `, ${att.late} late` : ''}</Big>
			{people.length === 0 ? <p className="py-8 text-center text-[15px] text-fg-muted">Nobody has checked in yet.</p> : (
				<ul className="mt-3 space-y-1">
					{people.map(p => (
						<li key={p.id} className="flex min-h-11 items-center gap-3">
							<img src={p.e?.profilePhoto || getAvatarUrl(`${p.e?.firstName} ${p.e?.lastName ?? ''}`)} alt="" className="h-9 w-9 rounded-full object-cover" />
							<span className="min-w-0 flex-1 truncate text-[15px] font-medium text-fg">{p.e?.firstName} {p.e?.lastName}</span>
							{p.late && <span className="area area-time inline-flex h-6 items-center rounded-full px-2.5 text-2xs font-medium">Late</span>}
							<span className="text-[14px] text-fg-muted">{p.text}</span>
						</li>
					))}
				</ul>
			)}
		</Panel>
	);
}

/** Presence on the last five working days. */
export function LastDays({ data, link }: { data: any; link: boolean }) {
	const total = data?.todayAttendance?.total || 0;
	const today = format(new Date(), 'yyyy-MM-dd');
	const days = (data?.recentDays ?? []).slice(-5).map((d: any) => ({ ...d, pct: total ? Math.min(100, Math.round((d.count / total) * 100)) : 0 }));
	// Today is still filling up, so it does not count towards the average.
	const past = days.filter((d: any) => d.date !== today);
	const avg = past.length ? Math.round(past.reduce((a: number, d: any) => a + d.pct, 0) / past.length) : null;
	return (
		<Panel title="Last days" action={link && <Link className={more} href="/attendance?view=team">Attendance</Link>}>
			{avg !== null ? <Big n={`${avg}%`}>present on average</Big> : <p className="text-[15px] text-fg-muted">No attendance yet.</p>}
			<div className="mt-5 flex h-44 items-end justify-between gap-3">
				{days.map((d: any) => (
					<div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={`${d.count} of ${total} people`}>
						<span className="text-[13px] font-medium text-fg-muted">{d.count}</span>
						<div className={cn('w-full max-w-14 rounded-xl', d.date === today ? 'bg-brand-400' : 'bg-brand-200')} style={{ height: `${Math.max(d.pct, 5)}%` }} />
						<span className={cn('text-[13px]', d.date === today ? 'font-semibold text-fg' : 'text-fg-muted')}>{d.date === today ? 'Today' : format(new Date(d.date), 'EEE')}</span>
					</div>
				))}
			</div>
		</Panel>
	);
}
