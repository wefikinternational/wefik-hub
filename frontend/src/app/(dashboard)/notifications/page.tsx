'use client';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';
import { Bell, CalendarDays, Clock, GraduationCap, Megaphone, Receipt, Trash2, Wallet } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import { Btn, Skeleton } from '@/components/ui/primitives';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

type Note = { id: string; title: string; message: string; type: string; link: string | null; isRead: boolean; createdAt: string };
const LOOK: [RegExp, any, string][] = [[/CLOCK|ATTEND|OVERTIME|SHIFT/i, Clock, 'time'], [/LEAVE/i, CalendarDays, 'leave'], [/PAY|SALARY/i, Wallet, 'pay'], [/EXPENSE/i, Receipt, 'pay'], [/LEARN|COURSE/i, GraduationCap, 'learning'], [/NOTICE|ANNOUNCE/i, Megaphone, 'office']];
const dayName = (d: Date) => (isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : format(d, 'EEEE, d MMMM'));

export default function NotificationsPage() {
	const router = useRouter();
	const qc = useQueryClient();
	const q = useQuery<Note[]>({ queryKey: ['notifications', 'page'], queryFn: () => api.get('/notifications?limit=100').then(r => (Array.isArray(r.data?.data) ? r.data.data : r.data?.data?.data ?? [])) });
	const change = useMutation({ mutationFn: ({ how, url }: { how: 'put' | 'delete'; url: string }): Promise<unknown> => api[how](`/notifications/${url}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
	const notes = q.data ?? [], unread = notes.filter(n => !n.isRead).length;
	const days = [...new Set(notes.map(n => dayName(new Date(n.createdAt))))];
	const open = (n: Note) => { if (!n.isRead) change.mutate({ how: 'put', url: `${n.id}/read` }); router.push(n.link || '/dashboard'); };
	return (
		<div>
			<Topbar title="Notifications" subtitle={q.data ? (unread ? `${unread} new` : 'Nothing new') : undefined} actions={notes.length > 0 && <>
				{unread > 0 && <Btn variant="secondary" disabled={change.isPending} onClick={() => change.mutate({ how: 'put', url: 'read-all' })}>Mark all as read</Btn>}
				<Btn variant="ghost" disabled={change.isPending} onClick={() => confirm('Delete all notifications?') && change.mutate({ how: 'delete', url: 'clear-all' })}>Delete all</Btn></>} />
			<div className="max-w-3xl space-y-6 px-4 pb-6 pt-3 sm:px-6">
				{q.isLoading ? <Skeleton className="h-80 rounded-2xl" /> : notes.length === 0 ? <p className="rounded-2xl bg-surface px-6 py-16 text-center text-[16px] text-fg-muted">You have no notifications.</p> : days.map(d => (
					<section key={d}><h2 className="mb-2 px-1 text-[15px] font-medium text-fg-muted">{d}</h2>
						<ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
							{notes.filter(n => dayName(new Date(n.createdAt)) === d).map(n => {
								const [, Icon, area] = LOOK.find(([r]) => r.test(n.type)) ?? [null, Bell, 'office'];
								return (
									<li key={n.id} className="flex items-start gap-1 pr-2">
										<button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3.5 py-4 pl-4 text-left sm:pl-6">
											<span className={cn('area relative grid h-11 w-11 shrink-0 place-items-center rounded-full', `area-${area}`)}><Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden />{!n.isRead && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-surface bg-brand-500" role="img" aria-label="New" />}</span>
											<span className="min-w-0"><span className={cn('block text-[16px] text-fg', n.isRead ? 'font-medium' : 'font-semibold')}>{n.title}</span><span className="block text-[15px] text-fg-muted">{n.message}</span><span className="mt-0.5 block text-[13px] text-fg-subtle">{formatDistanceToNowStrict(new Date(n.createdAt), { addSuffix: true })}</span></span>
										</button>
										<button type="button" aria-label={`Delete: ${n.title}`} onClick={() => change.mutate({ how: 'delete', url: n.id })} className="mt-3 grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-subtle hover:bg-surface-3 hover:text-red-600"><Trash2 className="h-[18px] w-[18px]" /></button>
									</li>
								);
							})}
						</ul></section>
				))}
			</div>
		</div>
	);
}
