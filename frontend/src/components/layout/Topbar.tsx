'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useNavGroups } from '@/lib/nav';
import { cn } from '@/lib/utils';

interface TopbarProps {
	title?: string;
	subtitle?: string;
	/** Kept so that older pages compile; the menu now says where you are. */
	breadcrumb?: string[];
	actions?: React.ReactNode;
}

/**
 * The title of a page. On phones, where the menu is at the bottom, the pages of the area are tabs under the title;
 * on computers they are in the menu. A page below one of them shows its own title and the way back.
 */
export default function Topbar({ title, subtitle, actions }: TopbarProps) {
	const { activeGroup, activeItem, itemLabel } = useNavGroups();
	const pathname = usePathname();
	const strip = useRef<HTMLDivElement>(null);
	const tabs = activeGroup && !activeGroup.account ? activeGroup.items : [];
	const isTab = !!activeItem && pathname === activeItem.href && tabs.length > 1;
	const below = !!activeItem && pathname !== activeItem.href;

	// On phones the tabs can be wider than the screen: bring the open one into view.
	useEffect(() => {
		const on = strip.current?.querySelector<HTMLElement>('[aria-current]');
		if (on && strip.current) strip.current.scrollLeft = on.offsetLeft - strip.current.offsetLeft - 48;
	}, [pathname, isTab]);

	if (!title) return null;
	return (
		<div className="px-4 pb-2 pt-6 sm:px-6 lg:pt-5">
			{below && (
				<Link href={activeItem.href} className="-ml-1 mb-1 inline-flex h-9 items-center gap-1.5 rounded-full px-1 text-[14px] font-medium text-fg-muted hover:text-fg">
					<ArrowLeft className="h-4 w-4" aria-hidden />{itemLabel(activeItem)}
				</Link>
			)}
			<div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
				<div className="min-w-0">
					<h1 className="text-[30px] font-semibold leading-[1.12] tracking-[-0.022em] text-fg sm:text-[38px]">{isTab ? itemLabel(activeItem!) : title}</h1>
					{subtitle && <p className="mt-1.5 max-w-3xl text-[16px] text-fg-muted">{subtitle}</p>}
				</div>
				{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
			</div>
			{isTab && (
				<nav ref={strip} aria-label={activeGroup!.label} className="scrollbar-none -mx-4 mt-4 flex lg:hidden gap-1 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
					{tabs.map(t => {
						const on = t.href === activeItem!.href;
						return (
							<Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined}
								className={cn('inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-medium transition-colors', on ? 'bg-pick text-on-pick' : 'text-fg-2 hover:bg-surface-3')}>
								{itemLabel(t)}
							</Link>
						);
					})}
				</nav>
			)}
		</div>
	);
}
