'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';

export type Month = { month: number; year: number };
export const thisMonth = (): Month => ({ month: new Date().getMonth() + 1, year: new Date().getFullYear() });

export default function MonthPicker({ value, onChange }: { value: Month; onChange: (m: Month) => void }) {
	const now = thisMonth();
	const go = (d: number) => { const x = new Date(value.year, value.month - 1 + d, 1); onChange({ month: x.getMonth() + 1, year: x.getFullYear() }); };
	const last = value.year > now.year || (value.year === now.year && value.month >= now.month);
	const b = 'grid h-10 w-10 place-items-center rounded-full text-fg-2 transition-colors hover:bg-surface-3 disabled:opacity-30 disabled:hover:bg-transparent';
	return (
		<div className="inline-flex items-center rounded-full bg-surface p-0.5">
			<button className={b} onClick={() => go(-1)} aria-label="Month before"><ChevronLeft className="h-5 w-5" /></button>
			<span className="min-w-32 text-center text-[15px] font-semibold text-fg" aria-live="polite">{format(new Date(value.year, value.month - 1, 1), 'MMMM yyyy')}</span>
			<button className={b} onClick={() => go(1)} disabled={last} aria-label="Month after"><ChevronRight className="h-5 w-5" /></button>
		</div>
	);
}
