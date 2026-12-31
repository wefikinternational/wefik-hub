'use client';
import { statusLabel, statusStyle, cn } from '@/lib/format';

export function StatusPill({ status, className }: { status: string; className?: string }) {
  return <span className={cn('inline-flex h-7 shrink-0 items-center rounded-full px-3 text-[13px] font-medium', statusStyle[status] ?? 'bg-surface-3 text-fg-2', className)}>{statusLabel[status] ?? status}</span>;
}

export function Progress({ pct, className, onFocus }: { pct: number; className?: string; onFocus?: boolean }) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className={cn('h-1.5 w-full overflow-hidden rounded-full', onFocus ? 'bg-focus-row' : 'bg-surface-4', className)}>
      <div className="h-full rounded-full bg-brand-500 transition-[width] duration-500" style={{ width: `${v}%` }} />
    </div>
  );
}

/** Page title, with an optional line above it (where you are) and actions beside it. */
export function PageTitle({ above, title, subtitle, actions }: { above?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {above && <p className="mb-1.5 text-[14px] font-medium text-brand-600">{above}</p>}
        <h1 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.022em] text-fg sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2.5 max-w-[60ch] whitespace-pre-line text-[16px] leading-relaxed text-fg-muted sm:text-[17px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const heading = 'text-[21px] font-semibold tracking-[-0.015em] text-fg sm:text-[24px]';

export function Panel({ title, action, children, className, bodyClassName }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn(card, 'overflow-hidden', className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-6 pt-5 sm:px-8 sm:pt-7">
          <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">{title}</h2>
          {action}
        </div>
      )}
      <div className={bodyClassName ?? 'px-6 pb-6 pt-4 sm:px-8 sm:pb-8'}>{children}</div>
    </section>
  );
}

export const btn = 'inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[15px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';
export const btnPrimary = `${btn} bg-main text-on-main`;
export const btnGhost = `${btn} bg-surface-3 text-fg hover:bg-surface-4`;
export const card = 'rounded-3xl bg-surface';
export const input =
  'w-full rounded-lg border border-line-strong bg-surface px-4 py-3 text-[15px] text-fg placeholder:text-fg-subtle transition-[border-color,box-shadow] hover:border-fg-subtle focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20';
