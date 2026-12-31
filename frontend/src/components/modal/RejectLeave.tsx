'use client';
import { useState } from 'react';
import { Btn } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';

type Props = { isOpen: boolean; isPending: boolean; onClose: () => void; onSubmit: (note: string) => void; what?: string };

/** Asks for the reason before something is declined. */
export function RejectLeave(p: Props) {
	return p.isOpen ? <Ask {...p} /> : null;
}
function Ask({ isPending, onClose, onSubmit, what = 'leave' }: Props) {
	const [note, setNote] = useState('');
	return (
		<Sheet title={`Decline this ${what}?`} text="Say why, so that they understand. You can leave this empty." onClose={onClose}
			footer={<><Btn size="lg" variant="secondary" disabled={isPending} onClick={onClose}>Cancel</Btn><Btn size="lg" variant="danger" disabled={isPending} onClick={() => onSubmit(note.trim())}>Decline</Btn></>}>
			<textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={300} placeholder="Reason" aria-label="Reason" className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-[16px] text-fg placeholder:text-fg-subtle focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20" />
		</Sheet>
	);
}
