'use client';

import Topbar from '@/components/layout/Topbar';
import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { Button } from '@/components/common/Button';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import AddVariableModal, { PayrollVariable } from '@/components/payroll/AddVariableModal';
import {
  ArrowLeft,
  Calendar,
  Search,
  Plus,
  Gift,
  Pencil,
  Trash2,
  Info,
  Users,
  IndianRupee,
  MinusCircle,
  Wallet,
  FileText,
  ArrowRight,
} from 'lucide-react';

const MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
].map((m) => ({ value: m, label: m }));

const MODE_OPTIONS = [
  { value: 'LOP_BASED', label: 'LOP based (deduct unpaid absence)' },
  { value: 'FULL_MONTH', label: 'Full month (no deduction)' },
  { value: 'ACTUAL_DAYS', label: 'Actual days present' },
  { value: 'CALENDAR_DAYS', label: 'Calendar days' },
];
const SOURCE_OPTIONS = [
  { value: 'SYSTEM', label: 'System attendance' },
  { value: 'TRACKER', label: 'Tracker attendance' },
];

const inr = (n: number) => `₹ ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const YEAR_OPTIONS = ['2024', '2025', '2026', '2027'].map((y) => ({ value: y, label: y }));

// ============================================================================
// API: FETCH ACTIVE EMPLOYEES
// ============================================================================
const fetchActiveEmployees = async () => {
  const response = await api.get('/employees', {
    params: {
      status: 'ACTIVE',
      limit: 1000,
      export: 'true',
    },
  });
  const data = response.data?.data || response.data;
  return Array.isArray(data) ? data : (data?.data || []);
};

// ============================================================================
// NEW RUN PAYROLL UI COMPONENT
// ============================================================================
export default function RunPayrollPage() {
  const router = useRouter();

  // Fetch active employees from API
  const { data: activeEmployees = [], isLoading: isLoadingEmployees } = useQuery({
    queryKey: ['active-employees'],
    queryFn: fetchActiveEmployees,
  });

  // Map active employees from original data
  const employees = useMemo(() => {
    const raw = Array.isArray(activeEmployees)
      ? activeEmployees
      : (activeEmployees as any)?.data || [];

    return raw.map((emp: any) => {
      const firstName = emp.firstName || '';
      const lastName = emp.lastName || '';
      const name = `${firstName} ${lastName}`.trim() || 'Employee';
      const initial = `${firstName[0] || 'E'}${lastName[0] || ''}`.toUpperCase();
      const code = emp.employeeCode || emp.employeeId || 'EMP';
      const dept = emp.department?.name || '-';
      const v2Gross = (emp.salaryAssignment?.currentRevision?.items || [])
        .filter((i: any) => i.type === 'EARNING')
        .reduce((sum: number, i: any) => sum + Number(i.monthlyAmount || 0), 0);
      const v2Basic = Number(
        (emp.salaryAssignment?.currentRevision?.items || []).find((i: any) =>
          i.code?.toLowerCase().includes('basic') || i.name?.toLowerCase().includes('basic')
        )?.monthlyAmount || 0
      );

      const basic = Number(v2Basic || emp.salaryStructure?.basic || emp.basicSalary || 0);
      const grossSalary = Number(
        v2Gross ||
        emp.grossSalary ||
        emp.salaryStructure?.grossSalary ||
        emp.salaryStructure?.basic ||
        emp.basicSalary ||
        0
      );

      return {
        id: String(emp.id),
        name,
        code,
        dept,
        basic,
        grossSalary,
        initial,
        status: emp.status === 'ACTIVE' ? 'Active' : emp.status || 'Active',
      };
    });
  }, [activeEmployees]);

  // Local state for UI interactivity (no API calls)
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(MONTH_OPTIONS[now.getMonth()].value);
  const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));
  const [payrollMode, setPayrollMode] = useState('LOP_BASED');
  const [attendanceSource, setAttendanceSource] = useState('SYSTEM');
  const [variables, setVariables] = useState<PayrollVariable[]>([]);
  const [variableModal, setVariableModal] = useState<{ open: boolean; editing: PayrollVariable | null }>({ open: false, editing: null });
  const [result, setResult] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEmpIds, setSelectedEmpIds] = useState<Set<string>>(new Set());
  const [hasInitializedSelection, setHasInitializedSelection] = useState(false);

  // Auto-select all active employees by default
  useEffect(() => {
    if (employees.length > 0 && !hasInitializedSelection) {
      setSelectedEmpIds(new Set(employees.map((e) => e.id)));
      setHasInitializedSelection(true);
    }
  }, [employees, hasInitializedSelection]);

  // Filter employees based on search
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.code.toLowerCase().includes(q) ||
        emp.dept.toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery]);

  const isAllSelected = useMemo(() => {
    return (
      filteredEmployees.length > 0 &&
      filteredEmployees.every((emp) => selectedEmpIds.has(emp.id))
    );
  }, [filteredEmployees, selectedEmpIds]);

  const toggleSelectAll = () => {
    const next = new Set(selectedEmpIds);
    if (isAllSelected) {
      filteredEmployees.forEach((emp) => next.delete(emp.id));
    } else {
      filteredEmployees.forEach((emp) => next.add(emp.id));
    }
    setSelectedEmpIds(next);
  };

  const toggleEmployee = (id: string) => {
    const next = new Set(selectedEmpIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedEmpIds(next);
  };

  const selectedEmployees = useMemo(
    () => employees.filter((e: any) => selectedEmpIds.has(e.id)),
    [employees, selectedEmpIds],
  );

  // One customComponent per (variable, employee): backend adds each to that employee's payslip
  const buildCustomComponents = () =>
    variables.flatMap((v) =>
      Object.entries(v.amounts)
        .filter(([empId, amt]) => selectedEmpIds.has(empId) && Number(amt) > 0)
        .map(([empId, amt]) => ({
          employeeId: empId,
          code: `var_${v.id}`,
          name: v.cause,
          type: v.type,
          amount: amt,
          taxable: v.type === 'EARNING',
          remarks: v.cause,
        })),
    );

  const runMutation = useMutation({
    mutationFn: (estimateOnly: boolean) =>
      api
        .post('/salary/v2/run', {
          month: MONTH_OPTIONS.findIndex((m) => m.value === selectedMonth) + 1,
          year: Number(selectedYear),
          employeeIds: Array.from(selectedEmpIds),
          payrollMode,
          attendanceSource,
          customComponents: buildCustomComponents(),
          estimateOnly,
        })
        .then((r) => r.data?.data || r.data),
    onSuccess: (data, estimateOnly) => {
      setResult({ ...data, estimateOnly });
      if (estimateOnly) {
        toast.success('Payroll calculated. Review the results below.');
      } else {
        toast.success(`Payslips generated for ${data?.processedCount ?? 0} employees`);
      }
    },
    onError: (err: any) => toast.error(err?.response?.data?.message || 'Payroll calculation failed'),
  });

  const handleCalculate = () => {
    if (selectedEmpIds.size === 0) return toast.error('Select at least one employee');
    runMutation.mutate(true);
  };

  const handleGenerate = () => {
    if (!result || result.estimateOnly === false) return;
    runMutation.mutate(false);
  };

  const saveVariable = (v: PayrollVariable) => {
    setVariables((prev) => (prev.some((x) => x.id === v.id) ? prev.map((x) => (x.id === v.id ? v : x)) : [...prev, v]));
    setVariableModal({ open: false, editing: null });
    setResult(null); // results are stale once variables change
  };

  const removeVariable = (id: string) => {
    setVariables((prev) => prev.filter((x) => x.id !== id));
    setResult(null);
  };

  return (
    <div className="min-h-screen text-fg pb-16">
      <Topbar title="Run payroll" subtitle={`${selectedMonth} ${selectedYear}`} />

      <div className="mx-auto px-4 pt-3 sm:px-6 space-y-6">
        {/* Top Grid: Left (Cards 1 & 2) and Right (Card 3) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (Span 7) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Card 1: Payroll Period */}
            <div className="bg-surface rounded-2xl border border-line p-6">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </div>
                <div>
                  <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Payroll Period</h2>
                  <p className="text-xs text-fg-muted mt-0.5">
                    Select the month and year for the payroll calculation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
                <div>
                  <label className="text-xs font-medium text-fg-2 mb-1.5 block">Month</label>
                  <Select
                    value={selectedMonth}
                    onChange={(val) => setSelectedMonth(val)}
                    options={MONTH_OPTIONS}

                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-fg-2 mb-1.5 block">Year</label>
                  <Select
                    value={selectedYear}
                    onChange={(val) => setSelectedYear(val)}
                    options={YEAR_OPTIONS}

                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-fg-2 mb-1.5 block">Salary basis</label>
                  <Select value={payrollMode} onChange={(val) => setPayrollMode(val)} options={MODE_OPTIONS} />
                </div>

                <div>
                  <label className="text-xs font-medium text-fg-2 mb-1.5 block">Attendance source</label>
                  <Select value={attendanceSource} onChange={(val) => setAttendanceSource(val)} options={SOURCE_OPTIONS} />
                </div>
              </div>
            </div>

            {/* Card 2: Select Employees */}
            <div className="bg-surface rounded-2xl border border-line p-6">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </div>
                <div>
                  <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Select Employees</h2>
                  <p className="text-xs text-fg-muted mt-0.5">
                    Choose the employees you want to include in this payroll run.
                  </p>
                </div>
              </div>

              {/* Search and Counts toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mt-5 mb-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-fg-subtle absolute left-3 top-2.5 z-10" />
                  <Input
                    type="text"
                    placeholder="Search employees..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="!pl-9 !pr-3.5 !py-2 !bg-surface"
                  />
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 text-xs">
                  <span className="text-fg-muted">
                    <strong className="text-fg font-semibold">{selectedEmpIds.size} selected</strong> / {employees.length} total
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-fg select-none">
                    <Input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-line-strong text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Select All</span>
                  </label>
                </div>
              </div>

              {/* Employee Table */}
              <div className="overflow-x-auto overflow-y-auto max-h-[400px] rounded-md border border-line">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-surface-2">
                    <tr className="bg-surface-2 text-fg-muted tracking-wider text-2xs font-semibold border-b border-line">
                      <th className="py-3 px-3.5 w-10"></th>
                      <th className="py-3 px-3.5">Employee</th>
                      <th className="py-3 px-3.5">Department</th>
                      <th className="py-3 px-3.5">Gross Salary</th>
                      <th className="py-3 px-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-fg-muted text-xs">
                          No Employee
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp) => {
                        const isSelected = selectedEmpIds.has(emp.id);
                        return (
                          <tr
                            key={emp.id}
                            onClick={() => toggleEmployee(emp.id)}
                            className={`hover:bg-surface-2/70 transition-colors cursor-pointer ${isSelected ? 'bg-blue-50/20' : ''
                              }`}
                          >
                            <td className="py-3 px-3.5" onClick={(e) => e.stopPropagation()}>
                              <Input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleEmployee(emp.id)}
                                className="w-4 h-4 rounded border-line-strong text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-semibold flex items-center justify-center text-xs shrink-0">
                                  {emp.initial}
                                </div>
                                <div>
                                  <p className="font-semibold text-fg leading-tight">{emp.name}</p>
                                  <p className="text-2xs text-fg-subtle mt-0.5">{emp.code}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-fg-2">{emp.dept}</td>
                            <td className="py-3 px-3.5 font-medium text-fg">
                              ₹{emp.grossSalary.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-3.5">
                              <span className="px-2 py-0.5 rounded-full text-2xs font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                                Active
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column (Span 5) - Card 3: Payroll Variables */}
          <div className="lg:col-span-5">
            <div className="bg-surface rounded-2xl border border-line p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </div>
                    <div>
                      <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Payroll Variables</h2>
                      <p className="text-xs text-fg-muted mt-0.5">
                        Add one-time earnings or adjustments to selected employees.
                      </p>
                    </div>
                  </div>

                  <Button
                    label="Add Variable"
                    icon={<Plus className="w-3.5" />}
                    onClick={() => setVariableModal({ open: true, editing: null })}
                    className="text-white"
                  />
                </div>

                {/* Variable Cards List */}
                <div className="space-y-3 mt-6">
                  {variables.length === 0 && (
                    <div className="p-5 rounded-lg border border-dashed border-line text-center text-xs text-fg-muted">
                      No variables yet. Use <strong>Add Variable</strong> to add holiday work, extra hours, a bonus or a deduction for chosen employees.
                    </div>
                  )}
                  {variables.map((v) => {
                    const entries = (Object.entries(v.amounts) as [string, number][]).filter(([id]) => selectedEmpIds.has(id));
                    const total = entries.reduce((sum, [, a]) => sum + a, 0);
                    const sameAmount = entries.length > 0 && entries.every(([, a]) => a === entries[0][1]);
                    const isEarning = v.type === 'EARNING';
                    return (
                      <div key={v.id} className="p-3.5 rounded-2xl border border-line bg-surface flex items-center justify-between hover:border-line-strong transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isEarning ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                            <Gift className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-semibold text-fg truncate">{v.cause}</p>
                              <span className={`text-2xs font-semibold px-1.5 rounded ${isEarning ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                                {isEarning ? 'Earning' : 'Deduction'}
                              </span>
                            </div>
                            <p className="text-2xs text-fg-muted mt-0.5">
                              {entries.length} employee{entries.length === 1 ? '' : 's'} •{' '}
                              {sameAmount ? `${inr(entries[0][1])} each` : `${inr(total)} total`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Edit"
                            onClick={() => setVariableModal({ open: true, editing: v })}
                            className="text-fg-subtle hover:text-fg-2 p-1.5 rounded"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Remove"
                            onClick={() => removeVariable(v.id)}
                            className="text-fg-subtle hover:text-rose-600 p-1.5 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Note Box */}
                <div className="mt-6 p-4 rounded-xl border border-blue-100 bg-blue-50/40 flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-xs">
                    <strong className="font-semibold text-blue-900 block">Note</strong>
                    <p className="text-blue-700/80 mt-0.5 leading-relaxed">
                      Overtime and reimbursements are automatically added from approved requests for the selected month. You don&apos;t need to add them manually.
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}

            </div>

            <div className="flex items-center justify-end gap-3 mt-8 pt-4 border-t border-line">
              <Button
                label="Cancel"
                onClick={() => router.push('/payroll')}
                variant="secondary"
              />
              <Button
                label="Calculate Payroll"
                icon={<ArrowRight className="w-4" />}
                loading={runMutation.isPending}
                onClick={handleCalculate}
                className="text-white"
              />
            </div>
          </div>
        </div>

        {/* Card 4: Payroll Results */}
        {result && (
          <div className="bg-surface rounded-2xl border border-line p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  4
                </div>
                <div>
                  <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Payroll Results</h2>
                  <p className="text-xs text-fg-muted mt-0.5">
                    View the calculated salary details for the selected employees.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 bg-emerald-50/50 px-2.5 py-1 rounded-full border border-emerald-100/50">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>{result.estimateOnly ? 'Estimate (not saved)' : 'Payslips generated'}</span>
              </div>
            </div>

            {/* 4 Summary Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
              {/* Stat 1: Employees */}
              <div className="p-4 rounded-2xl bg-surface-2/80 border border-line flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-blue-100/70 text-blue-600 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-fg-muted">Employees</p>
                  <p className="text-xl font-semibold text-fg mt-0.5">{result.processedCount ?? 0}</p>
                </div>
              </div>

              {/* Stat 2: Total Gross */}
              <div className="p-4 rounded-2xl bg-emerald-50/30 border border-emerald-100/60 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-100/70 text-emerald-600 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-fg-muted">Total Gross</p>
                  <p className="text-xl font-semibold text-fg mt-0.5">{inr(result.totals?.totalGross)}</p>
                </div>
              </div>

              {/* Stat 3: Total Deductions */}
              <div className="p-4 rounded-2xl bg-rose-50/30 border border-rose-100/60 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-rose-100/70 text-rose-600 flex items-center justify-center shrink-0">
                  <MinusCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-fg-muted">Total Deductions</p>
                  <p className="text-xl font-semibold text-fg mt-0.5">{inr(result.totals?.totalDeductions)}</p>
                </div>
              </div>

              {/* Stat 4: Total Net Pay */}
              <div className="p-4 rounded-2xl bg-purple-50/30 border border-purple-100/60 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-purple-100/70 text-purple-600 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-fg-muted">Total Net Pay</p>
                  <p className="text-xl font-semibold text-fg mt-0.5">{inr(result.totals?.totalNetPay)}</p>
                </div>
              </div>
            </div>

            {/* Subheader: Employee Payroll */}
            <div className="mt-8 mb-3">
              <h3 className="text-xs font-semibold text-fg">Employee Payroll</h3>
            </div>

            {/* Results Table */}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-surface-2/80 text-fg-muted tracking-wider text-2xs font-semibold border-b border-line">
                    <th className="py-3 px-3.5">Employee</th>
                    <th className="py-3 px-3.5">Department</th>
                    <th className="py-3 px-3.5">Gross Earnings</th>
                    <th className="py-3 px-3.5">Deductions</th>
                    <th className="py-3 px-3.5">Net Pay</th>
                    <th className="py-3 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(result.results || []).map((row: any) => (
                    <tr key={row.id} className="hover:bg-surface-2/70 transition-colors">
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-semibold flex items-center justify-center text-xs shrink-0">
                            {(row.name || 'E').split(' ').map((p: string) => p[0]).slice(0, 2).join('').toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-fg leading-tight">{row.name}</p>
                            <p className="text-2xs text-fg-subtle mt-0.5">{row.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-fg-2">{row.department || '-'}</td>
                      <td className="py-3 px-3.5 font-medium text-fg">
                        {inr(row.grossEarnings)}
                        {row.customEarnings > 0 && (
                          <span className="block text-2xs text-emerald-600 font-semibold">incl. {inr(row.customEarnings)} variable</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-fg-2">
                        {inr(row.totalDeductions)}
                        {row.customDeductions > 0 && (
                          <span className="block text-2xs text-rose-600 font-semibold">incl. {inr(row.customDeductions)} variable</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-fg">{inr(row.netPay)}</td>
                      <td className="py-3 px-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-2xs font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                          <span className="w-1 h-1 rounded-full bg-emerald-500"></span>
                          <span>{result.estimateOnly ? 'Estimated' : 'Generated'}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(result.results || []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-fg-muted">
                        No employees were processed.
                        {(result.skippedList || []).length > 0 && ` Skipped: ${(result.skippedList || []).map((x: any) => `${x.name} (${x.reason})`).join(', ')}`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Generate Payslips Button */}
            <div className="flex items-center justify-end mt-6 pt-4 border-t border-line">
              <Button
                label={result?.estimateOnly === false ? 'Payslips generated' : 'Generate Payslips'}
                icon={<FileText className="w-4" />}
                loading={runMutation.isPending}
                disabled={result?.estimateOnly === false}
                onClick={handleGenerate}
                className="!bg-blue-600 hover:!bg-blue-700 !text-white !rounded-xl !text-xs !py-2.5 !px-6 transition-all"
              />
            </div>
          </div>
        )}
      </div>

      {variableModal.open && (
        <AddVariableModal
          employees={selectedEmployees}
          initial={variableModal.editing}
          onClose={() => setVariableModal({ open: false, editing: null })}
          onSave={saveVariable}
        />
      )}
    </div>
  );
}

// ============================================================================
// PRESERVED ORIGINAL CODE (COMMENTED OUT AS REQUESTED)
// ============================================================================

// }