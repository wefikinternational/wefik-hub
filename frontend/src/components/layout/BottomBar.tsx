'use client';
import Link from 'next/link';
import { Ellipsis } from 'lucide-react';
import { useLayout } from '@/lib/LayoutContext';
import { useNavGroups } from '@/lib/nav';
import { cn } from '@/lib/utils';

/** Phones and tablets: Home, the next three entries of the person's menu, and the rest under More. */
export default function BottomBar() {
	const { menu, activeGroup } = useNavGroups();
	const { setSidebarOpen } = useLayout();
	const shown = menu.slice(0, 4);
	const more = !shown.some(g => g.label === activeGroup?.label) && !activeGroup?.account && !!activeGroup;
	const cell = 'flex flex-1 flex-col items-center gap-1 py-2 text-2xs font-medium';
	const pill = (on: boolean) => cn('grid h-8 w-14 place-items-center rounded-full transition-colors', on ? 'bg-pick text-on-pick' : 'text-fg-muted');
	return (
		<nav aria-label="Quick menu" className="fixed inset-x-0 bottom-0 z-30 flex bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--line)] lg:hidden">
			{shown.map(g => {
				const on = activeGroup?.label === g.label;
				return (
					<Link key={g.label} href={g.items[0].href} aria-current={on ? 'page' : undefined} className={cn(cell, on ? 'text-fg' : 'text-fg-muted')}>
						<span className={pill(on)}><g.icon className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden /></span>{g.label}
					</Link>
				);
			})}
			<button onClick={() => setSidebarOpen(true)} className={cn(cell, more ? 'text-fg' : 'text-fg-muted')}>
				<span className={pill(more)}><Ellipsis className="h-[21px] w-[21px]" aria-hidden /></span>More
			</button>
		</nav>
	);
}
