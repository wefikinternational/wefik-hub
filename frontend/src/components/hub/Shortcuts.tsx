'use client';
import Link from 'next/link';
import { Briefcase, CalendarDays, Lock, Megaphone, MessagesSquare, NotebookPen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isNew, useNotices } from './Notices';
import { useIsHr } from './kit';
import { useQuestions } from './Ask';

/** Phones: one tap to what does not fit into the bar at the bottom. */
export default function Shortcuts() {
	const hr = useIsHr(), notices = useNotices().data?.filter(isNew).length ?? 0, questions = useQuestions().data?.filter(q => (hr && !q.mine ? q.waiting : q.unread)).length ?? 0;
	const items: [string, string, any, string, number?][] = [['/notices', 'Notices', Megaphone, 'area-people', notices], ['/calendar', 'Calendar', CalendarDays, 'area-pay'], ['/ask', hr ? 'Questions' : 'Ask HR', MessagesSquare, 'area-leave', questions], ['/vault', 'Vault', Lock, 'area-time'], ['/notes', 'Notes', NotebookPen, 'area-learning'], ['/jobs', 'Jobs', Briefcase, 'area-reports']];
	return (
		<nav aria-label="Shortcuts" className="grid grid-cols-3 gap-2 lg:hidden">{items.map(([href, name, Icon, area, n]) => (
			<Link key={href} href={href} className="relative flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl bg-surface text-[14px] font-medium text-fg transition-transform active:scale-[.97]"><span className={cn('area grid h-10 w-10 place-items-center rounded-full', area)}><Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden /></span>{name}{!!n && <span className="absolute right-3 top-2.5 grid h-5 min-w-5 place-items-center rounded-full bg-pick px-1 text-[12px] font-semibold text-on-pick">{n}<span className="sr-only"> new</span></span>}</Link>
		))}</nav>
	);
}
