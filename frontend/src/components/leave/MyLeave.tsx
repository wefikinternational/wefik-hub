'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Panel, Progress } from '@/components/ui/primitives';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { LeaveDetailsModal } from '@/components/modal/LeaveDetails';
import { leaveName, range } from '@/components/home/NeedsYou';
import AwaySoon from '@/components/home/AwaySoon';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

const num = (n: number) => Number(n.toFixed(1));
const days = (n: number) => `${num(n)} ${num(n) === 1 ? 'day' : 'days'}`;
const STATUS: Record<string, { label: string; area: string }> = {
	PENDING: { label: 'Waiting', area: 'area area-time' },
	APPROVED: { label: 'Approved', area: 'area area-learning' },
	REJECTED: { label: 'Declined', area: 'bg-red-50 text-red-700' },
	CANCELLED: { label: 'Withdrawn', area: 'bg-surface-3 text-fg-muted' },
};

/** The person's leave: what is left, what they asked for, and the days off ahead. */
export default function MyLeave({ balances, requests, holidays }: { balances: any[]; requests: any[]; holidays: any[] }) {
	const qc = useQueryClient();
	const [open, setOpen] = useState<any>(null);
	const [withdraw, setWithdraw] = useState<string | null>(null);
	const [all, setAll] = useState(false);
	const cancel = useMutation({
		mutationFn: (id: string) => api.patch(`/leaves/${id}/cancel`),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-leaves'] }); setWithdraw(null); },
	});
	// The year's list ends on 31 December, so look into next year as well.
	const year = new Date().getFullYear();
	const later = useQuery({ queryKey: ['holidays', year + 1], queryFn: () => api.get('/leaves/holidays', { params: { year: year + 1 } }).then(r => r.data.data ?? r.data) });
	const today = format(new Date(), 'yyyy-MM-dd');
	const ahead = [...holidays, ...(Array.isArray(later.data) ? later.data : [])].filter(h => String(h.date).slice(0, 10) >= today).slice(0, 5);
	const kinds = balances.filter(b => b.entitled > 0 || b.used > 0);
	const shown = all ? requests : requests.slice(0, 6);

	return (
		<>
			{kinds.length === 0 ? (
				<p className="rounded-2xl bg-surface px-6 py-10 text-center text-[16px] text-fg-muted">HR has not set your leave for this year yet. Ask them to add it, then you can ask for days off here.</p>
			) : (
				<ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
					{kinds.map(b => {
						const total = b.entitled || 0, used = b.used || 0, left = b.balance ?? b.remaining ?? Math.max(0, total - used);
						return (
							<li key={b.leaveType} className="rounded-2xl bg-surface p-6">
								<p className="text-[15px] text-fg-2 first-letter:uppercase">{leaveName(b.leaveType)}</p>
								<p className="mt-1 text-[15px] text-fg-muted"><b className="mr-1.5 text-[40px] font-semibold leading-none tracking-[-0.03em] text-fg">{num(left)}</b>of {days(total)} left</p>
								<Progress pct={total ? (left / total) * 100 : 0} className="mt-4" />
							</li>
						);
					})}
				</ul>
			)}

			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
				<Panel title="What you asked for" bodyClassName="!px-0 !pb-2">
					{requests.length === 0 ? <p className="px-6 pb-6 text-[15px] text-fg-muted">Nothing yet this year.</p> : (
						<ul className="divide-y divide-line">
							{shown.map(r => {
								const s = STATUS[r.status] ?? STATUS.CANCELLED;
								return (
									<li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
										<button type="button" onClick={() => setOpen(r)} className="min-w-0 flex-[1_1_220px] text-left">
											<span className="block text-[16px] font-medium text-fg">{range(r.fromDate, r.toDate)}</span>
											<span className="block truncate text-[14px] text-fg-muted">{r.isHalfDay ? 'Half a day' : days(r.days ?? 1)}, {leaveName(r.leaveType)}{r.reason ? `: ${r.reason}` : ''}</span>
										</button>
										{r.status === 'PENDING' && <button type="button" onClick={() => setWithdraw(r.id)} className="h-9 rounded-full px-3 text-[14px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg">Withdraw</button>}
										<span className={cn('inline-flex h-8 items-center rounded-full px-3.5 text-[14px] font-medium', s.area)}>{s.label}</span>
									</li>
								);
							})}
						</ul>
					)}
					{requests.length > 6 && <button type="button" onClick={() => setAll(!all)} className="mx-6 my-3 text-[14px] font-medium text-brand-600 hover:underline">{all ? 'Show fewer' : `Show all ${requests.length}`}</button>}
				</Panel>
				<div className="space-y-5">
					<Panel title="Next holidays">
						{ahead.length === 0 ? <p className="text-[15px] text-fg-muted">HR has not added any yet.</p> : (
							<ul className="space-y-3">{ahead.map(h => { const d = new Date(h.date); return <li key={h.id ?? h.date} className="flex items-baseline justify-between gap-4 text-[15px]"><span className="text-fg">{h.name}</span><span className="shrink-0 text-fg-muted">{format(d, 'EEE d MMM')}</span></li>; })}</ul>
						)}
					</Panel>
					<AwaySoon />
				</div>
			</div>

			<ConfirmAlertModal icon={null} isOpen={!!withdraw} title="Withdraw this request?" message="HR will no longer see it. You can ask again at any time." confirmText="Withdraw" cancelText="Keep it"
				onConfirm={() => withdraw && cancel.mutate(withdraw)} onCancel={() => setWithdraw(null)} isLoading={cancel.isPending} danger />
			<LeaveDetailsModal isOpen={!!open} leave={open} onClose={() => setOpen(null)} />
		</>
	);
}
