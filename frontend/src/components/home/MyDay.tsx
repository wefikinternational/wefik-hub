'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { Btn } from '@/components/ui/primitives';
import { CheckinConfirm } from '@/components/modal/CheckinConfirm';
import CheckoutConfirm from '@/components/modal/CheckOutConfirm';
import { useAuth } from '@/lib/auth';
import { useMyDay } from './useMyDay';

const span = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)); return `${Math.floor(m / 60)} h ${m % 60} min`; };

/** Checking in and out. `again`: HR and admins may check in again after checking out. As before, the buttons are for computers.
 * `quiet`: on a page whose green panel is something else. */
export default function MyDay({ again, quiet }: { again?: boolean; quiet?: boolean }) {
	const { user } = useAuth();
	const { mine, noShift, attendance: a, shift, shiftName, checkIn, checkOut } = useMyDay();
	const [ask, setAsk] = useState<'in' | 'out' | null>(null);
	if (!mine) return null;

	const inAt = a?.checkIn ? new Date(a.checkIn) : null;
	const outAt = a?.checkOut ? new Date(a.checkOut) : null;
	const done = async (run: () => Promise<unknown>) => { try { await run(); } catch { /* the message is shown by the API layer */ } finally { setAsk(null); } };

	const title = !inAt ? 'You are not checked in' : outAt ? `Checked out at ${format(outAt, 'h:mm a')}` : `In since ${format(inAt, 'h:mm a')}`;
	const text = !inAt ? (noShift ? 'HR has not set your shift yet. Ask HR to set it, then you can check in.' : shiftName ?? '') : outAt ? `You worked ${span(outAt.getTime() - inAt.getTime())} today` : `${span(Date.now() - inAt.getTime())} so far${a?.lateMark ? ', marked late' : ''}`;
	return (
		<section className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl px-5 py-5 sm:px-7 ${quiet ? 'bg-surface' : 'bg-focus'}`} aria-label="Your day">
			<div>
				<h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>
				<p className="mt-0.5 text-[15px] text-fg-muted">{text}</p>
				{(inAt ? !outAt : !noShift) && <p className="mt-1 text-[14px] text-fg-muted lg:hidden">Use a computer to check {inAt ? 'out' : 'in'}.</p>}
			</div>
			<div className="hidden lg:block">
				{!noShift && (!inAt || (outAt && again)) && <Btn size="lg" disabled={checkIn.isPending} onClick={() => setAsk('in')}>{outAt ? 'Check in again' : 'Check in'}</Btn>}
				{inAt && !outAt && <Btn size="lg" variant={quiet ? 'secondary' : 'primary'} disabled={checkOut.isPending} onClick={() => setAsk('out')}>Check out</Btn>}
			</div>
			<CheckinConfirm isOpen={ask === 'in'} onClose={() => setAsk(null)} checkInPending={checkIn.isPending} handleConfirm={d => void done(() => checkIn.mutateAsync(d))} shiftName={shiftName} />
			{ask === 'out' && (
				<CheckoutConfirm isOpen onClose={() => setAsk(null)} onConfirm={() => done(() => checkOut.mutateAsync())} pending={checkOut.isPending}
					checkInTime={a?.checkIn} userName={user?.name ?? ''} shiftName={shiftName} lateMark={a?.lateMark} shiftData={shift} />
			)}
		</section>
	);
}
