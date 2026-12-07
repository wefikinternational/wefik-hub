'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Menu, Search, Sun, Moon, Monitor, Settings, LogOut, ChevronDown } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useLayout } from '@/lib/LayoutContext';
import { useNavGroups } from '@/lib/nav';
import { useTheme, ThemePref } from '@/lib/theme';
import { cn } from '@/lib/utils';
import NotificationDropdown from '../ui/NotificationDropdown';
import { openCommandPalette } from './CommandPalette';

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** WEFIK logo mark (two-tone green "W"), traced from the brand file. */
export function BrandMark({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 648 373" className={cn('h-6 w-auto shrink-0', className)} role="img" aria-label="WEFIK">
			<path fill="#a3e635" d="M-10.6 -8.7Q-19.5 -31.0 -0.7 -16.0L484.5 371.0L313.4 272.9L147.4 362.0Q139.5 366.3 136.2 357.9Z" />
			<path fill="#51731a" d="M630.6 -2.2Q662.3 -19.2 648.5 14.0L509.5 348.5Q500.3 370.7 482.0 355.1L282.0 185.0Z" />
		</svg>
	);
}

/** Full-width bar on top of every signed-in page. */
export default function AppHeader() {
	const { user, logout } = useAuth();
	const { setSidebarOpen } = useLayout();
	const { displayRole } = useNavGroups();
	const { pref, setPref, resolved, toggle } = useTheme();
	const [menu, setMenu] = useState(false);
	const [mac, setMac] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setMac(isMac());
		const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
		document.addEventListener('mousedown', close);
		return () => document.removeEventListener('mousedown', close);
	}, []);

	const initials = user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) ?? 'U';
	const themes: { value: ThemePref; label: string; icon: any }[] = [
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'system', label: 'System', icon: Monitor },
	];

	return (
		<header className="fixed top-0 inset-x-0 h-14 z-50 bg-canvas/85 backdrop-blur-md border-b border-line flex items-center">
			{/* Logo column lines up with the sidebar */}
			<div className="flex items-center gap-2 h-full px-4 lg:w-[240px] shrink-0 lg:border-r border-line">
				<button onClick={() => setSidebarOpen(true)} className="lg:hidden p-1.5 -ml-1.5 mr-1 rounded-full text-fg-muted hover:text-fg hover:bg-surface-3 transition-colors" aria-label="Open menu">
					<Menu className="w-5 h-5" />
				</button>
				<Link href="/dashboard" className="flex items-center gap-2.5">
					<BrandMark />
					<span className="text-[15px] font-semibold tracking-[0.08em] uppercase text-fg">Wefik<span className="brand-script text-[#51731a] dark:text-[#a3e635]">HR</span></span>
				</Link>
			</div>

			<div className="flex-1 flex items-center justify-end gap-1.5 px-3 sm:px-5 min-w-0">
				<button
					onClick={openCommandPalette}
					className="hidden md:flex items-center gap-2.5 h-9 w-72 pl-3.5 pr-2 rounded-full border border-line bg-surface text-fg-subtle text-[13px] hover:border-line-strong hover:text-fg-muted transition-colors mr-auto ml-2"
				>
					<Search className="w-4 h-4" />
					<span className="flex-1 text-left">Search pages and actions</span>
					<span className="flex gap-0.5"><kbd className="kbd">{mac ? '⌘' : 'Ctrl'}</kbd><kbd className="kbd">K</kbd></span>
				</button>
				<button onClick={openCommandPalette} className="md:hidden w-9 h-9 flex items-center justify-center rounded-full text-fg-muted hover:text-fg hover:bg-surface-3 transition-colors" aria-label="Search">
					<Search className="w-4 h-4" />
				</button>
				<button
					onClick={toggle}
					className="w-9 h-9 flex items-center justify-center rounded-full border border-line text-fg-muted hover:text-fg hover:border-line-strong transition-colors"
					aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
					title={resolved === 'dark' ? 'Light theme' : 'Dark theme'}
				>
					{resolved === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
				</button>
				<NotificationDropdown />

				<div className="relative ml-1" ref={ref}>
					<button
						onClick={() => setMenu(m => !m)}
						className="flex items-center gap-2 h-9 pl-1 pr-3 rounded-full border border-line bg-surface hover:border-line-strong transition-colors"
						aria-label="Account menu"
						aria-expanded={menu}
					>
						{user?.profilePhoto ? (
							<img src={user.profilePhoto} alt="" className="w-7 h-7 rounded-full object-cover" />
						) : (
							<span className="w-7 h-7 rounded-full bg-brand-500 text-white text-[11px] font-semibold flex items-center justify-center">{initials}</span>
						)}
						<span className="hidden lg:block text-[13px] text-fg-2 max-w-[140px] truncate">{user?.name}</span>
						<ChevronDown className={cn('w-3.5 h-3.5 text-fg-subtle transition-transform', menu && 'rotate-180')} />
					</button>

					{menu && (
						<div className="absolute right-0 mt-2 w-64 bg-surface rounded-xl border border-line shadow-lg p-1.5 z-[120] animate-scale-up origin-top-right">
							<div className="px-3 py-2.5">
								<p className="text-sm font-medium text-fg truncate">{user?.name}</p>
								<p className="text-xs text-fg-muted truncate">{user?.email}</p>
								<p className="eyebrow mt-2">{displayRole}</p>
							</div>
							<div className="h-px bg-line my-1" />
							<div className="px-3 py-2">
								<p className="eyebrow mb-2">Theme</p>
								<div className="grid grid-cols-3 gap-1 p-1 rounded-full border border-line bg-surface-2">
									{themes.map(t => (
										<button key={t.value} onClick={() => setPref(t.value)}
											className={cn('flex items-center justify-center gap-1 h-7 rounded-full text-xs transition-colors',
												pref === t.value ? 'bg-fg text-canvas' : 'text-fg-muted hover:text-fg')}>
											<t.icon className="w-3.5 h-3.5" />{t.label}
										</button>
									))}
								</div>
							</div>
							<div className="h-px bg-line my-1" />
							<Link href="/profile/settings" onClick={() => setMenu(false)}
								className="flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] text-fg-2 hover:bg-surface-3 transition-colors">
								<Settings className="w-4 h-4 text-fg-subtle" /> Account settings
							</Link>
							<button onClick={() => { setMenu(false); logout(); }}
								className="w-full flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] text-red-600 hover:bg-red-50 transition-colors">
								<LogOut className="w-4 h-4" /> Sign out
							</button>
						</div>
					)}
				</div>
			</div>
		</header>
	);
}
