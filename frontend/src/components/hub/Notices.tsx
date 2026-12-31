'use client';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import { ArrowUpRight, Check, Pin, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Btn, buttonClasses, Progress, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { ALL, Audience, AudiencePicker, data, Face, field, Field, FileList, FilePick, fullName, host, hubForm, HubFile, Pills, Rich, Switch, useIsHr } from './kit';

export type Notice = {
	id: string; title: string; message: string | null; type: string; createdAt: string; createdBy: string | null; pinned: boolean; important: boolean; endsOn: string | null; link: string | null; files: HubFile[]; isRead: boolean;
	poll: { question: string; options: { text: string; votes: number }[]; total: number; mine: number | null } | null;
	forMe?: boolean; audience?: Audience; audienceText?: string; ended?: boolean; readCount?: number; total?: number;
};
const KINDS = [['INFO', 'News'], ['POLICY', 'Rule'], ['HOLIDAY', 'Holiday'], ['ALERT', 'Urgent']] as const;
const AREA: Record<string, string> = { INFO: 'area-people', POLICY: 'area-pay', HOLIDAY: 'area-time', ALERT: 'area-reports' };
export const kindName = (t: string) => KINDS.find(k => k[0] === t)?.[1] ?? 'News';
export const when = (d: string) => { const x = new Date(d); return isToday(x) ? `Today, ${format(x, 'h:mm a')}` : isYesterday(x) ? 'Yesterday' : format(x, x.getFullYear() === new Date().getFullYear() ? 'd MMMM' : 'd MMM yyyy'); };
/** Still to be read by this person. */
export const isNew = (n: Notice) => !n.isRead && n.forMe !== false && !n.ended;

export const useNotices = () => useQuery<Notice[]>({ queryKey: ['notices'], queryFn: () => api.get('/hub/notices').then(data), refetchInterval: 120_000 });

export function Kind({ type }: { type: string }) { return <span className={cn('area inline-flex h-7 items-center rounded-full px-3 text-[13px] font-medium', AREA[type] ?? 'area-people')}>{kindName(type)}</span>; }

/** One notice, opened. Opening it counts as read; an important one asks for a tap. */
export function NoticeSheet({ n, onClose, onEdit }: { n: Notice; onClose: () => void; onEdit?: () => void }) {
	const qc = useQueryClient(), hr = useIsHr();
	const [view, setView] = useState<'notice' | 'readers' | 'delete'>('notice');
	const again = () => qc.invalidateQueries({ queryKey: ['notices'] });
	const read = useMutation({ mutationFn: () => api.post(`/hub/notices/${n.id}/read`), onSuccess: () => { qc.setQueryData<Notice[]>(['notices'], l => l?.map(x => (x.id === n.id ? { ...x, isRead: true } : x))); again(); } });
	const vote = useMutation({ mutationFn: (choice: number) => api.post(`/hub/notices/${n.id}/vote`, { choice }).then(data), onSuccess: (d: Notice) => qc.setQueryData<Notice[]>(['notices'], l => l?.map(x => (x.id === n.id ? { ...x, poll: d.poll } : x))) });
	const remove = useMutation({ mutationFn: () => api.delete(`/hub/notices/${n.id}`), onSuccess: () => { toast.success('Notice deleted'); again(); onClose(); } });
	const seen = useRef(false);
	useEffect(() => { if (!seen.current && isNew(n) && !n.important) { seen.current = true; read.mutate(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
	if (view === 'readers') return <Readers n={n} onBack={() => setView('notice')} onClose={onClose} />;
	if (view === 'delete') return <Sheet title="Delete this notice?" text="It disappears for everybody, with its files and answers." onClose={onClose} footer={<><Btn size="lg" variant="secondary" onClick={() => setView('notice')}>Keep it</Btn><Btn size="lg" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Delete</Btn></>} />;
	const ask = n.important && isNew(n);
	return (
		<Sheet wide title={n.title} text={`${when(n.createdAt)}${n.createdBy ? `, ${n.createdBy}` : ''}`} onClose={onClose}
			footer={ask ? <Btn size="lg" disabled={read.isPending} onClick={() => read.mutate()}><Check className="h-5 w-5" />I have read this</Btn> : undefined}>
			<div className="space-y-5">
				<div className="flex flex-wrap gap-2"><Kind type={n.type} />{n.pinned && <Tag><Pin className="h-3.5 w-3.5" aria-hidden />Pinned</Tag>}{n.ended && <Tag>Over</Tag>}{n.important && n.isRead && <Tag><Check className="h-3.5 w-3.5" aria-hidden />You read this</Tag>}</div>
				{n.message && <Rich text={n.message} className="text-[17px] leading-relaxed text-fg" />}
				{n.link && <a href={n.link} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'lg')}>Open {host(n.link)}<ArrowUpRight className="h-[18px] w-[18px]" aria-hidden /></a>}
				{n.files.length > 0 && <FileList files={n.files} path={f => `/hub/notices/${n.id}/files/${f}`} />}
				{n.poll && <section className="rounded-2xl bg-surface-2 p-4 sm:p-5">
					<h3 className="text-[17px] font-semibold text-fg">{n.poll.question}</h3>
					<ul className="mt-3 space-y-2">{n.poll.options.map((o, i) => {
						const pct = n.poll!.total ? Math.round((o.votes / n.poll!.total) * 100) : 0, mine = n.poll!.mine === i, shown = n.poll!.mine !== null || n.forMe === false;
						return <li key={i}><button type="button" aria-pressed={mine} disabled={vote.isPending || n.forMe === false || n.ended} onClick={() => !mine && vote.mutate(i)} className={cn('w-full rounded-2xl bg-surface px-4 py-3 text-left ring-1 ring-inset transition-colors', mine ? 'ring-2 ring-brand-500' : 'ring-line hover:bg-surface-3')}>
							<span className="flex items-center justify-between gap-3 text-[16px]"><span className={cn('text-fg', mine && 'font-semibold')}>{o.text}</span>{shown && <span className="text-[14px] text-fg-muted">{pct}%</span>}</span>{shown && <Progress pct={pct} className="mt-2" />}
						</button></li>;
					})}</ul>
					<p className="mt-3 text-[14px] text-fg-muted">{n.poll.total === 0 ? 'Nobody has answered yet.' : `${n.poll.total} ${n.poll.total === 1 ? 'answer' : 'answers'}.`} Nobody sees what you chose.</p>
				</section>}
				{hr && <div className="border-t border-line pt-4">
					<button type="button" onClick={() => setView('readers')} className="flex w-full items-center justify-between gap-4 rounded-2xl py-1 text-left"><span><span className="block text-[15px] font-medium text-fg">{n.readCount ?? 0} of {n.total ?? 0} have read it</span><span className="block text-[14px] text-fg-muted">For: {n.audienceText}{n.endsOn ? `. Until ${format(new Date(n.endsOn), 'd MMMM')}` : ''}</span></span><span className="text-[14px] font-medium text-brand-600">See who</span></button>
					<div className="mt-3 flex gap-2"><Btn variant="secondary" onClick={onEdit}>Change</Btn><Btn variant="outline-danger" onClick={() => setView('delete')}>Delete</Btn></div>
				</div>}
			</div>
		</Sheet>
	);
}
const Tag = ({ children }: { children: React.ReactNode }) => <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-3 px-3 text-[13px] font-medium text-fg-2">{children}</span>;

function Readers({ n, onBack, onClose }: { n: Notice; onBack: () => void; onClose: () => void }) {
	const q = useQuery({ queryKey: ['notice-readers', n.id], queryFn: () => api.get(`/hub/notices/${n.id}/readers`).then(data) });
	const remind = useMutation({ mutationFn: () => api.post(`/hub/notices/${n.id}/remind`).then(data), onSuccess: d => toast.success(d.sent === 1 ? 'One person got a reminder' : `${d.sent} people got a reminder`) });
	const List = ({ title, people }: { title: string; people: any[] }) => people.length === 0 ? null : <section><h3 className="mb-1 text-[15px] font-medium text-fg-muted">{title}</h3><ul>{people.map(p => <li key={p.id} className="flex min-h-14 items-center gap-3 text-[16px] text-fg"><Face p={p} />{fullName(p)}</li>)}</ul></section>;
	return (
		<Sheet title="Who has read it" text={n.title} onClose={onClose} footer={<><Btn size="lg" variant="secondary" onClick={onBack}>Back</Btn>{!n.ended && q.data?.waiting.length > 0 && <Btn size="lg" disabled={remind.isPending} onClick={() => remind.mutate()}>Remind them</Btn>}</>}>
			{!q.data ? <Skeleton className="h-48 rounded-2xl" /> : <div className="space-y-5"><List title={`Not yet (${q.data.waiting.length})`} people={q.data.waiting} /><List title={`Read (${q.data.read.length})`} people={q.data.read} />{q.data.waiting.length + q.data.read.length === 0 && <p className="text-[15px] text-fg-muted">Nobody is in this group right now.</p>}</div>}
		</Sheet>
	);
}

/** Write a notice, or change one. Files, people and the poll stay as they were posted. */
export function NoticeForm({ start, onClose }: { start?: Notice; onClose: () => void }) {
	const qc = useQueryClient();
	const [f, setF] = useState({ title: start?.title ?? '', message: start?.message ?? '', type: start?.type ?? 'INFO', pinned: start?.pinned ?? false, important: start?.important ?? false, endsOn: start?.endsOn?.slice(0, 10) ?? '', link: start?.link ?? '' });
	const [audience, setAudience] = useState<Audience>(ALL), [files, setFiles] = useState<File[]>([]), [poll, setPoll] = useState<{ question: string; options: string[] } | null>(null);
	const set = (x: Partial<typeof f>) => setF(o => ({ ...o, ...x }));
	const save = useMutation({
		mutationFn: (): Promise<any> => (start ? api.patch(`/hub/notices/${start.id}`, f) : api.post('/hub/notices', hubForm({ ...f, audience, poll }, files), { timeout: 120_000 })),
		onSuccess: () => { toast.success(start ? 'Saved' : 'Posted. Everybody it is for gets an alert'); qc.invalidateQueries({ queryKey: ['notices'] }); onClose(); },
	});
	const ready = f.title.trim() && (audience.kind === 'ALL' || audience.targets.length > 0) && (!poll || (poll.question.trim() && poll.options.filter(o => o.trim()).length > 1));
	return (
		<Sheet wide title={start ? 'Change the notice' : 'Post a notice'} onClose={onClose} footer={<Btn size="lg" disabled={!ready || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'One moment' : start ? 'Save' : 'Post'}</Btn>}>
			<div className="space-y-5">
				<Field label="Title"><input value={f.title} maxLength={150} onChange={e => set({ title: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Field label="Text"><textarea value={f.message} maxLength={10000} rows={5} onChange={e => set({ message: e.target.value })} className={cn(field, 'py-3')} /></Field>
				<div><p className="mb-2 text-[15px] font-medium text-fg">Kind</p><Pills label="Kind" value={f.type as any} set={type => set({ type })} items={KINDS} cols="grid-cols-2 sm:grid-cols-4" /></div>
				{!start && <AudiencePicker value={audience} set={setAudience} />}
				{!start && <FilePick files={files} set={setFiles} />}
				<Field label="Link"><input type="url" inputMode="url" value={f.link} placeholder="https://" onChange={e => set({ link: e.target.value })} className={cn(field, 'h-12')} /></Field>
				<Switch label="Important" text="Asks everybody to tap “I have read this”" on={f.important} set={important => set({ important })} />
				<Switch label="Keep at the top" on={f.pinned} set={pinned => set({ pinned })} />
				{!start && <Switch label="Add a question" text="People choose one answer; names are not shown" on={!!poll} set={v => setPoll(v ? { question: '', options: ['', ''] } : null)} />}
				{poll && <div className="space-y-2 rounded-2xl bg-surface-2 p-4">
					<input aria-label="Question" placeholder="Your question" value={poll.question} maxLength={200} onChange={e => setPoll({ ...poll, question: e.target.value })} className={cn(field, 'h-12')} />
					{poll.options.map((o, i) => <div key={i} className="flex gap-1"><input aria-label={`Answer ${i + 1}`} placeholder={`Answer ${i + 1}`} value={o} maxLength={100} onChange={e => setPoll({ ...poll, options: poll.options.map((x, j) => (j === i ? e.target.value : x)) })} className={cn(field, 'h-12')} />{poll.options.length > 2 && <button type="button" aria-label={`Remove answer ${i + 1}`} onClick={() => setPoll({ ...poll, options: poll.options.filter((_, j) => j !== i) })} className="grid h-12 w-11 shrink-0 place-items-center rounded-full text-fg-muted"><X className="h-[18px] w-[18px]" /></button>}</div>)}
					{poll.options.length < 6 && <Btn variant="ghost" onClick={() => setPoll({ ...poll, options: [...poll.options, ''] })}><Plus className="h-[18px] w-[18px]" />Another answer</Btn>}
				</div>}
				<Field label="Show until" hint="Leave it empty to keep the notice."><input type="date" min={format(new Date(), 'yyyy-MM-dd')} value={f.endsOn} onChange={e => set({ endsOn: e.target.value })} className={cn(field, 'h-12')} /></Field>
			</div>
		</Sheet>
	);
}

export function NoticeRow({ n, onOpen, hr }: { n: Notice; onOpen: () => void; hr?: boolean }) {
	const fresh = isNew(n);
	return (
		<button type="button" onClick={onOpen} className={cn('flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-2 sm:px-6', n.ended && 'opacity-60')}>
			<span aria-hidden className={cn('mt-[9px] h-2 w-2 shrink-0 rounded-full', fresh ? 'bg-brand-500' : 'bg-transparent')} />
			<span className="min-w-0 flex-1">
				<span className="flex items-start gap-2"><span className={cn('min-w-0 flex-1 text-[17px] text-fg', fresh ? 'font-semibold' : 'font-medium')}>{fresh && <span className="sr-only">New: </span>}{n.title}</span>{n.pinned && <Pin className="mt-1 h-4 w-4 shrink-0 text-fg-subtle" aria-label="Pinned" />}</span>
				{n.message && <span className="mt-0.5 line-clamp-2 text-[15px] text-fg-muted">{n.message}</span>}
				<span className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[14px] text-fg-muted"><Kind type={n.type} /><span>{when(n.createdAt)}</span>{n.files.length > 0 && <span>{n.files.length} {n.files.length === 1 ? 'file' : 'files'}</span>}{n.poll && <span>Question</span>}{n.important && fresh && <b className="font-medium text-red-700">Please confirm</b>}{hr && <span>{n.ended ? 'Over' : `${n.readCount} of ${n.total} read`}</span>}</span>
			</span>
		</button>
	);
}
