'use client';
import { redirect } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import Candidates from '@/components/hub/Candidates';
export default function CandidatesPage() {
	const { user } = useAuth();
	if (user && !['ORG_ADMIN', 'HR_MANAGER'].includes(user.role)) redirect('/jobs');
	return user ? <Candidates /> : null;
}
