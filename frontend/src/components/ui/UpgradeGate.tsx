'use client';
import { Shield, Zap, Lock } from 'lucide-react';
import { useAuth } from '@/lib/auth';

interface UpgradeGateProps {
  message?: string;
  requiredPlan?: 'GROWTH' | 'ENTERPRISE';
  feature?: string;
}

const PLAN_CONFIG = {
  GROWTH:     { label: 'Growth',     color: 'bg-blue-100 text-blue-700',     dot: 'bg-blue-400' },
  ENTERPRISE: { label: 'Enterprise', color: 'bg-violet-100 text-violet-700', dot: 'bg-violet-500' },
};

export default function UpgradeGate({
  message = 'This feature requires a higher plan. Please upgrade to access it.',
  requiredPlan,
  feature,
}: UpgradeGateProps) {
  const { user } = useAuth();
  const isOrgAdmin = user?.role === 'ORG_ADMIN' || user?.role === 'SUPER_ADMIN';

  const plans = requiredPlan === 'ENTERPRISE'
    ? ['ENTERPRISE']
    : ['GROWTH', 'ENTERPRISE'];

  return (
    <div className="py-16 text-center px-6">
      <div className="w-14 h-14 bg-violet-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <Shield className="w-7 h-7 text-violet-500" />
      </div>
      {feature && (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-violet-50 text-violet-700 border border-violet-200 px-3 py-1 rounded-full mb-3">
          <Zap className="w-3 h-3" /> {feature}
        </span>
      )}
      <p className="text-sm font-bold text-gray-800 mt-2">Upgrade Required</p>
      <p className="text-sm text-gray-500 mt-2 max-w-sm mx-auto">{message}</p>
      <div className="mt-5 flex flex-col items-center gap-2">
        <div className="flex gap-3 text-xs text-gray-400">
          {plans.map(p => {
            const cfg = PLAN_CONFIG[p as keyof typeof PLAN_CONFIG];
            return (
              <span key={p} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full inline-block ${cfg.dot}`} />
                <span className={`px-2 py-0.5 rounded-full font-semibold ${cfg.color}`}>{cfg.label}</span>
              </span>
            );
          })}
        </div>
        {isOrgAdmin ? (
          <a href="/settings/billing"
            className="inline-flex items-center gap-1.5 mt-3 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg transition-colors">
            <Zap className="w-3.5 h-3.5" /> View Plans & Upgrade
          </a>
        ) : (
          <div className="inline-flex items-center gap-1.5 mt-3 text-xs font-semibold text-gray-500 bg-gray-100 border border-gray-200 px-4 py-2 rounded-lg cursor-not-allowed">
            <Lock className="w-3.5 h-3.5 text-gray-400" /> Contact Org Admin to Upgrade
          </div>
        )}
      </div>
    </div>
  );
}
