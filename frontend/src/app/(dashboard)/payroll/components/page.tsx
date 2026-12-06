'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { Button } from '@/components/common/Button';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import {
  Plus, Search, ShieldCheck, Layers, ArrowLeft, Settings2, Edit2, Trash2, CheckCircle2, XCircle, Info, Hash, Percent, DollarSign, Calculator, RotateCcw
} from 'lucide-react';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';

interface ComponentItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  type: 'EARNING' | 'EMPLOYEE_DEDUCTION' | 'EMPLOYER_CONTRIBUTION' | 'ADJUSTMENT';
  calcType: 'FIXED' | 'PERCENT_OF_CTC' | 'PERCENT_OF_BASIC' | 'PERCENT_OF_GROSS' | 'FORMULA' | 'REMAINDER' | 'STATUTORY';
  roundTo?: number | null;
  defaultFormulaValue: number;
  formula?: string;
  frequency: 'MONTHLY' | 'ANNUAL' | 'ONE_TIME';
  taxable: boolean;
  includeInPFWage: boolean;
  includeInESIWage: boolean;
  mandatory: boolean;
  showInPayslip: boolean;
  statutoryType?: string;
  sortOrder: number;
  isActive: boolean;
}

export default function SalaryComponentsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [isResetDefaultsModalOpen, setIsResetDefaultsModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<ComponentItem | null>(null);
  const [editingItem, setEditingItem] = useState<ComponentItem | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    type: 'EARNING',
    calcType: 'FIXED',
    defaultFormulaValue: 0,
    formula: '',
    taxable: true,
    includeInPFWage: false,
    includeInESIWage: false,
    mandatory: false,
    showInPayslip: true,
    sortOrder: 10,
    roundTo: null as number | null,
  });

  const { data: components = [], isLoading } = useQuery<ComponentItem[]>({
    queryKey: ['salary-components-master'],
    queryFn: () => api.get('/salary/components').then((r) => r.data.data || r.data),
  });

  const saveMutation = useMutation({
    mutationFn: (data: any) => {
      if (editingItem) {
        return api.put(`/salary/components/${editingItem.id}`, data);
      }
      return api.post('/salary/components', data);
    },
    onSuccess: () => {
      toast.success(editingItem ? 'Component updated successfully' : 'Component created successfully');
      queryClient.invalidateQueries({ queryKey: ['salary-components-master'] });
      setIsModalOpen(false);
      resetForm();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save component');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/salary/components/${id}`),
    onSuccess: () => {
      toast.success('Component removed');
      queryClient.invalidateQueries({ queryKey: ['salary-components-master'] });
      setDeletingItem(null);
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: () => api.delete('/salary/components/clear-all/items'),
    onSuccess: () => {
      toast.success('All master components cleared');
      queryClient.invalidateQueries({ queryKey: ['salary-components-master'] });
      setIsClearAllModalOpen(false);
    },
  });

  const resetDefaultsMutation = useMutation({
    mutationFn: () => api.post('/salary/components/reset-defaults/items'),
    onSuccess: () => {
      toast.success('Standard default components restored');
      queryClient.invalidateQueries({ queryKey: ['salary-components-master'] });
      setIsResetDefaultsModalOpen(false);
    },
  });

  const resetForm = () => {
    setEditingItem(null);
    setFormData({
      code: '',
      name: '',
      description: '',
      type: 'EARNING',
      calcType: 'FIXED',
      defaultFormulaValue: 0,
      formula: '',
      taxable: true,
      includeInPFWage: false,
      includeInESIWage: false,
      mandatory: false,
      showInPayslip: true,
      sortOrder: (components.length + 1) * 10,
      roundTo: null,
    });
  };

  const handleOpenEdit = (comp: ComponentItem) => {
    setEditingItem(comp);
    setFormData({
      code: comp.code,
      name: comp.name,
      description: comp.description || '',
      type: comp.type,
      calcType: comp.calcType,
      defaultFormulaValue: Number(comp.defaultFormulaValue) || 0,
      formula: comp.formula || '',
      taxable: comp.taxable,
      includeInPFWage: comp.includeInPFWage,
      includeInESIWage: comp.includeInESIWage,
      mandatory: comp.mandatory,
      showInPayslip: comp.showInPayslip,
      sortOrder: comp.sortOrder,
      roundTo: comp.roundTo ?? null,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.code) {
      toast.error('Component code and name are required');
      return;
    }
    saveMutation.mutate(formData);
  };

  const filteredComponents = components.filter((c) => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) || c.code.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === 'ALL' || c.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const earningsCount = components.filter((c) => c.type === 'EARNING').length;
  const deductionsCount = components.filter((c) => c.type === 'EMPLOYEE_DEDUCTION').length;
  const statutoryCount = components.filter((c) => c.calcType === 'STATUTORY').length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Topbar title="Salary Component Master Library" />

      <main className="flex-1 w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header Navigation & Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-md ">
          <div className="flex items-center gap-4">

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">Salary Component Library</h1>
                <span className="bg-indigo-50 text-indigo-700 text-xs px-2.5 py-0.5 rounded-full font-semibold border border-indigo-100">
                  Versioned Master
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Define master earning, deduction, and statutory components used across template builders and revisions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              label={clearAllMutation.isPending ? 'Clearing...' : 'Clear All'}
              icon={<Trash2 className="w-3.5 h-3.5" />}
              loading={clearAllMutation.isPending}
              disabled={clearAllMutation.isPending || components.length === 0}
              onClick={() => setIsClearAllModalOpen(true)}
              className="bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
            />

            <Button
              label={resetDefaultsMutation.isPending ? 'Resetting...' : 'Load Standard Defaults'}
              icon={<RotateCcw className="w-3.5 h-3.5 text-indigo-600" />}
              loading={resetDefaultsMutation.isPending}
              disabled={resetDefaultsMutation.isPending}
              onClick={() => setIsResetDefaultsModalOpen(true)}
              className="bg-white hover:bg-gray-50 border border-slate-200 text-slate-700"
            />

            <Button
              label="Add Component"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                resetForm();
                setIsModalOpen(true);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            />
          </div>
        </div>

        {/* Stats overview cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Earnings Components</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{earningsCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              +
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Deduction Components</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{deductionsCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
              -
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Statutory & Formula Rules</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{statutoryCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Filters and List */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-slate-50/50">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Search component code or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2">
              {['ALL', 'EARNING', 'CTC_DEDUCTION', 'EMPLOYEE_DEDUCTION', 'EMPLOYER_CONTRIBUTION'].map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${typeFilter === t
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  {t === 'ALL'
                    ? 'All Types'
                    : t === 'EARNING'
                      ? 'Earnings'
                      : t === 'CTC_DEDUCTION'
                        ? 'CTC Deductions'
                        : t === 'EMPLOYEE_DEDUCTION'
                          ? 'Deductions'
                          : 'Employer Contrib'}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-slate-400">Loading components library...</div>
          ) : filteredComponents.length === 0 ? (
            <div className="p-12 text-center text-slate-400">No salary components found matching your criteria.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Component</th>
                    <th className="px-5 py-3.5">Type</th>
                    <th className="px-5 py-3.5">Calculation Rule</th>
                    <th className="px-5 py-3.5">Statutory Flags</th>
                    <th className="px-5 py-3.5">Order</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredComponents.map((comp) => (
                    <tr key={comp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${comp.type === 'EARNING'
                              ? 'bg-emerald-100 text-emerald-700'
                              : comp.type === 'EMPLOYEE_DEDUCTION'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-blue-100 text-blue-700'
                              }`}
                          >
                            {comp.code.slice(0, 3).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{comp.name}</p>
                            <p className="text-xs text-slate-400 font-mono">code: {comp.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${comp.type === 'EARNING'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                            : comp.type === 'EMPLOYEE_DEDUCTION'
                              ? 'bg-rose-50 text-rose-700 border border-rose-100'
                              : 'bg-blue-50 text-blue-700 border border-blue-100'
                            }`}
                        >
                          {comp.type}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-slate-800">{comp.calcType}</p>
                          {comp.calcType === 'PERCENT_OF_BASIC' && (
                            <p className="text-xs text-slate-400">{comp.defaultFormulaValue}% of Basic</p>
                          )}
                          {comp.calcType === 'PERCENT_OF_GROSS' && (
                            <p className="text-xs text-slate-400">{comp.defaultFormulaValue}% of In-hand (gross)</p>
                          )}
                          {comp.calcType === 'REMAINDER' && (
                            <p className="text-xs text-slate-400">Balance of in-hand after other earnings</p>
                          )}
                          {comp.calcType === 'PERCENT_OF_CTC' && (
                            <p className="text-xs text-slate-400">{comp.defaultFormulaValue}% of CTC</p>
                          )}
                          {comp.calcType === 'FORMULA' && comp.formula && (
                            <p className="text-xs text-indigo-600 font-mono">{comp.formula}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1">
                          {comp.taxable && (
                            <span className="bg-slate-100 text-slate-600 text-[10px] px-1.5 py-0.5 rounded">
                              Taxable
                            </span>
                          )}
                          {comp.includeInPFWage && (
                            <span className="bg-indigo-50 text-indigo-600 text-[10px] px-1.5 py-0.5 rounded font-medium">
                              PF Wage
                            </span>
                          )}
                          {comp.includeInESIWage && (
                            <span className="bg-purple-50 text-purple-600 text-[10px] px-1.5 py-0.5 rounded font-medium">
                              ESI Wage
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-xs font-mono text-slate-500">{comp.sortOrder}</td>
                      <td className="px-5 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleOpenEdit(comp)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeletingItem(comp)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Modal for Creating / Editing Component */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg">
                {editingItem ? 'Edit Salary Component' : 'Create Salary Component'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Code</label>
                  <Input
                    placeholder="e.g. hra, special"
                    value={formData.code}
                    disabled={!!editingItem}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toLowerCase().trim() })}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Name</label>
                  <Input
                    placeholder="e.g. Special Allowance"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="EARNING">Earning</option>
                    <option value="CTC_DEDUCTION">CTC Deduction (Company Expense)</option>
                    <option value="EMPLOYEE_DEDUCTION">Employee Deduction</option>
                    <option value="EMPLOYER_CONTRIBUTION">Employer Contribution</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Calculation Type</label>
                  <select
                    value={formData.calcType}
                    onChange={(e) => setFormData({ ...formData, calcType: e.target.value as any })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="FIXED">Fixed Amount</option>
                    <option value="PERCENT_OF_CTC">% of Monthly CTC</option>
                    <option value="PERCENT_OF_BASIC">% of Basic</option>
                    <option value="PERCENT_OF_GROSS">% of In-hand (gross)</option>
                    <option value="REMAINDER">Balance (remainder of in-hand)</option>
                    <option value="FORMULA">Formula</option>
                    <option value="STATUTORY">Statutory Standard</option>
                  </select>
                </div>
              </div>

              {formData.calcType === 'STATUTORY' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Select Statutory Rule <span className="text-red-500">*</span></label>
                  <select
                    value={(formData as any).statutoryType || 'PF'}
                    onChange={(e) => setFormData({ ...formData, statutoryType: e.target.value } as any)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="PF">Provident Fund (PF)</option>
                    <option value="ESI">Employee State Insurance (ESI)</option>
                    <option value="PROFESSIONAL_TAX">Professional Tax (P-Tax)</option>
                    <option value="TDS">Tax Deducted at Source (TDS)</option>
                  </select>
                </div>
              )}

              {formData.calcType.startsWith('PERCENT') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Percentage (%)</label>
                  <Input
                    type="number"
                    placeholder="e.g. 50"
                    value={formData.defaultFormulaValue === 0 ? '' : formData.defaultFormulaValue}
                    onChange={(e) => setFormData({ ...formData, defaultFormulaValue: e.target.value === '' ? 0 : parseFloat(e.target.value) || 0 })}
                  />
                </div>
              )}

              {formData.type === 'EARNING' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Round to</label>
                  <select
                    value={formData.roundTo === null ? '' : String(formData.roundTo)}
                    onChange={(e) => setFormData({ ...formData, roundTo: e.target.value === '' ? null : parseInt(e.target.value, 10) })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Paise (no rounding)</option>
                    <option value="0">Whole rupee</option>
                  </select>
                </div>
              )}

              {formData.calcType === 'FIXED' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Fixed Amount (₹)</label>
                  <Input
                    type="number"
                    placeholder="e.g. 1600"
                    value={formData.defaultFormulaValue === 0 ? '' : formData.defaultFormulaValue}
                    onChange={(e) => setFormData({ ...formData, defaultFormulaValue: e.target.value === '' ? 0 : parseFloat(e.target.value) || 0 })}
                  />
                </div>
              )}

              {formData.calcType === 'FORMULA' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Formula Expression</label>
                  <Input
                    placeholder="gross - (basic + hra)"
                    value={formData.formula}
                    onChange={(e) => setFormData({ ...formData, formula: e.target.value })}
                  />
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="text-[10px] text-slate-400 font-medium">System variables:</span>
                    {['gross', 'monthlyCtc', 'annualCtc'].map((vKey) => (
                      <button
                        key={vKey}
                        type="button"
                        onClick={() => {
                          const current = formData.formula || '';
                          const updated = current ? `${current} ${vKey}` : vKey;
                          setFormData({ ...formData, formula: updated });
                        }}
                        className="text-[10px] font-mono bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200 transition-colors"
                      >
                        +{vKey}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.taxable}
                    onChange={(e) => setFormData({ ...formData, taxable: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Subject to Tax
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.includeInPFWage}
                    onChange={(e) => setFormData({ ...formData, includeInPFWage: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Include in PF Wage
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.includeInESIWage}
                    onChange={(e) => setFormData({ ...formData, includeInESIWage: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Include in ESI Wage
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.showInPayslip}
                    onChange={(e) => setFormData({ ...formData, showInPayslip: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Show in Payslip
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm"
                >
                  {saveMutation.isPending ? 'Saving...' : 'Save Component'}
                </button>
              </div>
            </form>
          </div>
          {/* Confirm Alert Modal for Delete Single Component */}

        </div>
      )}

      <ConfirmAlertModal
        isOpen={!!deletingItem}
        title="Remove Component"
        message={deletingItem ? `Are you sure you want to remove '${deletingItem.name}' (${deletingItem.code})?` : ''}
        icon={<Trash2 className="w-8 h-8 text-rose-600" />}
        confirmText="Remove"
        cancelText="Cancel"
        danger={true}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deletingItem) deleteMutation.mutate(deletingItem.id);
        }}
        onCancel={() => setDeletingItem(null)}
      />

      {/* Confirm Alert Modal for Clear All */}
      <ConfirmAlertModal
        isOpen={isClearAllModalOpen}
        title="Clear All Components"
        message="Are you sure you want to clear all components from your master library? This action cannot be undone."
        icon={<Trash2 className="w-8 h-8 text-rose-600" />}
        confirmText="Clear All"
        cancelText="Cancel"
        danger={true}
        isLoading={clearAllMutation.isPending}
        onConfirm={() => clearAllMutation.mutate()}
        onCancel={() => setIsClearAllModalOpen(false)}
      />

      {/* Confirm Alert Modal for Load Standard Defaults */}
      <ConfirmAlertModal
        isOpen={isResetDefaultsModalOpen}
        title="Load Standard Defaults"
        message="Reset library to standard default components (Basic, HRA, PF, ESI, Professional Tax, etc.)?"
        icon={<RotateCcw className="w-8 h-8 text-indigo-600" />}
        confirmText="Load Defaults"
        cancelText="Cancel"
        danger={false}
        isLoading={resetDefaultsMutation.isPending}
        onConfirm={() => resetDefaultsMutation.mutate()}
        onCancel={() => setIsResetDefaultsModalOpen(false)}
      />
    </div>
  );
}