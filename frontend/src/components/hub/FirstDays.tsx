'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowDown, ArrowUp, Check, ChevronRight, Plus, Rocket, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, EmptyState, Panel, Progress, Skeleton, Tabs } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Audience, AudiencePicker, data, Face, field, Field, fullName, Pills } from './kit';

type Item = { id: string; title: string; text: string | null; link: string | null; who: 'PERSON' | 'HR'; dueOn: string; done: boolean };
type Step = { title: string; text?: string | null; link?: string | null; who: 'PERSON' | 'HR'; day: number };
const day = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`);

function Ticks({ items, hr, tick, busy }: { items: Item[]; hr?: boolean; tick: (i: Item) => void; busy?: boolean }) {
	return <ul className="space-y-1">{items.map(i => { const may = hr || i.who === 'PERSON'; return <li key={i.id} className="flex items-start gap-1">
		<button type="button" role="checkbox" aria-checked={i.done} aria-label={i.title} disabled={!may || busy} onClick={() => tick(i)} className="grid h-11 w-11 shrink-0 place-items-center disabled:opacity-50"><span className={cn('grid h-6 w-6 place-items-center rounded-full', i.done ? 'bg-[#5d9110] text-white dark:bg-[#7fb526] dark:text-[#162400]' : 'ring-2 ring-inset ring-line-strong')}>{i.done && <Check className="h-4 w-4" aria-hidden />}</span></button>
		<div className="min-w-0 flex-1 py-2.5"><p className={cn('text-[16px]', i.done ? 'text-fg-muted line-through' : 'font-medium text-fg')}>{i.title}</p>{!i.done && <p className="text-[14px] text-fg-muted">{[i.text?.replace(/\.$/, ''), i.who === 'HR' && (hr ? 'Your part' : 'HR does this'), `By ${format(day(i.dueOn), 'd MMMM')}`].filter(Boolean).join('. ')}</p>}</div>
		{i.link && !i.done && (i.who === 'HR') === !!hr && (i.link.startsWith('/') ? <Link href={i.link} className="grid h-11 w-11 place-items-center rounded-full text-fg-muted hover:bg-surface-3" aria-label={`Open: ${i.title}`}><ChevronRight className="h-5 w-5" /></Link> : <a href={i.link} target="_blank" rel="noopener noreferrer" className="grid h-11 w-11 place-items-center rounded-full text-fg-muted hover:bg-surface-3" aria-label={`Open: ${i.title}`}><ChevronRight className="h-5 w-5" /></a>)}
	</li>; })}</ul>;
}

/** On the home page of a new joiner, until everything is ticked. */
export function MyFirstDays() {
	const { user } = useAuth(), qc = useQueryClient();
	const { data: items } = useQuery<Item[]>({ queryKey: ['my-first-days'], queryFn: () => api.get('/hub/first-days/me').then(data), enabled: !!user?.employeeId, staleTime: 60_000 });
	const tick = useMutation({ mutationFn: (i: Item) => api.patch(`/hub/first-days/items/${i.id}`, { done: !i.done }), onMutate: i => { qc.setQueryData<Item[]>(['my-first-days'], l => l?.map(x => (x.id === i.id ? { ...x, done: !x.done } : x))); }, onError: () => qc.invalidateQueries({ queryKey: ['my-first-days'] }) });
	const [all, setAll] = useState(false);
	if (!items?.length || items.every(i => i.done)) return null;
	const done = items.filter(i => i.done).length, left = items.filter(i => !i.done);
	return (
		<Panel title="Your first days" action={<span className="text-[14px] text-fg-muted">{done} of {items.length} done</span>}>
			<Progress pct={(done / items.length) * 100} className="mb-2" />
			<div className="-ml-2.5"><Ticks items={all ? items : left.slice(0, 4)} tick={i => tick.mutate(i)} /></div>
			{(left.length > 4 || done > 0) && <button type="button" onClick={() => setAll(!all)} className="min-h-11 text-[14px] font-medium text-brand-600">{all ? 'Show less' : 'Show everything'}</button>}
		</Panel>
	);
}

export default function FirstDays() {
	const qc = useQueryClient(), [tab, setTab] = useState<'people' | 'list'>('people'), [open, setOpen] = useState<string | null>(null), [adding, setAdding] = useState(false), [stop, setStop] = useState(false);
	const q = useQuery<{ person: any; items: Item[] }[]>({ queryKey: ['first-days'], queryFn: () => api.get('/hub/first-days').then(data) });
	const s = useQuery<{ steps: Step[]; suggestion: Step[] }>({ queryKey: ['first-days-steps'], queryFn: () => api.get('/hub/first-days/steps').then(data) });
	const again = () => qc.invalidateQueries({ queryKey: ['first-days'] });
	const tick = useMutation({ mutationFn: (i: Item) => api.patch(`/hub/first-days/items/${i.id}`, { done: !i.done }), onSuccess: again });
	const remove = useMutation({ mutationFn: (id: string) => api.delete(`/hub/first-days/${id}`), onSuccess: () => { again(); setStop(false); setOpen(null); } });
	const p = q.data?.find(x => x.person.id === open), none = s.data && s.data.steps.length === 0;
	return (
		<div>
			<Topbar title="First days" subtitle="A list that helps new people start well. Everybody who joins gets a copy by itself." actions={!none && tab === 'people' && <Btn size="lg" onClick={() => setAdding(true)}><Plus className="h-[18px] w-[18px]" />Start for somebody</Btn>} />
			<div className="max-w-3xl space-y-4 px-4 pb-8 pt-3 sm:px-6">
				<Tabs value={tab} onChange={v => setTab(v)} items={[{ value: 'people', label: 'People', count: q.data?.length }, { value: 'list', label: 'The list', count: s.data?.steps.length }]} />
				{tab === 'list' ? (s.data ? <StepsEditor key={s.data.steps.length ? 'own' : 'new'} start={s.data.steps} suggestion={s.data.suggestion} /> : <Skeleton className="h-80 rounded-2xl" />) : !q.data || !s.data ? <Skeleton className="h-60 rounded-2xl" /> : q.data.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<Rocket className="h-6 w-6" />} title={none ? 'First make the list' : 'Nobody is in their first days'} description={none ? 'We have a suggestion for you. Change it as you like.' : 'New people appear here on their first day.'} action={none ? <Btn onClick={() => setTab('list')}>Make the list</Btn> : undefined} /></div>
					: <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{q.data.map(x => { const done = x.items.filter(i => i.done).length, late = x.items.filter(i => !i.done && day(i.dueOn) < day(new Date().toLocaleDateString('en-CA'))).length; return <li key={x.person.id}><button type="button" onClick={() => setOpen(x.person.id)} className="flex min-h-[76px] w-full items-center gap-4 px-4 py-3 text-left hover:bg-surface-2 sm:px-5"><Face p={x.person} className="h-12 w-12" /><span className="min-w-0 flex-1"><span className="block text-[17px] font-medium text-fg">{fullName(x.person)}</span><span className="block text-[14px] text-fg-muted">{done === x.items.length ? 'Everything done' : `${done} of ${x.items.length} done${late ? `, ${late} late` : ''}`}</span><Progress pct={(done / x.items.length) * 100} className="mt-2" /></span><ChevronRight className="h-5 w-5 shrink-0 text-fg-subtle" aria-hidden /></button></li>; })}</ul>}
			</div>
			{p && <Sheet title={fullName(p.person)} text={`Joined on ${format(day(p.person.joiningDate), 'd MMMM yyyy')}`} onClose={() => { setOpen(null); setStop(false); }} footer={stop ? <><Btn size="lg" variant="secondary" onClick={() => setStop(false)}>Keep it</Btn><Btn size="lg" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(p.person.id)}>Remove the list</Btn></> : undefined}><Ticks items={p.items} hr busy={tick.isPending} tick={i => tick.mutate(i)} />{!stop && <Btn variant="ghost" className="mt-3" onClick={() => setStop(true)}>Remove the list</Btn>}</Sheet>}
			{adding && <Start onClose={() => { setAdding(false); again(); }} />}
		</div>
	);
}

function Start({ onClose }: { onClose: () => void }) {
	const [who, setWho] = useState<Audience>({ kind: 'PERSON', targets: [] });
	const go = useMutation({ mutationFn: async () => { for (const employeeId of who.targets) await api.post('/hub/first-days/start', { employeeId }); }, onSuccess: () => { toast.success('Started'); onClose(); } });
	return <Sheet title="Start for somebody" text="They get the list on their home page." onClose={onClose} footer={<Btn size="lg" disabled={who.kind !== 'PERSON' || !who.targets.length || go.isPending} onClick={() => go.mutate()}>Start</Btn>}><AudiencePicker only value={who} set={setWho} label="Who is it for?" /></Sheet>;
}

function StepsEditor({ start, suggestion }: { start: Step[]; suggestion: Step[] }) {
	const qc = useQueryClient(), [list, setList] = useState<Step[]>(start.length ? start : suggestion), [edit, setEdit] = useState<number | null>(null), [changed, setChanged] = useState(!start.length);
	const set = (l: Step[]) => { setList(l); setChanged(true); }, move = (i: number, d: number) => { const l = [...list], [x] = l.splice(i, 1); l.splice(i + d, 0, x); set(l); };
	const save = useMutation({ mutationFn: () => api.put('/hub/first-days/steps', { steps: list }).then(data), onSuccess: d => { qc.setQueryData(['first-days-steps'], d); setChanged(false); toast.success('Saved. New people get this list'); } });
	const icon = 'grid h-11 w-10 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-surface-3 disabled:opacity-30';
	return (
		<div className="space-y-4">
			{!start.length && <p className="rounded-2xl bg-focus px-5 py-4 text-[15px] text-fg">This is our suggestion. Change what you like, then save it.</p>}
			<ol className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{list.map((s, i) => <li key={i} className="flex items-center gap-1 py-1 pl-1 pr-2"><button type="button" onClick={() => setEdit(i)} className="min-w-0 flex-1 rounded-xl px-4 py-2.5 text-left hover:bg-surface-2"><span className="block text-[16px] font-medium text-fg">{s.title}</span><span className="block text-[14px] text-fg-muted">{s.who === 'HR' ? 'HR' : 'The new person'}, {s.day === 0 ? 'on the first day' : s.day === 1 ? 'on the next day' : `after ${s.day} days`}</span></button><button type="button" aria-label={`Move up: ${s.title}`} disabled={i === 0} onClick={() => move(i, -1)} className={icon}><ArrowUp className="h-[18px] w-[18px]" /></button><button type="button" aria-label={`Move down: ${s.title}`} disabled={i === list.length - 1} onClick={() => move(i, 1)} className={icon}><ArrowDown className="h-[18px] w-[18px]" /></button></li>)}</ol>
			<div className="flex flex-wrap gap-2"><Btn variant="secondary" size="lg" onClick={() => setEdit(-1)}><Plus className="h-[18px] w-[18px]" />Add a step</Btn><Btn size="lg" disabled={!changed || save.isPending} onClick={() => save.mutate()}>{changed ? 'Save the list' : 'Saved'}</Btn></div>
			{edit !== null && <StepSheet start={edit >= 0 ? list[edit] : undefined} onClose={() => setEdit(null)} onDelete={() => { set(list.filter((_, j) => j !== edit)); setEdit(null); }} onSave={s => { set(edit >= 0 ? list.map((x, j) => (j === edit ? s : x)) : [...list, s]); setEdit(null); }} />}
		</div>
	);
}
function StepSheet({ start, onSave, onDelete, onClose }: { start?: Step; onSave: (s: Step) => void; onDelete: () => void; onClose: () => void }) {
	const [f, setF] = useState({ title: start?.title ?? '', text: start?.text ?? '', link: start?.link ?? '', who: start?.who ?? 'PERSON', day: String(start?.day ?? 0) });
	return (
		<Sheet title={start ? 'Change the step' : 'Add a step'} onClose={onClose} footer={<>{start && <Btn size="lg" variant="outline-danger" onClick={onDelete}><Trash2 className="h-[18px] w-[18px]" />Remove</Btn>}<Btn size="lg" disabled={!f.title.trim()} onClick={() => onSave({ ...f, who: f.who as Step['who'], day: Math.min(180, +f.day || 0) })}>Done</Btn></>}>
			<div className="space-y-5"><Field label="Step"><input value={f.title} maxLength={150} onChange={e => setF({ ...f, title: e.target.value })} className={cn(field, 'h-12')} /></Field><div><p className="mb-2 text-[15px] font-medium text-fg">Who does it?</p><Pills label="Who does it?" value={f.who} set={v => setF({ ...f, who: v as Step['who'] })} items={[['PERSON', 'The new person'], ['HR', 'HR']]} /></div><Field label="How many days after the first day?"><input inputMode="numeric" value={f.day} onChange={e => setF({ ...f, day: e.target.value.replace(/\D/g, '').slice(0, 3) })} className={cn(field, 'h-12')} /></Field><Field label="Details"><textarea rows={2} maxLength={1000} value={f.text} onChange={e => setF({ ...f, text: e.target.value })} className={cn(field, 'py-3')} /></Field><Field label="Link" hint="A web address, or a page here such as /profile."><input value={f.link} maxLength={500} onChange={e => setF({ ...f, link: e.target.value })} className={cn(field, 'h-12')} /></Field></div>
		</Sheet>
	);
}
