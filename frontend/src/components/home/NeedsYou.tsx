'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClockOff, Gift, ListTodo, Receipt, CalendarDays, CheckCircle2, Clock, KeyRound, PencilLine, Play, Wallet, MessagesSquare, UserPlus } from 'lucide-react';
import { useQuestions } from '@/components/hub/Ask';
import { rupees } from '@/components/hub/Jobs';
import { useHrBoard } from './Board';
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
type Kind = 'leave' | 'overtime' | 'claim';
const day = (d: string) => new Date(d);
export const range = (from: string, to: string) => {
	const a = day(from), b = day(to);
	return isSameDay(a, b) ? format(a, 'd MMMM') : a.getMonth() === b.getMonth() ? `${format(a, 'd')} to ${format(b, 'd MMMM')}` : `${format(a, 'd MMM')} to ${format(b, 'd MMM')}`;
};
export const leaveName = (t: string) => { const x = (t ?? '').replace(/_/g, ' ').toLowerCase(); return x.includes('leave') || x.includes('holiday') ? x : `${x} leave`; };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export type Row = { key: string; /** Not urgent: at the end of the list and never as a pop-up. */ later?: boolean; icon: any; area: string; title: string; text: string; open?: () => void; approve?: () => void; decline?: () => void; href?: string; act?: string; yes?: string; busy?: boolean };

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
 * `admin` also has what only HR can do. Home shows the rows as a list, HrAlerts shows new ones as cards; both draw `sheets`.
 */
export function useNeeds({ data, admin }: { data: any; admin: boolean }): { rows: Row[]; sheets: React.ReactNode } {
	const qc = useQueryClient();
	const { hasPermission } = usePermissions();
	const may = hasPermission('leaves:approve');
	const [details, setDetails] = useState<any>(null);
	const [decline, setDecline] = useState<{ kind: Kind; item: any } | null>(null);
	const more = useHrBoard(admin).data;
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
		mutationFn: ({ kind, item, ok, note }: { kind: Kind; item: any; ok: boolean; note?: string }): Promise<unknown> =>
			kind === 'claim'
				? api.patch(`/expenses/${item.id}/status`, { status: ok ? 'APPROVED' : 'REJECTED', rejectionReason: note || undefined })
			: kind === 'leave'
				? api.patch(`/leaves/${item.id}/${ok ? 'approve' : 'reject'}`, ok ? undefined : { rejectNote: note })
				: api.patch(`/overtime/requests/${item.id}`, { status: ok ? 'APPROVED' : 'REJECTED', overtimeHours: ok ? item.overtimeHours : undefined, reason: note || undefined }),
		onSuccess: (_r, { kind, item, ok }) => {
			toast.success(`${item.employee?.firstName}'s ${kind === 'claim' ? 'claim' : kind} is ${ok ? 'approved' : 'declined'}`);
			setDecline(null);
			for (const k of ['dashboard-hr-manager', 'overtime-requests', 'leaves', 'hr-board', 'expenses']) qc.invalidateQueries({ queryKey: [k] });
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
		...questions.map((q): Row => ({ key: `ask-${q.id}-${q.lastAt}`, icon: MessagesSquare, area: 'leave', title: `${q.person.firstName} has a question`, text: q.last, href: `/ask?open=${q.id}`, act: 'Answer' })),
		...(more?.expenses ?? []).map((x): Row => ({
			key: `claim-${x.id}`, icon: Receipt, area: 'pay', busy: waiting(x.id), title: `${x.person.firstName} ${x.person.lastName ?? ''} claims ${rupees(x.amount)}`, text: [x.category, x.text, format(day(x.date), 'd MMMM')].filter(Boolean).join(', '), href: '/expenses/approvals', act: 'See receipt',
			approve: () => answer.mutate({ kind: 'claim', item: { ...x, employee: x.person }, ok: true }), decline: () => setDecline({ kind: 'claim', item: { ...x, employee: x.person } }),
		})),
		...(more?.steps ?? []).map((x): Row => ({ key: `step-${x.id}`, later: true, icon: ListTodo, area: 'people', title: x.title, text: `First days of ${x.person.firstName} ${x.person.lastName ?? ''}`, href: '/first-days', act: 'Open' })),
		...(more?.rewards ?? []).map((x): Row => ({ key: `reward-${x.id}`, later: true, icon: Gift, area: 'pay', title: `${x.person.firstName} gets ${rupees(x.amount)}`, text: `${x.friend ?? 'Their friend'} was hired. Pay the reward, then mark it as paid.`, href: '/jobs/candidates', act: 'Open' })),
		...(admin && fresh ? [{ key: 'candidates', later: true, icon: UserPlus, area: 'learning', title: fresh === 1 ? 'One new candidate' : `${fresh} new candidates`, text: 'They applied for a job at WEFIK.', href: '/jobs/candidates', act: 'Look' }] : []),
		...(admin && missing.payroll ? [{ key: 'pay', later: true, icon: Wallet, area: 'pay', title: missing.payroll === 1 ? 'One person has no salary set' : `${missing.payroll} people have no salary set`, text: 'They are left out when you run payroll', href: '/payroll/salaries', act: missing.payroll === 1 ? 'Set salary' : 'Set salaries' }] : []),
		...(admin && missing.employeeLogins ? [{ key: 'login', later: true, icon: KeyRound, area: 'people', title: missing.employeeLogins === 1 ? 'One person cannot sign in yet' : `${missing.employeeLogins} people cannot sign in yet`, text: 'They need a login for HR and Learning', href: '/employees', act: missing.employeeLogins === 1 ? 'Create login' : 'Create logins' }] : []),
	];
	const sheets = <>
			{codeFor && <CodeSheet person={codeFor} onClose={() => setCodeFor(null)} />}
			{review && <ReviewSheet r={review} onClose={() => setReview(null)} />}
			<RejectLeave isOpen={!!no} what={no?.start ? 'request to start' : 'correction'} isPending={letIn.isPending || fix.isPending} onClose={() => setNo(null)} onSubmit={note => (no?.start ? letIn.mutate({ p: no.start, ok: false, note }) : fix.mutate({ r: no?.fix, ok: false, note }))} />
			{details && (
				<LeaveDetailsModal isOpen onClose={() => setDetails(null)} leave={details}
					onApprove={may ? () => { answer.mutate({ kind: 'leave', item: details, ok: true }); setDetails(null); } : undefined}
					onReject={may ? () => { setDecline({ kind: 'leave', item: details }); setDetails(null); } : undefined} />
			)}
			<RejectLeave isOpen={!!decline} what={decline?.kind} isPending={answer.isPending} onClose={() => setDecline(null)} onSubmit={note => decline && answer.mutate({ ...decline, ok: false, note })} />
	</>;
	return { rows, sheets };
}

/** One waiting thing with its buttons. */
export function NeedRow({ r }: { r: Row }) {
	return <>
		<span className={cn('area grid h-11 w-11 shrink-0 place-items-center rounded-full', `area-${r.area}`)}><r.icon className="h-5 w-5" strokeWidth={1.8} aria-hidden /></span>
		<div className="min-w-0 flex-[1_1_220px]">
			{r.open ? <button onClick={r.open} className="text-left text-[16px] font-semibold text-fg hover:underline">{r.title}</button> : <p className="text-[16px] font-semibold text-fg">{r.title}</p>}
			<p className="line-clamp-2 text-[14px] text-fg-muted">{r.text}</p>
		</div>
		<div className="flex gap-2 max-sm:w-full [&>*]:max-sm:h-11 [&>*]:max-sm:flex-1">
			{r.decline && <Btn variant="secondary" disabled={r.busy} onClick={r.decline}>Decline</Btn>}
			{r.approve && <Btn disabled={r.busy} onClick={r.approve}>{r.yes ?? 'Approve'}</Btn>}
			{r.href && <Link href={r.href} className={buttonClasses(r.approve ? 'secondary' : 'primary')}>{r.act}</Link>}
		</div>
	</>;
}

/** The list on the home page: requests first, then what can wait a little. */
export default function NeedsYou({ data, admin, loading }: { data: any; admin: boolean; loading: boolean }) {
	const { rows, sheets } = useNeeds({ data, admin });
	const [all, setAll] = useState(false);
	const list = [...rows.filter(r => !r.later), ...rows.filter(r => r.later)], shown = all ? list : list.slice(0, SHOWN);
	// Home gets the oldest leave requests only; the rest are on their own page.
	const unlisted = Math.max(0, (data?.overview?.pendingLeaves ?? 0) - (data?.pendingLeaveList?.length ?? 0));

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
				<h2 className="text-[21px] font-semibold tracking-[-0.015em] text-fg">Needs you<span className="ml-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-main px-2 align-middle text-[14px] font-semibold text-on-main">{list.length + unlisted}</span></h2>
				{all && unlisted > 0 && <Link href="/leaves/all-requests" className="text-[14px] font-medium text-brand-600 hover:underline">{unlisted} more leave requests</Link>}
			</div>
			<ul className="mt-3.5 grid gap-1">
				{shown.map((r, i) => (
					<li key={r.key} className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-focus-row px-4 py-3.5', i === 0 && 'rounded-t-[18px]', i === shown.length - 1 && 'rounded-b-[18px]')}>
						<NeedRow r={r} />
					</li>
				))}
			</ul>

			{list.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="mt-1.5 min-h-11 w-full rounded-full text-[15px] font-medium text-fg hover:bg-focus-row">{all ? 'Show less' : `Show ${list.length - SHOWN} more`}</button>}
			{sheets}
		</section>
	);
}
