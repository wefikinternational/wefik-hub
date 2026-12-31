'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { Pause, Play } from 'lucide-react';
import { Btn, Skeleton } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import StartSheet from './StartSheet';
import StopSheet from './StopSheet';
import { clockText, spanText, useClock, useTicking } from './useClock';

const time = (v: string) => format(new Date(v), 'h:mm a');
const to12 = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

/** The working day in one card: start, break, go on, stop. `quiet` when another panel of the page is the green one. */
export default function ClockCard({ quiet }: { quiet?: boolean }) {
	const { mine, clock, loading, at, start, stop, pause, resume, ask } = useClock();
	const [sheet, setSheet] = useState<'in' | 'out' | null>(null);
	const day = clock?.record?.checkIn ? clock.record : null;
	const { worked, rest } = useTicking(day, at);
	if (!mine) return null;
	if (loading || !clock) return <Skeleton className="h-60 rounded-3xl" />;

	const { shift, rule } = clock;
	const need = Math.round((shift?.minHours ?? 8) * 3600);
	const left = need - worked;
	const state = !day ? 'OFF' : day.checkOut ? 'DONE' : day.pausedAt ? 'BREAK' : 'ON';
	const big = 'h-14 flex-1 !text-[17px]';
	const waiting = state === 'OFF' && clock.asked;
	const mustAsk = state === 'OFF' && clock.permission !== 'OPEN';

	const title = state === 'ON' ? 'Working' : state === 'BREAK' ? `On a break since ${time(day!.pausedAt!)}` : state === 'DONE' ? 'Done for today' : waiting ? (rule.permission === 'CODE' ? 'You asked HR for a code' : 'Waiting for HR') : 'Not clocked in';
	const text = state !== 'OFF' ? null
		: !shift ? 'HR has not set your shift yet. Ask them to set it, then you can clock in.'
		: !clock.workDay ? 'Today is a day off.'
		: clock.declinedNote || clock.permission === 'DECLINED' ? `HR declined: ${clock.declinedNote || 'talk to them first'}.`
		: waiting ? (rule.permission === 'CODE' ? 'They send it to you. Then enter it here.' : 'You can start as soon as they approve. This page changes by itself.')
		: mustAsk ? (rule.permission === 'CODE' ? 'You need today’s code from HR to start.' : 'HR approves your start each day.')
		: `Your shift is ${to12(shift.startTime)} to ${to12(shift.endTime)}.`;

	return (
		<section aria-label="Your working day" className={cn('rounded-3xl p-5 sm:p-7', quiet ? 'bg-surface' : 'bg-focus')}>
			<div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 lg:flex-nowrap">
				<div className="min-w-0 flex-1">
					<p className="flex items-center gap-2.5 text-[16px] font-medium text-fg-2"><span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', state === 'ON' ? 'bg-brand-500 motion-safe:animate-pulse' : state === 'BREAK' ? 'bg-[#f3b13c]' : 'bg-line-strong')} />{title}</p>
					{state === 'OFF' ? <p className="mt-2 text-[20px] font-semibold leading-snug tracking-[-0.015em] text-fg sm:text-[24px]">{text}</p> : (
						<>
							<p className="mt-1 text-[56px] font-semibold leading-none tracking-[-0.045em] tabular-nums text-fg sm:text-[64px]" role="timer" aria-label={`Worked ${spanText(worked)}`}>{clockText(worked)}</p>
							<div className={cn('mt-4 h-2.5 overflow-hidden rounded-full', quiet ? 'bg-surface-3' : 'bg-focus-row')} role="progressbar" aria-label="Working hours of today" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((worked / need) * 100))}><div className="h-full rounded-full bg-brand-500 transition-[width] duration-1000" style={{ width: `${Math.min(100, (worked / need) * 100)}%` }} /></div>
							<p className="mt-2 text-[15px] text-fg-muted">{left > 59 ? `${spanText(left)} left of ${spanText(need)}` : `Your ${spanText(need)} are done${left < -300 ? `, and ${spanText(-left)} more` : ''}`}</p>
						</>
					)}
				</div>
				{state !== 'OFF' && (
					<dl className="grid w-full grid-cols-3 gap-2 lg:w-auto lg:gap-3">
						{([['In', time(day!.checkIn)], [day!.checkOut ? 'Out' : 'Break', day!.checkOut ? time(day!.checkOut) : spanText(rest)], day!.checkOut ? ['Break', spanText(rest)] : ['Start', day!.lateMark ? 'Late' : 'On time']] as const).map(([k, v]) => (
							<div key={k} className={cn('rounded-2xl px-3 py-3 lg:min-w-28 lg:px-5', quiet ? 'bg-surface-2' : 'bg-focus-row')}><dt className="text-[13px] text-fg-muted">{k}</dt><dd className="mt-0.5 whitespace-nowrap text-[16px] font-semibold text-fg">{v}</dd></div>
						))}
					</dl>
				)}
			</div>

			{shift && (state !== 'OFF' || clock.workDay) && (
				<div className="mt-5 flex gap-2.5 lg:max-w-md">
					{state === 'OFF' && mustAsk && rule.permission === 'APPROVAL' && <Btn size="lg" className={big} disabled={waiting || ask.isPending} onClick={() => ask.mutate(undefined)}>{waiting ? 'Asked' : 'Ask to start'}</Btn>}
					{state === 'OFF' && mustAsk && rule.permission === 'CODE' && <>
						{!clock.hasCode && <Btn size="lg" variant={waiting ? 'secondary' : 'primary'} className={big} disabled={waiting || ask.isPending} onClick={() => ask.mutate(undefined)}>{waiting ? 'Asked' : 'Ask for a code'}</Btn>}
						<Btn size="lg" variant={clock.hasCode || waiting ? 'primary' : 'secondary'} className={big} onClick={() => setSheet('in')}>Enter code</Btn></>}
					{state === 'OFF' && !mustAsk && <Btn size="lg" className={big} onClick={() => setSheet('in')}>Clock in</Btn>}
					{state === 'ON' && <>{rule.pause && <Btn size="lg" variant="secondary" className={cn(big, !quiet && '!bg-focus-row')} disabled={pause.isPending} onClick={() => pause.mutate(undefined)}><Pause className="h-5 w-5 fill-current" />Pause</Btn>}<Btn size="lg" className={big} onClick={() => setSheet('out')}>Clock out</Btn></>}
					{state === 'BREAK' && <><Btn size="lg" className={big} disabled={resume.isPending} onClick={() => resume.mutate(undefined)}><Play className="h-5 w-5 fill-current" />Resume</Btn><Btn size="lg" variant="secondary" className={cn(big, !quiet && '!bg-focus-row')} onClick={() => setSheet('out')}>Clock out</Btn></>}
					{state === 'DONE' && <Btn variant="ghost" onClick={() => setSheet('in')}>Clock in again</Btn>}
				</div>
			)}
			{day?.dayNote && <p className="mt-4 text-[15px] text-fg-2">{day.dayNote}</p>}

			{sheet === 'in' && <StartSheet clock={clock} busy={start.isPending} send={f => start.mutateAsync(f)} onClose={() => setSheet(null)} />}
			{sheet === 'out' && <StopSheet clock={clock} worked={worked} need={need} busy={stop.isPending} send={f => stop.mutateAsync(f)} onClose={() => setSheet(null)} />}
		</section>
	);
}
