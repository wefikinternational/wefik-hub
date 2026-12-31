'use client';
import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { addDays, format, isSameDay, max } from 'date-fns';
import { Panel } from '@/components/ui/primitives';
import api from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';

const day = (v: string) => new Date(`${String(v).slice(0, 10)}T00:00:00`);

/** Who is on leave today and in the next seven days. Everyone may see this; the reason is never shown. */
export default function AwaySoon() {
	const today = day(format(new Date(), 'yyyy-MM-dd')), end = addDays(today, 7);
	const months = today.getMonth() === end.getMonth() ? [today] : [today, end];
	const q = useQueries({
		queries: months.map(m => ({
			queryKey: ['leave-calendar', m.getMonth() + 1, m.getFullYear()],
			queryFn: () => api.get('/leaves/calendar', { params: { month: m.getMonth() + 1, year: m.getFullYear() } }).then(r => r.data.data ?? r.data),
		})),
	});
	const seen = new Map<string, any>();
	for (const x of q) for (const l of Array.isArray(x.data) ? x.data : []) if (day(l.toDate) >= today && day(l.fromDate) <= end) seen.set(l.id, l);
	const list = [...seen.values()].sort((a, b) => +max([day(a.fromDate), today]) - +max([day(b.fromDate), today]));
	const when = (l: any) => {
		const a = day(l.fromDate), b = day(l.toDate);
		if (a > today) return isSameDay(a, b) ? format(a, 'EEE d MMM') : `From ${format(a, 'EEE d MMM')}`;
		return isSameDay(b, today) ? 'Today' : `Until ${format(b, 'EEE d MMM')}`;
	};
	return (
		<Panel title="Away soon" action={<Link href="/leaves/calendar" className="text-[14px] font-medium text-brand-600 hover:underline">Calendar</Link>}>
			{list.length === 0 ? <p className="text-[15px] text-fg-muted">Everyone is here for the next seven days.</p> : (
				<ul className="space-y-1">
					{list.slice(0, 5).map(l => (
						<li key={l.id} className="flex min-h-11 items-center gap-3 text-[15px]">
							<img src={l.employee.profilePhoto || getAvatarUrl(`${l.employee.firstName} ${l.employee.lastName ?? ''}`)} alt="" className="h-9 w-9 rounded-full object-cover" />
							<span className="min-w-0 flex-1 truncate font-medium text-fg">{l.employee.firstName} {l.employee.lastName}</span>
							<span className="shrink-0 text-[14px] text-fg-muted">{when(l)}</span>
						</li>
					))}
					{list.length > 5 && <li className="pt-1 text-[14px] text-fg-muted">and {list.length - 5} more</li>}
				</ul>
			)}
		</Panel>
	);
}
