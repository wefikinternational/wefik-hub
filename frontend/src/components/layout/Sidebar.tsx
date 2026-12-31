'use client';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useLayout } from '@/lib/LayoutContext';
import { useNavGroups, type NavGroup } from '@/lib/nav';

export { BrandMark, isMac } from './AppHeader';

/** The menu: one entry per area of work. The pages of an area are tabs on the page itself (see Topbar). */
export default function Sidebar() {
	const { menu, activeGroup } = useNavGroups();
	const { sidebarOpen, setSidebarOpen } = useLayout();
	const main = menu.filter(g => g.label !== 'Settings');
	const settings = menu.find(g => g.label === 'Settings');

	const Entry = (g: NavGroup) => {
		const on = activeGroup?.label === g.label;
		return (
			<Link key={g.label} href={g.items[0].href} onClick={() => setSidebarOpen(false)} aria-current={on ? 'page' : undefined}
				className={cn('flex h-11 items-center gap-3.5 rounded-full px-4 text-[15px] transition-colors', on ? 'bg-pick font-semibold text-on-pick' : 'font-medium text-fg-2 hover:bg-surface-3')}>
				<g.icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
				{g.label}
			</Link>
		);
	};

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
			</aside>
		</>
	);
}
