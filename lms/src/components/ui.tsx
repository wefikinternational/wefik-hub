'use client';
import { statusLabel, statusStyle, cn } from '@/lib/format';

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 h-5 px-2 rounded-full text-[11px] font-medium ring-1 ring-inset ring-current/15', statusStyle[status] ?? 'bg-surface-3 text-fg-2')}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {statusLabel[status] ?? status}
    </span>
  );
}

export function Progress({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn('h-1.5 w-full bg-surface-3 overflow-hidden', className)}>
      <div className="h-full bg-brand-500 transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** Small mono-caps label with an orange square, as on cloudflare.com. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('eyebrow flex items-center gap-2', className)}><span className="w-1.5 h-1.5 bg-brand-500" aria-hidden />{children}</p>;
}

/** Page title block. */
export function PageTitle({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
        <h1 className="text-[30px] sm:text-[34px] leading-[1.1] font-light tracking-[-0.025em] text-fg">{title}</h1>
        {subtitle && <p className="text-[15px] text-fg-muted mt-1.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/** Framed grid of figures with square corner markers. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('cf-frame bg-surface', className)}>
      <span className="cf-corner-b" aria-hidden />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px bg-line">{children}</div>
    </div>
  );
}

export function StatCell({ icon, label, value, accent }: { icon?: React.ReactNode; label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="bg-surface p-4 sm:p-5">
      <p className="flex items-center gap-2 text-fg-subtle [&>svg]:w-3.5 [&>svg]:h-3.5">{icon}<span className="eyebrow">{label}</span></p>
      <p className={cn('mt-3 text-[30px] leading-none font-light tracking-[-0.03em] tabular-nums', accent ? 'text-brand-600' : 'text-fg')}>{value ?? 0}</p>
    </div>
  );
}

/** Framed panel with a mono-caps title row. */
export function Panel({ title, action, children, className, bodyClassName }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn('cf-frame bg-surface', className)}>
      <span className="cf-corner-b" aria-hidden />
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 h-11 border-b border-line">
          <Eyebrow>{title}</Eyebrow>
          {action}
        </div>
      )}
      <div className={cn('p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export const btn ='inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]';
export const btnPrimary = `${btn} bg-brand-600 hover:bg-brand-700 text-white`;
export const btnGhost = `${btn} border border-line-strong bg-transparent hover:bg-surface-3 hover:border-fg-subtle text-fg`;
export const card = 'bg-surface border border-line rounded-lg';
export const input =
  'w-full px-3 py-2.5 bg-surface border border-line-strong rounded-md text-sm text-fg placeholder:text-fg-subtle hover:border-fg-subtle/60 focus:outline-none focus:border-brand-500 focus:ring-[3px] focus:ring-brand-500/15 transition-[border-color,box-shadow]';
