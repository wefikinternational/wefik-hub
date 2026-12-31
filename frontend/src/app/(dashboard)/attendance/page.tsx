'use client';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import MyMonth from '@/components/attendance/MyMonth';
import TeamMonth from '@/components/attendance/TeamMonth';
import TeamToday from '@/components/attendance/TeamToday';
import Topbar from '@/components/layout/Topbar';
import { Tabs } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import api from '@/lib/api';

type View = 'today' | 'team' | 'mine';

export default function AttendancePage() {
    const { user } = useAuth();
    const { isAttendance: team, canViewAllAttendance, canEditAttendance, loading } = useEffectiveRole();
    const { data: me } = useQuery({ queryKey: ['my-employee-data'], queryFn: () => api.get('/employees/me').then(r => r.data.data), enabled: !!user?.employeeId });
    const [picked, setPicked] = useState<View | null>(null);

    // The address can name a view, so that Home can link to "today".
    useEffect(() => {
        const v = new URLSearchParams(window.location.search).get('view');
        if (v === 'today' || v === 'team' || v === 'mine') setPicked(v);
    }, []);

    const items: { value: View; label: string }[] = [
        ...(team ? [{ value: 'today' as const, label: 'Today' }, { value: 'team' as const, label: 'Team month' }] : []),
        ...(user?.employeeId ? [{ value: 'mine' as const, label: 'My month' }] : []),
    ];
    const view = items.find(i => i.value === picked)?.value ?? items[0]?.value;
    return (
        <div>
            <Topbar title="Attendance" subtitle={format(new Date(), 'EEEE, d MMMM yyyy')} />
            <div className="space-y-5 px-4 pb-6 pt-3 sm:px-6">
                {items.length > 1 && <Tabs<View> value={view!} onChange={setPicked} items={items} />}
                {loading ? null : view === 'today' ? <TeamToday /> : view === 'team' ? <TeamMonth canEdit={!!canEditAttendance} viewAll={canViewAllAttendance} me={me} /> : view === 'mine' ? <MyMonth me={me} /> : <p className="rounded-2xl bg-surface px-6 py-14 text-center text-[15px] text-fg-muted">Your login is not linked to an employee record, so there is no attendance to show.</p>}
            </div>
        </div>
    );
}
