import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import api from '@/lib/api';

const NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

/** Tells whether a date is a working day under the company's work policy (weekend, off Saturdays, special working days). */
export function useWorkDays() {
	const { data: policy } = useQuery({ queryKey: ['work-policy'], queryFn: () => api.get('/organizations/current/work-policy').then(r => r.data.data || r.data) });
	const { data: extra } = useQuery({ queryKey: ['special-working-days'], queryFn: () => api.get('/organizations/current/special-working-days').then(r => r.data.data || r.data || []) });
	const special = useMemo(() => new Set((Array.isArray(extra) ? extra : []).map((s: any) => format(new Date(s.date), 'yyyy-MM-dd'))), [extra]);
	return useCallback((date: Date) => {
		if (special.has(format(date, 'yyyy-MM-dd'))) return true;
		const name = NAMES[date.getDay()];
		if (!(policy?.workingDays ?? NAMES.slice(1, 6)).includes(name)) return false;
		return !(name === 'SATURDAY' && policy?.weekendType === 'ALTERNATE_SATURDAY' && (policy.offSaturdays ?? [2, 4]).includes(Math.ceil(date.getDate() / 7)));
	}, [policy, special]);
}
