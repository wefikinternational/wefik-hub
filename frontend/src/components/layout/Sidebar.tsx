'use client';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useLayout } from '@/lib/LayoutContext';
import { useNavGroups, type NavGroup } from '@/lib/nav';
import { useAuth } from '@/lib/auth';
import { getAvatarUrl } from '@/lib/utils';
import { Settings2 } from 'lucide-react';

export { BrandMark, isMac } from './AppHeader';

/** The menu: one entry per area of work, with the pages of the open one, and the person at the bottom. */
export default function Sidebar() {
	const { menu, account, activeGroup, isActive, itemLabel, displayRole } = useNavGroups();
	const { user } = useAuth();
	const { sidebarOpen, setSidebarOpen } = useLayout();
	const main = menu.filter(g => g.label !== 'Settings');
	const settings = menu.find(g => g.label === 'Settings');

	const Entry = (g: NavGroup) => {
		const on = activeGroup?.label === g.label;
		return (
			<div key={g.label}>
				<Link href={g.items[0].href} onClick={() => setSidebarOpen(false)} aria-current={on && g.items.length === 1 ? 'page' : undefined}
					className={cn('flex h-11 items-center gap-3.5 rounded-full px-4 text-[15px] transition-colors', on ? 'bg-pick font-semibold text-on-pick' : 'font-medium text-fg-2 hover:bg-surface-3')}>
					<g.icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
					{g.label}
				</Link>
				{/* The pages of the open area, so that nothing has to be searched for. */}
				{on && g.items.length > 1 && (
					<ul className="mb-2 mt-1">
						{g.items.map(i => {
							const here = isActive(i.href);
							return (
								<li key={i.href}>
									<Link href={i.href} onClick={() => setSidebarOpen(false)} aria-current={here ? 'page' : undefined}
										className={cn('flex h-9 items-center rounded-full pl-[50px] pr-3 text-[14px] transition-colors hover:bg-surface-3', here ? 'font-semibold text-fg' : 'text-fg-muted')}>{itemLabel(i)}</Link>
								</li>
							);
						})}
					</ul>
				)}
			</div>
		);
	};
	const profile = account.find(i => i.href === '/profile') ?? account.find(i => i.href === '/profile/settings');
	const accountOn = account.some(i => isActive(i.href));

	return (
		<>
			{/* Behind the menu on phones */}
			<div
				className={cn('fixed inset-0 bg-black/40 z-40 lg:hidden transition-opacity duration-200', sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none')}
				onClick={() => setSidebarOpen(false)}
			/>
			<aside
				className={cn(
					'fixed bottom-0 left-0 z-40 flex w-[280px] select-none flex-col bg-sidebar px-3 pb-5 transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:visible lg:top-16 lg:w-[232px] lg:translate-x-0',
					'top-16 pt-3', sidebarOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
				)}>
				<nav className="scrollbar-none flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Main">
					{main.map(Entry)}
					<span className="flex-1" />
					{settings && Entry(settings)}
				</nav>
				{/* The person: profile, and their own settings. */}
				<div className="mt-3 flex items-center gap-1">
					<Link href={profile?.href ?? '/dashboard'} onClick={() => setSidebarOpen(false)} className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-surface-3', accountOn && 'bg-surface-3')}>
						<img src={user?.profilePhoto || getAvatarUrl(user?.name ?? '')} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
						<span className="min-w-0"><span className="block truncate text-[14px] font-semibold text-fg">{user?.name}</span><span className="block truncate text-[13px] text-fg-muted">{profile?.href === '/profile' ? 'My profile' : displayRole}</span></span>
					</Link>
					<Link href="/profile/settings" onClick={() => setSidebarOpen(false)} aria-label="Account settings" title="Account settings" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-2 transition-colors hover:bg-surface-3"><Settings2 className="h-5 w-5" strokeWidth={1.8} /></Link>
				</div>
			</aside>
		</>
	);
}
