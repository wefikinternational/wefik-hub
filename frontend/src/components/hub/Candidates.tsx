'use client';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Archive, ArrowUpRight, FileText, Mail, MessageCircle, Phone, Search, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, buttonClasses, EmptyState, Skeleton, Tabs } from '@/components/ui/primitives';
import Select from '@/components/ui/Select';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';
import { EventForm } from './Calendar';
import { data, field, Field, Pills, Switch } from './kit';
import { Broken, rupees } from './Jobs';

type C = { id: string; fullName: string; email: string; phone?: string; jobTitle: string; jobSlug?: string; status: string; appliedAt: string; message?: string; notes?: string; source?: string; archived: boolean; portfolioUrl?: string; hasResume: boolean; history: { at: string; by: string; change: string }[]; referredBy: { id: string; name: string; self: boolean } | null; reward: { amount: number; paidAt: string | null } | null };
const STAGES = [['new', 'New'], ['shortlisted', 'Shortlist'], ['interviewing', 'Interview'], ['offered', 'Offer'], ['hired', 'Hired'], ['rejected', 'Not chosen'], ['withdrawn', 'Withdrew']] as const;
const stage = (s: string) => STAGES.find(x => x[0] === s)?.[1] ?? s;
const REASONS = [['not_a_fit', 'Skills or experience do not fit'], ['position_filled', 'The job is taken'], ['stronger_candidates', 'Others fit better'], ['location', 'Place or time does not fit'], ['salary', 'Salary'], ['no_response', 'No answer from them'], ['incomplete', 'Application not complete'], ['other', 'Something else']] as const;

/** The candidates of wefik.in. Everything here is saved there, so there is only one list. */
export default function Candidates() {
	const q = useQuery<C[]>({ queryKey: ['candidates'], queryFn: () => api.get('/hub/careers/candidates').then(data), retry: false });
	const [tab, setTab] = useState<string>('new'), [find, setFind] = useState(''), [job, setJob] = useState(''), [open, setOpen] = useState<string | null>(null);
	const all = useMemo(() => (q.data ?? []).filter(c => !c.archived), [q.data]), titles = [...new Set(all.map(c => c.jobTitle))].sort();
	const shown = all.filter(c => (find ? `${c.fullName} ${c.email} ${c.phone ?? ''}`.toLowerCase().includes(find.trim().toLowerCase()) : c.status === tab) && (!job || c.jobTitle === job)), c = q.data?.find(x => x.id === open);
	return (
		<div>
			<Topbar title="Candidates" subtitle="Everybody who applied on wefik.in or was recommended." />
			<div className="max-w-4xl space-y-4 px-4 pb-8 pt-3 sm:px-6">
				{q.isError ? <Broken again={() => q.refetch()} /> : <>
					<div className="flex flex-wrap gap-3"><label className="relative block min-w-0 flex-[1_1_220px]"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find by name, email or phone" aria-label="Find a candidate" className="h-12 w-full rounded-full bg-surface pl-11 pr-4 text-[16px] text-fg outline-none focus-visible:ring-2 focus-visible:ring-brand-500" /></label>{titles.length > 1 && <div className="w-full sm:w-60"><Select value={job} onChange={setJob} options={[{ value: '', label: 'All jobs' }, ...titles.map(t => ({ value: t, label: t }))]} /></div>}</div>
					{!find && <Tabs value={tab} onChange={setTab} items={STAGES.map(([v, l]) => ({ value: v as string, label: l, count: all.filter(x => x.status === v && (!job || x.jobTitle === job)).length }))} />}
					{!q.data ? <Skeleton className="h-72 rounded-2xl" /> : shown.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<Users className="h-6 w-6" />} title={find ? 'Nobody found' : 'Nobody here'} description={find ? undefined : `No candidates are at “${stage(tab)}”.`} /></div> : <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{shown.map(x => <li key={x.id}><button type="button" onClick={() => setOpen(x.id)} className="flex min-h-[76px] w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5"><img src={getAvatarUrl(x.fullName)} alt="" className="h-12 w-12 shrink-0 rounded-full" /><span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-medium text-fg">{x.fullName}</span><span className="block truncate text-[14px] text-fg-muted">{x.jobTitle}, {format(new Date(x.appliedAt), 'd MMM')}{find && `, ${stage(x.status)}`}</span>{x.referredBy && <span className="mt-0.5 flex items-center gap-1.5 text-[14px] font-medium text-brand-600"><UserPlus className="h-4 w-4 shrink-0" aria-hidden />{x.referredBy.name}{x.reward && !x.reward.paidAt && `, ${rupees(x.reward.amount)} to pay`}</span>}</span></button></li>)}</ul>}
				</>}
			</div>
			{c && <Candidate key={c.id} c={c} onClose={() => setOpen(null)} />}
		</div>
	);
}

function Candidate({ c, onClose }: { c: C; onClose: () => void }) {
	const qc = useQueryClient(), [view, setView] = useState<'person' | 'reject' | 'interview'>('person'), [notes, setNotes] = useState(c.notes ?? ''), [no, setNo] = useState({ reason: 'not_a_fit', email: true });
	const again = () => { for (const k of ['candidates', 'candidates-fresh']) qc.invalidateQueries({ queryKey: [k] }); };
	const save = useMutation({ mutationFn: (x: object) => api.post('/hub/careers/candidates', { id: c.id, ...x }), onSuccess: (_, x: any) => { toast.success(x.status ? `${c.fullName}: ${stage(x.status)}` : 'Saved'); again(); if (x.status || x.archived) onClose(); } });
	const pay = useMutation({ mutationFn: (paid: boolean) => api.post('/hub/careers/referrals/pay', { id: c.id, paid }), onSuccess: again });
	const resume = async () => { const tab = window.open('', '_blank'); try { const { url } = await api.post('/hub/careers/resume', { id: c.id }).then(data); if (!/^https?:\/\//i.test(url)) throw new Error(); if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url; } catch { tab?.close(); } };
	const phone = c.phone?.replace(/[^\d+]/g, ''), wa = phone && (phone.startsWith('+') ? phone.slice(1) : phone.length === 10 ? `91${phone}` : phone);
	if (view === 'interview') return <EventForm preset={{ title: `Interview: ${c.fullName}, ${c.jobTitle}`, text: `${c.fullName}, ${c.email}${c.phone ? `, ${c.phone}` : ''}`, audience: { kind: 'PERSON', targets: [] } }} hint="Choose the colleagues who take part. The candidate does not get an invitation from here: write to them." onSaved={() => c.status !== 'interviewing' && save.mutate({ status: 'interviewing' })} onClose={() => setView('person')} />;
	if (view === 'reject') return (
		<Sheet title={`Not this time for ${c.fullName}?`} onClose={onClose} footer={<><Btn size="lg" variant="secondary" onClick={() => setView('person')}>Back</Btn><Btn size="lg" variant="danger" disabled={save.isPending} onClick={() => save.mutate({ status: 'rejected', reject: { reason: no.reason, email: no.email } })}>Confirm</Btn></>}>
			<div className="space-y-5"><Pills label="Reason" value={no.reason} set={v => setNo({ ...no, reason: v })} items={REASONS} cols="grid-cols-1 sm:grid-cols-2" /><Switch label="Send a friendly email" text="It says thank you and that we chose somebody else, without the reason" on={no.email} set={email => setNo({ ...no, email })} /></div>
		</Sheet>
	);
	const next = STAGES.slice(0, 5).filter(([s]) => s !== c.status);
	return (
		<Sheet wide title={c.fullName} text={`${c.jobTitle}, ${stage(c.status)}, applied ${format(new Date(c.appliedAt), 'd MMMM')}`} onClose={onClose}>
			<div className="space-y-5">
				<div className="flex flex-wrap gap-2">{phone && <a href={`tel:${phone}`} className={buttonClasses('secondary')}><Phone className="h-[18px] w-[18px]" aria-hidden />Call</a>}{wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary')}><MessageCircle className="h-[18px] w-[18px]" aria-hidden />WhatsApp</a>}<a href={`mailto:${c.email}`} className={buttonClasses('secondary')}><Mail className="h-[18px] w-[18px]" aria-hidden />Email</a>{c.hasResume && <Btn onClick={resume}><FileText className="h-[18px] w-[18px]" />Resume</Btn>}</div>
				{c.referredBy && <div className="rounded-2xl bg-surface-2 px-4 py-3 text-[15px] text-fg"><p className="flex items-center gap-2 font-medium"><UserPlus className="h-[18px] w-[18px] text-brand-600" aria-hidden />Recommended by {c.referredBy.name}</p>{c.referredBy.self && <p className="mt-1 text-amber-700">This is the same email as that colleague’s own.</p>}{c.reward && <div className="mt-2 flex items-center justify-between gap-3"><span>{rupees(c.reward.amount)} {c.reward.paidAt ? `paid on ${format(new Date(c.reward.paidAt), 'd MMMM')}` : 'to pay'}</span><Btn size="sm" variant={c.reward.paidAt ? 'ghost' : 'primary'} disabled={pay.isPending} onClick={() => pay.mutate(!c.reward!.paidAt)}>{c.reward.paidAt ? 'Not paid after all' : 'Mark as paid'}</Btn></div>}</div>}
				{c.message && <section><h3 className="mb-1 text-[15px] font-medium text-fg-muted">What they wrote</h3><p className="whitespace-pre-wrap break-words text-[16px] text-fg">{c.message}</p></section>}
				{c.portfolioUrl && /^https?:/i.test(c.portfolioUrl) && <a href={c.portfolioUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[16px] font-medium text-brand-600">Their website or profile<ArrowUpRight className="h-4 w-4" aria-hidden /></a>}
				<section><h3 className="mb-2 text-[15px] font-medium text-fg">Move to</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{next.map(([s, l]) => <Btn key={s} size="lg" variant="secondary" disabled={save.isPending} onClick={() => save.mutate({ status: s })}>{l}</Btn>)}</div>
					<div className="mt-2 flex flex-wrap gap-2"><Btn onClick={() => setView('interview')}>Plan an interview</Btn>{c.status !== 'rejected' && <Btn variant="outline-danger" onClick={() => setView('reject')}>Not chosen</Btn>}</div></section>
				<div><Field label="Notes for the team"><textarea rows={3} maxLength={5000} value={notes} onChange={e => setNotes(e.target.value)} className={cn(field, 'py-3')} /></Field>{notes.trim() !== (c.notes ?? '') && <Btn className="mt-2" disabled={save.isPending} onClick={() => save.mutate({ notes })}>Save the notes</Btn>}</div>
				{c.history.length > 0 && <details className="text-[15px]"><summary className="min-h-11 cursor-pointer py-2.5 font-medium text-fg">What happened so far</summary><ul className="space-y-2 text-fg-2">{[...c.history].reverse().map((h, i) => <li key={i}>{h.change}<span className="block text-[13px] text-fg-muted">{h.by}, {format(new Date(h.at), 'd MMM yyyy, h:mm a')}</span></li>)}</ul></details>}
				<Btn variant="ghost" disabled={save.isPending} onClick={() => save.mutate({ archived: true })}><Archive className="h-[18px] w-[18px]" />Put away</Btn>
			</div>
		</Sheet>
	);
}
