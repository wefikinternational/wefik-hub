'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday } from 'date-fns';
import { Check, ListChecks, NotebookPen, Pin, Plus, Search, Text, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, EmptyState, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { data } from './kit';

type Line = { text: string; done: boolean };
type Note = { id: string; title: string; text: string; list: Line[] | null; color: string | null; pinned: boolean; version: number; updatedAt: string; copy?: boolean };
type Draft = Pick<Note, 'title' | 'text' | 'list' | 'color' | 'pinned'>;
const COLORS: [string | null, string][] = [[null, 'No colour'], ['people', 'Teal'], ['time', 'Yellow'], ['leave', 'Blue'], ['learning', 'Green'], ['pay', 'Violet'], ['reports', 'Pink']];
const tint = (c: string | null) => (c ? `area area-${c}` : 'bg-surface text-fg');
const empty = (d: Draft) => !d.title.trim() && !d.text.trim() && !d.list?.some(l => l.text.trim());

export default function Notes() {
	const { data: notes } = useQuery<Note[]>({ queryKey: ['notes'], queryFn: () => api.get('/hub/notes').then(data) });
	const [find, setFind] = useState(''), [open, setOpen] = useState<Note | 'new' | null>(null);
	const shown = useMemo(() => (notes ?? []).filter(n => `${n.title} ${n.text} ${n.list?.map(l => l.text).join(' ') ?? ''}`.toLowerCase().includes(find.trim().toLowerCase())), [notes, find]);
	return (
		<div>
			<Topbar title="Notes" subtitle="Your own notepad. Nobody else can read it." actions={<Btn size="lg" onClick={() => setOpen('new')}><Plus className="h-[18px] w-[18px]" />New note</Btn>} />
			<div className="space-y-4 px-4 pb-8 pt-3 sm:px-6">
				{(notes?.length ?? 0) > 3 && <label className="relative block max-w-xl"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Search your notes" aria-label="Search your notes" className="h-12 w-full rounded-full bg-surface pl-11 pr-4 text-[16px] text-fg outline-none focus-visible:ring-2 focus-visible:ring-brand-500" /></label>}
				{!notes ? <Skeleton className="h-60 rounded-2xl" /> : shown.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<NotebookPen className="h-6 w-6" />} title={find ? 'Nothing found' : 'No notes yet'} description={find ? undefined : 'Write down calls, ideas and things to do. Everything saves by itself.'} action={find ? undefined : <Btn onClick={() => setOpen('new')}>Write the first one</Btn>} /></div>
					: <ul className="columns-2 gap-3 md:columns-3 xl:columns-4">{shown.map(n => <li key={n.id} className="mb-3 break-inside-avoid"><button type="button" onClick={() => setOpen(n)} className={cn('w-full rounded-2xl p-4 text-left transition-shadow hover:shadow-md', tint(n.color))}>
						<span className="flex items-start gap-2"><span className="min-w-0 flex-1 break-words text-[16px] font-semibold">{n.title || (n.list ? 'List' : n.text.split('\n')[0].slice(0, 60))}</span>{n.pinned && <Pin className="mt-0.5 h-4 w-4 shrink-0 opacity-70" aria-label="Pinned" />}</span>
						{n.list ? <span className="mt-2 block space-y-1">{n.list.slice(0, 6).map((l, i) => <span key={i} className={cn('flex gap-2 text-[14px]', l.done && 'line-through opacity-60')}><span aria-hidden className="mt-[3px] grid h-3.5 w-3.5 shrink-0 place-items-center rounded ring-1 ring-inset ring-current">{l.done && <Check className="h-3 w-3" />}</span><span className="min-w-0 break-words">{l.text}</span></span>)}{n.list.length > 6 && <span className="block text-[13px] opacity-80">{n.list.length - 6} more</span>}</span> : n.title && n.text && <span className="mt-1.5 line-clamp-6 whitespace-pre-wrap break-words text-[14px]">{n.text}</span>}
						<span className="mt-3 block text-[13px] opacity-80">{format(new Date(n.updatedAt), isToday(new Date(n.updatedAt)) ? "'Today,' h:mm a" : 'd MMM')}</span>
					</button></li>)}</ul>}
			</div>
			{open && <Editor start={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
		</div>
	);
}

/** Saves by itself: a moment after typing, when it is closed, and when the app goes to the background. */
function Editor({ start, onClose }: { start: Note | null; onClose: () => void }) {
	const qc = useQueryClient();
	const [d, setD] = useState<Draft>({ title: start?.title ?? '', text: start?.text ?? '', list: start?.list ?? null, color: start?.color ?? null, pinned: start?.pinned ?? false });
	const [state, setState] = useState<'' | 'Saving' | 'Saved' | 'Not saved yet'>(''), [sure, setSure] = useState(false);
	const now = useRef(d), dirty = useRef(false), busy = useRef<Promise<void> | null>(null), at = useRef<{ id: string; version: number } | null>(start && { id: start.id, version: start.version }), gone = useRef(false), focus = useRef<number | null>(null);

	const flush = useCallback(async (): Promise<void> => {
		if (busy.current) { await busy.current; if (dirty.current) return flush(); return; }
		if (!dirty.current || gone.current || (!at.current && empty(now.current))) return;
		dirty.current = false; setState('Saving');
		busy.current = (async () => {
			try {
				const r: Note = await (at.current ? api.put(`/hub/notes/${at.current.id}`, { ...now.current, version: at.current.version }) : api.post('/hub/notes', now.current)).then(data);
				at.current = { id: r.id, version: r.version };
				if (r.copy) toast.success('This note was changed on another device. Yours is kept as a second note');
				setState('Saved');
			} catch { dirty.current = true; setState('Not saved yet'); }
		})();
		await busy.current; busy.current = null;
	}, []);
	const change = (x: Partial<Draft>) => { now.current = { ...now.current, ...x }; dirty.current = true; setD(now.current); };
	useEffect(() => { if (!dirty.current) return; const t = setTimeout(() => void flush(), 800); return () => clearTimeout(t); }, [d, flush]);
	// Without a connection it keeps trying as long as the note is open.
	useEffect(() => { if (state !== 'Not saved yet') return; const t = setInterval(() => void flush(), 5000); return () => clearInterval(t); }, [state, flush]);
	useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') void flush(); }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide); }, [flush]);
	useEffect(() => { if (focus.current === null) return; document.getElementById(`line-${focus.current}`)?.focus(); focus.current = null; }, [d.list]);

	const close = async () => {
		await flush();
		if (dirty.current && !empty(now.current)) { toast.error('Not saved yet. Check your connection; the note stays open'); return; }
		// A note without anything in it is not worth keeping.
		if (at.current && empty(now.current)) await api.delete(`/hub/notes/${at.current.id}`).catch(() => null);
		qc.invalidateQueries({ queryKey: ['notes'] }); onClose();
	};
	const remove = async () => { gone.current = true; await busy.current; if (at.current) await api.delete(`/hub/notes/${at.current.id}`); qc.invalidateQueries({ queryKey: ['notes'] }); toast.success('Note deleted'); onClose(); };
	const lines = d.list ?? [], setLines = (list: Line[]) => change({ list });
	const toList = () => change({ list: d.text.split('\n').filter(l => l.trim()).map(l => ({ text: l.replace(/^[-*•]\s*/, ''), done: false })).concat(d.text.trim() ? [] : [{ text: '', done: false }]), text: '' });
	const toText = () => change({ text: lines.map(l => l.text).join('\n'), list: null });
	const tool = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-2 hover:bg-surface-3';
	if (sure) return <Sheet title="Delete this note?" text="It is gone for good." onClose={() => setSure(false)} footer={<><Btn size="lg" variant="secondary" onClick={() => setSure(false)}>Keep it</Btn><Btn size="lg" variant="danger" onClick={() => void remove()}>Delete</Btn></>} />;
	return (
		<Sheet wide title={start ? 'Note' : 'New note'} text={state || (start ? `Changed ${format(new Date(start.updatedAt), 'd MMMM, h:mm a')}` : 'It saves by itself.')} onClose={() => void close()} footer={<Btn size="lg" onClick={() => void close()}>Done</Btn>}>
			<div className={cn('rounded-2xl p-4', d.color ? tint(d.color) : 'bg-surface-2 text-fg')}>
				<input aria-label="Title" placeholder="Title" value={d.title} maxLength={200} onChange={e => change({ title: e.target.value })} className="w-full bg-transparent text-[20px] font-semibold outline-none placeholder:text-current placeholder:opacity-60" />
				{d.list ? <ul className="mt-3 space-y-1">{lines.map((l, i) => <li key={i} className="flex items-center gap-1">
					<button type="button" role="checkbox" aria-checked={l.done} aria-label={l.text || `Line ${i + 1}`} onClick={() => setLines(lines.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} className="grid h-11 w-10 shrink-0 place-items-center"><span className="grid h-5 w-5 place-items-center rounded-md ring-2 ring-inset ring-current">{l.done && <Check className="h-4 w-4" />}</span></button>
					<input id={`line-${i}`} aria-label={`Line ${i + 1}`} value={l.text} maxLength={1000} onChange={e => setLines(lines.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focus.current = i + 1; setLines([...lines.slice(0, i + 1), { text: '', done: false }, ...lines.slice(i + 1)]); } else if (e.key === 'Backspace' && !l.text && lines.length > 1) { e.preventDefault(); focus.current = Math.max(0, i - 1); setLines(lines.filter((_, j) => j !== i)); } }} className={cn('h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none', l.done && 'line-through opacity-60')} />
					<button type="button" aria-label={`Remove line ${i + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="grid h-11 w-9 place-items-center opacity-70"><X className="h-4 w-4" /></button>
				</li>)}<li><button type="button" onClick={() => { focus.current = lines.length; setLines([...lines, { text: '', done: false }]); }} className="flex min-h-11 items-center gap-2 px-2 text-[15px] font-medium"><Plus className="h-[18px] w-[18px]" />Add a line</button></li></ul>
					: <textarea autoFocus={!start} aria-label="Text" placeholder="Write something" value={d.text} maxLength={50000} rows={10} onChange={e => change({ text: e.target.value })} className="mt-2 w-full resize-none bg-transparent text-[16px] leading-relaxed outline-none placeholder:text-current placeholder:opacity-60" />}
			</div>
			<div className="mt-3 flex items-center gap-1">
				<button type="button" onClick={d.list ? toText : toList} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[14px] font-medium text-fg-2 hover:bg-surface-3">{d.list ? <><Text className="h-[18px] w-[18px]" />Plain text</> : <><ListChecks className="h-[18px] w-[18px]" />Make a list</>}</button>
				<button type="button" aria-pressed={d.pinned} aria-label="Keep at the top" onClick={() => change({ pinned: !d.pinned })} className={cn(tool, 'ml-auto', d.pinned && 'bg-pick text-on-pick hover:bg-pick')}><Pin className="h-[18px] w-[18px]" /></button>
				{(at.current || start) && <button type="button" aria-label="Delete the note" onClick={() => setSure(true)} className={tool}><Trash2 className="h-[18px] w-[18px]" /></button>}
			</div>
			<div role="radiogroup" aria-label="Colour" className="mt-1 flex">{COLORS.map(([c, name]) => <button key={name} type="button" role="radio" aria-checked={d.color === c} aria-label={name} onClick={() => change({ color: c })} className="grid h-11 w-11 place-items-center"><span className={cn('grid h-7 w-7 place-items-center rounded-full ring-1 ring-inset ring-line-strong', c ? `area area-${c}` : 'bg-surface-2', d.color === c && 'ring-2 ring-brand-500')}>{d.color === c && <Check className="h-4 w-4" aria-hidden />}</span></button>)}</div>
		</Sheet>
	);
}
