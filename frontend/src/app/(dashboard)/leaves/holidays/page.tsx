'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Minus, PartyPopper, Plus } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, EmptyState, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import { asDay, dayKey, Holiday, useCalendar } from '@/components/hub/Calendar';
import { field, Field, Switch, useIsHr } from '@/components/hub/kit';
import { useAuth } from '@/lib/auth';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

/** The same day every year; the others move, so HR gives their date. */
const FIXED: [string, string][] = [['New Year’s Day', '01-01'], ['Netaji’s birthday', '01-23'], ['Republic Day', '01-26'], ['May Day', '05-01'], ['Independence Day', '08-15'], ['Gandhi Jayanti', '10-02'], ['Christmas Day', '12-25']];
const MOVING = ['Holi', 'Good Friday', 'Eid al-Fitr', 'Bengali New Year', 'Durga Puja', 'Diwali'];

/** Everybody sees the days off of the year; people choose their optional ones; HR keeps the list. */
export default function HolidaysPage() {
	const { canManageLeaves } = useEffectiveRole(), hr = useIsHr(), qc = useQueryClient(), { user } = useAuth();
	const may = hr || !!canManageLeaves;
	const [year, setYear] = useState(new Date().getFullYear()), [edit, setEdit] = useState<Partial<Holiday> | null>(null);
	const { data: c } = useCalendar(`${year}-01-01`, `${year}-12-31`);
	const again = () => { for (const k of ['hub-calendar', 'holidays', 'leave-calendar', 'dashboard-hr-manager', 'my-leaves']) qc.invalidateQueries({ queryKey: [k] }); };
	const choose = useMutation({ mutationFn: (h: Holiday) => (h.chosen ? api.delete(`/hub/holidays/${h.id}/choose`) : api.post(`/hub/holidays/${h.id}/choose`)), onSuccess: (_, h) => { toast.success(h.chosen ? 'Given back' : `You are off on ${format(asDay(h.date), 'd MMMM')}`); again(); } });
	const allowed = useMutation({ mutationFn: (n: number) => api.put('/hub/holidays/allowed', { allowed: n }), onSuccess: again });
	const today = dayKey(new Date()), list = c?.holidays ?? [], optional = list.some(h => h.optional), o = c?.optional;
	const months = [...new Set(list.map(h => h.date.slice(0, 7)))];
	return (
		<div>
			<Topbar title="Holidays" subtitle={!c ? undefined : `${list.filter(h => !h.optional).length} days off for everybody in ${year}.`} actions={may && <Btn size="lg" onClick={() => setEdit({})}><Plus className="h-[18px] w-[18px]" />Add a holiday</Btn>} />
			<div className="max-w-3xl space-y-5 px-4 pb-8 pt-3 sm:px-6">
				<div className="flex items-center gap-1"><button type="button" aria-label="Year before" onClick={() => setYear(year - 1)} className="grid h-11 w-11 place-items-center rounded-full bg-surface text-fg-2"><ChevronLeft className="h-5 w-5" /></button><h2 className="min-w-20 text-center text-[20px] font-semibold text-fg" aria-live="polite">{year}</h2><button type="button" aria-label="Next year" onClick={() => setYear(year + 1)} className="grid h-11 w-11 place-items-center rounded-full bg-surface text-fg-2"><ChevronRight className="h-5 w-5" /></button></div>
				{o && (optional || hr) && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-surface px-5 py-4 sm:px-6">
					<div className="min-w-0 flex-1 basis-52"><h3 className="text-[17px] font-semibold text-fg">Optional holidays</h3><p className="text-[15px] text-fg-muted">{o.allowed === 0 ? (hr ? 'Set how many of them each person may take a year.' : 'HR has not opened them yet.') : user?.employeeId && optional ? `You may choose ${o.allowed} in ${year}. ${o.left === 0 ? 'You have chosen all of them.' : `${o.left} left.`}` : `Each person may choose ${o.allowed} a year.`}</p></div>
					{hr && <div className="flex items-center gap-1" role="group" aria-label="Optional holidays per person"><button type="button" aria-label="One less" disabled={o.allowed === 0 || allowed.isPending} onClick={() => allowed.mutate(o.allowed - 1)} className="grid h-11 w-11 place-items-center rounded-full bg-surface-3 text-fg disabled:opacity-40"><Minus className="h-[18px] w-[18px]" /></button><span className="w-10 text-center text-[20px] font-semibold tabular-nums text-fg">{o.allowed}</span><button type="button" aria-label="One more" disabled={o.allowed === 30 || allowed.isPending} onClick={() => allowed.mutate(o.allowed + 1)} className="grid h-11 w-11 place-items-center rounded-full bg-surface-3 text-fg disabled:opacity-40"><Plus className="h-[18px] w-[18px]" /></button></div>}
				</section>}
				{!c ? <Skeleton className="h-80 rounded-2xl" /> : list.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<PartyPopper className="h-6 w-6" />} title={`No holidays for ${year} yet`} description={may ? 'Add the days on which WEFIK is closed.' : 'HR has not added them yet.'} /></div> : months.map(m => (
					<section key={m}><h3 className="mb-2 px-1 text-[17px] font-semibold text-fg">{format(asDay(`${m}-01`), 'MMMM')}</h3>
						<ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{list.filter(h => h.date.startsWith(m)).map(h => {
							const past = h.date < today, inner = <><span className={cn('area grid h-13 w-13 shrink-0 place-items-center rounded-2xl text-center leading-none', h.optional ? 'area-leave' : 'area-time')}><span><b className="block text-[20px] font-semibold">{+h.date.slice(8)}</b><span className="text-[12px]">{format(asDay(h.date), 'EEE')}</span></span></span><span className="min-w-0 flex-1"><span className="block text-[17px] font-medium text-fg">{h.name}</span><span className="block text-[14px] text-fg-muted">{h.optional ? (h.chosen ? 'Optional, you are off' : 'Optional') : 'Off for everybody'}</span></span></>;
							return <li key={h.id} className={cn('flex min-h-[76px] items-center gap-3 pr-4', past && '[&_.area]:grayscale')}>
								{may ? <button type="button" onClick={() => setEdit(h)} aria-label={`Change ${h.name}`} className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-4 text-left hover:bg-surface-2 sm:pl-5">{inner}</button> : <div className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-4 sm:pl-5">{inner}</div>}
								{h.optional && !past && h.date !== today && user?.employeeId && (h.chosen || !!o?.left) && <Btn variant={h.chosen ? 'primary' : 'secondary'} disabled={choose.isPending} aria-pressed={h.chosen} onClick={() => choose.mutate(h)}>{h.chosen ? <><Check className="h-[18px] w-[18px]" />Chosen</> : 'Choose'}</Btn>}
							</li>;
						})}</ul></section>
				))}
			</div>
			{edit && <Edit start={edit} year={year} taken={list} onDone={() => { again(); setEdit(null); }} onClose={() => setEdit(null)} />}
		</div>
	);
}

function Edit({ start, year, taken, onDone, onClose }: { start: Partial<Holiday>; year: number; taken: Holiday[]; onDone: () => void; onClose: () => void }) {
	const [f, setF] = useState({ name: start.name ?? '', date: start.date ?? '', restricted: start.optional ?? false });
	const save = useMutation({
		// The day is the key of a holiday: another day is a new one, and the old one goes only when that worked.
		mutationFn: async () => { await api.post('/leaves/holidays', f); if (start.id && start.date !== f.date) await api.delete(`/leaves/holidays/${start.id}`); },
		onSuccess: () => { toast.success('Saved'); onDone(); },
	});
	const remove = useMutation({ mutationFn: () => api.delete(`/leaves/holidays/${start.id}`), onSuccess: () => { toast.success('Holiday removed'); onDone(); } });
	const busy = save.isPending || remove.isPending, other = taken.find(h => h.date === f.date && h.id !== start.id), free = (n: string) => !taken.some(h => h.name.toLowerCase() === n.toLowerCase());
	return (
		<Sheet title={start.id ? 'Change the holiday' : 'Add a holiday'} onClose={onClose} footer={<>{start.id && <Btn size="lg" variant="outline-danger" disabled={busy} onClick={() => remove.mutate()}>Remove</Btn>}<Btn size="lg" disabled={busy || !f.name.trim() || !f.date || !!other} onClick={() => save.mutate()}>Save</Btn></>}>
			<div className="space-y-5">
				{!start.id && <div className="flex flex-wrap gap-2">{[...FIXED.filter(([n]) => free(n)).map(([n, d]) => [n, `${year}-${d}`]), ...MOVING.filter(free).map(n => [n, ''])].map(([n, d]) => <button key={n} type="button" onClick={() => setF({ ...f, name: n, date: d })} className={cn('min-h-11 rounded-full px-4 text-[15px]', f.name === n ? 'bg-pick font-medium text-on-pick' : 'bg-surface-3 text-fg-2')}>{n}</button>)}</div>}
				<Field label="Name"><input value={f.name} maxLength={100} onChange={e => setF({ ...f, name: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Day" hint={other ? `${other.name} is already on this day.` : undefined}><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Switch label="Optional" text="Not off for everybody: people choose it themselves" on={f.restricted} set={restricted => setF({ ...f, restricted })} />
			</div>
		</Sheet>
	);
}
