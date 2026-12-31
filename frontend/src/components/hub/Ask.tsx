'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessagesSquare, Plus, SendHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, EmptyState, Skeleton, Tabs } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { data, Face, field, Field, fullName, Pills, Rich, useIsHr } from './kit';
import { when } from './Notices';

type Q = { id: string; topic: string; solved: boolean; lastAt: string; person: { id: string; firstName: string; lastName: string | null; profilePhoto: string | null }; mine: boolean; unread: boolean; waiting: boolean; last: string; messages?: { id: string; fromHr: boolean; name: string; at: string; text: string }[] };
const TOPICS = [['PAY', 'Pay'], ['LEAVE', 'Leave'], ['TIME', 'Working time'], ['PAPERS', 'Documents'], ['CONCERN', 'Something private'], ['OTHER', 'Something else']] as const;
export const topic = (t: string) => TOPICS.find(x => x[0] === t)?.[1] ?? 'Question';
export const useQuestions = (enabled = true) => useQuery<Q[]>({ queryKey: ['questions'], queryFn: () => api.get('/hub/questions').then(data), enabled, refetchInterval: 60_000 });

export default function Ask() {
	const hr = useIsHr(), { user } = useAuth(), router = useRouter(), params = useSearchParams(), { data: list } = useQuestions();
	const [open, setOpen] = useState<string | null>(null), [asking, setAsking] = useState(false), [tab, setTab] = useState<'open' | 'solved'>('open');
	const asked = params.get('open');
	useEffect(() => { if (asked) { setOpen(asked); router.replace('/ask', { scroll: false }); } }, [asked, router]);
	const shown = (list ?? []).filter(q => (tab === 'solved') === q.solved);
	return (
		<div>
			<Topbar title={hr ? 'Questions' : 'Ask HR'} subtitle={hr ? 'What people asked. Only HR and the person can read it.' : 'Only HR can read what you write here.'} actions={user?.employeeId && <Btn size="lg" onClick={() => setAsking(true)}><Plus className="h-[18px] w-[18px]" />Ask HR</Btn>} />
			<div className="max-w-3xl space-y-4 px-4 pb-8 pt-3 sm:px-6">
				{(list?.length ?? 0) > 0 && <Tabs value={tab} onChange={v => setTab(v)} items={[{ value: 'open', label: 'Open', count: list!.filter(q => !q.solved).length }, { value: 'solved', label: 'Solved', count: list!.filter(q => q.solved).length }]} />}
				{!list ? <Skeleton className="h-60 rounded-2xl" /> : shown.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<MessagesSquare className="h-6 w-6" />} title={tab === 'solved' ? 'Nothing solved yet' : hr ? 'No open questions' : 'Ask whatever you want to know'} description={hr || tab === 'solved' ? undefined : 'About your pay, leave, documents, or something private. The answers stay here, so you find them again.'} /></div>
					: <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{shown.map(q => { const loud = q.mine ? q.unread : q.waiting; return <li key={q.id}><button type="button" onClick={() => setOpen(q.id)} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-2 sm:px-5">{!q.mine && <Face p={q.person} className="h-12 w-12" />}<span className="min-w-0 flex-1"><span className="flex items-baseline gap-3"><span className={cn('min-w-0 flex-1 truncate text-[17px] text-fg', loud ? 'font-semibold' : 'font-medium')}>{q.mine ? topic(q.topic) : fullName(q.person)}</span><span className="shrink-0 text-[13px] text-fg-muted">{when(q.lastAt)}</span></span><span className="block truncate text-[15px] text-fg-muted">{!q.mine && `${topic(q.topic)}: `}{q.last}</span>{loud && <span className="mt-0.5 block text-[14px] font-medium text-brand-600">{q.mine ? 'HR answered' : 'Waiting for an answer'}</span>}</span></button></li>; })}</ul>}
			</div>
			{asking && <NewQuestion onClose={id => { setAsking(false); if (id) setOpen(id); }} />}
			{open && <Thread id={open} onClose={() => setOpen(null)} />}
		</div>
	);
}

function NewQuestion({ onClose }: { onClose: (id?: string) => void }) {
	const qc = useQueryClient(), [t, setT] = useState<string>('PAY'), [text, setText] = useState('');
	const send = useMutation({ mutationFn: () => api.post('/hub/questions', { topic: t, text }).then(data), onSuccess: d => { toast.success('Sent. You get an alert when HR answers'); qc.invalidateQueries({ queryKey: ['questions'] }); onClose(d.id); } });
	return (
		<Sheet title="Ask HR" text="Only HR can read it." onClose={() => onClose()} footer={<Btn size="lg" disabled={!text.trim() || send.isPending} onClick={() => send.mutate()}>Send</Btn>}>
			<div className="space-y-5"><div><p className="mb-2 text-[15px] font-medium text-fg">What is it about?</p><Pills label="What is it about?" value={t} set={v => setT(v)} items={TOPICS} /></div><Field label="Your question"><textarea rows={5} maxLength={5000} value={text} onChange={e => setText(e.target.value)} className={cn(field, 'py-3')} /></Field></div>
		</Sheet>
	);
}

function Thread({ id, onClose }: { id: string; onClose: () => void }) {
	const qc = useQueryClient(), [text, setText] = useState(''), end = useRef<HTMLDivElement>(null);
	const q = useQuery<Q>({ queryKey: ['question', id], queryFn: () => api.get(`/hub/questions/${id}`).then(data), refetchInterval: 15_000, retry: false });
	const again = () => qc.invalidateQueries({ queryKey: ['questions'] });
	const write = useMutation({ mutationFn: () => api.post(`/hub/questions/${id}/messages`, { text }).then(data), onSuccess: d => { setText(''); qc.setQueryData(['question', id], d); again(); } });
	const solve = useMutation({ mutationFn: (solved: boolean) => api.patch(`/hub/questions/${id}`, { solved }), onSuccess: (_, s) => { toast.success(s ? 'Solved' : 'Open again'); again(); qc.invalidateQueries({ queryKey: ['question', id] }); if (s) onClose(); } });
	const n = q.data?.messages?.length;
	useEffect(() => { if (n) { end.current?.scrollIntoView({ block: 'end' }); qc.invalidateQueries({ queryKey: ['questions'] }); } }, [n, qc]);
	return (
		<Sheet wide title={!q.data ? 'Question' : q.data.mine ? topic(q.data.topic) : fullName(q.data.person)} text={q.data && !q.data.mine ? topic(q.data.topic) : undefined} onClose={onClose}
			footer={<div className="flex items-end gap-2"><textarea aria-label="Your message" placeholder="Write a message" rows={1} maxLength={5000} value={text} onChange={e => setText(e.target.value)} className={cn(field, 'min-h-12 flex-1 resize-none py-3 [field-sizing:content] max-h-40')} /><button type="button" aria-label="Send" disabled={!text.trim() || write.isPending} onClick={() => write.mutate()} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-main text-on-main disabled:opacity-40"><SendHorizontal className="h-5 w-5" /></button></div>}>
			{q.isError ? <p className="py-8 text-center text-[15px] text-fg-muted">This question no longer exists.</p> : !q.data ? <Skeleton className="h-40 rounded-2xl" /> : <div className="space-y-3">
				{q.data.messages!.map(m => { const me = m.fromHr !== q.data!.mine; return <div key={m.id} className={cn('flex flex-col', me ? 'items-end' : 'items-start')}><div className={cn('max-w-[85%] rounded-3xl px-4 py-2.5 text-[16px]', me ? 'rounded-br-lg bg-pick text-on-pick' : 'rounded-bl-lg bg-surface-3 text-fg')}><Rich text={m.text} className="[&_a]:text-current" /></div><span className="mt-1 px-2 text-[13px] text-fg-muted">{me ? '' : `${m.name}, `}{when(m.at)}</span></div>; })}
				<div className="flex justify-center pt-2"><Btn variant="ghost" disabled={solve.isPending} onClick={() => solve.mutate(!q.data!.solved)}>{q.data.solved ? 'Open it again' : 'Mark as solved'}</Btn></div><div ref={end} />
			</div>}
		</Sheet>
	);
}
