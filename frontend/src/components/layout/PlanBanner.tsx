'use client';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { AlertCircle, Clock, TrendingUp } from 'lucide-react';
import Link from 'next/link';

export default function PlanBanner() {
  const { user } = useAuth();

  // Only show for org-level users
  const isOrgUser = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? ''); // Only admins see plan banner

  const { data } = useQuery({
    queryKey: ['current-plan'],
    queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
    enabled: isOrgUser,
    staleTime: 5 * 60 * 1000, // cache 5 min
    throwOnError: false,
  });

  console.log(data)

  if (!data || !isOrgUser) return null;

  const { planStatus, employeeCount, employeeLimit, plan } = data;

  // Trial warning
  if (planStatus.status === 'trial' && planStatus.daysLeft <= 7) {
    return (
      <div className="bg-amber-500 text-white text-xs font-medium px-4 py-2 flex items-center gap-2">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Your trial ends in <strong>{planStatus.daysLeft} day{planStatus.daysLeft !== 1 ? 's' : ''}</strong>. Upgrade to continue using WefikHR.</span>
        <span className="ml-auto text-amber-200">Contact your administrator</span>
      </div>
    );
  }

  // Grace period (expired but within 7-day grace)
  if (planStatus.status === 'grace') {
    return (
      <div className="bg-orange-500 text-white text-xs font-medium px-4 py-2 flex items-center gap-2">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>
          Your plan has expired. You have <strong>{planStatus.graceDaysLeft} day{planStatus.graceDaysLeft !== 1 ? 's' : ''} remaining</strong> in your grace period before access is restricted.
        </span>
        <span className="ml-auto text-orange-200 shrink-0">Contact support to renew</span>
      </div>
    );
  }

  // Expired
  if (planStatus.status === 'expired') {
    return (
      <div className="bg-red-600 text-white text-xs font-medium px-4 py-2 flex items-center gap-2">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Your plan has <strong>expired</strong>. Some features are restricted. Please renew to continue.</span>
      </div>
    );
  }

  // Approaching employee limit (≥90%)
  if (employeeLimit > 0 && employeeCount / employeeLimit >= 0.9) {
    const remaining = employeeLimit - employeeCount;
    return (
      <div className="bg-amber-50 border-b border-amber-200 text-amber-800 text-xs font-medium px-4 py-2 flex items-center gap-2">
        <TrendingUp className="w-3.5 h-3.5 shrink-0 text-amber-500" />
        <span>
          {remaining === 0
            ? <><strong>Employee limit reached</strong> ({employeeCount}/{employeeLimit}). Upgrade your plan to add more.</>
            : <><strong>{remaining} employee slot{remaining !== 1 ? 's' : ''} remaining</strong> on your {plan} plan ({employeeCount}/{employeeLimit}).</>}
        </span>
        {user?.role === 'ORG_ADMIN' && remaining === 0 && (
          <span className="ml-auto text-amber-600 font-semibold">Contact support to upgrade</span>
        )}
      </div>
    );
  }

  // Plan expiring soon (within 30 days)
  if (planStatus.status === 'active' && planStatus.daysLeft && planStatus.daysLeft <= 30) {
    return (
      <div className="bg-blue-50 border-b border-blue-200 text-blue-800 text-xs px-4 py-2 flex items-center gap-2">
        <Clock className="w-3.5 h-3.5 shrink-0 text-blue-500" />
        <span>Your plan expires in <strong>{planStatus.daysLeft} days</strong>.</span>
      </div>
    );
  }

  return null;
}
