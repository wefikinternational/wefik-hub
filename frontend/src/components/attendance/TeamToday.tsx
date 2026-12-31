'use client';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { format } from 'date-fns';
import { Panel, Skeleton } from '@/components/ui/primitives';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';
import { thisMonth } from './MonthPicker';
import { kindOf, KINDS } from './days';

const at = (v: any) => (v ? format(new Date(v), 'h:mm a') : '');

/** Today at a glance: one list per answer to "where is everyone?". */
export default function TeamToday() {
	const [find, setFind] = useState('');
	const m = thisMonth();
	const q = useQuery({
		queryKey: ['attendance-matrix', m.month, m.year, 'today'],
		queryFn: () => api.get('/attendance/matrix', { params: { ...m, page: 1, limit: 200 } }).then(r => r.data.data || r.data),
		refetchInterval: 60_000,
	});
	const today = new Date().getDate();
	const day = q.data?.days?.[today - 1];
	const people = useMemo(() => (q.data?.rows ?? []).map((r: any) => ({ e: r.employee, c: r.cells?.[today - 1], k: kindOf(r.cells?.[today - 1]) }))
		.filter((p: any) => `${p.e.firstName} ${p.e.lastName ?? ''} ${p.e.employeeCode ?? ''} ${p.e.department?.name ?? ''}`.toLowerCase().includes(find.toLowerCase())), [q.data, find, today]);
	const inside = people.filter((p: any) => p.c?.checkIn).sort((a: any, b: any) => +new Date(a.c.checkIn) - +new Date(b.c.checkIn));
	const away = people.filter((p: any) => p.k === 'leave');
	const missing = people.filter((p: any) => !p.c?.checkIn && p.k !== 'leave');
	const late = inside.filter((p: any) => p.c.lateMark).length;
	const total = people.length;
	const free = day?.isHoliday || day?.isWeekend;

	if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
	const share = [{ n: inside.length - late, c: KINDS.present.block, t: 'In' }, { n: late, c: KINDS.late.block, t: 'In, late' }, { n: away.length, c: KINDS.leave.block, t: 'On leave' }, { n: missing.length, c: 'bg-surface-4', t: free ? 'Off' : 'Not in yet' }];
	const Person = ({ p, right }: { p: any; right?: React.ReactNode }) => (
		<li className="flex min-h-12 items-center gap-3">
			<img src={p.e.profilePhoto || getAvatarUrl(`${p.e.firstName} ${p.e.lastName ?? ''}`)} alt="" className="h-9 w-9 rounded-full object-cover" />
			<span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium text-fg">{p.e.firstName} {p.e.lastName}</span><span className="block truncate text-[13px] text-fg-muted">{p.e.department?.name ?? 'No department'}</span></span>
			{right}
		</li>
	);
	const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-4 text-[15px] text-fg-muted">{children}</p>;
	return (
		<div className="space-y-5">
			<section className="rounded-2xl bg-surface p-5 sm:p-7">
				<div className="flex flex-wrap items-end justify-between gap-4">
					<p className="text-[16px] text-fg-muted"><b className="mr-2 text-[44px] font-semibold leading-none tracking-[-0.035em] text-fg">{inside.length}</b>of {total} {total === 1 ? 'person is' : 'people are'} in{free ? `. Today is ${day?.holidayName ?? 'a day off'}` : ''}</p>
					<label className="relative w-full sm:w-72"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a person or department" aria-label="Find a person or department" className="h-11 w-full rounded-full bg-surface-3 pl-11 pr-4 text-[15px] text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-brand-500" /></label>
				</div>
				<div className="mt-6 flex h-4 gap-1" aria-hidden>{share.filter(s => s.n).map(s => <span key={s.t} className={cn('rounded-full', s.c)} style={{ flexGrow: s.n }} />)}</div>
				<ul className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">{share.map(s => <li key={s.t} className="flex items-center gap-2 text-fg-muted"><span aria-hidden className={cn('h-3 w-3 rounded-full', s.c)} />{s.t} <b className="font-semibold text-fg">{s.n}</b></li>)}</ul>
			</section>
			<div className="grid items-start gap-5 lg:grid-cols-3">
				<Panel title={`In, ${inside.length}`}>
					{inside.length === 0 ? <Empty>Nobody yet.</Empty> : <ul>{inside.map((p: any) => <Person key={p.e.id} p={p} right={<span className="flex shrink-0 items-center gap-2 text-[14px] text-fg-muted">{p.c.lateMark && <span className="area area-time inline-flex h-6 items-center rounded-full px-2.5 text-2xs font-medium">Late</span>}{p.c.checkOut ? `Left ${at(p.c.checkOut)}` : at(p.c.checkIn)}</span>} />)}</ul>}
				</Panel>
				<Panel title={`${free ? 'Off' : 'Not in yet'}, ${missing.length}`}>
					{missing.length === 0 ? <Empty>Everyone is accounted for.</Empty> : <ul>{missing.map((p: any) => <Person key={p.e.id} p={p} />)}</ul>}
				</Panel>
				<Panel title={`On leave, ${away.length}`}>
					{away.length === 0 ? <Empty>Nobody today.</Empty> : <ul>{away.map((p: any) => <Person key={p.e.id} p={p} right={p.c?.leaveType && <span className="area area-leave inline-flex h-7 items-center rounded-full px-3 text-[13px] font-medium">{String(p.c.leaveType).replace(/_/g, ' ').toLowerCase().replace(/^./, x => x.toUpperCase())}</span>} />)}</ul>}
				</Panel>
			</div>
		</div>
	);
}
