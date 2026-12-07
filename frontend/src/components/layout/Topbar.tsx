'use client';
import { useNavGroups } from '@/lib/nav';

interface TopbarProps {
	title?: string;
	subtitle?: string;
	breadcrumb?: string[];
}

/**
 * Page title block shown at the top of each page (the app-wide bar is AppHeader).
 * Eyebrow trail in mono caps, then a large light title, as on cloudflare.com.
 */
export default function Topbar({ title, subtitle, breadcrumb }: TopbarProps) {
	const { activeGroup } = useNavGroups();
	const trail = breadcrumb?.length ? breadcrumb : (activeGroup && activeGroup.label !== title ? [activeGroup.label] : []);
	if (!title) return null;

	return (
		<div className="px-5 sm:px-6 pt-7 pb-2">
			{trail.length > 0 && (
				<nav aria-label="Breadcrumb" className="flex items-center gap-2 mb-2">
					<span className="w-1.5 h-1.5 bg-brand-500" aria-hidden />
					{trail.map((b, i) => (
						<span key={i} className="eyebrow flex items-center gap-2">
							{i > 0 && <span className="text-fg-subtle">/</span>}
							{b}
						</span>
					))}
				</nav>
			)}
			<h1 className="text-[28px] sm:text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-fg">{title}</h1>
			{subtitle && <p className="text-[15px] text-fg-muted mt-1.5 max-w-3xl">{subtitle}</p>}
		</div>
	);
}
