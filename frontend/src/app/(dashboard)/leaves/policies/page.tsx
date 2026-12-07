'use client';
import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import { completeChecklistStep } from '@/lib/checklist';
import { format } from 'date-fns';
import {
  ArrowLeft, Plus, Pencil, Save, X, Check,
  Users, UserPlus, AlertTriangle, ChevronDown, ChevronUp, Search, Trash2,
  Umbrella, Stethoscope, Clock, Calendar, ArrowRight, Filter, ChevronRight, ChevronLeft, CheckSquare, FileSpreadsheet
} from 'lucide-react';
import { toast } from 'sonner';

import { getAvatarUrl } from '@/lib/utils';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { Button } from '@/components/common/Button';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { ImportLeaveModal } from '@/components/modal/ImportLeaveModal';

const LEAVE_TYPES = [
  'Casual Leave', 'Sick Leave', 'Earned Leave', 'Privilege Leave',
  'Maternity Leave', 'Paternity Leave', 'Bereavement Leave',
  'Compensatory Leave', 'Loss of Pay', 'Unpaid Leave', 'Study Leave',
];

// ── Policy Modal ──────────────────────────────────────────────────────────────
function PolicyModal({ policy, onClose }: any) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    leaveType: policy?.leaveType || '',
    annualDays: policy?.annualDays ?? 12,
    carryForward: policy?.carryForward ?? false,
    maxCarry: policy?.maxCarry ?? 0,
    encashable: policy?.encashable ?? false,
    accrualType: policy?.accrualType || 'annual',
    isPaid: policy?.isPaid ?? true,
    customType: '',
  });
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

  const mutation = useMutation({
    mutationFn: (data: any) => policy?.id
      ? api.patch(`/leaves/policies/${policy.id}`, data)
      : api.post('/leaves/policies', data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['leave-policies'] }); onClose(); },
    onError: (e: any) => setError(e.response?.data?.message || 'Failed to save'),
  });

  const handleSubmit = () => {
    const leaveType = form.leaveType === '__custom' ? form.customType.trim() : form.leaveType;
    if (!leaveType) { setError('Leave type is required'); return; }
    if (form.leaveType !== 'Compensatory Leave' && (!form.annualDays || form.annualDays <= 0)) { setError('Annual days must be greater than 0'); return; }
    const { customType, leaveType: _, ...rest } = form;
    mutation.mutate({ ...rest, leaveType });
  };

  const ic = "";

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-surface rounded-xl shadow-xl w-full max-w-lg p-4 sm:p-6 max-h-[95vh] overflow-y-auto flex flex-col border border-line shadow-xs">
        <div className="flex items-center justify-between mb-5 shrink-0">
          <h2 className="text-base font-semibold">{policy?.id ? 'Edit' : 'New'} Leave Policy</h2>
          <button onClick={onClose} className="p-1 hover:bg-surface-3 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-fg-2 mb-1.5">Leave Type *</label>
            {policy?.id ? (
              <Input value={form.leaveType} disabled className={`${ic} bg-surface-2 text-fg-muted`} />
            ) : (
              <>
                <Select
                  value={form.leaveType}
                  onChange={(val) => {
                    set('leaveType', val);
                    if (val === 'Compensatory Leave') {
                      setForm(f => ({ ...f, leaveType: val, annualDays: 0, isPaid: true, carryForward: false, encashable: false }));
                    }
                  }}
                  placeholder="Select type"
                  options={[
                    ...LEAVE_TYPES.map(t => ({ value: t, label: t })),
                    { value: '__custom', label: 'Custom…' }
                  ]}
                />
                {form.leaveType === '__custom' && (
                  <Input className={`${ic} mt-2`} placeholder="Enter custom leave type name"
                    value={form.customType} onChange={e => set('customType', e.target.value)} />
                )}
              </>
            )}
            {form.leaveType === 'Compensatory Leave' && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-100 rounded-lg flex items-start gap-2.5">
                <div className="mt-0.5">
                  <svg className="w-4 h-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <p className="text-[13px] text-blue-700 leading-snug">
                  <strong>Special Behavior:</strong> Compensatory Leave bypasses normal annual limits and is only applicable by HR. You can safely set Annual Days to 0.
                </p>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-fg-2 mb-1.5">Annual Days *</label>
              <Input
                type="number" min={0} max={365} step={0.5}
                value={form.leaveType === 'Compensatory Leave' ? '0' : (form.annualDays === 0 ? '0' : (form.annualDays || ''))}
                disabled={form.leaveType === 'Compensatory Leave'}
                onChange={e => {
                  const v = e.target.value;
                  set('annualDays', v === '' ? '' : parseFloat(v) || 0);
                }}
                className={ic}
                placeholder="e.g. 12"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-fg-2 mb-1.5">Accrual</label>
              <Select
                value={form.accrualType}
                disabled={form.leaveType === 'Compensatory Leave'}
                onChange={(val) => set('accrualType', val)}
                options={[
                  { value: "annual", label: "Annual (Start of year)" },
                  { value: "monthly", label: "Monthly (Pro-rated)" },
                  { value: "weekly", label: "Weekly" }
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
            {[
              { key: 'isPaid', label: 'Paid Leave' },
              { key: 'carryForward', label: 'Carry Forward' },
              { key: 'encashable', label: 'Encashable' },
            ].map(({ key, label }) => {
              const isForcedPaid = form.leaveType === 'Compensatory Leave' && key === 'isPaid';
              const checked = isForcedPaid ? true : (form as any)[key];
              const disabled = isForcedPaid || form.leaveType === 'Compensatory Leave';

              return (
                <button key={key}
                  disabled={disabled}
                  onClick={() => !disabled && set(key, !(form as any)[key])}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-all ${checked
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-line text-fg-muted hover:border-line-strong'
                    } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}>
                  <div className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${checked ? 'bg-brand-500' : 'bg-surface-4'}`}>
                    {checked && <Check className="w-3 h-3 text-white" />}
                  </div>
                  {label}
                </button>
              );
            })}
          </div>

          {form.carryForward && (
            <div>
              <label className="block text-sm font-medium text-fg-2 mb-1.5">Max Carry Forward Days</label>
              <Input type="number" min={0} max={365} step={0.5}
                value={form.maxCarry === 0 ? '0' : (form.maxCarry || '')}
                onChange={e => { const v = e.target.value; set('maxCarry', v === '' ? 0 : parseFloat(v) || 0); }}
                className={ic} placeholder="0 = unlimited" />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2.5 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />{error}
            </div>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 mt-5">
          <button onClick={handleSubmit} disabled={mutation.isPending}
            className="flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-2.5 rounded-lg w-full sm:w-auto flex-1">
            <Save className="w-4 h-4 shrink-0" />{mutation.isPending ? 'Saving…' : 'Save Policy'}
          </button>
          <button onClick={onClose} className="px-4 py-2.5 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2 w-full sm:w-auto flex-1 text-center">Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ── Per-Employee Balance Allocator Modal ──────────────────────────────────────
function EmployeeAllocatorModal({ policies, onClose }: { policies: any[], onClose: () => void }) {
  const [search, setSearch] = useState('');
  const [selectedEmployees, setSelectedEmployees] = useState<any[]>([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [selectedPolicies, setSelectedPolicies] = useState<Record<string, boolean>>({});
  const [isManualHRAllocation, setIsManualHRAllocation] = useState(false);
  const [page, setPage] = useState(1);
  const itemsPerPage = 5;
  const displayPolicies = React.useMemo(() => {
    return (policies || []).filter((p: any) => p.leaveType !== 'Compensatory Leave' && p.leaveType !== 'COMP_OFF');
  }, [policies]);

  const singleEmployeeId = selectedEmployees.length === 1 ? selectedEmployees[0].id : null;

  const { data: singleBalances } = useQuery({
    queryKey: ['employee-balances-allocator', singleEmployeeId, year],
    queryFn: () => singleEmployeeId ? api.get(`/leaves/balances/${singleEmployeeId}?year=${year}`).then(r => r.data.data || r.data) : null,
    enabled: !!singleEmployeeId,
  });

  useEffect(() => {
    if (singleEmployeeId && singleBalances) {
      const newChecked: Record<string, boolean> = {};
      const newOverrides: Record<string, string> = {};

      displayPolicies.forEach((p: any) => {
        const match = (singleBalances || []).find((b: any) => b.leaveType === p.leaveType || b.policyId === p.id);
        if (match && (match.entitled > 0 || match.balance > 0)) {
          newChecked[p.id] = true;
          newOverrides[p.id] = String(match.entitled);
        } else {
          newChecked[p.id] = false;
        }
      });

      setSelectedPolicies(newChecked);
      setOverrides(newOverrides);
    } else if (selectedEmployees.length === 0) {
      setSelectedPolicies({});
      setOverrides({});
    }
  }, [singleEmployeeId, singleBalances, displayPolicies, selectedEmployees.length, year]);

  const qc = useQueryClient();

  const { data: employeesData } = useQuery({
    queryKey: ['employees-list', search],
    queryFn: () => api.get('/employees', { params: { search: search || undefined, limit: 100 } })
      .then(r => r.data.data?.data || r.data?.data || []),
    enabled: true,
  });

  const employees: any[] = employeesData || [];
  const totalPages = Math.max(1, Math.ceil(employees.length / itemsPerPage));
  const paginatedEmployees = employees.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  const toggleEmployee = (emp: any) => {
    if (selectedEmployees.find(e => e.id === emp.id)) {
      setSelectedEmployees(prev => prev.filter(e => e.id !== emp.id));
    } else {
      setSelectedEmployees(prev => [...prev, emp]);
    }
  };

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      const toAdd = employees.filter(e => !selectedEmployees.find(s => s.id === e.id));
      setSelectedEmployees(prev => [...prev, ...toAdd]);
    } else {
      const currentIds = new Set(employees.map(e => e.id));
      setSelectedEmployees(prev => prev.filter(e => !currentIds.has(e.id)));
    }
  };

  const clearSelection = () => {
    setSelectedEmployees([]);
    setOverrides({});
  };

  const hasOverrides = React.useMemo(() => {
    if (selectedEmployees.length === 0 || !policies) return false;
    return policies.some((p: any) => {
      if (!selectedPolicies[p.id]) return false;
      const val = overrides[p.id];
      return val !== undefined && val.trim() !== '';
    });
  }, [selectedEmployees, policies, selectedPolicies, overrides]);

  const allocateMutation = useMutation({
    mutationFn: async () => {
      const allocations: any[] = [];
      displayPolicies.forEach((p: any) => {
        const isChecked = !!selectedPolicies[p.id];
        const key = p.id;
        const overrideVal = overrides[key];

        const allocation: any = {
          policyId: p.id,
          leaveType: p.leaveType,
          allocated: isChecked
        };

        if (isChecked) {
          if (overrideVal !== undefined && overrideVal.trim() !== '') {
            allocation.days = parseFloat(overrideVal) || 0;
            allocation.isManualHRAllocation = isManualHRAllocation;
          } else {
            allocation.isManualHRAllocation = false;
          }
        } else {
          allocation.days = 0;
        }
        allocations.push(allocation);
      });

      const res = await api.post(`/leaves/policies/allocate/bulk`, {
        employeeIds: selectedEmployees.map(e => e.id),
        year,
        allocations,
      });
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(`Leave policies updated for ${selectedEmployees.length} employees`);
      setOverrides({});
      setIsManualHRAllocation(false);
      qc.invalidateQueries({ queryKey: ['employee-balances'] });
      qc.invalidateQueries({ queryKey: ['leave-policies'] });
      onClose();
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Allocation failed'),
  });

  const selectedPoliciesCount = displayPolicies.filter((p: any) => selectedPolicies[p.id]).length;

  const getPolicyIcon = (leaveType: string) => {
    const type = leaveType.toLowerCase();
    if (type.includes('casual')) return <Umbrella className="w-5 h-5 text-indigo-500" />;
    if (type.includes('sick') || type.includes('medical')) return <Stethoscope className="w-5 h-5 text-emerald-500" />;
    if (type.includes('unpaid')) return <Calendar className="w-5 h-5 text-rose-500" />;
    if (type.includes('comp')) return <Clock className="w-5 h-5 text-amber-500" />;
    return <CheckSquare className="w-5 h-5 text-brand-500" />;
  };

  const getPolicyBg = (leaveType: string) => {
    const type = leaveType.toLowerCase();
    if (type.includes('casual')) return 'bg-indigo-50 text-indigo-600';
    if (type.includes('sick') || type.includes('medical')) return 'bg-emerald-50 text-emerald-600';
    if (type.includes('unpaid')) return 'bg-rose-50 text-rose-600';
    if (type.includes('comp')) return 'bg-amber-50 text-amber-600';
    return 'bg-brand-50 text-brand-600';
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-start justify-center z-50 p-3 sm:p-4 overflow-y-auto pt-6 sm:pt-10" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-surface rounded-md w-full max-w-5xl flex flex-col max-h-[95vh] sm:max-h-[90vh] overflow-hidden border border-line shadow-xs" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line bg-surface shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-50 text-brand-600 rounded-md flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[15px]  font-medium text-fg">Allocate Leave Policies</h2>
              <p className="text-xs text-fg-muted mt-0.5">Select employees and choose which leave policies to allocate.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-surface-3 rounded-lg text-fg-subtle hover:text-fg-2 transition-colors"><X className="w-5 h-5" /></button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 bg-surface flex flex-col gap-5">
          {/* Top Controls */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="w-full sm:w-48 shrink-0">
              <label className="block text-xs font-semibold text-fg-2 mb-1.5">Year</label>
              <Select value={String(year)} onChange={v => setYear(+v)}
                options={Array.from({ length: 5 }, (_, i) => {
                  const y = new Date().getFullYear() - 1 + i;
                  return { value: String(y), label: String(y) };
                })}
                className="!h-10"
              />
            </div>
            <div className="flex-1" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full min-h-[400px]">
            {/* Left Column: Select Employees */}
            <div className="flex flex-col border border-line rounded-xl bg-surface-2/50 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px]  font-medium text-fg">1. Select Employees</h3>
                  {selectedEmployees.length > 0 && (
                    <span className="text-[10px] font-semibold bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full">{selectedEmployees.length} Selected</span>
                  )}
                </div>
                <label className="flex items-center gap-1.5 cursor-pointer hover:bg-surface-3 px-2 py-1 rounded-md transition-colors">
                  <Input type="checkbox" checked={employees.length > 0 && employees.every(e => selectedEmployees.find(s => s.id === e.id))} onChange={(e) => toggleSelectAll(e.target.checked)} className="w-3.5 h-3.5 text-brand-600 rounded border-line-strong" />
                  <span className="text-xs font-semibold text-brand-600">Select All</span>
                </label>
              </div>
              <p className="text-xs text-fg-muted mb-3">Choose employees to allocate policies</p>

              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" />
                <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search employees..."
                  className="!pl-9 !bg-surface !h-10 text-sm w-full" />
                <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" />
              </div>

              <div className="flex-1 bg-surface border border-line rounded-lg overflow-hidden flex flex-col">
                <div className="flex-1 overflow-y-auto min-h-[250px]">
                  {paginatedEmployees.length === 0 ? (
                    <div className="flex items-center justify-center h-full p-4 text-sm text-fg-subtle">No employees found.</div>
                  ) : (
                    paginatedEmployees.map((e: any) => {
                      const isSelected = !!selectedEmployees.find(s => s.id === e.id);
                      return (
                        <button key={e.id}
                          onClick={() => toggleEmployee(e)}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-surface-2 transition-colors border-b border-line last:border-0 text-left">
                          <Input type="checkbox" checked={isSelected} readOnly className="w-4 h-4 text-brand-600 rounded border-line-strong pointer-events-none shrink-0" />
                          <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden">
                            {e.profilePhoto ? <img src={e.profilePhoto} className="w-full h-full object-cover" /> : `${e.firstName[0]}${e.lastName[0]}`}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-fg truncate">{e.firstName} {e.lastName}</p>
                            <p className="text-xs text-fg-subtle truncate">{e.employeeCode} · Joined {format(new Date(e.joiningDate), 'dd MMM yyyy')}</p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between px-4 py-2 border-t border-line bg-surface-2/50 shrink-0">
                  <span className="text-[11px] font-medium text-fg-muted">
                    Showing {employees.length === 0 ? 0 : (page - 1) * itemsPerPage + 1} to {Math.min(page * itemsPerPage, employees.length)} of {employees.length} employees
                  </span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="w-6 h-6 flex items-center justify-center rounded hover:bg-surface-4 disabled:opacity-50 text-fg-muted"><ChevronLeft className="w-3.5 h-3.5" /></button>
                    {Array.from({ length: Math.min(3, totalPages) }, (_, i) => {
                      const p = i + 1;
                      return (
                        <button key={p} onClick={() => setPage(p)} className={`w-6 h-6 flex items-center justify-center rounded text-xs font-medium ${page === p ? 'bg-brand-600 text-white' : 'hover:bg-surface-4 text-fg-2'}`}>{p}</button>
                      )
                    })}
                    {totalPages > 3 && <span className="text-fg-subtle text-xs px-1">...</span>}
                    {totalPages > 3 && page > 3 && <button className="w-6 h-6 flex items-center justify-center rounded text-xs font-medium bg-brand-600 text-white">{page}</button>}
                    <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="w-6 h-6 flex items-center justify-center rounded hover:bg-surface-4 disabled:opacity-50 text-fg-muted"><ChevronRight className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Choose Policies */}
            <div className="flex flex-col border border-line rounded-xl bg-surface-2/50 p-4">
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-[15px]  font-medium text-fg">2. Choose Leave Policies</h3>
                <span className="text-[10px] font-semibold bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full">{selectedPoliciesCount} Selected</span>
              </div>
              <p className="text-xs text-fg-muted mb-4">Select leave types and set entitlements</p>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {displayPolicies.map((p: any) => {
                  const overrideKey = p.id;
                  const displayVal = overrides[overrideKey] || '';
                  const isChecked = !!selectedPolicies[p.id];

                  return (
                    <div key={p.id} className={`flex items-center gap-3 p-3 border rounded-xl transition-all ${isChecked ? 'border-brand-500 bg-brand-50/20 ' : 'border-line bg-surface opacity-70 hover:opacity-100'}`}>
                      <Input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => setSelectedPolicies(prev => ({ ...prev, [p.id]: e.target.checked }))}
                        className="w-4 h-4 text-brand-600 rounded border-line-strong focus:ring-brand-500 shrink-0 cursor-pointer"
                      />
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${getPolicyBg(p.leaveType)}`}>
                        {getPolicyIcon(p.leaveType)}
                      </div>
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-sm font-semibold text-fg truncate">{p.leaveType}</p>
                        <p className="text-[11px] text-fg-muted mt-0.5 leading-tight line-clamp-2">
                          {p.description || 'For short-term personal needs'} <br />
                          <span className="text-fg-subtle">{p.annualDays} days/year • Auto pro-rated for new joiners</span>
                        </p>
                      </div>
                      <div className="shrink-0 flex flex-col items-end">
                        <label className="text-[10px] font-semibold text-fg-subtle uppercase tracking-wider mb-1">Entitlement</label>
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number" min={0} max={365} step={0.1}
                            value={displayVal}
                            placeholder={p.annualDays}
                            disabled={!isChecked}
                            onChange={e => setOverrides(prev => ({ ...prev, [overrideKey]: e.target.value }))}
                            className={`!w-16 !h-8 !px-2 text-center text-sm font-semibold shadow-sm ${!isChecked ? 'bg-surface-2' : 'bg-surface border-brand-200 focus:border-brand-500 focus:ring-brand-500'}`}
                          />
                          <span className="text-xs text-fg-muted font-medium w-12">days/year</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Summary Banner */}
        {selectedEmployees.length > 0 && (
          <div className="mx-5 mb-5 mt-4 px-4 py-3 bg-brand-50 border border-brand-100 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-brand-900">You are about to allocate {selectedPoliciesCount} leave policies to {selectedEmployees.length} employee{selectedEmployees.length !== 1 ? 's' : ''}</p>
                <p className="text-xs text-brand-600 mt-0.5 font-medium truncate max-w-[300px] sm:max-w-[400px]">
                  Selected: {selectedEmployees.slice(0, 3).map(e => `${e.firstName} ${e.lastName}`).join(', ')}
                  {selectedEmployees.length > 3 ? ` and ${selectedEmployees.length - 3} others` : ''}
                </p>
              </div>
            </div>
            {hasOverrides && (
              <label className="flex items-center gap-2 bg-surface px-3 py-1.5 rounded-md border border-brand-200 cursor-pointer shrink-0">
                <Input type="checkbox" checked={isManualHRAllocation} onChange={e => setIsManualHRAllocation(e.target.checked)} className="w-3.5 h-3.5 text-brand-600 rounded border-brand-300" />
                <span className="text-xs font-semibold text-brand-800">Declare HR Override</span>
              </label>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-line bg-surface-2 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button onClick={onClose} className="w-full sm:w-auto px-4 py-2 border border-line bg-surface text-fg-2 text-sm font-semibold rounded-lg hover:bg-surface-2 transition-colors">
            Cancel
          </button>
          <button onClick={() => allocateMutation.mutate()} disabled={allocateMutation.isPending || selectedEmployees.length === 0 || selectedPoliciesCount === 0 || (hasOverrides && !isManualHRAllocation)}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-6 py-2 rounded-lg transition-colors">
            <Users className="w-4 h-4 shrink-0" />
            {allocateMutation.isPending ? 'Allocating…' : `Allocate Policies to ${selectedEmployees.length} Employee${selectedEmployees.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useRouter } from 'next/navigation';

const getPolicyIcon = (leaveType: string) => {
  const type = (leaveType || '').toLowerCase();
  if (type.includes('casual')) return <Umbrella className="w-5 h-5 text-indigo-500" />;
  if (type.includes('sick') || type.includes('medical')) return <Stethoscope className="w-5 h-5 text-emerald-500" />;
  if (type.includes('unpaid')) return <Calendar className="w-5 h-5 text-rose-500" />;
  if (type.includes('comp')) return <Clock className="w-5 h-5 text-amber-500" />;
  return <CheckSquare className="w-5 h-5 text-brand-500" />;
};

const getPolicyBg = (leaveType: string) => {
  const type = (leaveType || '').toLowerCase();
  if (type.includes('casual')) return 'bg-indigo-50 text-indigo-600';
  if (type.includes('sick') || type.includes('medical')) return 'bg-emerald-50 text-emerald-600';
  if (type.includes('unpaid')) return 'bg-rose-50 text-rose-600';
  if (type.includes('comp')) return 'bg-amber-50 text-amber-600';
  return 'bg-brand-50 text-brand-600';
};

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function LeavePoliciesPage() {
  const router = useRouter();
  const { canManageLeaves, loading } = useEffectiveRole();
  const [modal, setModal] = useState<any>(null);
  const [allocatorModal, setAllocatorModal] = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const qc = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/leaves/policies/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave-policies'] });
      setConfirmDelete(null);
      toast.success('Leave policy deleted successfully');
    },
    onError: (e: any) => {
      toast.error(e.response?.data?.message || 'Failed to delete policy');
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['leave-policies'],
    queryFn: () => api.get('/leaves/policies').then(r => r.data.data || r.data),
  });

  const policies: any[] = data || [];

  if (!loading && !canManageLeaves) return (<div><Topbar title="Leave Policies" /><NoPermission action="manage leave policies" /></div>);

  return (
    <div>
      <Topbar title="Leave Policies" subtitle={`${policies.length} types configured`} />
      <div className="p-4 sm:p-6 mx-auto space-y-5">
        <Link href="/leaves" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg-2 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Leaves
        </Link>

        {/* Policy list header */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px]  font-medium text-fg">Leave Types & Allocations</h2>
            <p className="text-xs text-fg-muted mt-0.5">Manage leave entitlements and view allocated employees for each policy.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
            <Button
              onClick={() => setImportModal(true)}
              disabled={!policies.length}
              label="Import"
              icon={<FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-600" />}
              className="bg-surface hover:bg-surface-4"
            />
            <Button
              onClick={() => setAllocatorModal(true)}
              disabled={!policies.length}
              label="Allocate Policies"
              icon={<UserPlus className="w-4 h-4 shrink-0" />}
              className="bg-surface hover:bg-surface-4"
            />
            <Button
              onClick={() => setModal({})}
              label="Add Policy"
              icon={<Plus className="w-4 h-4 shrink-0" />}
              className="text-white"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[...Array(6)].map((_, i) => <div key={i} className="h-52 bg-surface-3 rounded-xl animate-pulse" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {policies.map((p: any) => {
              const allocatedCount = p.allocatedCount ?? 0;
              const leaveIcon = getPolicyIcon(p.leaveType);
              const leaveBg = getPolicyBg(p.leaveType);

              return (
                <div key={p.id} className="bg-surface rounded-md p-5 hover:shadow-md hover:border-line-strong transition-all flex flex-col justify-between group relative border border-line shadow-xs">
                  <div>
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${leaveBg}`}>
                          {leaveIcon}
                        </div>
                        <div>
                          <h3 className="font-semibold text-fg text-base leading-snug">{p.leaveType}</h3>
                          <p className="text-xs text-fg-subtle capitalize">{p.accrualType} Accrual</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => setModal(p)} title="Edit Policy"
                          className="p-1.5 hover:bg-surface-3 rounded-lg text-fg-subtle hover:text-fg-2 transition-colors">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => setConfirmDelete(p.id)} title="Delete Policy"
                          className="p-1.5 hover:bg-red-50 rounded-lg text-fg-subtle hover:text-red-500 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 mb-4">
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${p.isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-surface-3 text-fg-2 border border-line'}`}>
                        {p.isPaid ? 'Paid' : 'Unpaid'}
                      </span>
                      {p.carryForward && (
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 font-semibold">
                          Carry Forward
                        </span>
                      )}
                      {p.encashable && (
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100 font-semibold">
                          Encashable
                        </span>
                      )}
                    </div>

                    {/* Details Box */}
                    <div className="bg-surface-2/80 rounded-lg p-3 space-y-1.5 border border-line text-xs">
                      <div className="flex items-center justify-between text-fg-2">
                        <span>Annual Entitlement:</span>
                        <span className="font-semibold text-fg text-sm">{p.annualDays} days/yr</span>
                      </div>
                      {p.carryForward && (
                        <div className="flex items-center justify-between text-fg-2">
                          <span>Max Carry Forward:</span>
                          <span className="font-semibold text-fg">{p.maxCarry > 0 ? `${p.maxCarry} days` : 'Unlimited'}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-4 pt-3 border-t border-line flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-2">
                      <Users className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                      <span>{allocatedCount} {allocatedCount === 1 ? 'Employee' : 'Employees'}</span>
                    </div>
                    <button
                      onClick={() => router.push(`/employees?leaveType=${encodeURIComponent(p.leaveType)}`)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100/80 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      <span>Employees</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {policies.length === 0 && (
              <div className="col-span-full text-center py-12 text-fg-subtle bg-surface rounded-xl border border-line">
                <p className="font-medium text-fg-2">No leave policies yet</p>
                <p className="text-sm mt-1 text-fg-subtle">Add your first leave type above</p>
              </div>
            )}
          </div>
        )}
      </div>
      {allocatorModal && <EmployeeAllocatorModal policies={policies} onClose={() => setAllocatorModal(false)} />}
      {modal !== null && <PolicyModal policy={Object.keys(modal).length ? modal : null} onClose={() => setModal(null)} />}
      {importModal && <ImportLeaveModal isOpen={importModal} onClose={() => setImportModal(false)} onSuccess={() => qc.invalidateQueries({ queryKey: ['leave-policies'] })} policies={policies} />}

      <ConfirmAlertModal
        isOpen={!!confirmDelete}
        title="Delete Leave Policy?"
        message="Are you sure you want to delete this leave policy? This action cannot be undone."
        icon={
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
            <Trash2 className="w-8 h-8 text-red-600" />
          </div>
        }
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={() => {
          if (confirmDelete) {
            deleteMutation.mutate(confirmDelete);
          }
        }}
        onCancel={() => setConfirmDelete(null)}
        isLoading={deleteMutation.isPending}
        danger={true}
      />
    </div>
  );
}
