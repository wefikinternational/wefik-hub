'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { keepAlerts } from '@/lib/phone';
import Sidebar from '@/components/layout/Sidebar';
import BottomBar from '@/components/layout/BottomBar';
import PlanBanner from '@/components/layout/PlanBanner';
import PhoneFit from '@/components/layout/PhoneFit';
import ModalScrollLock from '@/components/layout/ModalScrollLock';
import { LayoutProvider } from '@/lib/LayoutContext';

import { SocketProvider } from '@/providers/SocketProvider';
import CredentialsHost from '@/components/employees/CredentialsDialog';
import ChangePasswordModal from '@/components/auth/ChangePasswordModal';
import CommandPalette from '@/components/layout/CommandPalette';
import HrAlerts from '@/components/home/HrAlerts';
import AppHeader from '@/components/layout/AppHeader';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
	const { isAuthenticated, loading, user } = useAuth();
	const router = useRouter();
	const pathname = usePathname();
	// The first render must match the server's (the spinner), even when the sign-in check is already back.
	const [started, setStarted] = useState(false);
	useEffect(() => setStarted(true), []);

	const isOrgUser = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? ''); // Only admins check plan status

	const { data: planData } = useQuery({
		queryKey: ['current-plan-layout'],
		queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
		enabled: isAuthenticated && isOrgUser,
		staleTime: 2 * 60 * 1000,
		retry: false,
	});

	useEffect(() => { if (user?.id) void keepAlerts(); }, [user?.id]);

	const isHardLocked = planData?.planStatus?.isHardLocked === true;
	const isOnLockPage = pathname === '/account-locked';

	useEffect(() => {
		if (!loading && !isAuthenticated) router.push('/login');
	}, [loading, isAuthenticated, router]);

	useEffect(() => {
		if (isHardLocked && !isOnLockPage) router.push('/account-locked');
		if (!isHardLocked && isOnLockPage) router.push('/dashboard');
	}, [isHardLocked, isOnLockPage, router]);

	if (loading || !started) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="animate-spin rounded-full h-6 w-6 border-2 border-brand-500 border-t-transparent" />
			</div>
		);
	}
	if (!isAuthenticated) return null;

	return (
		<SocketProvider>
			<LayoutProvider>
				<div className="flex min-h-screen">
					<ModalScrollLock />
					<PhoneFit />
					<CredentialsHost />
					<ChangePasswordModal />
					<CommandPalette />
					<HrAlerts />
					<AppHeader />
					<Sidebar />
					<BottomBar />
					<main className="flex-1 min-h-screen min-w-0 pb-24 pt-16 lg:ml-[232px] lg:pb-10">
						<PlanBanner />

						{/* Re-keyed per route so each page fades in (disabled by prefers-reduced-motion). */}
						<div key={pathname} className="mx-auto max-w-[1480px] animate-page-in">
							{children}
						</div>
					</main>
				</div>
			</LayoutProvider>
		</SocketProvider>
	);
}
