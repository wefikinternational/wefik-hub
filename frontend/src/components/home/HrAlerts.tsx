'use client';
import { useEffect, useRef, useState } from 'react';
import { useIsFetching, useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { NeedRow, useNeeds } from './NeedsYou';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';

/**
 * HR and admin, on every page: a new request comes up as a card with its buttons and stays until it is answered or closed.
 * What was already waiting when the portal was opened is on Home and does not pop up.
 */
export default function HrAlerts() {
	const role = useAuth().user?.role;
	return role === 'ORG_ADMIN' || role === 'HR_MANAGER' ? <Cards /> : null;
}
function Cards() {
	const home = useQuery({ queryKey: ['dashboard-hr-manager', undefined], queryFn: () => api.get('/dashboard/hr-manager').then(r => r.data.data ?? r.data), refetchInterval: 60_000 });
	const { rows, sheets } = useNeeds({ data: home.data, admin: true });
	const urgent = rows.filter(r => !r.later), keys = urgent.map(r => r.key).join('|');
	const seen = useRef<Set<string>>(new Set()), ready = useRef(false), idle = useIsFetching() === 0, [up, setUp] = useState<string[]>([]);
	useEffect(() => {
		const fresh = keys.split('|').filter(k => k && !seen.current.has(k));
		fresh.forEach(k => seen.current.add(k));
		// Until everything has loaded once, whatever arrives was there before.
		if (ready.current && fresh.length) setUp(l => [...fresh, ...l]);
		if (home.data && idle) ready.current = true;
	}, [keys, home.data, idle]);
	const shown = up.map(k => urgent.find(r => r.key === k)).filter(r => !!r), close = (k: string) => setUp(l => l.filter(x => x !== k));
	return (
		<>
			{shown.length > 0 && <section aria-label="New requests" aria-live="assertive" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[115] flex flex-col gap-2.5 sm:left-auto sm:right-5 sm:w-[400px] lg:bottom-auto lg:top-[76px]">
				{shown.slice(0, 3).map(r => <div key={r.key} role="alert" onClick={e => { if ((e.target as HTMLElement).closest('a')) close(r.key); }} className="relative flex animate-scale-up flex-wrap items-center gap-x-3.5 gap-y-3 rounded-3xl bg-surface p-4 pr-12 shadow-xl ring-1 ring-line"><NeedRow r={r} /><button type="button" aria-label="Close, it stays on Home" onClick={() => close(r.key)} className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-full text-fg-muted hover:bg-surface-3"><X className="h-[18px] w-[18px]" /></button></div>)}
				{shown.length > 3 && <p className="rounded-full bg-surface px-4 py-2 text-center text-[14px] font-medium text-fg shadow-lg">{shown.length - 3} more on Home</p>}
			</section>}
			{up.length > 0 && sheets}
		</>
	);
}
