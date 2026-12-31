'use client';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Btn, Skeleton } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import api from '@/lib/api';
import { CLOCK_KEYS } from './useClock';

/** Makes today's code for one person and shows it once. */
export default function CodeSheet({ person, onClose }: { person: { id: string; firstName: string }; onClose: () => void }) {
	const qc = useQueryClient();
	const [end, setEnd] = useState(0);
	const [now, setNow] = useState(Date.now());
	const make = useMutation({
		mutationFn: () => api.post('/attendance/clock/code', { employeeId: person.id }).then(r => r.data.data as { code: string; minutes: number }),
		onSuccess: d => { setEnd(Date.now() + d.minutes * 60_000); setNow(Date.now()); CLOCK_KEYS.forEach(k => qc.invalidateQueries({ queryKey: [k] })); },
		onError: onClose,
	});
	const asked = useRef(false);
	useEffect(() => { if (!asked.current) { asked.current = true; make.mutate(); } }, [make]);
	useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
	const code = make.data?.code, left = Math.max(0, Math.round((end - now) / 1000));
	const text = `Hi ${person.firstName}, your WEFIK code to start work today is ${code}. It works once, for 15 minutes.`;
	const copy = () => navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Copying is not possible here'));
	return (
		<Sheet title={`Code for ${person.firstName}`} text="Send it in your team chat or on WhatsApp. It is shown only now." onClose={onClose}
			footer={left > 0 ? <><Btn size="lg" variant="secondary" onClick={copy}><Copy className="h-5 w-5" />Copy</Btn>
				<Btn size="lg" onClick={() => (navigator.share ? navigator.share({ text }).catch(() => {}) : window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener'))}><Share2 className="h-5 w-5" />Send</Btn></> : <Btn size="lg" disabled={make.isPending} onClick={() => make.mutate()}>Make a new code</Btn>}>
			{!code ? <Skeleton className="h-28 rounded-2xl" /> : (
				<div className="rounded-3xl bg-focus px-4 py-7 text-center">
					<p className={`text-[52px] font-semibold leading-none tracking-[0.12em] tabular-nums text-fg ${left ? '' : 'opacity-40'}`} aria-label={`Code ${code.split('').join(' ')}`}>{code}</p>
					<p className="mt-3 text-[15px] text-fg-muted">{left ? `Works for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'This code has ended'}</p>
				</div>
			)}
		</Sheet>
	);
}
