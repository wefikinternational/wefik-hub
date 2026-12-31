'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, Sun, Moon, Monitor, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useNavGroups } from '@/lib/nav';
import { useTheme, ThemePref } from '@/lib/theme';
import { cn } from '@/lib/utils';
import NotificationDropdown from '../ui/NotificationDropdown';
import { openCommandPalette } from './CommandPalette';

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** WEFIK logo mark (two-tone green "W"), traced from the brand file. */
export function BrandMark({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 648 373" className={cn('w-auto shrink-0', className ?? 'h-[18px]')} role="img" aria-label="WEFIK">
			<path fill="#a3e635" d="M-10.6 -8.7Q-19.5 -31.0 -0.7 -16.0L484.5 371.0L313.4 272.9L147.4 362.0Q139.5 366.3 136.2 357.9Z" />
			<path fill="#51731a" d="M630.6 -2.2Q662.3 -19.2 648.5 14.0L509.5 348.5Q500.3 370.7 482.0 355.1L282.0 185.0Z" />
		</svg>
	);
}

export function Brand({ className }: { className?: string }) {
	return (
		<span className={cn('flex items-center gap-2 whitespace-nowrap text-[17px] text-fg', className)}>
			<BrandMark /><span><b className="font-semibold">WEFIK</b> <span className="text-fg-muted">HR</span></span>
		</span>
	);
}

/** Bar on top of every signed-in page: logo, search, messages and the person's own menu. */
export default function AppHeader() {
	const { user, logout } = useAuth();
	const { displayRole, account } = useNavGroups();
	const { pref, setPref } = useTheme();
	const [menu, setMenu] = useState(false);
	const [mac, setMac] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setMac(isMac());
		const close = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
		const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
		document.addEventListener('pointerdown', close);
		document.addEventListener('keydown', esc);
		return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
	}, []);

	const initials = user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) ?? 'U';
	const themes: { value: ThemePref; label: string; icon: any }[] = [
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'system', label: 'Auto', icon: Monitor },
	];
	const row = 'flex h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] text-fg-2 transition-colors hover:bg-surface-3';
	const round = 'grid h-11 w-11 place-items-center rounded-full text-fg-2 transition-colors hover:bg-surface-3';

	return (
		<header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center gap-2 bg-canvas/85 pl-4 pr-2 backdrop-blur-xl sm:pr-4 lg:pl-7">
			<Link href="/dashboard" className="mr-auto rounded-lg md:mr-0 lg:w-[211px]"><Brand /></Link>
			<button onClick={openCommandPalette} className="mr-auto hidden h-11 w-full max-w-[440px] items-center gap-3 rounded-full bg-surface pl-4 pr-3 text-[15px] text-fg-muted transition-colors hover:bg-surface-3 md:ml-4 md:flex lg:ml-0">
				<Search className="h-[18px] w-[18px]" aria-hidden />
				<span className="flex-1 text-left">Search pages and actions</span>
				<kbd className="kbd">{mac ? '⌘ K' : 'Ctrl K'}</kbd>
			</button>
			<button onClick={openCommandPalette} className={cn(round, 'md:hidden')} aria-label="Search"><Search className="h-[21px] w-[21px]" /></button>
			<NotificationDropdown />
			<div className="relative" ref={ref}>
				<button onClick={() => setMenu(m => !m)} className="grid h-11 w-11 place-items-center rounded-full" aria-label="Your account" aria-expanded={menu}>
					{user?.profilePhoto
						? <img src={user.profilePhoto} alt="" className="h-9 w-9 rounded-full object-cover" />
						: <span className="grid h-9 w-9 place-items-center rounded-full bg-main text-[13px] font-semibold text-on-main">{initials}</span>}
				</button>
				{menu && (
					<div className="absolute right-0 z-[120] mt-2 w-72 origin-top-right animate-scale-up rounded-2xl bg-surface p-2 shadow-xl">
						<div className="px-3 pb-3 pt-2">
							<p className="truncate text-[16px] font-semibold text-fg">{user?.name}</p>
							{user?.email !== user?.name && <p className="truncate text-[13px] text-fg-muted">{user?.email}</p>}
							<p className="text-[13px] text-fg-muted">{displayRole}</p>
						</div>
						{account.map(i => <Link key={i.href} href={i.href} onClick={() => setMenu(false)} className={row}><i.icon className="h-5 w-5 text-fg-subtle" strokeWidth={1.8} />{i.label}</Link>)}
						<div className="my-2 grid grid-cols-3 gap-1 rounded-full bg-surface-3 p-1" role="group" aria-label="Colours">
							{themes.map(t => (
								<button key={t.value} onClick={() => setPref(t.value)} aria-pressed={pref === t.value}
									className={cn('flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium transition-colors', pref === t.value ? 'bg-pick text-on-pick' : 'text-fg-muted hover:text-fg')}>
									<t.icon className="h-4 w-4" />{t.label}
								</button>
							))}
						</div>
						<button onClick={() => { setMenu(false); logout(); }} className={row}><LogOut className="h-5 w-5 text-fg-subtle" strokeWidth={1.8} />Sign out</button>
					</div>
				)}
			</div>
		</header>
	);
}
