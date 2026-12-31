/**
 * Shared building blocks of the WefikHR design system. They only use theme tokens
 * (bg-surface, text-fg, border-line …, see app/globals.css), so they work in light and dark.
 */
import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/* ── Button ─────────────────────────────────────────────────────────────────── */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline-danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const BTN_BASE = 'inline-flex items-center justify-center gap-2 font-medium rounded-full cursor-pointer select-none whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500/30';
const BTN_VARIANT: Record<ButtonVariant, string> = {
	primary: 'bg-main text-on-main',
	secondary: 'bg-surface-3 text-fg hover:bg-surface-4',
	ghost: 'text-fg-2 hover:bg-surface-3',
	danger: 'bg-red-600 text-white hover:bg-red-700',
	'outline-danger': 'bg-red-50 text-red-700 hover:bg-red-100',
};
const BTN_SIZE: Record<ButtonSize, string> = {
	sm: 'h-9 px-4 text-[14px]',
	md: 'h-10 px-[18px] text-[14px]',
	lg: 'h-12 px-6 text-[15px]',
	icon: 'h-10 w-10 p-0',
};
export const buttonClasses = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md') =>
	cn(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size]);

export const Btn = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }>(
	({ variant = 'primary', size = 'md', className, type = 'button', ...props }, ref) => (
		<button ref={ref} type={type} className={cn(buttonClasses(variant, size), className)} {...props} />
	),
);
Btn.displayName = 'Btn';

/* ── Card ───────────────────────────────────────────────────────────────────── */
export function Card({ className, interactive, ...props }: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
	return (
		<div
			className={cn('rounded-2xl bg-surface',
				interactive && 'transition-[border-color,box-shadow,transform] duration-200 hover:shadow-md',
				className)}
			{...props}
		/>
	);
}

export function CardHeader({ title, description, action, icon, className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode; className?: string }) {
	return (
		<div className={cn('flex items-center justify-between gap-3 px-5 pt-5 sm:px-6', className)}>
			<div className="flex items-center gap-2.5 min-w-0">
				{icon && <span className="text-fg-subtle shrink-0">{icon}</span>}
				<div className="min-w-0">
					<h3 className="text-[18px] font-semibold tracking-[-0.012em] text-fg truncate">{title}</h3>
					{description && <p className="mt-0.5 truncate text-[14px] text-fg-muted">{description}</p>}
				</div>
			</div>
			{action}
		</div>
	);
}

/* ── Page header (inside the page body, under the top bar) ─────────────────── */
export function PageHeader({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
	return (
		<div className={cn('flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5', className)}>
			<div className="min-w-0">
				<h2 className="text-[24px] font-semibold tracking-[-0.018em] text-fg">{title}</h2>
				{description && <p className="mt-1 text-[15px] text-fg-muted">{description}</p>}
			</div>
			{actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
		</div>
	);
}

/* ── Badge ──────────────────────────────────────────────────────────────────── */
export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'violet';
const BADGE_TONE: Record<BadgeTone, string> = {
	neutral: 'bg-surface-3 text-fg-2',
	brand: 'bg-brand-50 text-brand-700',
	success: 'bg-emerald-50 text-emerald-700',
	warning: 'bg-amber-50 text-amber-700',
	danger: 'bg-red-50 text-red-700',
	info: 'bg-sky-50 text-sky-700',
	violet: 'bg-violet-50 text-violet-700',
};
export function Badge({ tone = 'neutral', dot, className, children }: { tone?: BadgeTone; dot?: boolean; className?: string; children: React.ReactNode }) {
	return (
		<span className={cn('inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium', BADGE_TONE[tone], className)}>
			{dot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />}
			{children}
		</span>
	);
}

/* ── Views of one page. On phones they sit under the tabs of the area, so there they look like one switch. ── */
export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; count?: number }[]; className?: string }) {
	return (
		<div role="tablist" className={cn('scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto max-lg:rounded-full max-lg:bg-surface max-lg:p-1', className)}>
			{items.map(it => {
				const active = it.value === value;
				return (
					<button key={it.value} role="tab" aria-selected={active} onClick={() => onChange(it.value)}
						className={cn('inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors',
							active ? 'bg-pick text-on-pick max-lg:bg-surface-4 max-lg:text-fg' : 'text-fg-2 hover:bg-surface-3')}>
						{it.label}
						{it.count !== undefined && <span className={cn('text-2xs tabular-nums', !active && 'text-fg-muted')}>{it.count}</span>}
					</button>
				);
			})}
		</div>
	);
}

/* ── Empty state ────────────────────────────────────────────────────────────── */
export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
	return (
		<div className={cn('flex flex-col items-center justify-center text-center py-14 px-6', className)}>
			{icon && (
				<div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-surface-3 text-fg-muted">
					{icon}
				</div>
			)}
			<p className="text-[18px] font-semibold tracking-[-0.012em] text-fg">{title}</p>
			{description && <p className="text-[15px] text-fg-muted mt-1 max-w-sm">{description}</p>}
			{action && <div className="mt-4">{action}</div>}
		</div>
	);
}

/* ── Skeleton ───────────────────────────────────────────────────────────────── */
export function Skeleton({ className }: { className?: string }) {
	return <div className={cn('animate-pulse rounded-md bg-surface-3', className)} />;
}

/* ── Stat tile ──────────────────────────────────────────────────────────────── */
export function Stat({ label, value, hint, icon, className }: { label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; className?: string }) {
	return (
		<Card className={cn('p-4', className)}>
			<div className="flex items-center justify-between">
				<p className="text-[13px] text-fg-muted">{label}</p>
				{icon && <span className="text-fg-subtle">{icon}</span>}
			</div>
			<p className="mt-2 text-2xl font-semibold tracking-tight text-fg tabular-nums">{value}</p>
			{hint && <p className="mt-1 text-xs text-fg-subtle">{hint}</p>}
		</Card>
	);
}

/* ── Table helpers (class strings for plain <table> markup) ─────────────────── */
export const table = {
	wrap: 'overflow-x-auto',
	table: 'w-full text-sm',
	thead: 'border-b border-line',
	th: 'px-4 py-2.5 text-left text-xs font-medium text-fg-muted whitespace-nowrap',
	tr: 'border-b border-line last:border-0 transition-colors hover:bg-surface-2',
	td: 'px-4 py-3 text-fg-2',
};

/** Turns a solid icon-tile colour such as "bg-violet-500" into a soft tile (tinted background,
 *  coloured icon, hairline ring) that suits both themes. Unknown values are returned unchanged. */
export function softTone(solid: string | undefined) {
	const m = solid?.match(/bg-([a-z]+)-(\d{3})/);
	if (!m) return { tile: solid ?? '', icon: 'text-white' };
	const c = m[1] === 'gray' || m[1] === 'slate' ? null : m[1];
	if (!c) return { tile: 'bg-surface-3 ring-1 ring-inset ring-line', icon: 'text-fg-muted' };
	return { tile: `bg-${c}-50 ring-1 ring-inset ring-${c}-100`, icon: `text-${c}-600` };
}

export function Progress({ pct, className }: { pct: number; className?: string }) {
	const v = Math.max(0, Math.min(100, Math.round(pct)));
	return <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-4', className)}><div className="h-full rounded-full bg-brand-500" style={{ width: `${v}%` }} /></div>;
}

/** Row of figures in one card. */
export function StatGrid({ children, cols = 4, className, bare }: { children: React.ReactNode; cols?: 2 | 3 | 4; className?: string; bare?: boolean }) {
	const c = { 2: 'grid-cols-2', 3: 'grid-cols-2 sm:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4' }[cols];
	return <div className={cn('grid gap-px overflow-hidden bg-line', !bare && 'rounded-2xl', c, className)}>{children}</div>;
}

export function StatCell({ label, value, hint, icon, href, accent }: { label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; href?: string; accent?: boolean }) {
	const body = (
		<div className={cn('h-full bg-surface p-5 sm:p-6', href && 'transition-colors hover:bg-surface-2')}>
			<p className="flex items-center gap-2 text-[14px] text-fg-muted [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}{label}</p>
			<p className={cn('mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] sm:text-[32px]', accent ? 'text-brand-600' : 'text-fg')}>{value}</p>
			{hint && <p className="mt-2 text-[14px] text-fg-muted">{hint}</p>}
		</div>
	);
	return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

/** A card with a title and an optional action. */
export function Panel({ title, action, children, className, bodyClassName }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
	return (
		<section className={cn('flex flex-col overflow-hidden rounded-2xl bg-surface', className)}>
			<header className="flex items-baseline justify-between gap-3 px-5 pb-1 pt-5 sm:px-6 sm:pt-6">
				<h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>
				{action}
			</header>
			<div className={cn('flex-1 px-5 pb-5 pt-3 sm:px-6 sm:pb-6', bodyClassName)}>{children}</div>
		</section>
	);
}

/** Green tints for ranked segments (largest first). */
export const SEGMENT_TONES = ['bg-brand-600', 'bg-brand-400', 'bg-brand-300', 'bg-brand-200', 'bg-fg-subtle', 'bg-line-strong'];

/** Share breakdown: one segmented bar plus a ruled legend with counts and percentages. */
export function ShareBreakdown({ items, total, unit = 'people', group = ['group', 'groups'] }: { items: { label: string; value: number }[]; total?: number; unit?: string; group?: [string, string] }) {
	const sum = total ?? items.reduce((a, b) => a + b.value, 0);
	const sorted = [...items].sort((a, b) => b.value - a.value);
	const pct = (v: number) => (sum ? Math.round((v / sum) * 100) : 0);
	return (
		<div>
			<div className="flex items-baseline gap-2">
				<span className="text-[34px] font-semibold leading-none tracking-[-0.025em] text-fg tabular-nums">{sum}</span>
				<span className="text-sm text-fg-muted">{unit} across {items.length} {items.length === 1 ? group[0] : group[1]}</span>
			</div>
			<div className="flex h-3 mt-5 gap-[3px]" role="img" aria-label="Share by group">
				{sorted.map((it, i) => (
					<div key={it.label} className={cn('h-full rounded-full transition-[flex-grow] duration-500', SEGMENT_TONES[i % SEGMENT_TONES.length])}
						style={{ flexGrow: Math.max(it.value, 0.0001) }} title={`${it.label}: ${it.value}`} />
				))}
			</div>
			<table className="w-full mt-5 text-sm">
				<tbody>
					{sorted.map((it, i) => (
						<tr key={it.label} className="border-t border-line">
							<td className="py-2.5 pr-3 w-4"><span className={cn('block h-2.5 w-2.5 rounded-full', SEGMENT_TONES[i % SEGMENT_TONES.length])} /></td>
							<td className="py-2.5 text-fg-2">{it.label}</td>
							<td className="py-2.5 text-right text-[14px] text-fg tabular-nums">{it.value}</td>
							<td className="py-2.5 pl-4 w-14 text-right text-[14px] text-fg-muted tabular-nums">{pct(it.value)}%</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
