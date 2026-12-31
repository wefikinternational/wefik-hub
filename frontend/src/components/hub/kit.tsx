'use client';
import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, FileText, Image as Picture, Paperclip, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';

export type HubFile = { id: string; name: string; mime: string; size: number };
export type Audience = { kind: 'ALL' | 'TYPE' | 'DEPARTMENT' | 'PERSON'; targets: string[] };
export const ALL: Audience = { kind: 'ALL', targets: [] };
export const TYPES: [string, string][] = [['INTERN', 'Interns'], ['TRAINEE', 'Trainees'], ['PROBATION', 'People on probation'], ['CONTRACT', 'Contract staff'], ['PART_TIME', 'Part-time staff'], ['CONSULTANT', 'Consultants'], ['FULL_TIME', 'Full-time staff']];
export const MAX_FILE = 9 * 1024 * 1024;

export const data = (r: any) => r.data?.data ?? r.data;
export const useIsHr = () => ['ORG_ADMIN', 'HR_MANAGER'].includes(useAuth().user?.role ?? '');
export const fullName = (p: { firstName: string; lastName?: string | null }) => `${p.firstName} ${p.lastName ?? ''}`.trim();
export const sizeText = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** Fields and files in one form, as the hub wants them. */
export const hubForm = (fields: object, files: File[] = []) => { const f = new FormData(); f.append('data', JSON.stringify(fields)); files.forEach(x => f.append('files', x)); return f; };

export const field = 'w-full rounded-2xl bg-surface-3 px-4 text-[16px] text-fg outline-none placeholder:text-fg-subtle focus-visible:ring-2 focus-visible:ring-brand-500';
export const pill = (on: boolean) => cn('min-h-12 rounded-2xl px-3 text-[15px] font-medium transition-colors', on ? 'bg-pick text-on-pick' : 'bg-surface-3 text-fg-2');

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
	return <label className="block"><span className="mb-1.5 block text-[15px] font-medium text-fg">{label}</span>{children}{hint && <span className="mt-1.5 block text-[14px] text-fg-muted">{hint}</span>}</label>;
}

export function Switch({ label, text, on, set }: { label: string; text?: string; on: boolean; set: (v: boolean) => void }) {
	return (
		<div className="flex items-center justify-between gap-4">
			<div><p className="text-[16px] font-medium text-fg">{label}</p>{text && <p className="text-[14px] text-fg-muted">{text}</p>}</div>
			<button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={cn('relative h-8 w-[52px] shrink-0 rounded-full transition-colors', on ? 'bg-[#5d9110] dark:bg-[#7fb526]' : 'bg-line-strong')}><span className={cn('absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} /></button>
		</div>
	);
}

export function Pills<T extends string>({ label, value, set, items, cols = 'grid-cols-2' }: { label: string; value: T; set: (v: T) => void; items: readonly (readonly [T, string])[]; cols?: string }) {
	return <div role="radiogroup" aria-label={label} className={cn('grid gap-2', cols)}>{items.map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => set(k)} className={pill(value === k)}>{name}</button>)}</div>;
}

/** Who something is for: everybody, kinds of staff, departments or single people. */
export function AudiencePicker({ value, set, label = 'Who is it for?', only }: { value: Audience; set: (a: Audience) => void; label?: string; only?: boolean }) {
	const [find, setFind] = useState('');
	const departments = useQuery<any[]>({ queryKey: ['departments', 'hub'], queryFn: () => api.get('/departments').then(data), enabled: value.kind === 'DEPARTMENT' });
	const people = useQuery<any[]>({ queryKey: ['employees-list', 'hub'], queryFn: () => api.get('/employees', { params: { limit: 500 } }).then(r => { const d = r.data.data?.data ?? r.data.data ?? r.data; return Array.isArray(d) ? d : []; }), enabled: value.kind === 'PERSON' });
	const toggle = (id: string) => set({ ...value, targets: value.targets.includes(id) ? value.targets.filter(x => x !== id) : [...value.targets, id] });
	const groups: [string, string][] = value.kind === 'TYPE' ? TYPES : (Array.isArray(departments.data) ? departments.data : []).map(d => [d.id, d.name]);
	const found = useMemo(() => (people.data ?? []).filter(p => ['ACTIVE', 'ON_NOTICE'].includes(p.status ?? 'ACTIVE') && `${fullName(p)} ${p.employeeCode ?? ''} ${p.department?.name ?? ''}`.toLowerCase().includes(find.toLowerCase())).sort((a, b) => +value.targets.includes(b.id) - +value.targets.includes(a.id)), [people.data, find]); // eslint-disable-line react-hooks/exhaustive-deps
	return (
		<div>
			<p className="mb-2 text-[15px] font-medium text-fg">{label}</p>
			{!only && <Pills label={label} value={value.kind} set={k => k !== value.kind && set({ kind: k, targets: [] })} items={[['ALL', 'Everyone'], ['TYPE', 'Kinds of staff'], ['DEPARTMENT', 'Departments'], ['PERSON', 'People']]} />}
			{(value.kind === 'TYPE' || value.kind === 'DEPARTMENT') && <div className="mt-3 flex flex-wrap gap-2">
				{groups.map(([id, name]) => <button key={id} type="button" aria-pressed={value.targets.includes(id)} onClick={() => toggle(id)} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] transition-colors', value.targets.includes(id) ? 'bg-pick font-medium text-on-pick' : 'bg-surface-3 text-fg-2')}>{value.targets.includes(id) && <Check className="h-4 w-4" aria-hidden />}{name}</button>)}
				{value.kind === 'DEPARTMENT' && departments.isSuccess && groups.length === 0 && <p className="text-[15px] text-fg-muted">There are no departments yet.</p>}
			</div>}
			{value.kind === 'PERSON' && <>
				<label className="relative mt-3 block"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a person" aria-label="Find a person" className={cn(field, 'h-12 pl-11')} /></label>
				<ul className="mt-2 max-h-64 overflow-y-auto">
					{people.isLoading && <Skeleton className="h-32 rounded-2xl" />}
					{found.map(p => { const on = value.targets.includes(p.id); return <li key={p.id}><button type="button" aria-pressed={on} onClick={() => toggle(p.id)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-surface-2"><Face p={p} /><span className="min-w-0 flex-1 truncate text-[16px] text-fg">{fullName(p)}</span><span aria-hidden className={cn('grid h-6 w-6 place-items-center rounded-full', on ? 'bg-pick text-on-pick' : 'ring-1 ring-inset ring-line-strong')}>{on && <Check className="h-4 w-4" />}</span></button></li>; })}
				</ul>
			</>}
		</div>
	);
}

export function Face({ p, className }: { p: { firstName: string; lastName?: string | null; profilePhoto?: string | null }; className?: string }) {
	return <img src={p.profilePhoto || getAvatarUrl(fullName(p))} alt="" className={cn('h-10 w-10 shrink-0 rounded-full object-cover', className)} />;
}

/** Choose files; what is too large or too many is said at once and not only after sending. */
export function FilePick({ files, set, max = 5, label = 'Add files or pictures' }: { files: File[]; set: (f: File[]) => void; max?: number; label?: string }) {
	const input = useRef<HTMLInputElement>(null);
	const { data: ready } = useQuery({ queryKey: ['hub-files-ready'], queryFn: () => api.get('/hub/files-ready').then(data).then(d => d.ready as boolean), staleTime: 300_000 });
	const add = (l: FileList | null) => {
		const all = [...(l ?? [])], ok = all.filter(f => f.size <= MAX_FILE);
		if (ok.length < all.length) toast.error('A file can have up to 9 MB');
		if (files.length + ok.length > max) toast.error(max === 1 ? 'One file at a time' : `Up to ${max} files`);
		set((max === 1 && ok.length ? ok : [...files, ...ok]).slice(0, max));
		if (input.current) input.current.value = '';
	};
	if (ready === false) return <p className="rounded-2xl bg-amber-50 px-4 py-3 text-[15px] text-amber-800">Files are not possible yet: Cloudinary is not connected to the server.</p>;
	return (
		<div>
			<input ref={input} type="file" multiple={max > 1} accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.xls,.xlsx,.pptx,.txt,.csv,.zip" onChange={e => add(e.target.files)} className="sr-only" tabIndex={-1} aria-label={label} />
			{files.map((f, i) => <div key={i} className="mb-2 flex min-h-12 items-center gap-3 rounded-2xl bg-surface-3 pl-4 pr-1.5"><FileIcon mime={f.type} /><span className="min-w-0 flex-1 truncate text-[15px] text-fg">{f.name}</span><span className="text-[14px] text-fg-muted">{sizeText(f.size)}</span><button type="button" aria-label={`Remove ${f.name}`} onClick={() => set(files.filter((_, x) => x !== i))} className="grid h-10 w-10 place-items-center rounded-full text-fg-muted hover:bg-surface-4"><X className="h-[18px] w-[18px]" /></button></div>)}
			{(files.length < max) && <button type="button" onClick={() => input.current?.click()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong px-4 text-[15px] font-medium text-fg-2 transition-colors hover:bg-surface-2"><Paperclip className="h-[18px] w-[18px]" aria-hidden />{label}</button>}
		</div>
	);
}
export const FileIcon = ({ mime }: { mime: string }) => (mime.startsWith('image/') ? <Picture className="h-5 w-5 shrink-0 text-fg-muted" aria-hidden /> : <FileText className="h-5 w-5 shrink-0 text-fg-muted" aria-hidden />);

/** Shows pictures and PDFs in a new tab and saves everything else. */
export async function openFile(path: string, f: HubFile, headers?: Record<string, string>) {
	const shown = f.mime === 'application/pdf' || f.mime.startsWith('image/');
	// Phones only allow a new tab at the moment of the tap.
	const tab = shown ? window.open('', '_blank') : null;
	try {
		const r = await api.get(path, { responseType: 'blob', headers });
		const url = URL.createObjectURL(new Blob([r.data], { type: shown ? f.mime : 'application/octet-stream' }));
		if (tab) tab.location.href = url;
		else { const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove(); }
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
	} catch (e) { tab?.close(); throw e; }
}
export function FileList({ files, path }: { files: HubFile[]; path: (id: string) => string }) {
	return <ul className="space-y-2">{files.map(f => <li key={f.id}><button type="button" onClick={() => openFile(path(f.id), f).catch(() => toast.error('The file cannot be opened right now'))} className="flex min-h-13 w-full items-center gap-3 rounded-2xl bg-surface-3 px-4 py-3 text-left transition-colors hover:bg-surface-4"><FileIcon mime={f.mime} /><span className="min-w-0 flex-1 truncate text-[15px] font-medium text-fg">{f.name}</span><span className="text-[14px] text-fg-muted">{sizeText(f.size)}</span></button></li>)}</ul>;
}

/** Plain text with its web addresses made clickable. */
export function Rich({ text, className }: { text: string; className?: string }) {
	return <p className={cn('whitespace-pre-wrap break-words', className)}>{text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g).map((t, i) => (i % 2 ? <a key={i} href={t} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-600 underline underline-offset-2">{t}</a> : t))}</p>;
}
export const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
