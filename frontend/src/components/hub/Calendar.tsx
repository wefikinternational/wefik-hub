'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, format, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns';
import { ArrowUpRight, Cake, CalendarDays, ChevronLeft, ChevronRight, MapPin, PartyPopper, Plane, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Btn, buttonClasses, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import { leaveName } from '@/components/home/NeedsYou';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { ALL, Audience, AudiencePicker, data, Face, field, Field, fullName, host, Rich, useIsHr } from './kit';

export type Ev = { id: string; title: string; text: string | null; startsAt: string; endsAt: string | null; place: string | null; link: string | null; forMe: boolean; coming: number; mine: boolean | null; audience?: Audience; audienceText?: string };
export type Holiday = { id: string; name: string; date: string; optional: boolean; chosen: boolean };
type Cal = { holidays: Holiday[]; events: Ev[]; leave: { id: string; leaveType: string; fromDate: string; toDate: string; status: string }[]; birthdays: { id: string; name: string; photo: string | null; date: string }[]; optional: { year: number; allowed: number; chosen: number; left: number } };
type Item = { key: string; area: string; icon: any; title: string; text?: string; ev?: Ev; href?: string };

export const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');
export const asDay = (k: string) => new Date(`${k}T00:00:00`);
export const useCalendar = (from: string, to: string) => useQuery<Cal>({ queryKey: ['hub-calendar', from, to], queryFn: () => api.get('/hub/calendar', { params: { from, to } }).then(data) });
const time = (e: Ev) => `${format(new Date(e.startsAt), 'h:mm a')}${e.endsAt ? ` to ${format(new Date(e.endsAt), dayKey(new Date(e.endsAt)) === dayKey(new Date(e.startsAt)) ? 'h:mm a' : 'd MMM, h:mm a')}` : ''}`;

/** Everything of one range, sorted into days. */
function byDay(c: Cal, from: string, to: string) {
	const m = new Map<string, Item[]>();
	const put = (k: string, i: Item) => { if (k >= from && k <= to) m.set(k, [...(m.get(k) ?? []), i]); };
	const span = (a: Date, b: Date) => eachDayOfInterval({ start: a, end: b < a ? a : b }).slice(0, 62).map(dayKey);
	for (const h of c.holidays) put(h.date, { key: h.id, area: 'area-time', icon: PartyPopper, title: h.name, text: h.optional ? (h.chosen ? 'Optional holiday, you are off' : 'Optional holiday') : 'Holiday', href: '/leaves/holidays' });
	for (const e of c.events) for (const k of span(asDay(dayKey(new Date(e.startsAt))), asDay(dayKey(e.endsAt ? new Date(+new Date(e.endsAt) - 1) : new Date(e.startsAt))))) put(k, { key: e.id, area: 'area-pay', icon: CalendarDays, title: e.title, text: [time(e), e.place].filter(Boolean).join(', '), ev: e });
	for (const l of c.leave) for (const k of span(asDay(l.fromDate), asDay(l.toDate))) put(k, { key: l.id, area: 'area-leave', icon: Plane, title: `Your ${leaveName(l.leaveType)}`, text: l.status === 'PENDING' ? 'Waiting for an answer' : undefined, href: '/leaves' });
	for (const b of c.birthdays) put(b.date, { key: `b${b.id}`, area: 'area-reports', icon: Cake, title: `${b.name}’s birthday` });
	return m;
}

export default function Calendar({ month, setMonth, open, setOpen, onEdit }: { month: Date; setMonth: (d: Date) => void; open: string | null; setOpen: (id: string | null) => void; onEdit: (e: Ev) => void }) {
	const [pick, setPick] = useState<string | null>(null);
	const first = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), days = Array.from({ length: 42 }, (_, i) => addDays(first, i)), weeks = isSameMonth(days[35], month) ? 6 : 5;
	const from = dayKey(days[0]), to = dayKey(days[41]);
	const { data: c } = useCalendar(from, to);
	const items = useMemo(() => (c ? byDay(c, from, to) : new Map<string, Item[]>()), [c, from, to]);
	const today = dayKey(new Date()), here = isSameMonth(new Date(), month);
	const shown = pick ? [pick] : [...items.keys()].sort().filter(k => isSameMonth(asDay(k), month) && (!here || k >= today));
	const go = (n: number) => { setPick(null); setMonth(addMonths(month, n)); };
	const ev = c?.events.find(e => e.id === open);
	return (
		<div className="grid items-start gap-5 px-4 pb-8 pt-3 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
			<section className="rounded-2xl bg-surface p-3 sm:p-5">
				<div className="flex items-center gap-1 px-1 pb-2"><h2 className="flex-1 text-[20px] font-semibold tracking-[-0.015em] text-fg">{format(month, 'MMMM yyyy')}</h2>
					{!here && <Btn size="sm" variant="ghost" onClick={() => { setPick(null); setMonth(startOfMonth(new Date())); }}>Today</Btn>}
					<button type="button" aria-label="Month before" onClick={() => go(-1)} className="grid h-11 w-11 place-items-center rounded-full text-fg-2 hover:bg-surface-3"><ChevronLeft className="h-5 w-5" /></button><button type="button" aria-label="Next month" onClick={() => go(1)} className="grid h-11 w-11 place-items-center rounded-full text-fg-2 hover:bg-surface-3"><ChevronRight className="h-5 w-5" /></button></div>
				<div className="grid grid-cols-7 text-center text-[13px] text-fg-muted" aria-hidden>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="py-1.5">{d}</span>)}</div>
				<div className="grid grid-cols-7 gap-0.5">{days.slice(0, weeks * 7).map(d => {
					const k = dayKey(d), its = items.get(k) ?? [], out = !isSameMonth(d, month);
					return <button key={k} type="button" aria-pressed={pick === k} aria-label={`${format(d, 'EEEE, d MMMM')}${its.length ? `: ${its.map(i => i.title).join(', ')}` : ''}`} onClick={() => setPick(pick === k ? null : k)}
						className={cn('flex min-h-[54px] min-w-0 flex-col items-center gap-1 rounded-2xl py-1.5 transition-colors sm:min-h-[84px] sm:items-stretch sm:p-1.5', pick === k ? 'bg-surface-4' : 'hover:bg-surface-2')}>
						<span className={cn('grid h-7 min-w-7 place-items-center self-center rounded-full px-1 text-[15px]', isToday(d) ? 'bg-pick font-semibold text-on-pick' : out ? 'text-fg-muted' : 'text-fg')}>{d.getDate()}</span>
						<span className="flex gap-1 sm:hidden">{its.slice(0, 3).map(i => <span key={i.key} className={cn('h-1.5 w-1.5 rounded-full', DOT[i.area])} />)}</span>
						<span className="hidden space-y-0.5 sm:block">{its.slice(0, 2).map(i => <span key={i.key} className={cn('area block truncate rounded-md px-1.5 text-left text-[12px] leading-5', i.area)}>{i.title}</span>)}{its.length > 2 && <span className="block text-center text-[12px] text-fg-muted">{its.length - 2} more</span>}</span>
					</button>;
				})}</div>
				<p className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-3 text-[13px] text-fg-muted sm:hidden">{[['area-time', 'Holiday'], ['area-pay', 'Event'], ['area-leave', 'Your leave'], ['area-reports', 'Birthday']].map(([a, t]) => <span key={a} className="inline-flex items-center gap-1.5"><span className={cn('h-1.5 w-1.5 rounded-full', DOT[a])} />{t}</span>)}</p>
			</section>
			<section>
				<div className="mb-2 flex items-baseline justify-between px-1"><h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">{pick ? format(asDay(pick), 'EEEE, d MMMM') : here ? 'Coming up' : 'This month'}</h2>{pick && <button type="button" onClick={() => setPick(null)} className="min-h-11 text-[14px] font-medium text-brand-600">Whole month</button>}</div>
				{!c ? <Skeleton className="h-48 rounded-2xl" /> : <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
					{shown.flatMap(k => (items.get(k) ?? []).map(i => { const Icon = i.icon, inner = <><span className={cn('area grid h-11 w-11 shrink-0 place-items-center rounded-2xl', i.area)}><Icon className="h-5 w-5" aria-hidden /></span><span className="min-w-0 flex-1"><span className="block text-[16px] font-medium text-fg">{i.title}</span><span className="block text-[14px] text-fg-muted">{[!pick && (k === today ? 'Today' : format(asDay(k), 'EEE, d MMM')), i.text].filter(Boolean).join(', ')}</span></span>{i.ev?.mine === true && <span className="text-[13px] font-medium text-brand-600">Coming</span>}</>, box = 'flex min-h-[68px] w-full items-center gap-3.5 px-4 py-3 text-left sm:px-5';
						return <li key={k + i.key}>{i.ev ? <button type="button" onClick={() => setOpen(i.ev!.id)} className={cn(box, 'transition-colors hover:bg-surface-2')}>{inner}</button> : i.href ? <Link href={i.href} className={cn(box, 'transition-colors hover:bg-surface-2')}>{inner}</Link> : <div className={box}>{inner}</div>}</li>; }))}
					{shown.every(k => !items.get(k)?.length) && <li className="px-6 py-10 text-center text-[15px] text-fg-muted">{pick ? 'Nothing on this day.' : 'Nothing more this month.'}</li>}
				</ul>}
			</section>
			{ev && <EventSheet e={ev} onClose={() => setOpen(null)} onEdit={() => onEdit(ev)} />}
		</div>
	);
}
const DOT: Record<string, string> = { 'area-time': 'bg-amber-500', 'area-pay': 'bg-violet-500', 'area-leave': 'bg-sky-500', 'area-reports': 'bg-rose-500' };

function EventSheet({ e, onClose, onEdit }: { e: Ev; onClose: () => void; onEdit: () => void }) {
	const hr = useIsHr(), qc = useQueryClient(), over = new Date(e.endsAt ?? e.startsAt) < new Date();
	const [view, setView] = useState<'event' | 'people' | 'delete'>('event');
	const again = () => qc.invalidateQueries({ queryKey: ['hub-calendar'] });
	const reply = useMutation({ mutationFn: (coming: boolean) => api.post(`/hub/events/${e.id}/reply`, { coming }), onSuccess: again });
	const remove = useMutation({ mutationFn: () => api.delete(`/hub/events/${e.id}`), onSuccess: () => { toast.success('Event cancelled'); again(); onClose(); } });
	const who = useQuery({ queryKey: ['event-replies', e.id, e.coming], queryFn: () => api.get(`/hub/events/${e.id}/replies`).then(data), enabled: view === 'people' });
	const mine = reply.isPending ? reply.variables : e.mine;
	if (view === 'delete') return <Sheet title="Cancel this event?" text="Everybody it is for gets an alert." onClose={onClose} footer={<><Btn size="lg" variant="secondary" onClick={() => setView('event')}>Keep it</Btn><Btn size="lg" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Cancel the event</Btn></>} />;
	if (view === 'people') return <Sheet title="Who is coming" text={e.title} onClose={onClose} footer={<Btn size="lg" variant="secondary" onClick={() => setView('event')}>Back</Btn>}>{!who.data ? <Skeleton className="h-40 rounded-2xl" /> : <div className="space-y-5">{([['Coming', 'yes'], ['Not coming', 'no'], ['No answer yet', 'open']] as const).map(([t, k]) => who.data[k].length > 0 && <section key={k}><h3 className="mb-1 text-[15px] font-medium text-fg-muted">{t} ({who.data[k].length})</h3><ul>{who.data[k].map((p: any) => <li key={p.id} className="flex min-h-14 items-center gap-3 text-[16px] text-fg"><Face p={p} />{fullName(p)}</li>)}</ul></section>)}</div>}</Sheet>;
	return (
		<Sheet title={e.title} text={`${format(new Date(e.startsAt), 'EEEE, d MMMM')}, ${time(e)}`} onClose={onClose}
			footer={e.forMe && !over ? <><Btn size="lg" variant={mine === false ? 'primary' : 'secondary'} aria-pressed={mine === false} disabled={reply.isPending} onClick={() => reply.mutate(false)}>Not coming</Btn><Btn size="lg" variant={mine === false ? 'secondary' : 'primary'} aria-pressed={mine === true} disabled={reply.isPending} onClick={() => reply.mutate(true)}>{mine === true ? 'You are coming' : 'I’m coming'}</Btn></> : undefined}>
			<div className="space-y-4 text-[16px] text-fg">
				{e.place && <p className="flex items-center gap-3"><MapPin className="h-5 w-5 text-fg-muted" aria-hidden />{e.place}</p>}
				<p className="flex items-center gap-3"><Users className="h-5 w-5 text-fg-muted" aria-hidden />{e.coming === 0 ? 'Nobody has said yes yet' : `${e.coming} ${e.coming === 1 ? 'person is' : 'people are'} coming`}</p>
				{e.link && <a href={e.link} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'lg')}>Open {host(e.link)}<ArrowUpRight className="h-[18px] w-[18px]" aria-hidden /></a>}
				{e.text && <Rich text={e.text} className="leading-relaxed" />}
				{hr && <div className="border-t border-line pt-4"><p className="mb-3 text-[14px] text-fg-muted">For: {e.audienceText}</p><div className="flex flex-wrap gap-2"><Btn variant="secondary" onClick={() => setView('people')}>Who is coming</Btn><Btn variant="secondary" onClick={onEdit}>Change</Btn><Btn variant="outline-danger" onClick={() => setView('delete')}>Cancel it</Btn></div></div>}
			</div>
		</Sheet>
	);
}

export function EventForm({ start, preset, hint, onSaved, onClose }: { start?: Ev; preset?: { title: string; text: string; audience: Audience }; hint?: string; onSaved?: () => void; onClose: () => void }) {
	const qc = useQueryClient(), s = start && new Date(start.startsAt), en = start?.endsAt ? new Date(start.endsAt) : null;
	const [f, setF] = useState({ title: start?.title ?? preset?.title ?? '', text: start?.text ?? preset?.text ?? '', place: start?.place ?? '', link: start?.link ?? '', day: s ? dayKey(s) : '', from: s ? format(s, 'HH:mm') : '', lastDay: en ? dayKey(en) : '', to: en ? format(en, 'HH:mm') : '' });
	const [audience, setAudience] = useState<Audience>(start?.audience ?? preset?.audience ?? ALL);
	const set = (x: Partial<typeof f>) => setF(o => ({ ...o, ...x }));
	const at = (d: string, t: string) => (d && t ? new Date(`${d}T${t}`).toISOString() : undefined);
	const save = useMutation({
		mutationFn: (): Promise<any> => { const b = { title: f.title, text: f.text, place: f.place, link: f.link, audience, startsAt: at(f.day, f.from), endsAt: at(f.lastDay || f.day, f.to) }; return start ? api.patch(`/hub/events/${start.id}`, b) : api.post('/hub/events', b); },
		onSuccess: () => { toast.success(start ? 'Saved' : 'Planned. Everybody it is for gets an alert'); qc.invalidateQueries({ queryKey: ['hub-calendar'] }); onSaved?.(); onClose(); },
	});
	const ready = f.title.trim() && f.day && f.from && (audience.kind === 'ALL' || audience.targets.length > 0);
	return (
		<Sheet wide title={start ? 'Change the event' : preset ? 'Plan an interview' : 'Plan an event'} text={hint} onClose={onClose} footer={<Btn size="lg" disabled={!ready || save.isPending} onClick={() => save.mutate()}>{start ? 'Save' : 'Plan it'}</Btn>}>
			<div className="space-y-5">
				<Field label="Name"><input value={f.title} maxLength={150} onChange={e => set({ title: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Day"><input type="date" value={f.day} min={start ? undefined : dayKey(new Date())} onChange={e => set({ day: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<div className="grid grid-cols-2 gap-3"><Field label="From"><input type="time" value={f.from} onChange={e => set({ from: e.target.value })} className={cn(field, 'h-12')} /></Field><Field label="To"><input type="time" value={f.to} onChange={e => set({ to: e.target.value })} className={cn(field, 'h-12')} /></Field></div>
				<Field label="Last day" hint="Only for events over several days."><input type="date" value={f.lastDay} min={f.day || undefined} onChange={e => set({ lastDay: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Place"><input value={f.place} maxLength={200} onChange={e => set({ place: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Link to join"><input type="url" inputMode="url" placeholder="https://" value={f.link} onChange={e => set({ link: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Details"><textarea rows={4} maxLength={5000} value={f.text} onChange={e => set({ text: e.target.value })} className={cn(field, 'py-3')} /></Field>
				<AudiencePicker value={audience} set={setAudience} />
			</div>
		</Sheet>
	);
}
