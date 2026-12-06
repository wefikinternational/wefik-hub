'use client';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import Sidebar from '@/components/layout/Sidebar';
import PlanBanner from '@/components/layout/PlanBanner';
import ModalScrollLock from '@/components/layout/ModalScrollLock';
import { LayoutProvider } from '@/lib/LayoutContext';

import { SocketProvider } from '@/providers/SocketProvider';
import CredentialsHost from '@/components/employees/CredentialsDialog';
import ChangePasswordModal from '@/components/auth/ChangePasswordModal';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
	const { isAuthenticated, loading, user } = useAuth();
	const router = useRouter();
	const pathname = usePathname();

	const isOrgUser = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? ''); // Only admins check plan status

	const { data: planData } = useQuery({
		queryKey: ['current-plan-layout'],
		queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
		enabled: isAuthenticated && isOrgUser,
		staleTime: 2 * 60 * 1000,
		retry: false,
	});

	const isHardLocked = planData?.planStatus?.isHardLocked === true;
	const isOnLockPage = pathname === '/account-locked';

	useEffect(() => {
		if (!loading && !isAuthenticated) router.push('/login');
	}, [loading, isAuthenticated, router]);

	useEffect(() => {
		if (isHardLocked && !isOnLockPage) router.push('/account-locked');
		if (!isHardLocked && isOnLockPage) router.push('/dashboard');
	}, [isHardLocked, isOnLockPage, router]);

	if (loading) {
		return (
			<div className="min-h-screen bg-gray-100 flex items-center justify-center">
				<div className="animate-spin rounded-full h-7 w-7 border-2 border-brand-600 border-t-transparent" />
			</div>
		);
	}
	if (!isAuthenticated) return null;

	return (
		<SocketProvider>
			<LayoutProvider>
				<div className="flex min-h-screen bg-gray-100">
					<ModalScrollLock />
					<CredentialsHost />
					<ChangePasswordModal />
					<Sidebar />
					<main className="flex-1 lg:ml-[240px] min-h-screen min-w-0 transition-all">
						<PlanBanner />

						{children}
					</main>
				</div>
			</LayoutProvider>
		</SocketProvider>
	);
}
