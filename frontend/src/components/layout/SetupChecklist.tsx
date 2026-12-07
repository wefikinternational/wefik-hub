'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';
import { CheckCircle, Circle, ChevronDown, ChevronUp, X, ArrowRight } from 'lucide-react';
import { useState } from 'react';

const STEP_LINKS: Record<string, string> = {
  company_profile: '/settings/company',
  departments:     '/settings/org-structure?tab=departments',
  designations:    '/settings/org-structure?tab=designations',
  shifts:          '/shifts',
  employees:       '/employees/new',
  leave_policies:  '/leaves/policies',
  salary_template: '/payroll/settings',
  first_payroll:   '/payroll',
};

export default function SetupChecklist() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const isOrgAdmin = user?.role === 'ORG_ADMIN';

  const { data } = useQuery({
    queryKey: ['setup-checklist'],
    queryFn: () => api.get('/organizations/current/checklist').then(r => r.data.data || r.data),
    enabled: isOrgAdmin,
    staleTime: 30000,
  });

  const markDone = useMutation({
    mutationFn: (step: string) => api.patch(`/organizations/current/checklist/${step}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['setup-checklist'] }),
  });

  if (!isOrgAdmin || !data || data.isComplete || dismissed) return null;
  if (!data.steps || data.steps.length === 0) return null;

  return (
    <div className="mx-5 mt-4 bg-surface rounded-xl border border-brand-200 overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-brand-50 border-b border-brand-100">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-brand-900">🚀 Get Started with WefikHR</p>
            <span className="text-xs font-semibold text-brand-700 bg-brand-100 px-2 py-0.5 rounded-full">
              {data.completed}/{data.total}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 bg-brand-100 rounded-full overflow-hidden w-48">
            <div className="h-full bg-brand-500 rounded-full transition-all duration-500"
              style={{ width: `${data.pct}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setCollapsed(c => !c)}
            className="p-1 hover:bg-brand-100 rounded-lg text-brand-500 transition-colors">
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button onClick={() => setDismissed(true)}
            className="p-1 hover:bg-brand-100 rounded-lg text-brand-400 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Steps */}
      {!collapsed && (
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-1.5">
          {data.steps.map((step: any) => (
            <div key={step.key}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all ${
                step.done ? 'bg-emerald-50' : 'bg-surface-2'
              }`}>

              {/* Tick button — click to manually mark done */}
              <button
                onClick={() => !step.done && markDone.mutate(step.key)}
                disabled={step.done || markDone.isPending}
                title={step.done ? 'Completed' : 'Mark as done'}
                className={`shrink-0 transition-all ${
                  step.done
                    ? 'cursor-default'
                    : 'hover:scale-110 cursor-pointer'
                }`}>
                {step.done
                  ? <CheckCircle className="w-4 h-4 text-emerald-500" />
                  : <Circle className="w-4 h-4 text-fg-subtle hover:text-brand-400" />}
              </button>

              {/* Label */}
              <span className={`text-xs flex-1 ${step.done ? 'text-emerald-700 line-through' : 'text-fg-2'}`}>
                {step.label}
              </span>

              {/* Start → navigate button */}
              {!step.done && (
                <button
                  onClick={() => router.push(STEP_LINKS[step.key] ?? '/dashboard')}
                  className="flex items-center gap-0.5 text-[10px] text-brand-500 hover:text-brand-700 font-semibold shrink-0 border border-brand-200 hover:bg-brand-50 px-2 py-1 rounded-md transition-colors">
                  Start <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Footer hint */}
      {!collapsed && (
        <div className="px-4 py-2 border-t border-line bg-surface-2">
          <p className="text-[10px] text-fg-subtle">
            Steps are marked automatically when you complete them. Click the ○ circle to mark manually.
          </p>
        </div>
      )}
    </div>
  );
}
