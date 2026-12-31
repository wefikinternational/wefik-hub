'use client';
import { useMemo, useState } from 'react';
import { redirect } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Search, Users } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { toast } from 'sonner';
import type { Rule } from '@/components/clock/useClock';
import Topbar from '@/components/layout/Topbar';
import { Btn, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';

type Fields = { [K in keyof Rule]: Rule[K] | null } & { photoOffUntil: string | null };
type Row = Fields & { scope: string; target: string };
type Who = { scope: 'ORG' | 'TYPE' | 'DEPARTMENT' | 'PERSON'; target: string; name: string };
const EMPTY: Fields = { permission: null, photoIn: null, photoOut: null, pause: null, dayNote: null, photoOffUntil: null };
const USUAL: Rule = { permission: 'NONE', photoIn: true, photoOut: true, pause: true, dayNote: false };
const TYPES: [string, string][] = [['INTERN', 'Interns'], ['TRAINEE', 'Trainees'], ['PROBATION', 'People on probation'], ['CONTRACT', 'Contract staff'], ['PART_TIME', 'Part-time staff'], ['CONSULTANT', 'Consultants'], ['FULL_TIME', 'Full-time staff']];
const START = { NONE: 'Just clock in', CODE: 'Daily code', APPROVAL: 'HR approves' } as const;
const SWITCHES: [Exclude<keyof Rule, 'permission'>, string, string][] = [
	['photoIn', 'Photo when clocking in', 'A live picture with the phone’s camera'],
	['photoOut', 'Photo when clocking out', 'The same at the end of the day'],
	['dayNote', 'Note at the end of the day', 'What they did, in a few words'],
	['pause', 'Pause button', 'Breaks stop the timer and do not count as work'],
];
const today = () => format(new Date(), 'yyyy-MM-dd');
/** The last day of a pause that is still running. */
const pausedTo = (f?: Partial<Fields>) => { const d = f?.photoOffUntil?.slice(0, 10); return d && d >= today() ? d : null; };
const dayText = (d: string) => (d === today() ? 'today' : format(new Date(`${d}T00:00:00`), 'd MMMM'));
const says = (f?: Partial<Fields>) => {
	if (!f) return 'Same as everyone';
	const paused = pausedTo(f), both = !paused && f.photoIn === f.photoOut && typeof f.photoIn === 'boolean';
	const x = [f.permission && START[f.permission], paused && `photos paused until ${dayText(paused)}`, both && (f.photoIn ? 'photo in and out' : 'no photos'), !both && !paused && f.photoIn === true && 'photo in', !both && !paused && f.photoIn === false && 'no photo in', !both && !paused && f.photoOut === true && 'photo out', !both && !paused && f.photoOut === false && 'no photo out', f.dayNote === true && 'daily note', f.dayNote === false && 'no note', f.pause === false && 'no pause button', f.pause === true && 'pause button'].filter(Boolean) as string[];
	const t = x.join(', ');
	return t ? t[0].toUpperCase() + t.slice(1) : 'Same as everyone';
};

/** What clocking in asks for: for everyone, for a group, or for one person. */
export default function ClockRulesPage() {
	const { user } = useAuth();
	const qc = useQueryClient();
	const [edit, setEdit] = useState<Who | null>(null);
	const [adding, setAdding] = useState(false);
	const q = useQuery({ queryKey: ['clock-rules'], queryFn: () => api.get('/attendance/clock/rules').then(r => r.data.data as { rows: Row[]; departments: { id: string; name: string }[]; people: any[]; photos: boolean }) });
	const save = useMutation({
		mutationFn: (r: Row) => api.put('/attendance/clock/rules', r).then(x => x.data.data),
		onSuccess: d => { qc.setQueryData(['clock-rules'], d); for (const k of ['clock-board', 'clock-me']) qc.invalidateQueries({ queryKey: [k] }); toast.success('Saved. It counts from the next clock-in'); setEdit(null); },
	});
	if (user && !['ORG_ADMIN', 'HR_MANAGER'].includes(user.role)) redirect('/404');
	const rule = (w: Who | { scope: string; target: string }) => q.data?.rows.find(r => r.scope === w.scope && r.target === w.target);
	const org = rule({ scope: 'ORG', target: '' });
	const everyone = Object.fromEntries(Object.entries(USUAL).map(([k, v]) => [k, (org as any)?.[k] ?? v])) as Rule;

	const Item = ({ who, photo, strong }: { who: Who; photo?: string | null; strong?: boolean }) => (
		<li><button type="button" onClick={() => setEdit(who)} className="flex min-h-[68px] w-full items-center gap-3.5 px-5 py-3 text-left transition-colors hover:bg-surface-2 sm:px-6">
			{who.scope === 'PERSON' && <img src={photo || getAvatarUrl(who.name)} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />}
			<span className="min-w-0 flex-1"><span className="block text-[16px] font-medium text-fg">{who.name}</span><span className={cn('block text-[14px]', rule(who) || strong ? 'text-fg-2' : 'text-fg-subtle')}>{strong ? says(everyone) : says(rule(who))}</span></span>
			<ChevronRight className="h-5 w-5 shrink-0 text-fg-subtle" aria-hidden />
		</button></li>
	);
	const Group = ({ title, text, children, action }: { title: string; text?: string; children: React.ReactNode; action?: React.ReactNode }) => (
		<section><div className="mb-2 flex items-end justify-between gap-4 px-1"><div><h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>{text && <p className="text-[14px] text-fg-muted">{text}</p>}</div>{action}</div>
			<ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{children}</ul></section>
	);

	return (
		<div>
			<Topbar title="Clock-in rules" subtitle="Decide what people need before their paid time starts. The most precise rule counts: person first, then department, then kind of staff, then everyone." />
			<div className="max-w-3xl space-y-8 px-4 pb-8 pt-3 sm:px-6">
				{!q.data ? <Skeleton className="h-96 rounded-2xl" /> : <>
					{!q.data.photos && <p className="rounded-2xl bg-amber-50 px-5 py-4 text-[15px] text-amber-800">Photos are not possible yet: Cloudinary is not connected to the server. Everything else works.</p>}
					<Group title="Everyone"><Item who={{ scope: 'ORG', target: '', name: 'All people at WEFIK' }} strong /></Group>
					<Group title="Special rules for a person" text="Pause or stop photos, or ask for a daily code." action={<Btn onClick={() => setAdding(true)}><Plus className="h-[18px] w-[18px]" />Add</Btn>}>
						{q.data.people.length === 0 ? <li className="px-6 py-8 text-center text-[15px] text-fg-muted">Nobody has a rule of their own.</li> : q.data.people.map(p => <Item key={p.id} who={{ scope: 'PERSON', target: p.id, name: `${p.firstName} ${p.lastName ?? ''}`.trim() }} photo={p.profilePhoto} />)}
					</Group>
					<Group title="Kinds of staff">{TYPES.map(([t, name]) => <Item key={t} who={{ scope: 'TYPE', target: t, name }} />)}</Group>
					{q.data.departments.length > 0 && <Group title="Departments">{q.data.departments.map(d => <Item key={d.id} who={{ scope: 'DEPARTMENT', target: d.id, name: d.name }} />)}</Group>}
				</>}
			</div>
			{edit && <RuleSheet who={edit} start={rule(edit)} everyone={everyone} photos={!!q.data?.photos} busy={save.isPending} onSave={f => save.mutate({ ...f, scope: edit.scope, target: edit.target })} onClose={() => setEdit(null)} />}
			{adding && <PickPerson not={user?.role === 'ORG_ADMIN' ? undefined : user?.employeeId ?? undefined} onPick={w => { setAdding(false); setEdit(w); }} onClose={() => setAdding(false)} />}
		</div>
	);
}

function RuleSheet({ who, start, everyone, photos, busy, onSave, onClose }: { who: Who; start?: Row; everyone: Rule; photos: boolean; busy: boolean; onSave: (f: Fields) => void; onClose: () => void }) {
	const all = who.scope === 'ORG';
	const [f, setF] = useState<Fields>(() => (all ? { ...everyone, photoOffUntil: null } : { ...EMPTY, ...(start && Object.fromEntries(Object.keys(EMPTY).map(k => [k, (start as any)[k] ?? null]))) }));
	const set = (k: keyof Rule, v: any) => setF(x => ({ ...x, [k]: v }));
	const pill = (on: boolean) => cn('min-h-12 rounded-2xl px-3 text-[15px] font-medium transition-colors', on ? 'bg-pick text-on-pick' : 'bg-surface-3 text-fg-2');
	return (
		<Sheet title={who.name} text={all ? 'This counts for everybody without a rule of their own.' : 'Whatever you leave on “As others” follows the wider rule.'} onClose={onClose}
			footer={<>{!all && start && <Btn size="lg" variant="secondary" disabled={busy} onClick={() => onSave(EMPTY)}>Remove rule</Btn>}<Btn size="lg" disabled={busy} onClick={() => onSave(f)}>Save</Btn></>}>
			<div className="space-y-6">
				<div><p className="mb-2 text-[16px] font-medium text-fg">To start work</p>
					<div role="radiogroup" aria-label="To start work" className={cn('grid gap-2', all ? 'grid-cols-3' : 'grid-cols-2')}>
						{!all && <button type="button" role="radio" aria-checked={f.permission === null} onClick={() => set('permission', null)} className={pill(f.permission === null)}>As others</button>}
						{(Object.keys(START) as (keyof typeof START)[]).map(k => <button key={k} type="button" role="radio" aria-checked={f.permission === k} onClick={() => set('permission', k)} className={pill(f.permission === k)}>{START[k]}</button>)}
					</div>
					<p className="mt-2 text-[14px] text-fg-muted">{f.permission === 'CODE' ? 'They ask you, you make a code, and it works once within 15 minutes.' : f.permission === 'APPROVAL' ? 'They tap “Ask to start” and wait for your answer.' : f.permission === 'NONE' ? 'No permission needed.' : 'Follows the wider rule.'}</p></div>
				{who.scope === 'PERSON' && photos && <PersonPhotos f={f} everyone={everyone} pill={pill} set={x => setF(o => ({ ...o, ...x }))} />}
				{SWITCHES.filter(([k]) => !k.startsWith('photo') || (photos && who.scope !== 'PERSON')).map(([k, name, text]) => (
					<div key={k}>
						<div className="flex items-center justify-between gap-4"><div><p className="text-[16px] font-medium text-fg">{name}</p><p className="text-[14px] text-fg-muted">{text}</p></div>
							{all && <button type="button" role="switch" aria-checked={!!f[k]} aria-label={name} onClick={() => set(k, !f[k])} className={cn('relative h-8 w-[52px] shrink-0 rounded-full transition-colors', f[k] ? 'bg-[#5d9110] dark:bg-[#7fb526]' : 'bg-line-strong')}><span className={cn('absolute left-1 top-1 h-6 w-6 rounded-full bg-white transition-transform', f[k] && 'translate-x-5')} /></button>}</div>
						{!all && <div role="radiogroup" aria-label={name} className="mt-2 grid grid-cols-3 gap-2">{([[null, 'As others'], [true, 'On'], [false, 'Off']] as const).map(([v, t]) => <button key={t} type="button" role="radio" aria-checked={f[k] === v} onClick={() => set(k, v)} className={pill(f[k] === v)}>{t}</button>)}</div>}
					</div>
				))}
			</div>
		</Sheet>
	);
}

/** Photos for one person: as usual, away for some days (they come back by themselves), or stopped. */
function PersonPhotos({ f, everyone, pill, set }: { f: Fields; everyone: Rule; pill: (on: boolean) => string; set: (x: Partial<Fields>) => void }) {
	const paused = pausedTo(f);
	const now = paused ? 'PAUSE' : f.photoIn === false && f.photoOut === false ? 'STOP' : f.photoIn === true && f.photoOut === true ? 'ON' : f.photoIn === null && f.photoOut === null ? 'SAME' : '';
	const until = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd');
	const options: [string, string, Partial<Fields>][] = [['SAME', 'As others', { photoIn: null, photoOut: null, photoOffUntil: null }], ['ON', 'Always', { photoIn: true, photoOut: true, photoOffUntil: null }], ['PAUSE', 'Pause', { photoIn: null, photoOut: null, photoOffUntil: until(0) }], ['STOP', 'Stop', { photoIn: false, photoOut: false, photoOffUntil: null }]];
	return (
		<div>
			<p className="text-[16px] font-medium text-fg">Photos</p>
			<div role="radiogroup" aria-label="Photos" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{options.map(([k, name, x]) => <button key={k} type="button" role="radio" aria-checked={now === k} onClick={() => now !== k && set(x)} className={pill(now === k)}>{name}</button>)}</div>
			{paused && <div role="radiogroup" aria-label="How long" className="mt-2 grid grid-cols-3 gap-2">{([[0, 'Today'], [6, '7 days'], [29, '30 days']] as const).map(([n, name]) => <button key={n} type="button" role="radio" aria-checked={paused === until(n)} onClick={() => set({ photoOffUntil: until(n) })} className={pill(paused === until(n))}>{name}</button>)}</div>}
			<p className="mt-2 text-[14px] text-fg-muted">{now === 'PAUSE' ? `No photos up to and including ${dayText(paused!)}. After that they are asked for again.` : now === 'STOP' ? 'This person clocks in and out without photos until you change it.' : now === 'ON' ? 'A live photo when clocking in and out, whatever the other rules say.' : now === 'SAME' ? (everyone.photoIn || everyone.photoOut ? 'A live photo like everybody else.' : 'Follows the wider rule.') : 'A photo at one of the two only. Choose one of these to change it.'}</p>
		</div>
	);
}

function PickPerson({ not, onPick, onClose }: { not?: string; onPick: (w: Who) => void; onClose: () => void }) {
	const [find, setFind] = useState('');
	const q = useQuery<any[]>({ queryKey: ['employees-list', true, 'rules'], queryFn: () => api.get('/employees', { params: { limit: 500 } }).then(r => { const d = r.data.data?.data ?? r.data.data ?? r.data; return Array.isArray(d) ? d : []; }) });
	const people = useMemo(() => (q.data ?? []).filter(e => e.id !== not && `${e.firstName} ${e.lastName ?? ''} ${e.employeeCode ?? ''} ${e.department?.name ?? ''}`.toLowerCase().includes(find.toLowerCase())), [q.data, find, not]);
	return (
		<Sheet title="Who is it for?" onClose={onClose}>
			<label className="relative block"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a person" aria-label="Find a person" className="h-12 w-full rounded-full bg-surface-3 pl-11 pr-4 text-[16px] text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-brand-500" /></label>
			<ul className="mt-3 min-h-64">
				{q.isLoading && <Skeleton className="h-40 rounded-2xl" />}
				{people.map(e => <li key={e.id}><button type="button" onClick={() => onPick({ scope: 'PERSON', target: e.id, name: `${e.firstName} ${e.lastName ?? ''}`.trim() })} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-surface-2"><img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName ?? ''}`)} alt="" className="h-10 w-10 rounded-full object-cover" /><span className="min-w-0"><span className="block truncate text-[16px] font-medium text-fg">{e.firstName} {e.lastName}</span><span className="block truncate text-[14px] text-fg-muted">{e.department?.name ?? e.employeeCode}</span></span></button></li>)}
				{!q.isLoading && people.length === 0 && <li className="py-10 text-center text-[15px] text-fg-muted"><Users className="mx-auto mb-2 h-6 w-6 text-fg-subtle" aria-hidden />Nobody found.</li>}
			</ul>
		</Sheet>
	);
}
