'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, KeyRound, Search } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import CodeSheet from '@/components/clock/CodeSheet';
import { CLOCK_KEYS, type Day, spanText, useTicking } from '@/components/clock/useClock';
import { RejectLeave } from '@/components/modal/RejectLeave';
import AttendanceDetailsModal from '@/components/ui/AttendanceDetailsModal';
import EditAttendanceModal from '@/components/ui/EditAttendanceModal';
import { Btn, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';

export type Person = { id: string; firstName: string; lastName: string | null; code: string; photo: string | null; department: string | null; designation: string | null; state: 'WORKING' | 'BREAK' | 'DONE' | 'ASKING' | 'LEAVE' | 'NOT_IN'; leaveType: string | null; permission: string; request: { id: string; kind: string; at: string } | null; declined: boolean; day: Day | null };
type Filter = 'ALL' | 'IN' | 'BREAK' | 'OUT' | 'LEAVE';

export const useBoard = (enabled = true) => useQuery({
	queryKey: ['clock-board'], enabled, refetchInterval: 30_000, refetchOnWindowFocus: 'always',
	queryFn: () => api.get('/attendance/clock/board').then(r => r.data.data as { now: string; workDay: boolean; people: Person[] }),
});
/** HR's answer to "may I start?" */
export function useAnswer(done?: () => void) {
	const qc = useQueryClient();
	const refresh = () => CLOCK_KEYS.forEach(k => qc.invalidateQueries({ queryKey: [k] }));
	return useMutation({
		mutationFn: ({ p, ok, note }: { p: { id: string; firstName: string; request?: { id: string } | null }; ok: boolean; note?: string }): Promise<unknown> => (p.request ? api.post(`/attendance/clock/requests/${p.request.id}`, { ok, note }) : api.post('/attendance/clock/let-in', { employeeId: p.id })),
		onSuccess: (_r, { p, ok }) => { toast.success(ok ? `${p.firstName} can start now` : `${p.firstName} got your answer`); done?.(); },
		onSettled: refresh,
	});
}

/** Everybody's working day, live: who works, who is on a break, who waits for permission. */
export default function TeamToday() {
	const { user } = useAuth();
	const hr = user?.role === 'HR_MANAGER' || user?.role === 'ORG_ADMIN';
	const [find, setFind] = useState('');
	const [filter, setFilter] = useState<Filter>('ALL');
	const [codeFor, setCodeFor] = useState<Person | null>(null);
	const [decline, setDecline] = useState<Person | null>(null);
	const [open, setOpen] = useState<Person | null>(null);
	const [editing, setEditing] = useState(false);
	const q = useBoard();
	const answer = useAnswer(() => setDecline(null));
	if (q.isLoading || !q.data) return <Skeleton className="h-96 rounded-2xl" />;

	const all = q.data.people;
	const is: Record<Filter, (p: Person) => boolean> = { ALL: () => true, IN: p => p.state === 'WORKING', BREAK: p => p.state === 'BREAK', OUT: p => ['NOT_IN', 'ASKING', 'DONE'].includes(p.state), LEAVE: p => p.state === 'LEAVE' };
	const n = (f: Filter) => all.filter(is[f]).length;
	const asking = all.filter(p => p.state === 'ASKING');
	const order = { WORKING: 0, BREAK: 1, NOT_IN: 2, ASKING: 2, DONE: 3, LEAVE: 4 };
	const shown = all.filter(is[filter]).filter(p => `${p.firstName} ${p.lastName ?? ''} ${p.code} ${p.department ?? ''} ${p.designation ?? ''}`.toLowerCase().includes(find.toLowerCase())).sort((a, b) => order[a.state] - order[b.state] || a.firstName.localeCompare(b.firstName));
	const tiles: [Filter, string, string][] = [['IN', 'Working', 'bg-[#8ec92b]'], ['BREAK', 'On a break', 'bg-[#f3b13c]'], ['OUT', q.data.workDay ? 'Not working' : 'Off today', 'bg-line-strong'], ['LEAVE', 'On leave', 'bg-[#7db4ec]']];

	return (
		<div className="space-y-5">
			{hr && asking.length > 0 && (
				<section className="rounded-3xl bg-focus p-3 pt-5" aria-label="Waiting for you">
					<h2 className="px-3 text-[20px] font-semibold tracking-[-0.015em] text-fg">{asking.length === 1 ? 'One person wants to start' : `${asking.length} people want to start`}</h2>
					<ul className="mt-3 grid gap-1">
						{asking.map((p, i) => (
							<li key={p.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-focus-row px-4 py-3.5', i === 0 && 'rounded-t-[18px]', i === asking.length - 1 && 'rounded-b-[18px]')}>
								<Face p={p} text={`${p.request!.kind === 'CODE' ? 'Needs a code' : 'Asked'} since ${format(new Date(p.request!.at), 'h:mm a')}`} />
								<div className="flex gap-2 max-sm:w-full [&>*]:max-sm:h-12 [&>*]:max-sm:flex-1">
									<Btn variant="secondary" disabled={answer.isPending} onClick={() => setDecline(p)}>Decline</Btn>
									{p.request!.kind === 'CODE' ? <Btn onClick={() => setCodeFor(p)}><KeyRound className="h-[18px] w-[18px]" />Make code</Btn> : <Btn disabled={answer.isPending} onClick={() => answer.mutate({ p, ok: true })}>Approve</Btn>}
								</div>
							</li>
						))}
					</ul>
				</section>
			)}

			<div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4" role="group" aria-label="Show">
				{tiles.map(([f, label, dot]) => (
					<button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(filter === f ? 'ALL' : f)} className={cn('rounded-2xl px-5 py-4 text-left transition-colors', filter === f ? 'bg-pick' : 'bg-surface hover:bg-surface-2')}>
						<span className="flex items-center gap-2 text-[15px] text-fg-muted"><span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', dot)} />{label}</span>
						<span className="mt-0.5 block text-[32px] font-semibold leading-tight tracking-[-0.03em] text-fg">{n(f)}</span>
					</button>
				))}
			</div>

			<section className="overflow-hidden rounded-2xl bg-surface">
				<div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
					<p className="text-[15px] text-fg-muted">{filter === 'ALL' ? `${all.length} people` : `${shown.length} of ${all.length} people`}{!q.data.workDay && ', today is a day off'}</p>
					<label className="relative w-full sm:w-72"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a person" aria-label="Find a person or department" className="h-11 w-full rounded-full bg-surface-3 pl-11 pr-4 text-[16px] text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-brand-500" /></label>
				</div>
				<ul className="mt-2 divide-y divide-line">
					{shown.map(p => <Line key={p.id} p={p} at={q.dataUpdatedAt} hr={hr && p.id !== user?.employeeId} busy={answer.isPending} onOpen={() => setOpen(p)} onCode={() => setCodeFor(p)} onLetIn={() => answer.mutate({ p, ok: true })} />)}
					{shown.length === 0 && <li className="px-6 py-10 text-center text-[15px] text-fg-muted">Nobody here.</li>}
				</ul>
			</section>

			{codeFor && <CodeSheet person={codeFor} onClose={() => setCodeFor(null)} />}
			<RejectLeave isOpen={!!decline} what="request to start" isPending={answer.isPending} onClose={() => setDecline(null)} onSubmit={note => decline && answer.mutate({ p: decline, ok: false, note })} />
			{open?.day && !editing && <AttendanceDetailsModal isOpen onClose={() => setOpen(null)} record={open.day} user={open} date={new Date(open.day.checkIn)} canEditAttendance={hr} onEdit={hr ? () => setEditing(true) : undefined} />}
			<EditAttendanceModal isOpen={editing} onClose={() => { setEditing(false); setOpen(null); }} record={open?.day ? { ...open.day, employee: { id: open.id, firstName: open.firstName, lastName: open.lastName, profilePhoto: open.photo, employeeCode: open.code } } : null} onSave={() => { setEditing(false); setOpen(null); void q.refetch(); }} />
		</div>
	);
}

function Face({ p, text }: { p: Person; text: React.ReactNode }) {
	return (
		<span className="flex min-w-0 flex-[1_1_180px] items-center gap-3.5 text-left">
			<img src={p.photo || getAvatarUrl(`${p.firstName} ${p.lastName ?? ''}`)} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
			<span className="min-w-0"><span className="block truncate text-[16px] font-medium text-fg">{p.firstName} {p.lastName}</span><span className="block truncate text-[14px] text-fg-muted">{text}</span></span>
		</span>
	);
}

function Line({ p, at, hr, busy, onOpen, onCode, onLetIn }: { p: Person; at: number; hr: boolean; busy: boolean; onOpen: () => void; onCode: () => void; onLetIn: () => void }) {
	const { worked, rest } = useTicking(p.day, at);
	const from = p.day && format(new Date(p.day.checkIn), 'h:mm a');
	const text = p.state === 'WORKING' ? `Since ${from}${p.day!.lateMark ? ', late' : ''}${rest > 59 ? `, break ${spanText(rest)}` : ''}` : p.state === 'BREAK' ? `Break since ${format(new Date(p.day!.pausedAt!), 'h:mm a')}` : p.state === 'DONE' ? `${from} to ${format(new Date(p.day!.checkOut!), 'h:mm a')}` : p.state === 'LEAVE' ? 'On leave' : p.state === 'ASKING' ? 'Waiting for permission' : p.declined ? 'Declined today' : p.department ?? p.designation ?? 'Not in yet';
	const face = <Face p={p} text={text} />;
	return (
		<li className="flex items-center gap-3 px-4 sm:px-6">
			{p.day ? <button type="button" onClick={onOpen} className="flex min-h-[72px] min-w-0 flex-1 items-center py-3">{face}</button> : <div className="flex min-h-[72px] min-w-0 flex-1 items-center py-3">{face}</div>}
			{p.day ? <span className={cn('shrink-0 text-right text-[17px] font-semibold tabular-nums', p.state === 'WORKING' ? 'text-fg' : 'text-fg-muted')}>{p.state === 'BREAK' && <Coffee aria-label="On a break" className="mr-2 inline h-[18px] w-[18px] text-[#b57b12]" />}{spanText(worked)}</span>
				: hr && p.state === 'NOT_IN' && p.permission === 'CODE' ? <Btn variant="secondary" onClick={onCode}>Make code</Btn>
				: hr && p.state === 'NOT_IN' && p.permission === 'APPROVAL' ? <Btn variant="secondary" disabled={busy} onClick={onLetIn}>Let in</Btn>
				: <span className="shrink-0 text-[14px] text-fg-muted">{p.state === 'LEAVE' ? '' : 'Not in'}</span>}
		</li>
	);
}
