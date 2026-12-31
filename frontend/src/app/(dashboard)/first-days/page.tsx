'use client';
import { redirect } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import FirstDays from '@/components/hub/FirstDays';
export default function FirstDaysPage() {
	const { user } = useAuth();
	if (user && !['ORG_ADMIN', 'HR_MANAGER'].includes(user.role)) redirect('/dashboard');
	return user ? <FirstDays /> : null;
}
