'use client';
import { useQuery } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Check, Zap, Mail, ShieldAlert } from 'lucide-react';

const PLANS = [
  { key: 'STARTER', label: 'Starter', price: '₹2,999', annualPrice: '₹2,499', empLimit: 'Up to 25 employees',
    color: 'border-gray-200', badge: 'bg-gray-100 text-gray-600',
    features: ['Core HR & Employee Management','Attendance Tracking','Leave Management','Basic Payroll','Holidays & Shifts'] },
  { key: 'GROWTH', label: 'Growth', price: '₹7,999', annualPrice: '₹6,499', empLimit: 'Up to 100 employees',
    color: 'border-brand-400 ring-2 ring-brand-200', badge: 'bg-brand-100 text-brand-700', popular: true,
    features: ['Everything in Starter','Salary Templates','Advanced Payroll','Late Deduction & Min Hours','Full Reports & CSV Export','Audit Log','Custom Fields','Company Branding'] },
  { key: 'ENTERPRISE', label: 'Enterprise', price: '₹18,999', annualPrice: '₹15,999', empLimit: 'Unlimited employees',
    color: 'border-violet-300 ring-2 ring-violet-100', badge: 'bg-violet-100 text-violet-700',
    features: ['Everything in Growth','RBAC (Custom Roles & Permissions)','Users & Access Management','Multi-location Support','API Access','Priority Support'] },
];

export default function BillingPage() {
  const { user, loading: authLoading } = useAuth();
  const isOrgAdmin = user?.role === 'ORG_ADMIN' || user?.role === 'SUPER_ADMIN';

  const { data: planData } = useQuery({
    queryKey: ['current-plan'],
    queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
    enabled: !!isOrgAdmin,
  });
  const currentPlan = planData?.plan ?? 'STARTER';

  if (!authLoading && user && !isOrgAdmin) {
    return (
      <div className="min-h-screen bg-gray-50/50 pb-10">
        <Topbar title="Plan & Billing" breadcrumb={['Settings']} />
        <div className="max-w-4xl mx-auto px-6 py-16 text-center">
          <div className="w-14 h-14 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-gray-900">Access Restricted</h1>
          <p className="text-sm text-gray-500 mt-2 max-w-sm mx-auto">
            Plan & Billing management is only accessible to Organization Administrators.
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Please contact your Org Admin if you need to upgrade your organization's subscription plan.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Plan & Billing" breadcrumb={['Settings']} />
      <div className="px-5 py-4 space-y-6">
        {planData && (
          <div className="bg-brand-50 border border-brand-200 rounded-xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-brand-600 font-semibold uppercase tracking-wide">Current Plan</p>
              <p className="text-lg font-bold text-brand-900 mt-0.5">{currentPlan}</p>
              {planData.planStatus?.expiresAt && (
                <p className="text-xs text-brand-600 mt-0.5">Expires: {new Date(planData.planStatus.expiresAt).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}</p>
              )}
            </div>
            <p className="text-xs text-brand-600">{planData.employeeCount ?? 0} / {planData.employeeLimit === 0 ? '∞' : planData.employeeLimit} employees</p>
          </div>
        )}
        <div>
          <h2 className="text-sm font-bold text-gray-800 mb-1">Upgrade your plan</h2>
          <p className="text-xs text-gray-500">All prices in INR. Annual billing saves up to 20%.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PLANS.map(plan => {
            const isCurrent = currentPlan === plan.key;
            return (
              <div key={plan.key} className={`bg-white rounded-xl border-2 p-5 relative ${plan.color}`}>
                {(plan as any).popular && !isCurrent && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-500 text-white text-[10px] font-bold px-3 py-1 rounded-full">MOST POPULAR</span>
                )}
                {isCurrent && (
                  <span className="absolute -top-3 right-4 bg-emerald-500 text-white text-[10px] font-bold px-3 py-1 rounded-full">CURRENT</span>
                )}
                <div className="mb-4">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${plan.badge}`}>{plan.label}</span>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-gray-900">{plan.price}</span>
                    <span className="text-xs text-gray-400">/mo</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">or {plan.annualPrice}/mo billed annually</p>
                  <p className="text-xs font-medium text-gray-600 mt-2">{plan.empLimit}</p>
                </div>
                <div className="space-y-2 mb-5">
                  {plan.features.map(f => (
                    <div key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="text-xs text-gray-600">{f}</span>
                    </div>
                  ))}
                </div>
                {isCurrent ? (
                  <div className="w-full text-center py-2 text-xs font-semibold text-emerald-600 bg-emerald-50 rounded-lg border border-emerald-200">✓ Current Plan</div>
                ) : (
                  <a href={`mailto:sales@wefik.in?subject=Upgrade to ${plan.label} Plan`}
                    className="flex items-center justify-center gap-1.5 w-full py-2 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg transition-colors">
                    <Zap className="w-3.5 h-3.5" /> Upgrade to {plan.label}
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <div className="bg-gray-50 rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4">
          <Mail className="w-8 h-8 text-gray-400 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-gray-800">Need help choosing?</p>
            <p className="text-xs text-gray-500 mt-0.5">Contact our sales team at <a href="mailto:sales@wefik.in" className="text-brand-600 font-medium hover:underline">sales@wefik.in</a>. We respond within 2 business hours.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
