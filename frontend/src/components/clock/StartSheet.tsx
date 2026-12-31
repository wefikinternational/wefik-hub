'use client';
import { useState } from 'react';
import { Btn } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import { cn } from '@/lib/utils';
import Camera from './Camera';
import { type Clock, form } from './useClock';

const PLACES = [{ value: 'Home', label: 'Home' }, { value: 'Office', label: 'Office' }, { value: 'Client Location', label: 'At a client' }];
const LAST = 'wefik.working-from';

/** Clocking in: the code when one is needed, the photo when HR wants one, and where the person works. */
export default function StartSheet({ clock, busy, send, onClose }: { clock: Clock; busy: boolean; send: (f: FormData) => Promise<unknown>; onClose: () => void }) {
	const { rule } = clock;
	const needsCode = clock.permission !== 'OPEN' && rule.permission === 'CODE';
	const [code, setCode] = useState('');
	const [photo, setPhoto] = useState<Blob | null>(null);
	const [place, setPlace] = useState(() => localStorage.getItem(LAST) || 'Home');
	const ready = (!needsCode || code.length === 6) && (!rule.photoIn || photo);
	const go = async () => { localStorage.setItem(LAST, place); await send(form({ code: needsCode ? code : undefined, workingFrom: place }, photo)).then(onClose, () => { if (needsCode) setCode(''); }); };
	return (
		<Sheet title="Clock in" onClose={onClose} footer={<Btn size="lg" className="!h-14 !text-[17px]" disabled={!ready || busy} onClick={go}>{busy ? 'One moment' : 'Clock in'}</Btn>}>
			<div className="space-y-6">
				{needsCode && (
					<label className="block"><span className="mb-2 block text-[15px] font-medium text-fg-2">Today’s code from HR</span>
						<input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} autoFocus placeholder="000000"
							className="h-16 w-full rounded-2xl border border-line-strong bg-surface text-center text-[30px] font-semibold tracking-[0.32em] text-fg placeholder:text-fg-subtle/50 focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20" /></label>
				)}
				{rule.photoIn && <div><p className="mb-2 text-[15px] font-medium text-fg-2">Your photo</p><Camera photo={photo} onPhoto={setPhoto} /><p className="mt-3 text-center text-[13px] text-fg-muted">HR and your manager can see it. It is deleted after three days.</p></div>}
				<div><p className="mb-2 text-[15px] font-medium text-fg-2">Where do you work today?</p>
					<div role="radiogroup" aria-label="Where do you work today?" className="grid grid-cols-3 gap-2">{PLACES.map(p => <button key={p.value} type="button" role="radio" aria-checked={place === p.value} onClick={() => setPlace(p.value)} className={cn('h-12 rounded-2xl px-2 text-[15px] font-medium transition-colors', place === p.value ? 'bg-pick text-on-pick' : 'bg-surface-3 text-fg-2')}>{p.label}</button>)}</div></div>
			</div>
		</Sheet>
	);
}
