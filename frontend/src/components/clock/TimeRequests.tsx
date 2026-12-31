'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { toast } from 'sonner';
import { Btn } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { CLOCK_KEYS, spanText } from './useClock';

const list = (url: string) => () => api.get(url).then(r => { const d = r.data.data ?? r.data; return Array.isArray(d) ? d : []; });
/** Corrections people asked for, and days nobody clocked out of. */
export const useFixRequests = (enabled: boolean) => useQuery<any[]>({ queryKey: ['fix-requests'], enabled, queryFn: list('/attendance/regularize/pending'), refetchInterval: 60_000 });
export const useReviews = (enabled: boolean) => useQuery<any[]>({ queryKey: ['clock-review'], enabled, queryFn: list('/attendance/clock/review'), refetchInterval: 120_000 });

export function useFixAnswer(done?: () => void) {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: ({ r, ok, note }: { r: any; ok: boolean; note?: string }) => api.patch(`/attendance/regularize/${r.id}/review`, { status: ok ? 'APPROVED' : 'REJECTED', reviewNote: note || undefined }),
		onSuccess: (_x, { r, ok }) => { toast.success(ok ? `${r.employee.firstName}'s time is fixed` : `${r.employee.firstName} got your answer`); CLOCK_KEYS.forEach(k => qc.invalidateQueries({ queryKey: [k] })); done?.(); },
	});
}

/** The system closed this day. HR says when the person really stopped. */
export function ReviewSheet({ r, onClose }: { r: any; onClose: () => void }) {
	const qc = useQueryClient();
	const start = new Date(r.checkIn);
	const [end, setEnd] = useState(format(new Date(r.checkOut), 'HH:mm'));
	const stop = () => { const d = new Date(`${format(start, 'yyyy-MM-dd')}T${end}:00`); return d <= start ? addDays(d, 1) : d; };
	const save = useMutation({
		mutationFn: () => api.post(`/attendance/clock/review/${r.id}`, { checkOut: stop().toISOString() }),
		onSuccess: () => { toast.success('Hours confirmed'); CLOCK_KEYS.forEach(k => qc.invalidateQueries({ queryKey: [k] })); onClose(); },
	});
	return (
		<Sheet title={`${r.employee.firstName} did not clock out`} text={`${format(start, 'EEEE, d MMMM')}, started at ${format(start, 'h:mm a')}. The system took the end of the shift.`} onClose={onClose}
			footer={<Btn size="lg" disabled={!end || save.isPending} onClick={() => save.mutate()}>Confirm {end && spanText(Math.max(0, (+stop() - +start) / 1000 - (r.breakSec ?? 0)))}</Btn>}>
			<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">When did they really stop?</span><input type="time" value={end} onChange={e => setEnd(e.target.value)} className="h-14 w-full rounded-2xl border border-line-strong bg-surface px-4 text-[17px] text-fg focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20" /></label>
		</Sheet>
	);
}
