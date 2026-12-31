'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlarmClock, Briefcase, CalendarDays, ChevronRight, Coffee, LogIn, LogOut, MessagesSquare, PartyPopper, PencilLine, Play, Receipt, Rocket, UserCheck } from 'lucide-react';
import { type Person, useBoard } from '@/components/attendance/TeamToday';
import { Panel, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';

type P = { id: string; firstName: string; lastName: string | null; profilePhoto: string | null };
type Line = { id: string; at: string; kind: string; person: P; text: string; link: string };
type HrBoard = { feed: Line[]; expenses: { id: string; amount: number; text: string | null; date: string; category: string | null; person: P }[]; rewards: { id: string; amount: number; friend: string | null; person: P }[]; steps: { id: string; title: string; person: P }[] };
export const useHrBoard = (enabled = true) => useQuery<HrBoard>({ queryKey: ['hr-board'], enabled, refetchInterval: 45_000, refetchOnWindowFocus: 'always', queryFn: () => api.get('/hub/board').then(r => r.data.data) });

const name = (p: { firstName: string; lastName?: string | null }) => `${p.firstName} ${p.lastName ?? ''}`.trim();
const time = (v: string) => format(new Date(v), 'h:mm a');
const LOOK: Record<string, [any, string]> = { IN: [Play, 'learning'], OUT: [LogOut, 'office'], BREAK: [Coffee, 'time'], SIGNIN: [LogIn, 'office'], LEAVE: [CalendarDays, 'leave'], HOLIDAY: [PartyPopper, 'leave'], ASK: [UserCheck, 'learning'], FIX: [PencilLine, 'time'], EXPENSE: [Receipt, 'pay'], QUESTION: [MessagesSquare, 'leave'], REFERRAL: [Briefcase, 'reports'], JOINED: [Rocket, 'people'] };

function Feed({ lines, onPick }: { lines: Line[]; onPick?: () => void }) {
	return <ul>{lines.map(l => { const [Icon, area] = LOOK[l.kind] ?? [AlarmClock, 'office']; return <li key={l.id}><Link href={l.link} onClick={onPick} className="-mx-3 flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-surface-2">
		<span className="relative shrink-0"><img src={l.person.profilePhoto || getAvatarUrl(name(l.person))} alt="" className="h-10 w-10 rounded-full object-cover" /><span className={cn('area absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full ring-2 ring-surface', `area-${area}`)}><Icon className="h-3 w-3" aria-hidden /></span></span>
		<span className="min-w-0 flex-1 text-[15px] text-fg-2"><b className="font-semibold text-fg">{name(l.person)}</b> {l.text}</span><span className="shrink-0 text-[13px] text-fg-muted">{time(l.at)}</span>
	</Link></li>; })}</ul>;
}

/** What happened today, the newest on top. It fills by itself. */
export function LiveToday() {
	const { data } = useHrBoard(), [all, setAll] = useState(false), feed = data?.feed ?? [];
	return (
		<Panel title="Today, as it happens" action={feed.length > 8 && <button type="button" onClick={() => setAll(true)} className="text-[14px] font-medium text-brand-600 hover:underline">See everything</button>}>
			{!data ? <Skeleton className="h-60 rounded-2xl" /> : feed.length === 0 ? <p className="py-8 text-center text-[15px] text-fg-muted">Nothing has happened yet today.</p> : <Feed lines={feed.slice(0, 8)} />}
			{all && <Sheet wide title="Today" text={format(new Date(), 'EEEE, d MMMM')} onClose={() => setAll(false)}><Feed lines={feed} onPick={() => setAll(false)} /></Sheet>}
		</Panel>
	);
}

type Tile = { key: string; label: string; area: string; people: Person[]; text: (p: Person) => string };
/** The whole team in six numbers. Every number opens its names. */
export function TodayNumbers() {
	const { data } = useBoard(), [open, setOpen] = useState<string | null>(null);
	if (!data) return <Skeleton className="h-40 rounded-2xl" />;
	const is = (...s: string[]) => data.people.filter(p => s.includes(p.state)), since = (p: Person) => (p.day?.checkIn ? `In at ${time(p.day.checkIn)}${p.day.lateMark ? ', late' : ''}` : '');
	const tiles: Tile[] = [
		{ key: 'in', label: 'Working now', area: 'learning', people: is('WORKING'), text: since },
		{ key: 'break', label: 'On a break', area: 'time', people: is('BREAK'), text: p => `Since ${p.day?.pausedAt ? time(p.day.pausedAt) : ''}` },
		{ key: 'not', label: data.workDay ? 'Not in yet' : 'Day off today', area: 'reports', people: is('NOT_IN', 'ASKING'), text: p => (p.state === 'ASKING' ? 'Waits for your answer' : data.workDay ? 'Has not clocked in' : 'Day off') },
		{ key: 'late', label: 'Late today', area: 'time', people: data.people.filter(p => p.day?.lateMark), text: since },
		{ key: 'leave', label: 'On leave', area: 'leave', people: is('LEAVE'), text: () => 'On leave' },
		{ key: 'done', label: 'Done for today', area: 'office', people: is('DONE'), text: p => (p.day?.checkOut ? `${time(p.day.checkIn)} to ${time(p.day.checkOut)}` : '') },
	];
	const t = tiles.find(x => x.key === open);
	return (
		<section aria-label="The team today">
			<div className="mb-3 flex items-baseline justify-between px-1"><h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">The team today</h2><Link href="/attendance?view=today" className="text-[14px] font-medium text-brand-600 hover:underline">See everyone</Link></div>
			<div className="grid grid-cols-3 gap-2 sm:gap-2.5 xl:grid-cols-6">{tiles.map(x => (
				<button key={x.key} type="button" onClick={() => setOpen(x.key)} className="flex min-h-[88px] flex-col justify-between gap-2 rounded-2xl bg-surface p-3 sm:min-h-[104px] sm:p-4 text-left transition-[transform,box-shadow] hover:shadow-md active:scale-[.98]">
					<span className="flex items-start gap-1.5 text-[13px] leading-tight text-fg-muted sm:gap-2 sm:text-[14px]"><span className={cn('area mt-[3px] h-2 w-2 shrink-0 rounded-full !bg-(--on-area)', `area-${x.area}`)} aria-hidden />{x.label}</span>
					<span className="flex items-end justify-between"><span className="text-[28px] font-semibold leading-none sm:text-[34px] tracking-[-0.03em] text-fg">{x.people.length}</span><span className="hidden -space-x-2 sm:flex">{x.people.slice(0, 3).map(p => <img key={p.id} src={p.photo || getAvatarUrl(name(p))} alt="" className="h-7 w-7 rounded-full object-cover ring-2 ring-surface" />)}</span></span>
				</button>
			))}</div>
			{t && <Sheet title={t.label} text={t.people.length === 1 ? 'One person' : `${t.people.length} people`} onClose={() => setOpen(null)}>{t.people.length === 0 ? <p className="py-6 text-center text-[15px] text-fg-muted">Nobody right now.</p> : <ul>{t.people.map(p => <li key={p.id}><Link href={`/employees/${p.id}`} className="-mx-2 flex min-h-16 items-center gap-3 rounded-2xl px-2 hover:bg-surface-2"><img src={p.photo || getAvatarUrl(name(p))} alt="" className="h-11 w-11 rounded-full object-cover" /><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-medium text-fg">{name(p)}</span><span className="block text-[14px] text-fg-muted">{t.text(p)}</span></span><ChevronRight className="h-5 w-5 text-fg-subtle" aria-hidden /></Link></li>)}</ul>}</Sheet>}
		</section>
	);
}
