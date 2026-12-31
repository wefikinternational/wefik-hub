'use client';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowUpRight, ChevronRight, Copy, Eye, EyeOff, FileText, KeyRound, Link2, Lock, LockOpen, Plus, RefreshCw, Search, ShieldCheck, StickyNote } from 'lucide-react';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import { Btn, buttonClasses, EmptyState, Progress, Skeleton, Tabs } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { Audience, AudiencePicker, data, field, Field, FileIcon, FilePick, host, hubForm, HubFile, openFile, Pills, sizeText, useIsHr } from './kit';
import { lockVault, makePassword, unlockVault, useVaultKey, vaultHeaders } from './vaultKey';

type Kind = 'PASSWORD' | 'DOCUMENT' | 'LINK' | 'NOTE';
type Item = { id: string; kind: Kind; title: string; file: HubFile | null; updatedAt: string; audience?: Audience; audienceText?: string; opened?: number };
type Open = Item & { username?: string; password?: string; url?: string; text?: string };
type List = { mine: Item[]; company: Item[]; used: number; limit: number; files: boolean };
const KINDS: Record<Kind, [string, any, string]> = { PASSWORD: ['Password', KeyRound, 'area-time'], DOCUMENT: ['Document', FileText, 'area-leave'], LINK: ['Link', Link2, 'area-people'], NOTE: ['Secret note', StickyNote, 'area-pay'] };
const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast.success(`${what} copied`); } catch { toast.error('Copying is not possible here'); } };

export default function Vault() {
	const hr = useIsHr(), key = useVaultKey();
	const { data: v } = useQuery<List>({ queryKey: ['vault'], queryFn: () => api.get('/hub/vault').then(data) });
	const [tab, setTab] = useState<'mine' | 'company'>('mine'), [find, setFind] = useState(''), [open, setOpen] = useState<Item | null>(null), [form, setForm] = useState<true | Open | null>(null);
	useEffect(() => () => lockVault(), []);
	const list = useMemo(() => (v?.[tab] ?? []).filter(i => `${i.title} ${KINDS[i.kind][0]} ${i.audienceText ?? ''}`.toLowerCase().includes(find.trim().toLowerCase())), [v, tab, find]);
	return (
		<div>
			<Topbar title="Vault" subtitle="Passwords, documents and links, kept safe." actions={<Btn size="lg" onClick={() => setForm(true)}><Plus className="h-[18px] w-[18px]" />Add</Btn>} />
			<div className="max-w-3xl space-y-4 px-4 pb-8 pt-3 sm:px-6">
				<div className="flex flex-wrap items-center gap-3"><Tabs value={tab} onChange={v => setTab(v)} items={[{ value: 'mine', label: 'Mine', count: v?.mine.length }, { value: 'company', label: hr ? 'Shared by HR' : 'From WEFIK', count: v?.company.length }]} />
					{key && <button type="button" onClick={lockVault} className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[14px] font-medium text-brand-600 hover:bg-surface-3"><LockOpen className="h-4 w-4" aria-hidden />Close the vault</button>}</div>
				{(v?.[tab].length ?? 0) > 5 && <label className="relative block"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Search" aria-label="Search the vault" className="h-12 w-full rounded-full bg-surface pl-11 pr-4 text-[16px] text-fg outline-none focus-visible:ring-2 focus-visible:ring-brand-500" /></label>}
				{!v ? <Skeleton className="h-72 rounded-2xl" /> : list.length === 0 ? <div className="rounded-2xl bg-surface"><EmptyState icon={<Lock className="h-6 w-6" />} title={find ? 'Nothing found' : tab === 'mine' ? 'Your vault is empty' : 'Nothing here yet'} description={find ? undefined : tab === 'mine' ? 'Keep your passwords, ID papers and important links here.' : hr ? 'Add something and choose who gets it: a person, a department or everyone.' : 'What HR adds for you will be here.'} /></div>
					: <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{list.map(i => { const [name, Icon, area] = KINDS[i.kind]; return <li key={i.id}><button type="button" onClick={() => setOpen(i)} className="flex min-h-[72px] w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5"><span className={cn('area grid h-11 w-11 shrink-0 place-items-center rounded-2xl', area)}><Icon className="h-5 w-5" aria-hidden /></span><span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-medium text-fg">{i.title}</span><span className="block truncate text-[14px] text-fg-muted">{[name, i.audienceText && `for ${i.audienceText}`, i.file && sizeText(i.file.size)].filter(Boolean).join(', ')}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-fg-subtle" aria-hidden /></button></li>; })}</ul>}
				{v && tab === 'mine' && <div className="rounded-2xl bg-surface px-5 py-4 text-[15px] text-fg-muted sm:px-6">
					<p className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden /><span>Only you see what is in here, not HR and not your manager. For bank and personal money passwords, a password app on your own phone is the better place.</span></p>
					{v.used > 0 && <div className="mt-3 flex items-center gap-3"><Progress pct={(v.used / v.limit) * 100} /><span className="shrink-0 text-[14px]">{sizeText(v.used)} of {sizeText(v.limit).replace('.0', '')}</span></div>}
				</div>}
			</div>
			{open && !form && (open.kind === 'LINK' || key ? <ItemSheet item={open} own={tab === 'mine'} onClose={() => setOpen(null)} onEdit={setForm} /> : <Unlock title={open.title} onClose={() => setOpen(null)} />)}
			{form && <ItemForm start={form === true ? undefined : form} own={form === true ? undefined : tab === 'mine'} company={form === true && tab === 'company'} files={v?.files !== false} onClose={saved => { setForm(null); if (form !== true && saved) setOpen(null); }} />}
		</div>
	);
}

function Unlock({ title, onClose }: { title: string; onClose: () => void }) {
	const [p, setP] = useState('');
	const go = useMutation({ mutationFn: () => unlockVault(p), onError: () => setP('') });
	return (
		<Sheet title="Open your vault" text={`Type your login password to see “${title}”. The vault stays open for ten minutes.`} onClose={onClose} footer={<Btn size="lg" type="submit" form="unlock" disabled={!p || go.isPending}>{go.isPending ? 'One moment' : 'Open'}</Btn>}>
			<form id="unlock" onSubmit={e => { e.preventDefault(); if (p && !go.isPending) go.mutate(); }}><Field label="Your login password"><input autoFocus type="password" autoComplete="current-password" value={p} onChange={e => setP(e.target.value)} className={cn(field, 'h-12')} /></Field></form>
		</Sheet>
	);
}

function ItemSheet({ item, own, onClose, onEdit }: { item: Item; own: boolean; onClose: () => void; onEdit: (o: Open) => void }) {
	const hr = useIsHr(), qc = useQueryClient(), may = own || hr;
	const [show, setShow] = useState(false), [view, setView] = useState<'item' | 'delete' | 'opens'>('item');
	// Never kept after the sheet is closed.
	const q = useQuery<Open>({ queryKey: ['vault-open', item.id], queryFn: () => api.get(`/hub/vault/${item.id}/open`, { headers: vaultHeaders() }).then(data), gcTime: 0, staleTime: 0, refetchOnWindowFocus: false, retry: false });
	const opens = useQuery<{ id: string; name: string; at: string }[]>({ queryKey: ['vault-opens', item.id], queryFn: () => api.get(`/hub/vault/${item.id}/opens`).then(data), enabled: view === 'opens' });
	const remove = useMutation({ mutationFn: () => api.delete(`/hub/vault/${item.id}`), onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['vault'] }); onClose(); } });
	// A password on the screen hides itself again.
	useEffect(() => { if (!show) return; const t = setTimeout(() => setShow(false), 30_000); return () => clearTimeout(t); }, [show]);
	const o = q.data, act = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-2 hover:bg-surface-4';
	const Row = ({ label, value, children }: { label: string; value: React.ReactNode; children?: React.ReactNode }) => <div className="flex min-h-16 items-center gap-1 rounded-2xl bg-surface-3 py-2 pl-4 pr-1.5"><div className="min-w-0 flex-1"><p className="text-[13px] text-fg-muted">{label}</p><div className="break-all text-[16px] text-fg">{value}</div></div>{children}</div>;
	if (view === 'delete') return <Sheet title={`Delete “${item.title}”?`} text={own ? 'It is gone for good.' : 'It is gone for everybody who had it.'} onClose={onClose} footer={<><Btn size="lg" variant="secondary" onClick={() => setView('item')}>Keep it</Btn><Btn size="lg" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Delete</Btn></>} />;
	if (view === 'opens') return <Sheet title="Who opened it" text={item.title} onClose={onClose} footer={<Btn size="lg" variant="secondary" onClick={() => setView('item')}>Back</Btn>}>{!opens.data ? <Skeleton className="h-32 rounded-2xl" /> : opens.data.length === 0 ? <p className="text-[15px] text-fg-muted">Nobody has opened it yet.</p> : <ul className="divide-y divide-line">{opens.data.map(x => <li key={x.id} className="flex min-h-13 items-center justify-between gap-4 text-[16px] text-fg">{x.name}<span className="text-[14px] text-fg-muted">{format(new Date(x.at), 'd MMM, h:mm a')}</span></li>)}</ul>}</Sheet>;
	return (
		<Sheet title={item.title} text={`${KINDS[item.kind][0]}, changed ${format(new Date(item.updatedAt), 'd MMMM yyyy')}`} onClose={onClose}>
			{q.isError ? <p className="text-[15px] text-fg-muted">This cannot be opened. Close the vault and try again.</p> : !o ? <Skeleton className="h-32 rounded-2xl" /> : <div className="space-y-2.5">
				{o.username && <Row label="User name" value={o.username}><button type="button" aria-label="Copy the user name" onClick={() => copy(o.username!, 'User name')} className={act}><Copy className="h-[18px] w-[18px]" /></button></Row>}
				{o.password && <Row label="Password" value={<span className="font-mono">{show ? o.password : '••••••••••'}</span>}><button type="button" aria-label={show ? 'Hide the password' : 'Show the password'} onClick={() => setShow(!show)} className={act}>{show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button><button type="button" aria-label="Copy the password" onClick={() => copy(o.password!, 'Password')} className={act}><Copy className="h-[18px] w-[18px]" /></button></Row>}
				{o.file && <button type="button" onClick={() => openFile(`/hub/vault/${item.id}/file`, o.file!, vaultHeaders()).catch(() => toast.error('The file cannot be opened right now'))} className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface-3 px-4 text-left hover:bg-surface-4"><FileIcon mime={o.file.mime} /><span className="min-w-0 flex-1 truncate text-[16px] font-medium text-fg">{o.file.name}</span><span className="text-[14px] text-fg-muted">{sizeText(o.file.size)}</span></button>}
				{o.text && <div className="rounded-2xl bg-surface-3 px-4 py-3"><p className="text-[13px] text-fg-muted">Note</p><p className="whitespace-pre-wrap break-words text-[16px] text-fg">{o.text}</p></div>}
				{o.url && <a href={o.url} target="_blank" rel="noopener noreferrer" className={cn(buttonClasses('primary', 'lg'), 'w-full')}>Open {host(o.url)}<ArrowUpRight className="h-[18px] w-[18px]" aria-hidden /></a>}
				{!own && hr && <button type="button" onClick={() => setView('opens')} className="flex w-full items-center justify-between gap-4 pt-3 text-left text-[15px]"><span className="text-fg-muted">For {item.audienceText}</span><span className="font-medium text-brand-600">Who opened it</span></button>}
				{may && <div className="flex gap-2 pt-3"><Btn variant="secondary" onClick={() => onEdit({ ...item, ...o })}>Change</Btn><Btn variant="outline-danger" onClick={() => setView('delete')}>Delete</Btn></div>}
			</div>}
		</Sheet>
	);
}

function ItemForm({ start, own, company, files: canFiles, onClose }: { start?: Open; own?: boolean; company?: boolean; files: boolean; onClose: (saved?: boolean) => void }) {
	const hr = useIsHr(), qc = useQueryClient();
	const [kind, setKind] = useState<Kind>(start?.kind ?? 'PASSWORD'), [f, setF] = useState({ title: start?.title ?? '', username: start?.username ?? '', password: start?.password ?? '', url: start?.url ?? '', text: start?.text ?? '' });
	const [who, setWho] = useState<'ME' | 'OTHERS'>(company ? 'OTHERS' : 'ME'), [audience, setAudience] = useState<Audience>(start?.audience ?? { kind: 'PERSON', targets: [] }), [files, setFiles] = useState<File[]>([]), [show, setShow] = useState(false);
	const set = (x: Partial<typeof f>) => setF(o => ({ ...o, ...x })), shared = start ? !own : who === 'OTHERS';
	const save = useMutation({
		mutationFn: (): Promise<any> => { const body = hubForm({ ...f, kind, company: shared, audience: shared ? audience : undefined }, files), o = { headers: vaultHeaders(), timeout: 120_000 }; return start ? api.patch(`/hub/vault/${start.id}`, body, o) : api.post('/hub/vault', body, o); },
		onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['vault'] }); onClose(true); },
	});
	const ready = f.title.trim() && (kind !== 'PASSWORD' || f.password) && (kind !== 'LINK' || f.url.trim()) && (kind !== 'NOTE' || f.text.trim()) && (kind !== 'DOCUMENT' || start || files.length) && (!shared || audience.kind === 'ALL' || audience.targets.length);
	return (
		<Sheet wide title={start ? 'Change it' : 'Add to the vault'} onClose={() => onClose()} footer={<Btn size="lg" disabled={!ready || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'One moment' : 'Save'}</Btn>}>
			<div className="space-y-5">
				{!start && <Pills label="What is it?" value={kind} set={v => setKind(v)} items={(Object.keys(KINDS) as Kind[]).filter(k => canFiles || k !== 'DOCUMENT').map(k => [k, KINDS[k][0]] as const)} cols="grid-cols-2 sm:grid-cols-4" />}
				<Field label="Name"><input value={f.title} maxLength={120} placeholder={{ PASSWORD: 'Company email', DOCUMENT: 'PAN card', LINK: 'Team folder', NOTE: 'Wi-Fi at the office' }[kind]} onChange={e => set({ title: e.target.value })} className={cn(field, 'h-12')} /></Field>
				{kind === 'PASSWORD' && <>
					<Field label="User name or email"><input value={f.username} maxLength={300} autoComplete="off" autoCapitalize="none" onChange={e => set({ username: e.target.value })} className={cn(field, 'h-12')} /></Field>
					<div><Field label="Password"><span className="relative block"><input type={show ? 'text' : 'password'} value={f.password} maxLength={1000} autoComplete="new-password" onChange={e => set({ password: e.target.value })} className={cn(field, 'h-12 pr-14 font-mono')} /></span></Field>
						<div className="mt-2 flex flex-wrap gap-2"><Btn variant="secondary" onClick={() => { set({ password: makePassword() }); setShow(true); }}><RefreshCw className="h-4 w-4" />Make a strong one</Btn>{f.password && <Btn variant="ghost" onClick={() => setShow(!show)}>{show ? <><EyeOff className="h-4 w-4" />Hide</> : <><Eye className="h-4 w-4" />Show</>}</Btn>}</div></div>
				</>}
				{(kind === 'PASSWORD' || kind === 'LINK') && <Field label={kind === 'LINK' ? 'Link' : 'Website'}><input type="url" inputMode="url" placeholder="https://" value={f.url} onChange={e => set({ url: e.target.value })} className={cn(field, 'h-12')} /></Field>}
				{kind === 'DOCUMENT' && <div>{start?.file && !files.length && <p className="mb-2 text-[15px] text-fg-muted">Now: {start.file.name}</p>}<FilePick files={files} set={setFiles} max={1} label={start ? 'Choose another file' : 'Choose the file'} /></div>}
				<Field label={kind === 'NOTE' ? 'Text' : 'Note'}><textarea rows={kind === 'NOTE' ? 6 : 2} maxLength={20000} value={f.text} onChange={e => set({ text: e.target.value })} className={cn(field, 'py-3')} /></Field>
				{hr && !start && <div><p className="mb-2 text-[15px] font-medium text-fg">Whose is it?</p><Pills label="Whose is it?" value={who} set={v => setWho(v)} items={[['ME', 'Only mine'], ['OTHERS', 'For others']]} /></div>}
				{shared && <AudiencePicker value={audience} set={setAudience} label="Who gets it?" />}
				{shared && <p className="text-[14px] text-fg-muted">They can open it but not change it. When somebody leaves WEFIK, it disappears from their vault. Change shared passwords then too.</p>}
			</div>
		</Sheet>
	);
}
