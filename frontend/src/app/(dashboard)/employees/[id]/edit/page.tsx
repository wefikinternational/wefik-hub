'use client';

import { useParams } from 'next/navigation';
import { EmployeeProfileEditContent } from '@/components/employees/EmployeeProfileEditContent';

export default function EditEmployeePage() {
    const { id } = useParams();
    return <EmployeeProfileEditContent employeeId={id as string} />;
}
