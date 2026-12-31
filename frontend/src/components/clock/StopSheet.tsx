'use client';
import { useState } from 'react';
import { Btn } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import Camera from './Camera';
import { type Clock, form, spanText } from './useClock';

export default function StopSheet({ clock, worked, need, busy, send, onClose }: { clock: Clock; worked: number; need: number; busy: boolean; send: (f: FormData) => Promise<unknown>; onClose: () => void }) {
	const { rule } = clock;
	const [note, setNote] = useState('');
	const [photo, setPhoto] = useState<Blob | null>(null);
	const left = need - worked;
	const ready = (!rule.dayNote || note.trim().length >= 5) && (!rule.photoOut || photo);
	return (
		<Sheet title="Stop for today?" text={`You worked ${spanText(worked)}.${left > 300 ? ` That is ${spanText(left)} less than your shift asks for.` : ''}`} onClose={onClose}
			footer={<><Btn size="lg" variant="secondary" className="!h-14 !text-[17px]" onClick={onClose}>Keep working</Btn><Btn size="lg" className="!h-14 !text-[17px]" disabled={!ready || busy} onClick={() => void send(form({ dayNote: note.trim() || undefined }, photo)).then(onClose, () => {})}>{busy ? 'One moment' : 'Clock out'}</Btn></>}>
			<div className="space-y-6">
				{rule.photoOut && <div><p className="mb-2 text-[15px] font-medium text-fg-2">Your photo</p><Camera photo={photo} onPhoto={setPhoto} /></div>}
				<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">What did you do today?{!rule.dayNote && <span className="font-normal text-fg-muted"> (if you like)</span>}</span>
					<textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="42 calls, 3 meetings booked, updated the lead sheet" className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-[16px] text-fg placeholder:text-fg-subtle focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20" /></label>
			</div>
		</Sheet>
	);
}
