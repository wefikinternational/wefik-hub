import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** Today for the signed-in person: attendance, shift, and checking in and out. */
export function useMyDay() {
	const { user } = useAuth();
	const qc = useQueryClient();
	const mine = !!user?.employeeId;

	const { data: attendance } = useQuery({
		queryKey: ['attendance-today-mine'],
		queryFn: () => api.get('/attendance/my/today').then(r => r.data.data ?? null),
		enabled: mine,
		refetchInterval: 30_000,
	});
	const { data: shift, isSuccess: shiftKnown } = useQuery({
		queryKey: ['my-shift'],
		queryFn: () => api.get('/attendance/my/shift').then(r => r.data.data ?? null),
		enabled: mine,
	});

	// Show the change at once; put the old state back if the server refuses.
	const change = <V,>(patch: () => object) => ({
		onMutate: async (_v: V) => {
			await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
			const previous = qc.getQueryData(['attendance-today-mine']);
			qc.setQueryData(['attendance-today-mine'], (old: any) => ({ ...(old ?? {}), ...patch() }));
			return { previous };
		},
		onError: (_e: unknown, _v: V, context: any) => {
			qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
			qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
		},
	});
	const refresh = (message: string) => async () => {
		await Promise.all([
			...['attendance-today-mine', 'employee-stats-dash', 'dashboard-hr-manager', 'dashboard-org-admin', 'attendance-today-list'].map(k => qc.invalidateQueries({ queryKey: [k] })),
			qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' }),
		]);
		toast.success(message);
	};
	const checkIn = useMutation({
		mutationFn: (data?: any) => api.post('/attendance/check-in', { source: 'web', ...data }),
		...change<any>(() => ({ checkIn: new Date().toISOString(), checkOut: null })),
		onSuccess: refresh('You are checked in'),
	});
	const checkOut = useMutation({
		mutationFn: () => api.post('/attendance/check-out', { source: 'web' }),
		...change<void>(() => ({ checkOut: new Date().toISOString() })),
		onSuccess: refresh('You are checked out'),
	});

	const s = shift?.shift;
	const shiftName = s ? `${new Date(shift.effectiveFrom) > new Date() ? 'Next: ' : ''}${s.name} (${s.startTime} - ${s.endTime})` : undefined;
	/** The server refuses a check-in until HR has set a shift. */
	const noShift = shiftKnown && !s;
	return { mine, noShift, attendance, shift, shiftName, checkIn, checkOut };
}
