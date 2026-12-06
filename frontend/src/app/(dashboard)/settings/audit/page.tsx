'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  ArrowLeft, Shield, Search, Filter, Download,
  User, DollarSign, Calendar, Users, Settings,
  LogIn, LogOut, CheckCircle, XCircle, Play,
  Clock, ChevronDown, ChevronRight,
  Upload,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import UpgradeGate from '@/components/ui/UpgradeGate';
import NoPermission from '@/components/ui/NoPermission';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import { getAvatarUrl } from '@/lib/utils';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';

// ── Config ────────────────────────────────────────────────────────────────────
const ACTION_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  CREATE: { label: 'Created', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle },
  UPDATE: { label: 'Updated', color: 'bg-blue-100 text-blue-700', icon: Settings },
  DELETE: { label: 'Deleted', color: 'bg-red-100 text-red-600', icon: XCircle },
  LOGIN: { label: 'Login', color: 'bg-gray-100 text-gray-600', icon: LogIn },
  LOGOUT: { label: 'Logout', color: 'bg-gray-100 text-gray-500', icon: LogOut },
  LOGIN_FAILED: { label: 'Login Failed', color: 'bg-red-100 text-red-600', icon: XCircle },
  APPROVE: { label: 'Approved', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle },
  REJECT: { label: 'Rejected', color: 'bg-red-100 text-red-600', icon: XCircle },
  RUN_PAYROLL: { label: 'Ran Payroll', color: 'bg-violet-100 text-violet-700', icon: Play },
  MARK_PAID: { label: 'Marked Paid', color: 'bg-emerald-100 text-emerald-700', icon: DollarSign },
  MARK_UNPAID: { label: 'Reverted Paid', color: 'bg-amber-100 text-amber-700', icon: DollarSign },
  PLAN_CHANGED: { label: 'Plan Changed', color: 'bg-violet-100 text-violet-700', icon: Shield },
  ORG_CREATED: { label: 'Org Created', color: 'bg-brand-100 text-brand-700', icon: Users },
  EXPORT: { label: 'Exported', color: 'bg-gray-100 text-gray-600', icon: Download },
};

const ENTITY_ICON: Record<string, any> = {
  Employee: Users,
  LeaveRequest: Calendar,
  PayrollRecord: DollarSign,
  SalaryStructure: DollarSign,
  SalaryTemplate: DollarSign,
  User: User,
  Organization: Shield,
  Attendance: Clock,
};

const ALL_ACTIONS = Object.keys(ACTION_CONFIG);
const ALL_ENTITIES = ['Employee', 'LeaveRequest', 'PayrollRecord', 'SalaryStructure', 'User', 'Organization', 'Attendance', 'LateDeductionPolicy', 'MinHoursPolicy'];

// ── Log Row ───────────────────────────────────────────────────────────────────
function LogRow({ log }: { log: any }) {
  const [expanded, setExpanded] = useState(false);
  const actionCfg = ACTION_CONFIG[log.action] ?? { label: log.action, color: 'bg-gray-100 text-gray-600', icon: Settings };
  const EntityIcon = ENTITY_ICON[log.entity] ?? Settings;
  const ActionIcon = actionCfg.icon;

  const hasChanges = log.newValues && Object.keys(log.newValues).length > 0;

  // Build human-readable description
  const desc = (() => {
    const who = log.userEmail?.split('@')[0] ?? 'Someone';
    const what = actionCfg.label.toLowerCase();
    const obj = log.entityLabel ? `"${log.entityLabel}"` : log.entityId ? `#${log.entityId.slice(0, 8)}` : '';
    return `${who} ${what} ${log.entity}${obj ? ` ${obj}` : ''}`;
  })();

  return (
    <div className={`border-b border-gray-100 last:border-0 transition-colors ${expanded ? 'bg-gray-50' : 'hover:bg-gray-50/60'}`}>
      <div className="grid grid-cols-1 md:grid-cols-[130px_120px_1fr_100px_130px_16px] gap-3 px-5 py-3 cursor-pointer items-center" onClick={() => hasChanges && setExpanded(e => !e)}>
        {/* Action badge */}
        <div className="flex items-center">
          <span className={`inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md w-fit ${actionCfg.color}`}>
            <ActionIcon className="w-3.5 h-3.5" />
            {actionCfg.label}
          </span>
        </div>

        {/* Entity type */}
        <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium">
          <EntityIcon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{log.entity}</span>
        </div>

        {/* Description */}
        <div className="min-w-0 flex flex-col justify-center">
          <p className="text-[13px] text-gray-800 font-medium leading-snug truncate">{desc}</p>
          {log.ipAddress && <p className="text-[10px] text-gray-400 mt-0.5 font-mono">{log.ipAddress}</p>}
        </div>

        {/* User */}
        <div className="flex flex-col justify-center">
          <p className="text-[13px] text-gray-700 font-medium truncate">{log.userEmail?.split('@')[0]}</p>
          <p className="text-[10px] text-gray-400 capitalize truncate">{log.userRole?.toLowerCase().replace('_', ' ')}</p>
        </div>

        {/* Time */}
        <div className="flex flex-col justify-center">
          <p className="text-[12px] text-gray-600 font-medium">{formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}</p>
          <p className="text-[10px] text-gray-400">{format(new Date(log.createdAt), 'dd MMM HH:mm')}</p>
        </div>

        {/* Expand indicator */}
        <div className="flex items-center justify-end text-gray-400">
          {hasChanges ? (expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />) : <div className="w-4 h-4" />}
        </div>
      </div>

      {/* Expanded: show changed values */}
      {expanded && hasChanges && (
        <div className="px-5 pb-4 pt-1">
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden text-xs">
            <div className="bg-gray-50 px-3 py-1.5 border-b border-gray-200 text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
              Changed Values
            </div>
            <div className="divide-y divide-gray-50">
              {Object.entries(log.newValues).filter(([k]) => !['createdAt', 'updatedAt'].includes(k)).map(([key, val]) => (
                <div key={key} className="flex items-start gap-4 px-3 py-2">
                  <span className="text-gray-400 font-mono w-36 shrink-0">{key}</span>
                  <span className="text-gray-700 break-all">
                    {val === null ? <span className="text-gray-300 italic">null</span>
                      : typeof val === 'object' ? <span className="text-gray-500 font-mono">{JSON.stringify(val).slice(0, 100)}</span>
                        : String(val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AuditLogPage() {
  const { isOrgAdmin, isSuperAdmin, canViewAuditLog, loading: roleLoading } = useEffectiveRole();
  const isAdminRole = isOrgAdmin || isSuperAdmin;
  const hasAccess = isAdminRole || canViewAuditLog;
  const { user } = useAuth();

  const [filters, setFilters] = useState({
    action: '', entity: '', from: '', to: '', search: '',
  });
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  const endpoint = isSuperAdmin ? '/audit/super-admin' : '/audit';

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-logs', filters, page, endpoint],
    queryFn: () => api.get(endpoint, {
      params: {
        page, limit: 50,
        action: filters.action || undefined,
        entity: filters.entity || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      },
    }).then(r => r.data),
    retry: false,
    enabled: !roleLoading && !!hasAccess,
  });

  if (!roleLoading && !hasAccess) return (
    <div><Topbar title="Audit Log" breadcrumb={['Settings']} /><NoPermission action="view audit log" /></div>
  );

  // Extract error message from API response
  const errorMsg = (error as any)?.response?.data?.message ?? null;
  const isPlanError = (error as any)?.response?.status === 403;

  const logs: any[] = data?.data || [];
  const meta = data?.meta || {};

  const activeFilterCount = [filters.action, filters.entity, filters.from, filters.to].filter(Boolean).length;

  const exportCsv = () => {
    const headers = ['Time', 'Action', 'Entity', 'Description', 'User', 'Role', 'IP'];
    const rows = logs.map(l => {
      const actionCfg = ACTION_CONFIG[l.action] ?? { label: l.action };
      const EntityIcon = ENTITY_ICON[l.entity] ?? Settings;
      const desc = `${l.userEmail?.split('@')[0]} ${actionCfg.label.toLowerCase()} ${l.entity}${l.entityLabel ? ` "${l.entityLabel}"` : ''}`;
      return [
        format(new Date(l.createdAt), 'dd/MM/yyyy HH:mm:ss'),
        l.action, l.entity, desc, l.userEmail, l.userRole, l.ipAddress ?? '',
      ];
    });
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `audit_log_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
  };

  return (
    <div>
      <Topbar title="Audit Log" breadcrumb={['Settings']} />
      <div className="px-5 py-4 space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm text-gray-500 mt-0.5">
              Complete trail of all actions taken in your organization.
              {meta.total > 0 && <span className="text-gray-400"> {meta.total.toLocaleString()} total entries.</span>}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => setShowFilters(f => !f)}
              className={`flex items-center gap-1.5 text-sm font-medium border px-3 py-1.5 rounded-md cursor-pointer transition-colors ${showFilters || activeFilterCount > 0
                ? 'bg-brand-50 border-brand-300 text-brand-700'
                : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                }`}>
              <Filter className="w-3.5 h-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <span className="bg-brand-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <Button
              onClick={exportCsv}
              icon={<Upload className="w-4 h-4" />}
              label="Export CSV"
              disabled={logs.length === 0}
              className="text-white"
            />

          </div>
        </div>

        {/* Filters panel */}
        {showFilters && (
          <div className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Action</label>
              <Select
                value={filters.action}
                onChange={val => { setFilters(f => ({ ...f, action: val })); setPage(1); }}
                placeholder="All Actions"
                options={[
                  { value: '', label: 'All Actions' },
                  ...ALL_ACTIONS.map(a => ({ value: a, label: ACTION_CONFIG[a]?.label ?? a }))
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Entity</label>
              <Select
                value={filters.entity}
                onChange={val => { setFilters(f => ({ ...f, entity: val })); setPage(1); }}
                placeholder="All Entities"
                options={[
                  { value: '', label: 'All Entities' },
                  ...ALL_ENTITIES.map(e => ({ value: e, label: e }))
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">From Date</label>
              <Input type="date" value={filters.from} onChange={e => { setFilters(f => ({ ...f, from: e.target.value })); setPage(1); }}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">To Date</label>
              <Input type="date" value={filters.to} onChange={e => { setFilters(f => ({ ...f, to: e.target.value })); setPage(1); }}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            {activeFilterCount > 0 && (
              <div className="col-span-2 md:col-span-4 flex justify-end">
                <button onClick={() => { setFilters({ action: '', entity: '', from: '', to: '', search: '' }); setPage(1); }}
                  className="text-xs text-red-500 hover:text-red-700 font-medium">
                  Clear all filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* Log table */}
        <div className="bg-white rounded-md border border-gray-200 overflow-hidden">
          {/* Column headers */}
          <div className="hidden md:grid grid-cols-[130px_120px_1fr_100px_130px_16px] gap-3 px-5 py-2.5 bg-gray-50 border-b border-gray-100">
            {['Action', 'Entity', 'Description', 'User', 'Time', ''].map(h => (
              <p key={h} className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">{h}</p>
            ))}
          </div>

          {isLoading ? (
            <div className="p-4 space-y-2">
              {[...Array(8)].map((_, i) => <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />)}
            </div>
          ) : isPlanError ? (
            <UpgradeGate message={errorMsg ?? undefined} feature="Audit Log" />
          ) : logs.length === 0 ? (
            <div className="py-16 text-center">
              <Shield className="w-12 h-12 text-gray-200 mx-auto mb-3" />
              <p className="text-sm font-medium text-gray-500">No audit logs yet</p>
              <p className="text-xs text-gray-400 mt-1">Actions will appear here as your team uses WefikHR</p>
            </div>
          ) : (
            logs.map(log => <LogRow key={log.id} log={log} />)
          )}
        </div>

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <p className="text-gray-500 text-xs">
              Page {meta.page} of {meta.totalPages} · {meta.total?.toLocaleString()} entries
            </p>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 border border-gray-300 text-gray-600 rounded-lg text-xs hover:bg-gray-50 disabled:opacity-40">
                ← Prev
              </button>
              <button onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))} disabled={page === meta.totalPages}
                className="px-3 py-1.5 border border-gray-300 text-gray-600 rounded-lg text-xs hover:bg-gray-50 disabled:opacity-40">
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
