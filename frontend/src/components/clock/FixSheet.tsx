'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { toast } from 'sonner';
import { Btn } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';

const box = 'h-14 w-full rounded-2xl border border-line-strong bg-surface px-4 text-[17px] text-fg focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20';
const hhmm = (v?: string | null) => (v ? format(new Date(v), 'HH:mm') : '');

/** Ask HR to correct a day: forgotten clock-in or clock-out, no internet, wrong time. */
export default function FixSheet({ day, onClose }: { day?: { date: string; checkIn?: string | null; checkOut?: string | null }; onClose: () => void }) {
	const qc = useQueryClient();
	const [date, setDate] = useState(day?.date?.slice(0, 10) ?? format(new Date(), 'yyyy-MM-dd'));
	const [from, setFrom] = useState(hhmm(day?.checkIn)), [to, setTo] = useState(hhmm(day?.checkOut)), [reason, setReason] = useState('');
	const send = useMutation({
		mutationFn: () => {
			const at = (t: string, next = false) => new Date(`${next ? format(addDays(new Date(`${date}T00:00:00`), 1), 'yyyy-MM-dd') : date}T${t}:00`).toISOString();
			// An end earlier than the start belongs to the next morning (night shift).
			return api.post('/attendance/regularize', { date, requestedIn: from ? at(from) : undefined, requestedOut: to ? at(to, !!from && to <= from) : undefined, reason: reason.trim() });
		},
		onSuccess: () => { toast.success('HR has your request'); qc.invalidateQueries({ queryKey: ['attendance-monthly-my'] }); onClose(); },
	});
	return (
		<Sheet title="Fix my time" text="HR checks it and you get a notice." onClose={onClose}
			footer={<Btn size="lg" className="!h-14 !text-[17px]" disabled={!date || (!from && !to) || reason.trim().length < 3 || send.isPending} onClick={() => send.mutate()}>{send.isPending ? 'Sending' : 'Send to HR'}</Btn>}>
			<div className="space-y-5">
				<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">Day</span><input type="date" value={date} max={format(new Date(), 'yyyy-MM-dd')} min={format(addDays(new Date(), -31), 'yyyy-MM-dd')} onChange={e => setDate(e.target.value)} className={box} /></label>
				<div className="grid grid-cols-2 gap-3">
					<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">Started</span><input type="time" value={from} onChange={e => setFrom(e.target.value)} className={box} /></label>
					<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">Stopped</span><input type="time" value={to} onChange={e => setTo(e.target.value)} className={box} /></label>
				</div>
				<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">What happened?</span><textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={500} placeholder="My internet was down when I started" className={`${box} !h-auto py-3 !text-[16px]`} /></label>
			</div>
		</Sheet>
	);
}
