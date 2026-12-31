'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { startOfMonth } from 'date-fns';
import { Plus } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import { Btn } from '@/components/ui/primitives';
import Calendar, { asDay, Ev, EventForm } from '@/components/hub/Calendar';
import { useIsHr } from '@/components/hub/kit';

function Page() {
	const hr = useIsHr(), router = useRouter(), params = useSearchParams();
	const [month, setMonth] = useState(() => startOfMonth(new Date())), [open, setOpen] = useState<string | null>(null), [form, setForm] = useState<Ev | true | null>(null);
	const event = params.get('event'), on = params.get('on');
	// An alert opens its event in the right month.
	useEffect(() => { if (!event) return; if (on && /^\d{4}-\d{2}-\d{2}$/.test(on)) setMonth(startOfMonth(asDay(on))); setOpen(event); router.replace('/calendar', { scroll: false }); }, [event, on, router]);
	return (
		<div>
			<Topbar title="Calendar" subtitle="Holidays, events, birthdays and your own leave." actions={hr && <Btn size="lg" onClick={() => setForm(true)}><Plus className="h-[18px] w-[18px]" />Plan an event</Btn>} />
			<Calendar month={month} setMonth={setMonth} open={form ? null : open} setOpen={setOpen} onEdit={setForm} />
			{form && <EventForm start={form === true ? undefined : form} onClose={() => { setForm(null); setOpen(null); }} />}
		</div>
	);
}
export default function CalendarPage() { return <Suspense><Page /></Suspense>; }
