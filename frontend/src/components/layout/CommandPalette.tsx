'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Sun, Moon, Monitor, LogOut, Settings, CornerDownLeft, ArrowRight, CalendarPlus, UserPlus, UserRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { useNavGroups } from '@/lib/nav';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import { useTheme } from '@/lib/theme';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

const OPEN_EVENT = 'wefik:open-command-palette';
export const openCommandPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

interface Command {
	id: string;
	label: string;
	group: string;
	icon: any;
	hint?: string;
	run: () => void;
}

/** Cmd/Ctrl+K: find a person, open a page, start an action, switch theme, sign out. */
export default function CommandPalette() {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [index, setIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const router = useRouter();
	const { visibleGroups, itemLabel } = useNavGroups();
	const { setPref } = useTheme();
	const { logout, user } = useAuth();
	const { canManageEmployees, permissions, isOrgAdmin } = useEffectiveRole();
	const seesPeople = isOrgAdmin || permissions.some(p => ['employees:view', 'employees:view_team'].includes(p));
	const [asked, setAsked] = useState('');
	useEffect(() => { const t = setTimeout(() => setAsked(query.trim()), 250); return () => clearTimeout(t); }, [query]);
	const people = useQuery({
		queryKey: ['find-people', asked],
		queryFn: () => api.get('/employees', { params: { search: asked, limit: 6 } }).then(r => { const d = r.data.data?.data ?? r.data.data ?? r.data; return Array.isArray(d) ? d : []; }),
		enabled: open && seesPeople && asked.length > 1,
		staleTime: 60_000,
	});

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				setOpen(o => !o);
			}
		};
		const onOpen = () => setOpen(true);
		window.addEventListener('keydown', onKey);
		window.addEventListener(OPEN_EVENT, onOpen);
		return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN_EVENT, onOpen); };
	}, []);

	useEffect(() => {
		// Emptied on closing, so that the next search starts clean from the first key.
		if (!open) { setQuery(''); setIndex(0); }
	}, [open]);

	const commands = useMemo<Command[]>(() => {
		const close = () => setOpen(false);
		const nav: Command[] = visibleGroups.flatMap(g => g.items.map(i => ({
			id: i.href, label: itemLabel(i), group: g.label, icon: i.icon, hint: g.label,
			run: () => { close(); router.push(i.href); },
		})));
		const go = (href: string) => () => { close(); if (window.location.pathname === href.split('?')[0]) window.location.assign(href); else router.push(href); };
		const actions: Command[] = [
			...(user?.employeeId ? [{ id: 'ask-leave', label: 'Ask for leave', group: 'Do', icon: CalendarPlus, run: go('/leaves?ask') }] : []),
			...(canManageEmployees ? [{ id: 'add-employee', label: 'Add an employee', group: 'Do', icon: UserPlus, run: go('/employees?add') }] : []),
		];
		return [
			...actions,
			...nav,
			{ id: 'theme-light', label: 'Switch to light theme', group: 'Preferences', icon: Sun, run: () => { setPref('light'); close(); } },
			{ id: 'theme-dark', label: 'Switch to dark theme', group: 'Preferences', icon: Moon, run: () => { setPref('dark'); close(); } },
			{ id: 'theme-system', label: 'Use system theme', group: 'Preferences', icon: Monitor, run: () => { setPref('system'); close(); } },
			{ id: 'account', label: 'Account settings', group: 'Account', icon: Settings, run: () => { close(); router.push('/profile/settings'); } },
			{ id: 'logout', label: 'Sign out', group: 'Account', icon: LogOut, run: () => { close(); logout(); } },
		];
	}, [visibleGroups, itemLabel, router, setPref, logout, user?.employeeId, canManageEmployees]);

	const found = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return commands;
		const words = q.split(/\s+/);
		return commands
			.map(c => {
				const hay = `${c.label} ${c.group}`.toLowerCase();
				if (!words.every(w => hay.includes(w))) return null;
				const score = c.label.toLowerCase().startsWith(q) ? 0 : c.label.toLowerCase().includes(q) ? 1 : 2;
				return { c, score };
			})
			.filter(Boolean)
			.sort((a, b) => a!.score - b!.score)
			.map(r => r!.c);
	}, [commands, query]);

	// People first: whoever types a name wants the person.
	const results = useMemo<Command[]>(() => {
		const hits: Command[] = query.trim().length > 1 ? (people.data ?? []).map((e: any) => ({
			id: `person-${e.id}`, label: `${e.firstName} ${e.lastName ?? ''}${e.designation?.name ? `, ${e.designation.name}` : ''}`, group: 'People', icon: UserRound,
			run: () => { setOpen(false); router.push(`/employees/${e.id}`); },
		})) : [];
		return [...hits, ...found];
	}, [found, people.data, query, router]);

	useEffect(() => { setIndex(0); }, [query]);
	useEffect(() => {
		listRef.current?.querySelector<HTMLElement>(`[data-idx="${index}"]`)?.scrollIntoView({ block: 'nearest' });
	}, [index]);

	if (!open) return null;

	const onKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(i + 1, results.length - 1)); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)); }
		else if (e.key === 'Enter') { e.preventDefault(); results[index]?.run(); }
		else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
	};

	// Group results while keeping one flat index for keyboard movement.
	const groups: { name: string; items: { c: Command; i: number }[] }[] = [];
	results.forEach((c, i) => {
		const g = groups.find(x => x.name === c.group) ?? (groups.push({ name: c.group, items: [] }), groups[groups.length - 1]);
		g.items.push({ c, i });
	});

	return (
		<div className="fixed inset-0 z-[200] flex items-start justify-center pt-[12vh] px-4" role="dialog" aria-modal="true" aria-label="Command menu">
			<div className="absolute inset-0 bg-black/30 animate-fade-in" style={{ backdropFilter: 'blur(2px)' }} onClick={() => setOpen(false)} />
			<div className="relative w-full max-w-xl bg-surface rounded-3xl shadow-2xl overflow-hidden animate-scale-up" onKeyDown={onKeyDown}>
				<div className="flex items-center h-16 gap-3 px-6">
					<Search className="w-4 h-4 text-fg-subtle shrink-0" />
					<input
						ref={inputRef}
						autoFocus
						value={query}
						onChange={e => setQuery(e.target.value)}
						placeholder={seesPeople ? 'Search people, pages and actions' : 'Search pages and actions'}
						className="flex-1 bg-transparent outline-none text-[18px] text-fg placeholder:text-fg-subtle"
						aria-label="Search"
					/>
					<kbd className="kbd">Esc</kbd>
				</div>
				<div ref={listRef} className="max-h-[min(420px,60vh)] overflow-y-auto p-2.5 pt-0">
					{results.length === 0 && (
						<div className="py-10 text-center text-sm text-fg-muted">No results for “{query}”</div>
					)}
					{groups.map(g => (
						<div key={g.name} className="mb-1 last:mb-0">
							<p className="px-3.5 pt-3 pb-1.5 text-xs font-medium text-fg-muted">{g.name}</p>
							{g.items.map(({ c, i }) => (
								<button
									key={c.id}
									data-idx={i}
									onMouseMove={() => setIndex(i)}
									onClick={() => c.run()}
									className={cn('w-full flex items-center h-11 gap-3 rounded-xl px-3.5 text-left text-[15px] transition-colors',
										i === index ? 'bg-pick text-on-pick' : 'text-fg-2')}
								>
									<c.icon className={cn('w-5 h-5 shrink-0', i === index ? 'text-on-pick' : 'text-fg-subtle')} strokeWidth={1.9} />
									<span className="flex-1 truncate">{c.label}</span>
									{i === index && <ArrowRight className="w-4 h-4" />}
								</button>
							))}
						</div>
					))}
				</div>
				<div className="hidden items-center gap-4 px-6 h-11 bg-surface-2 sm:flex text-2xs text-fg-subtle">
					<span className="flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> to move</span>
					<span className="flex items-center gap-1"><kbd className="kbd"><CornerDownLeft className="w-2.5 h-2.5" /></kbd> to open</span>
				</div>
			</div>
		</div>
	);
}
