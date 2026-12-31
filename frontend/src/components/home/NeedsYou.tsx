'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClockOff, CalendarDays, CheckCircle2, Clock, KeyRound, PencilLine, Play, Wallet, MessagesSquare, UserPlus } from 'lucide-react';
import { useQuestions } from '@/components/hub/Ask';
import { format, isSameDay } from 'date-fns';
import { toast } from 'sonner';
import { Btn, buttonClasses, Skeleton } from '@/components/ui/primitives';
import { LeaveDetailsModal } from '@/components/modal/LeaveDetails';
import { RejectLeave } from '@/components/modal/RejectLeave';
import CodeSheet from '@/components/clock/CodeSheet';
import { ReviewSheet, useFixAnswer, useFixRequests, useReviews } from '@/components/clock/TimeRequests';
import { type Person, useAnswer, useBoard } from '@/components/attendance/TeamToday';
import { usePermissions } from '@/hooks/usePermissions';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

const SHOWN = 5;
const day = (d: string) => new Date(d);
export const range = (from: string, to: string) => {
	const a = day(from), b = day(to);
	return isSameDay(a, b) ? format(a, 'd MMMM') : a.getMonth() === b.getMonth() ? `${format(a, 'd')} to ${format(b, 'd MMMM')}` : `${format(a, 'd MMM')} to ${format(b, 'd MMM')}`;
};
export const leaveName = (t: string) => { const x = (t ?? '').replace(/_/g, ' ').toLowerCase(); return x.includes('leave') || x.includes('holiday') ? x : `${x} leave`; };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Row = { key: string; icon: any; area: string; title: string; text: string; open?: () => void; approve?: () => void; decline?: () => void; href?: string; act?: string; yes?: string; busy?: boolean };

/** Overtime waiting for this person's answer. */
export function useOvertime(enabled: boolean) {
	return useQuery({
		queryKey: ['overtime-requests', 'pending'],
		queryFn: () => api.get('/overtime/requests').then(r => { const l = Array.isArray(r.data) ? r.data : r.data?.data ?? []; return l.filter((x: any) => x.status === 'PENDING') as any[]; }),
		enabled,
		staleTime: 60_000,
	});
}

/**
 * Everything that waits for the person's answer. Approve takes one click; decline asks for a reason.
 * `admin` also shows what only HR can do: salaries and logins that are missing.
 */
export default function NeedsYou({ data, admin, loading }: { data: any; admin: boolean; loading: boolean }) {
	const qc = useQueryClient();
	const { hasPermission } = usePermissions();
	const may = hasPermission('leaves:approve');
	const [details, setDetails] = useState<any>(null);
	const [decline, setDecline] = useState<{ kind: 'leave' | 'overtime'; item: any } | null>(null);
	const overtime = useOvertime(true);
	const questions = useQuestions(admin).data?.filter(q => !q.mine && q.waiting) ?? [];
	const fresh = useQuery<number>({ queryKey: ['candidates-fresh'], queryFn: () => api.get('/hub/careers/fresh').then(r => r.data.data.fresh), enabled: admin, staleTime: 300_000 }).data ?? 0;
	const board = useBoard(admin), fixes = useFixRequests(true), reviews = useReviews(admin);
	const [codeFor, setCodeFor] = useState<Person | null>(null);
	const [review, setReview] = useState<any>(null);
	const [no, setNo] = useState<{ start?: Person; fix?: any } | null>(null);
	const letIn = useAnswer(() => setNo(null)), fix = useFixAnswer(() => setNo(null));
	const at = (v?: string | null) => (v ? format(new Date(v), 'h:mm a') : '?');

	const answer = useMutation({
		mutationFn: ({ kind, item, ok, note }: { kind: 'leave' | 'overtime'; item: any; ok: boolean; note?: string }): Promise<unknown> =>
			kind === 'leave'
				? api.patch(`/leaves/${item.id}/${ok ? 'approve' : 'reject'}`, ok ? undefined : { rejectNote: note })
				: api.patch(`/overtime/requests/${item.id}`, { status: ok ? 'APPROVED' : 'REJECTED', overtimeHours: ok ? item.overtimeHours : undefined, reason: note || undefined }),
		onSuccess: (_r, { kind, item, ok }) => {
			toast.success(`${item.employee?.firstName}'s ${kind === 'leave' ? 'leave' : 'overtime'} is ${ok ? 'approved' : 'declined'}`);
			setDecline(null);
			for (const k of ['dashboard-hr-manager', 'overtime-requests', 'leaves']) qc.invalidateQueries({ queryKey: [k] });
		},
	});
	const waiting = (id: string) => answer.isPending && answer.variables?.item.id === id;

	const leaves: any[] = data?.pendingLeaveList ?? [];
	const ot = overtime.data ?? [];
	const missing = data?.pendingApprovals ?? {};
	const starts = (board.data?.people ?? []).filter(p => p.state === 'ASKING');
	const rows: Row[] = [
		// First what keeps somebody from working.
		...starts.map((p): Row => ({
			key: `start-${p.id}`, icon: p.request!.kind === 'CODE' ? KeyRound : Play, area: 'learning', busy: letIn.isPending,
			title: `${p.firstName} ${p.lastName ?? ''} ${p.request!.kind === 'CODE' ? 'needs a code to start' : 'wants to start work'}`, text: `Asked at ${at(p.request!.at)}`,
			decline: () => setNo({ start: p }), approve: p.request!.kind === 'CODE' ? () => setCodeFor(p) : () => letIn.mutate({ p, ok: true }), yes: p.request!.kind === 'CODE' ? 'Make code' : undefined,
		})),
		...(fixes.data ?? []).map((r): Row => ({
			key: r.id, icon: PencilLine, area: 'time', busy: fix.isPending,
			title: `${r.employee.firstName} ${r.employee.lastName ?? ''} asks to fix ${format(day(r.attendance.date), 'd MMMM')}`,
			text: `${at(r.requestedIn ?? r.attendance.checkIn)} to ${at(r.requestedOut ?? r.attendance.checkOut)}: ${r.reason}`,
			decline: () => setNo({ fix: r }), approve: () => fix.mutate({ r, ok: true }),
		})),
		...(reviews.data ?? []).map((r): Row => ({
			key: r.id, icon: AlarmClockOff, area: 'reports', title: `${r.employee.firstName} ${r.employee.lastName ?? ''} did not clock out`,
			text: `${format(day(r.date), 'EEEE, d MMMM')}, started at ${at(r.checkIn)}`, approve: () => setReview(r), yes: 'Check hours',
		})),
		...leaves.map((l): Row => ({
			key: l.id, icon: CalendarDays, area: 'leave', busy: waiting(l.id),
			title: `${l.employee?.firstName} ${l.employee?.lastName ?? ''} asked for ${l.isHalfDay ? 'half a day' : plural(l.days, 'day')} off`,
			text: `${range(l.fromDate, l.toDate)}, ${leaveName(l.leaveType)}${l.reason ? `: ${l.reason}` : ''}`,
			open: () => setDetails(l),
			approve: may ? () => answer.mutate({ kind: 'leave', item: l, ok: true }) : undefined,
			decline: may ? () => setDecline({ kind: 'leave', item: l }) : undefined,
		})),
		...ot.map((o): Row => ({
			key: o.id, icon: Clock, area: 'time', busy: waiting(o.id),
			title: `${o.employee?.firstName} ${o.employee?.lastName ?? ''} worked ${plural(o.overtimeHours, 'extra hour')}`,
			text: format(day(o.date), 'EEEE, d MMMM'),
			approve: () => answer.mutate({ kind: 'overtime', item: o, ok: true }),
			decline: () => setDecline({ kind: 'overtime', item: o }),
		})),
		...(questions.length ? [{ key: 'ask', icon: MessagesSquare, area: 'leave', title: questions.length === 1 ? `${questions[0].person.firstName} has a question` : `${questions.length} people have a question`, text: 'They wait for an answer from HR.', href: '/ask', act: 'Answer' }] : []),
		...(admin && fresh ? [{ key: 'candidates', icon: UserPlus, area: 'learning', title: fresh === 1 ? 'One new candidate' : `${fresh} new candidates`, text: 'They applied for a job at WEFIK.', href: '/jobs/candidates', act: 'Look' }] : []),
		...(admin && missing.payroll ? [{ key: 'pay', icon: Wallet, area: 'pay', title: missing.payroll === 1 ? 'One person has no salary set' : `${missing.payroll} people have no salary set`, text: 'They are left out when you run payroll', href: '/payroll/salaries', act: missing.payroll === 1 ? 'Set salary' : 'Set salaries' }] : []),
		...(admin && missing.employeeLogins ? [{ key: 'login', icon: KeyRound, area: 'people', title: missing.employeeLogins === 1 ? 'One person cannot sign in yet' : `${missing.employeeLogins} people cannot sign in yet`, text: 'They need a login for HR and Learning', href: '/employees', act: missing.employeeLogins === 1 ? 'Create login' : 'Create logins' }] : []),
	];
	// Keep the setup rows in view when there are many requests.
	const requests = rows.filter(r => !r.href), setup = rows.filter(r => r.href);
	const shown = [...requests.slice(0, SHOWN), ...setup];
	const totalLeaves = data?.overview?.pendingLeaves ?? leaves.length;
	const hidden = requests.length + Math.max(0, totalLeaves - leaves.length) - Math.min(requests.length, SHOWN);

	if (loading) return <Skeleton className="h-56 rounded-3xl" />;
	if (!rows.length) {
		return (
			<section className="flex items-center gap-4 rounded-2xl bg-surface px-5 py-6 sm:px-7">
				<span className="area area-learning grid h-11 w-11 shrink-0 place-items-center rounded-full"><CheckCircle2 className="h-6 w-6" strokeWidth={1.8} /></span>
				<div><h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">Nothing needs you today</h2><p className="text-[15px] text-fg-muted">New requests show up here.</p></div>
			</section>
		);
	}
	return (
		<section className="rounded-3xl bg-focus p-3 pt-5 sm:p-4 sm:pt-6">
			<div className="flex items-baseline justify-between gap-4 px-3">
				<h2 className="text-[21px] font-semibold tracking-[-0.015em] text-fg">Needs you</h2>
				{hidden > 0 && <Link href="/leaves/all-requests" className="text-[14px] font-medium text-brand-600 hover:underline">See {hidden} more</Link>}
			</div>
			<ul className="mt-3.5 grid gap-1">
				{shown.map((r, i) => (
					<li key={r.key} className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-focus-row px-4 py-3.5', i === 0 && 'rounded-t-[18px]', i === shown.length - 1 && 'rounded-b-[18px]')}>
						<span className={cn('area grid h-11 w-11 shrink-0 place-items-center rounded-full', `area-${r.area}`)}><r.icon className="h-5 w-5" strokeWidth={1.8} aria-hidden /></span>
						<div className="min-w-0 flex-[1_1_220px]">
							{r.open ? <button onClick={r.open} className="text-left text-[16px] font-semibold text-fg hover:underline">{r.title}</button> : <p className="text-[16px] font-semibold text-fg">{r.title}</p>}
							<p className="line-clamp-2 text-[14px] text-fg-muted">{r.text}</p>
						</div>
						<div className="flex gap-2 max-sm:w-full [&>*]:max-sm:h-11 [&>*]:max-sm:flex-1">
							{r.decline && <Btn variant="secondary" disabled={r.busy} onClick={r.decline}>Decline</Btn>}
							{r.approve && <Btn disabled={r.busy} onClick={r.approve}>{r.yes ?? 'Approve'}</Btn>}
							{r.href && <Link href={r.href} className={buttonClasses('primary')}>{r.act}</Link>}
						</div>
					</li>
				))}
			</ul>

			{codeFor && <CodeSheet person={codeFor} onClose={() => setCodeFor(null)} />}
			{review && <ReviewSheet r={review} onClose={() => setReview(null)} />}
			<RejectLeave isOpen={!!no} what={no?.start ? 'request to start' : 'correction'} isPending={letIn.isPending || fix.isPending} onClose={() => setNo(null)} onSubmit={note => (no?.start ? letIn.mutate({ p: no.start, ok: false, note }) : fix.mutate({ r: no?.fix, ok: false, note }))} />
			{details && (
				<LeaveDetailsModal isOpen onClose={() => setDetails(null)} leave={details}
					onApprove={may ? () => { answer.mutate({ kind: 'leave', item: details, ok: true }); setDetails(null); } : undefined}
					onReject={may ? () => { setDecline({ kind: 'leave', item: details }); setDetails(null); } : undefined} />
			)}
			<RejectLeave isOpen={!!decline} what={decline?.kind} isPending={answer.isPending} onClose={() => setDecline(null)} onSubmit={note => decline && answer.mutate({ ...decline, ok: false, note })} />
		</section>
	);
}
