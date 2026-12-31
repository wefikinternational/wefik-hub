import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';

export type Day = {
	id: string; date: string; checkIn: string; checkOut: string | null; pausedAt: string | null; lateMark: boolean; status: string; workingFrom?: string;
	workedSec: number; breakSec: number; dayNote: string | null; needsReview: boolean; photoIn: boolean; photoOut: boolean;
};
export type Rule = { permission: 'NONE' | 'CODE' | 'APPROVAL'; photoIn: boolean; photoOut: boolean; pause: boolean; dayNote: boolean };
export type Clock = { now: string; rule: Rule; shift: any; workDay: boolean; permission: string; hasCode: boolean; asked: boolean; declinedNote: string | null; record: Day | null };

const KEY = ['clock-me'];
/** Everything that shows somebody's day: refresh it after each change. */
export const CLOCK_KEYS = ['clock-me', 'clock-board', 'clock-review', 'fix-requests', 'attendance-today-mine', 'employee-stats-dash', 'dashboard-hr-manager', 'dashboard-org-admin', 'attendance-today-list', 'attendance-monthly-my', 'attendance-matrix'];

/** The signed-in person's working day. The server keeps the time; the phone only shows it running. */
export function useClock() {
	const { user } = useAuth();
	const qc = useQueryClient();
	const mine = !!user?.employeeId;
	const q = useQuery<Clock | null>({
		queryKey: KEY, enabled: mine,
		queryFn: () => api.get('/attendance/clock/me').then(r => r.data.data ?? null),
		// While HR has to answer, look often; otherwise now and then, and whenever the person comes back to the page.
		refetchInterval: x => (x.state.data && x.state.data.permission !== 'OPEN' && !x.state.data.record?.checkIn ? 8_000 : 60_000),
		refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
	});
	const refresh = () => Promise.all(CLOCK_KEYS.map(k => qc.invalidateQueries({ queryKey: [k] })));
	const send = (path: string, done?: string) => ({ mutationFn: (d?: FormData | object) => api.post(`/attendance/${path}`, d ?? {}), onSuccess: async () => { await refresh(); if (done) toast.success(done); },
		// HR may have changed the rules since the page was opened: show what is needed now.
		onError: () => void qc.invalidateQueries({ queryKey: KEY }) });
	const start = useMutation<any, any, any>(send('check-in', 'You are clocked in'));
	const stop = useMutation<any, any, any>(send('check-out', 'You are clocked out. Well done today'));
	const pause = useMutation<any, any, any>(send('clock/pause'));
	const resume = useMutation<any, any, any>(send('clock/resume'));
	const ask = useMutation<any, any, any>(send('clock/ask', 'HR has your request'));
	return { mine, clock: q.data ?? null, loading: q.isLoading, at: q.dataUpdatedAt, start, stop, pause, resume, ask };
}

/** Seconds worked and on a break, counting on from what the server said at `at`. */
export function useTicking(day: Day | null | undefined, at: number) {
	const running = !!day?.checkIn && !day.checkOut;
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!running) return;
		setNow(Date.now());
		const t = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(t);
	}, [running, at]);
	const since = running ? Math.max(0, (now - at) / 1000) : 0;
	return { worked: Math.floor((day?.workedSec ?? 0) + (day?.pausedAt ? 0 : since)), rest: Math.floor((day?.breakSec ?? 0) + (day?.pausedAt ? since : 0)) };
}

const two = (n: number) => String(n).padStart(2, '0');
export const clockText = (s: number) => `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
export const spanText = (s: number) => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };

/** What was entered with a clock-in or clock-out, with the photo as a file. */
export function form(fields: Record<string, string | undefined>, photo: Blob | null) {
	const f = new FormData();
	for (const [k, v] of Object.entries({ source: matchMedia('(pointer: coarse)').matches ? 'phone' : 'web', ...fields })) if (v) f.append(k, v);
	if (photo) f.append('photo', photo, 'photo.jpg');
	return f;
}
