'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Sun, Moon, Monitor, LogOut, Settings, CornerDownLeft, ArrowRight } from 'lucide-react';
import { useNavGroups } from '@/lib/nav';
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

/** Cmd/Ctrl+K: jump to any page the user can see, switch theme, sign out. */
export default function CommandPalette() {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [index, setIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const router = useRouter();
	const { visibleGroups, itemLabel } = useNavGroups();
	const { setPref } = useTheme();
	const { logout } = useAuth();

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
		if (open) { setQuery(''); setIndex(0); }
	}, [open]);

	const commands = useMemo<Command[]>(() => {
		const close = () => setOpen(false);
		const nav: Command[] = visibleGroups.flatMap(g => g.items.map(i => ({
			id: i.href, label: itemLabel(i), group: g.label, icon: i.icon, hint: g.label,
			run: () => { close(); router.push(i.href); },
		})));
		return [
			...nav,
			{ id: 'theme-light', label: 'Switch to light theme', group: 'Preferences', icon: Sun, run: () => { setPref('light'); close(); } },
			{ id: 'theme-dark', label: 'Switch to dark theme', group: 'Preferences', icon: Moon, run: () => { setPref('dark'); close(); } },
			{ id: 'theme-system', label: 'Use system theme', group: 'Preferences', icon: Monitor, run: () => { setPref('system'); close(); } },
			{ id: 'account', label: 'Account settings', group: 'Account', icon: Settings, run: () => { close(); router.push('/profile/settings'); } },
			{ id: 'logout', label: 'Sign out', group: 'Account', icon: LogOut, run: () => { close(); logout(); } },
		];
	}, [visibleGroups, itemLabel, router, setPref, logout]);

	const results = useMemo(() => {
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
			<div className="relative w-full max-w-xl bg-surface border border-line rounded-xl shadow-2xl overflow-hidden animate-scale-up" onKeyDown={onKeyDown}>
				<div className="flex items-center gap-3 px-4 h-12 border-b border-line">
					<Search className="w-4 h-4 text-fg-subtle shrink-0" />
					<input
						ref={inputRef}
						autoFocus
						value={query}
						onChange={e => setQuery(e.target.value)}
						placeholder="Search pages and actions…"
						className="flex-1 bg-transparent outline-none text-[14px] text-fg placeholder:text-fg-subtle"
						aria-label="Search"
					/>
					<kbd className="kbd">Esc</kbd>
				</div>
				<div ref={listRef} className="max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
					{results.length === 0 && (
						<div className="py-10 text-center text-sm text-fg-muted">No results for “{query}”</div>
					)}
					{groups.map(g => (
						<div key={g.name} className="mb-1 last:mb-0">
							<p className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-fg-subtle">{g.name}</p>
							{g.items.map(({ c, i }) => (
								<button
									key={c.id}
									data-idx={i}
									onMouseMove={() => setIndex(i)}
									onClick={() => c.run()}
									className={cn('w-full flex items-center gap-3 px-2.5 h-9 rounded-md text-left text-[13px] transition-colors',
										i === index ? 'bg-surface-3 text-fg' : 'text-fg-2')}
								>
									<c.icon className={cn('w-4 h-4 shrink-0', i === index ? 'text-brand-600 dark:text-brand-400' : 'text-fg-subtle')} strokeWidth={1.9} />
									<span className="flex-1 truncate">{c.label}</span>
									{i === index && <ArrowRight className="w-3.5 h-3.5 text-fg-subtle" />}
								</button>
							))}
						</div>
					))}
				</div>
				<div className="flex items-center gap-4 px-4 h-9 border-t border-line bg-surface-2 text-[11px] text-fg-subtle">
					<span className="flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> to move</span>
					<span className="flex items-center gap-1"><kbd className="kbd"><CornerDownLeft className="w-2.5 h-2.5" /></kbd> to open</span>
				</div>
			</div>
		</div>
	);
}
