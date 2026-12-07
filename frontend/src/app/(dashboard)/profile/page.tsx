'use client';
import { useAuth } from '@/lib/auth';
import { EmployeeProfileContent } from '@/components/employees/EmployeeProfileContent';

export default function MyProfilePage() {
    const { user, loading } = useAuth();
    
    if (loading) return <div className="p-6"><div className="h-64 bg-surface-3 rounded-xl animate-pulse" /></div>;
    
    if (!user?.employeeId) {
        return <div className="p-6">Employee profile not found. You might not be linked to an employee record.</div>;
    }

    return <EmployeeProfileContent employeeId={user.employeeId} isProfileMode={true} />;
}
