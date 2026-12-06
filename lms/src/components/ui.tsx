'use client';
import { statusLabel, statusStyle, cn } from '@/lib/format';

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold', statusStyle[status] ?? 'bg-slate-100 text-slate-600')}>
      {statusLabel[status] ?? status}
    </span>
  );
}

export function Progress({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn('h-2 w-full bg-slate-100 rounded-full overflow-hidden', className)}>
      <div className="h-full bg-brand-500 rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export const btn = 'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed';
export const btnPrimary = `${btn} bg-brand-600 hover:bg-brand-700 text-white`;
export const btnGhost = `${btn} border border-slate-200 bg-white hover:bg-slate-50 text-slate-700`;
export const card = 'bg-white border border-slate-200 rounded-2xl';
export const input =
  'w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/40';
