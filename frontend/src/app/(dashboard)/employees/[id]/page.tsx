'use client';

import { useParams } from 'next/navigation';
import { EmployeeProfileContent } from '@/components/employees/EmployeeProfileContent';

export default function EmployeeDetailPage() {
    const { id } = useParams();
    return <EmployeeProfileContent employeeId={id as string} />;
}
