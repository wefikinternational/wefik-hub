'use client';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { format } from 'date-fns';
import AttendanceMatrix from '@/components/ui/AttendanceMatrix';

export default function AttendancePage() {
    const { user } = useAuth();
    const { isAttendance: isHR, canViewAllAttendance, canEditAttendance } = useEffectiveRole();
    const { data: myEmployeeData } = useQuery({
        queryKey: ['my-employee-data'],
        queryFn: () => api.get(`/employees/me`).then(r => r.data.data),
        enabled: !!user?.employeeId,
    });

    return (
        <div>
            <Topbar title="Attendance" subtitle={format(new Date(), 'EEEE, dd MMMM yyyy')} />
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
                <AttendanceMatrix isHR={isHR} canViewAllAttendance={canViewAllAttendance} canEditAttendance={canEditAttendance} user={user} myEmployeeData={myEmployeeData} />
            </div>
        </div>
    );
}
