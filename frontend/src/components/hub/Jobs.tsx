'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Briefcase, ChevronRight, Copy, Gift, HandCoins, MessageCircle, Plus, Share2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, buttonClasses, EmptyState, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { data, field, Field, Pills, Switch, useIsHr } from './kit';

export type Job = { slug: string; title: string; type?: string; location?: string; description?: string; responsibilities?: string[] | null; requirements?: string[] | null; closesAt?: string | null; isOpen?: boolean; open: boolean; reward: number | null };
type Careers = { jobs: Job[]; ref: string | null; site: string };
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const useJobs = () => useQuery<Careers>({ queryKey: ['careers'], queryFn: () => api.get('/hub/careers').then(data), staleTime: 60_000, retry: false });

export default function Jobs() {
	const hr = useIsHr(), q = useJobs();
	const [open, setOpen] = useState<string | null>(null), [mode, setMode] = useState<'refer' | 'form' | 'new' | null>(null);
	const jobs = q.data?.jobs ?? [], job = jobs.find(j => j.slug === open), live = jobs.filter(j => j.open), closed = jobs.filter(j => !j.open);
	const Row = ({ j }: { j: Job }) => <li><button type="button" onClick={() => setOpen(j.slug)} className={cn('flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-surface-2 sm:px-5')}><span className="area area-learning grid h-12 w-12 shrink-0 place-items-center rounded-2xl"><Briefcase className="h-5 w-5" aria-hidden /></span><span className="min-w-0 flex-1"><span className="block text-[17px] font-medium text-fg">{j.title}</span><span className="block text-[14px] text-fg-muted">{[j.type, j.location, j.open ? j.closesAt && `until ${format(new Date(j.closesAt), 'd MMMM')}` : 'closed'].filter(Boolean).join(', ')}</span>{j.reward && j.open && <span className="mt-1 inline-flex items-center gap-1.5 text-[14px] font-medium text-brand-600"><Gift className="h-4 w-4" aria-hidden />{rupees(j.reward)} for you</span>}</span><ChevronRight className="h-5 w-5 shrink-0 text-fg-subtle" aria-hidden /></button></li>;
	return (
		<div>
			<Topbar title="Jobs" subtitle="Know somebody who would fit? Recommend them." actions={hr && <Btn size="lg" onClick={() => setMode('new')}><Plus className="h-[18px] w-[18px]" />Add a job</Btn>} />
			<div className="max-w-3xl space-y-5 px-4 pb-8 pt-3 sm:px-6">
				{q.isError ? <Broken again={() => q.refetch()} /> : !q.data ? <Skeleton className="h-60 rounded-2xl" /> : live.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<Briefcase className="h-6 w-6" />} title="No open jobs right now" description={hr ? 'Add one here; it appears on wefik.in within a minute or two.' : 'New ones will be here and on wefik.in.'} /></div> : <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{live.map(j => <Row key={j.slug} j={j} />)}</ul>}
				{hr && closed.length > 0 && <section><h2 className="mb-2 px-1 text-[17px] font-semibold text-fg">Closed</h2><ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{closed.map(j => <Row key={j.slug} j={j} />)}</ul></section>}
			</div>
			{job && !mode && <JobSheet j={job} c={q.data!} onClose={() => setOpen(null)} onRefer={() => setMode('refer')} onEdit={() => setMode('form')} />}
			{job && mode === 'refer' && <Refer j={job} onClose={() => { setMode(null); setOpen(null); }} />}
			{(mode === 'new' || (job && mode === 'form')) && <JobForm start={mode === 'form' ? job : undefined} onClose={() => { setMode(null); setOpen(null); }} />}
		</div>
	);
}
export const Broken = ({ again }: { again: () => void }) => <div className="rounded-2xl bg-surface"><EmptyState title="The careers page does not answer" description="Jobs come from wefik.in. Try again in a moment." action={<Btn onClick={again}>Try again</Btn>} /></div>;

function JobSheet({ j, c, onClose, onRefer, onEdit }: { j: Job; c: Careers; onClose: () => void; onRefer: () => void; onEdit: () => void }) {
	const hr = useIsHr(), link = `${c.site}/${j.slug}${c.ref ? `?ref=${c.ref}` : ''}`, words = `WEFIK is looking for: ${j.title}${j.location ? ` (${j.location})` : ''}. Have a look and apply here: ${link}`;
	const share = async () => { if (navigator.share) { try { await navigator.share({ title: `${j.title} at WEFIK`, text: `WEFIK is looking for: ${j.title}`, url: link }); } catch { /* closed again */ } } else await copy(); };
	const copy = async () => { try { await navigator.clipboard.writeText(link); toast.success('Your link is copied'); } catch { toast.error('Copying is not possible here'); } };
	const List = ({ title, items }: { title: string; items?: string[] | null }) => items?.length ? <section><h3 className="text-[16px] font-semibold text-fg">{title}</h3><ul className="mt-1.5 list-disc space-y-1 pl-5 text-[16px] text-fg-2">{items.map((t, i) => <li key={i}>{t}</li>)}</ul></section> : null;
	return (
		<Sheet wide title={j.title} text={[j.type, j.location].filter(Boolean).join(', ')} onClose={onClose} footer={j.open && c.ref ? <Btn size="lg" onClick={onRefer}><UserPlus className="h-[18px] w-[18px]" />Recommend a friend</Btn> : undefined}>
			<div className="space-y-5">
				{j.open && c.ref && <section className="rounded-2xl bg-surface-2 p-4 sm:p-5">
					<h3 className="flex items-center gap-2 text-[17px] font-semibold text-fg"><Gift className="h-5 w-5 text-brand-600" aria-hidden />{j.reward ? `${rupees(j.reward)} if your friend is hired` : 'Share it with a friend'}</h3>
					<p className="mt-1 text-[15px] text-fg-muted">Send your personal link. When somebody applies through it, we know it was you.</p>
					<div className="mt-3 flex flex-wrap gap-2"><Btn variant="secondary" onClick={share}><Share2 className="h-[18px] w-[18px]" />Share</Btn><a className={buttonClasses('secondary')} href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-[18px] w-[18px]" aria-hidden />WhatsApp</a><Btn variant="secondary" onClick={copy}><Copy className="h-[18px] w-[18px]" />Copy the link</Btn></div>
				</section>}
				{j.description && <p className="whitespace-pre-wrap text-[16px] leading-relaxed text-fg">{j.description}</p>}
				<List title="What you do" items={j.responsibilities} /><List title="What we look for" items={j.requirements} />
				{hr && <div className="border-t border-line pt-4"><Btn variant="secondary" onClick={onEdit}>Change job and reward</Btn></div>}
			</div>
		</Sheet>
	);
}

function Refer({ j, onClose }: { j: Job; onClose: () => void }) {
	const qc = useQueryClient(), [f, setF] = useState({ fullName: '', email: '', phone: '', portfolioUrl: '', message: '' }), [agreed, setAgreed] = useState(false);
	const set = (x: Partial<typeof f>) => setF(o => ({ ...o, ...x }));
	const send = useMutation({ mutationFn: () => api.post('/hub/careers/refer', { ...f, agreed, jobSlug: j.slug }), onSuccess: () => { toast.success('Thank you! HR has the details now'); qc.invalidateQueries({ queryKey: ['my-referrals'] }); onClose(); } });
	return (
		<Sheet wide title="Recommend a friend" text={`For ${j.title}`} onClose={onClose} footer={<Btn size="lg" disabled={send.isPending || !agreed || f.fullName.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(f.email.trim())} onClick={() => send.mutate()}>{send.isPending ? 'One moment' : 'Send to HR'}</Btn>}>
			<div className="space-y-5">
				<Field label="Name"><input value={f.fullName} maxLength={100} onChange={e => set({ fullName: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Email"><input type="email" inputMode="email" autoCapitalize="none" value={f.email} maxLength={254} onChange={e => set({ email: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Phone"><input type="tel" inputMode="tel" value={f.phone} maxLength={30} onChange={e => set({ phone: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="LinkedIn or website"><input type="url" inputMode="url" placeholder="https://" value={f.portfolioUrl} maxLength={500} onChange={e => set({ portfolioUrl: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Why would they fit?"><textarea rows={3} value={f.message} maxLength={2000} onChange={e => set({ message: e.target.value })} className={cn(field, 'py-3')} /></Field>
				<Switch label="My friend agreed" text="They know that I share these details with WEFIK. They get an email about it too." on={agreed} set={setAgreed} />
			</div>
		</Sheet>
	);
}

function JobForm({ start, onClose }: { start?: Job; onClose: () => void }) {
	const qc = useQueryClient();
	const [f, setF] = useState({ title: start?.title ?? '', type: start?.type ?? 'Full-time', location: start?.location ?? 'Remote', description: start?.description ?? '', responsibilities: (start?.responsibilities ?? []).join('\n'), requirements: (start?.requirements ?? []).join('\n'), closesAt: start?.closesAt ?? '', isOpen: start?.isOpen !== false, reward: start?.reward ? String(start.reward) : '' });
	const set = (x: Partial<typeof f>) => setF(o => ({ ...o, ...x })), list = (t: string) => t.split('\n').map(l => l.trim()).filter(Boolean);
	const save = useMutation({
		mutationFn: async () => { const { reward, ...job } = f; const r = await api.post('/hub/careers/jobs', { ...job, slug: start?.slug, responsibilities: list(f.responsibilities), requirements: list(f.requirements) }).then(data); if (+reward !== (start?.reward ?? 0)) await api.put(`/hub/careers/jobs/${r.slug}/reward`, { amount: Math.round(+reward) || 0 }); },
		onSuccess: () => { toast.success('Saved. wefik.in shows it in a minute or two'); qc.invalidateQueries({ queryKey: ['careers'] }); onClose(); },
	});
	return (
		<Sheet wide title={start ? 'Change the job' : 'Add a job'} text="It is shown here and on wefik.in/careers." onClose={onClose} footer={<Btn size="lg" disabled={f.title.trim().length < 3 || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'One moment' : 'Save'}</Btn>}>
			<div className="space-y-5">
				<Field label="Title"><input value={f.title} maxLength={120} placeholder="Telecaller" onChange={e => set({ title: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<div><p className="mb-2 text-[15px] font-medium text-fg">Kind</p><Pills label="Kind" value={f.type} set={v => set({ type: v })} items={[['Full-time', 'Full-time'], ['Part-time', 'Part-time'], ['Contract', 'Contract'], ['Internship', 'Internship']]} cols="grid-cols-2 sm:grid-cols-4" /></div>
				<div><p className="mb-2 text-[15px] font-medium text-fg">Where</p><Pills label="Where" value={f.location} set={v => set({ location: v })} items={[['Remote', 'Remote'], ['On-site', 'Office'], ['Hybrid', 'Both']]} cols="grid-cols-3" /></div>
				<Field label="About the job"><textarea rows={4} maxLength={5000} value={f.description} onChange={e => set({ description: e.target.value })} className={cn(field, 'py-3')} /></Field>
				<Field label="What they do" hint="One line each."><textarea rows={4} value={f.responsibilities} onChange={e => set({ responsibilities: e.target.value })} className={cn(field, 'py-3')} /></Field>
				<Field label="What we look for" hint="One line each."><textarea rows={4} value={f.requirements} onChange={e => set({ requirements: e.target.value })} className={cn(field, 'py-3')} /></Field>
				<Field label="Reward for a referral" hint="In rupees, for the colleague whose friend is hired. Only staff see it."><input inputMode="numeric" value={f.reward} placeholder="0" onChange={e => set({ reward: e.target.value.replace(/\D/g, '').slice(0, 7) })} className={cn(field, 'h-12')} /></Field>
				<Field label="Last day to apply"><input type="date" value={f.closesAt} onChange={e => set({ closesAt: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Switch label="Open" text="Switch it off to hide the job and stop applications" on={f.isOpen} set={isOpen => set({ isOpen })} />
			</div>
		</Sheet>
	);
}

type Mine = { id: string; jobTitle: string; firstName: string | null; stage: string; amount: number | null; hiredAt: string | null; paidAt: string | null; createdAt: string };
const STEPS = ['Applied', 'In review', 'Interview', 'Offer', 'Hired'], AT: Record<string, number> = { new: 0, shortlisted: 1, interviewing: 2, offered: 3, hired: 4 };
export function MyReferrals() {
	const q = useQuery<Mine[]>({ queryKey: ['my-referrals'], queryFn: () => api.get('/hub/careers/mine').then(data), retry: false });
	const due = (q.data ?? []).reduce((n, r) => n + (r.amount && !r.paidAt ? r.amount : 0), 0), paid = (q.data ?? []).reduce((n, r) => n + (r.amount && r.paidAt ? r.amount : 0), 0);
	return (
		<div>
			<Topbar title="My referrals" subtitle="The people you recommended." />
			<div className="max-w-3xl space-y-4 px-4 pb-8 pt-3 sm:px-6">
				{due + paid > 0 && <div className="flex items-center gap-4 rounded-2xl bg-surface px-5 py-4"><span className="area area-pay grid h-12 w-12 place-items-center rounded-2xl"><HandCoins className="h-6 w-6" aria-hidden /></span><div><p className="text-[20px] font-semibold text-fg">{rupees(due + paid)}</p><p className="text-[14px] text-fg-muted">{due ? `${rupees(due)} still to be paid` : 'All paid'}</p></div></div>}
				{q.isError ? <Broken again={() => q.refetch()} /> : !q.data ? <Skeleton className="h-48 rounded-2xl" /> : q.data.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<UserPlus className="h-6 w-6" />} title="Nobody yet" description="Open a job, share your link or send us the details of a friend. You will see here how it goes." /></div> : <ul className="space-y-3">{q.data.map(r => { const at = AT[r.stage] ?? -1; return <li key={r.id} className="rounded-2xl bg-surface p-5">
					<div className="flex items-start justify-between gap-3"><div><p className="text-[18px] font-semibold text-fg">{r.firstName ?? 'Former candidate'}</p><p className="text-[14px] text-fg-muted">{r.jobTitle}, {format(new Date(r.createdAt), 'd MMMM')}</p></div>{r.amount && <span className={cn('area inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium', r.paidAt ? 'area-learning' : 'area-time')}>{rupees(r.amount)} {r.paidAt ? 'paid' : 'due'}</span>}</div>
					{at < 0 ? <p className="mt-3 text-[15px] text-fg-muted">It did not work out this time. Thank you for thinking of us!</p> : <><div className="mt-4 flex gap-1" aria-hidden>{STEPS.map((s, i) => <span key={s} className={cn('h-1.5 flex-1 rounded-full', i <= at ? 'bg-brand-500' : 'bg-surface-4')} />)}</div><p className="mt-2 text-[15px] font-medium text-fg">{STEPS[at]}</p></>}
				</li>; })}</ul>}
			</div>
		</div>
	);
}
