'use client';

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
    <div className="min-h-screen bg-[#f8fafc] text-gray-900 pb-16">
      {/* Top Header Bar */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 px-6 py-4">
        <div className=" mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/payroll')}
              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
              title="Back to Payroll"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Run Payroll</h1>
              <p className="text-xs text-gray-500">Calculate salaries for selected employees</p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-md border border-gray-200 bg-white text-xs font-semibold text-gray-700">
            <Calendar className="w-4 h-4 text-gray-500" />
            <span>{selectedMonth} {selectedYear}</span>
          </div>
        </div>
      </div>

      <div className=" mx-auto px-6 pt-6 space-y-6">
        {/* Top Grid: Left (Cards 1 & 2) and Right (Card 3) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (Span 7) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Card 1: Payroll Period */}
            <div className="bg-white rounded-md border border-gray-200 p-6">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Payroll Period</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Select the month and year for the payroll calculation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Month</label>
                  <Select
                    value={selectedMonth}
                    onChange={(val) => setSelectedMonth(val)}
                    options={MONTH_OPTIONS}

                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Year</label>
                  <Select
                    value={selectedYear}
                    onChange={(val) => setSelectedYear(val)}
                    options={YEAR_OPTIONS}

                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Salary basis</label>
                  <Select value={payrollMode} onChange={(val) => setPayrollMode(val)} options={MODE_OPTIONS} />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Attendance source</label>
                  <Select value={attendanceSource} onChange={(val) => setAttendanceSource(val)} options={SOURCE_OPTIONS} />
                </div>
              </div>
            </div>

            {/* Card 2: Select Employees */}
            <div className="bg-white rounded-md border border-gray-200 p-6">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Select Employees</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Choose the employees you want to include in this payroll run.
                  </p>
                </div>
              </div>

              {/* Search and Counts toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mt-5 mb-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 z-10" />
                  <Input
                    type="text"
                    placeholder="Search employees..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="!pl-9 !pr-3.5 !py-2 !bg-white"
                  />
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 text-xs">
                  <span className="text-gray-500">
                    <strong className="text-gray-900 font-semibold">{selectedEmpIds.size} selected</strong> / {employees.length} total
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-gray-800 select-none">
                    <Input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Select All</span>
                  </label>
                </div>
              </div>

              {/* Employee Table */}
              <div className="overflow-x-auto overflow-y-auto max-h-[400px] rounded-md border border-gray-100">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="bg-slate-50 text-gray-500 uppercase tracking-wider text-[11px] font-semibold border-b border-gray-100">
                      <th className="py-3 px-3.5 w-10"></th>
                      <th className="py-3 px-3.5">Employee</th>
                      <th className="py-3 px-3.5">Department</th>
                      <th className="py-3 px-3.5">Gross Salary</th>
                      <th className="py-3 px-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-gray-500 text-xs">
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
                            className={`hover:bg-slate-50/70 transition-colors cursor-pointer ${isSelected ? 'bg-blue-50/20' : ''
                              }`}
                          >
                            <td className="py-3 px-3.5" onClick={(e) => e.stopPropagation()}>
                              <Input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleEmployee(emp.id)}
                                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                                  {emp.initial}
                                </div>
                                <div>
                                  <p className="font-semibold text-gray-900 leading-tight">{emp.name}</p>
                                  <p className="text-[11px] text-gray-400 mt-0.5">{emp.code}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-gray-600">{emp.dept}</td>
                            <td className="py-3 px-3.5 font-medium text-gray-900">
                              ₹{emp.grossSalary.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-3.5">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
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
            <div className="bg-white rounded-md border border-gray-200 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-gray-900">Payroll Variables</h2>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Add one-time earnings or adjustments to selected employees.
                      </p>
                    </div>
                  </div>

                  <Button
                    label="Add Variable"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setVariableModal({ open: true, editing: null })}
                    className="text-white"
                  />
                </div>

                {/* Variable Cards List */}
                <div className="space-y-3 mt-6">
                  {variables.length === 0 && (
                    <div className="p-5 rounded-lg border border-dashed border-gray-200 text-center text-xs text-gray-500">
                      No variables yet. Use <strong>Add Variable</strong> to add holiday work, extra hours, a bonus or a deduction for chosen employees.
                    </div>
                  )}
                  {variables.map((v) => {
                    const entries = (Object.entries(v.amounts) as [string, number][]).filter(([id]) => selectedEmpIds.has(id));
                    const total = entries.reduce((sum, [, a]) => sum + a, 0);
                    const sameAmount = entries.length > 0 && entries.every(([, a]) => a === entries[0][1]);
                    const isEarning = v.type === 'EARNING';
                    return (
                      <div key={v.id} className="p-3.5 rounded-lg border border-gray-200 bg-white flex items-center justify-between hover:border-gray-300 transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isEarning ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                            <Gift className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-bold text-gray-900 truncate">{v.cause}</p>
                              <span className={`text-[10px] font-bold px-1.5 rounded uppercase ${isEarning ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                                {isEarning ? 'Earning' : 'Deduction'}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 mt-0.5">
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
                            className="text-gray-400 hover:text-gray-700 p-1.5 rounded"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Remove"
                            onClick={() => removeVariable(v.id)}
                            className="text-gray-400 hover:text-rose-600 p-1.5 rounded"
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
                    <strong className="font-bold text-blue-900 block">Note</strong>
                    <p className="text-blue-700/80 mt-0.5 leading-relaxed">
                      Overtime and reimbursements are automatically added from approved requests for the selected month. You don&apos;t need to add them manually.
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}

            </div>

            <div className="flex items-center justify-end gap-3 mt-8 pt-4 border-t border-gray-100">
              <Button
                label="Cancel"
                onClick={() => router.push('/payroll')}
                className="!bg-white !border !border-gray-200 !text-gray-700 hover:!bg-gray-50 transition-colors"
              />
              <Button
                label="Calculate Payroll"
                icon={<ArrowRight className="w-4 h-4" />}
                loading={runMutation.isPending}
                onClick={handleCalculate}
                className="text-white"
              />
            </div>
          </div>
        </div>

        {/* Card 4: Payroll Results */}
        {result && (
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  4
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Payroll Results</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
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
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-100 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-blue-100/70 text-blue-600 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500">Employees</p>
                  <p className="text-xl font-bold text-gray-900 mt-0.5">{result.processedCount ?? 0}</p>
                </div>
              </div>

              {/* Stat 2: Total Gross */}
              <div className="p-4 rounded-2xl bg-emerald-50/30 border border-emerald-100/60 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-100/70 text-emerald-600 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500">Total Gross</p>
                  <p className="text-xl font-bold text-gray-900 mt-0.5">{inr(result.totals?.totalGross)}</p>
                </div>
              </div>

              {/* Stat 3: Total Deductions */}
              <div className="p-4 rounded-2xl bg-rose-50/30 border border-rose-100/60 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-rose-100/70 text-rose-600 flex items-center justify-center shrink-0">
                  <MinusCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500">Total Deductions</p>
                  <p className="text-xl font-bold text-gray-900 mt-0.5">{inr(result.totals?.totalDeductions)}</p>
                </div>
              </div>

              {/* Stat 4: Total Net Pay */}
              <div className="p-4 rounded-2xl bg-purple-50/30 border border-purple-100/60 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-purple-100/70 text-purple-600 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500">Total Net Pay</p>
                  <p className="text-xl font-bold text-gray-900 mt-0.5">{inr(result.totals?.totalNetPay)}</p>
                </div>
              </div>
            </div>

            {/* Subheader: Employee Payroll */}
            <div className="mt-8 mb-3">
              <h3 className="text-xs font-bold text-gray-900">Employee Payroll</h3>
            </div>

            {/* Results Table */}
            <div className="overflow-x-auto rounded-xl border border-gray-100">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 text-gray-500 uppercase tracking-wider text-[11px] font-semibold border-b border-gray-100">
                    <th className="py-3 px-3.5">Employee</th>
                    <th className="py-3 px-3.5">Department</th>
                    <th className="py-3 px-3.5">Gross Earnings</th>
                    <th className="py-3 px-3.5">Deductions</th>
                    <th className="py-3 px-3.5">Net Pay</th>
                    <th className="py-3 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(result.results || []).map((row: any) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                            {(row.name || 'E').split(' ').map((p: string) => p[0]).slice(0, 2).join('').toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900 leading-tight">{row.name}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5">{row.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-gray-600">{row.department || '-'}</td>
                      <td className="py-3 px-3.5 font-medium text-gray-900">
                        {inr(row.grossEarnings)}
                        {row.customEarnings > 0 && (
                          <span className="block text-[10px] text-emerald-600 font-semibold">incl. {inr(row.customEarnings)} variable</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-gray-600">
                        {inr(row.totalDeductions)}
                        {row.customDeductions > 0 && (
                          <span className="block text-[10px] text-rose-600 font-semibold">incl. {inr(row.customDeductions)} variable</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 font-bold text-gray-900">{inr(row.netPay)}</td>
                      <td className="py-3 px-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                          <span className="w-1 h-1 rounded-full bg-emerald-500"></span>
                          <span>{result.estimateOnly ? 'Estimated' : 'Generated'}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(result.results || []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-gray-500">
                        No employees were processed.
                        {(result.skippedList || []).length > 0 && ` Skipped: ${(result.skippedList || []).map((x: any) => `${x.name} (${x.reason})`).join(', ')}`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Generate Payslips Button */}
            <div className="flex items-center justify-end mt-6 pt-4 border-t border-gray-100">
              <Button
                label={result?.estimateOnly === false ? 'Payslips generated' : 'Generate Payslips'}
                icon={<FileText className="w-4 h-4" />}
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

// 'use client';
// import { useState, useMemo, useEffect } from 'react';
// import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// import EmployeeSelectModal from '@/components/ui/EmployeeSelectModal';
// import api from '@/lib/api';
// import { Play, Search, X, Check, Calendar, Clock, ArrowLeft, CheckCircle, AlertCircle, CheckSquare } from 'lucide-react';
// import Select from '@/components/ui/Select';
// import Input from '@/components/ui/Input';
// import { useRouter } from 'next/navigation';
// import { toast } from 'sonner';
// import Topbar from '@/components/layout/Topbar';
// import { XCircle, AlertTriangle, Loader2, Circle } from 'lucide-react';
// import { Button } from '@/components/common/Button';
//
// const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
//
// const PAYROLL_MODES = [
//     { id: 'LOP_BASED', label: 'LOP Based — Industry Standard', desc: 'Full salary. Deduct only for absent days without approved leave.', recommended: true, example: 'Absent 2 days (no leave) → 2 LOP days deducted. Approved leave → full pay.' },
//     { id: 'CALENDAR_DAYS', label: 'Calendar Days — Monthly Basis', desc: 'Salary calculated on total days in month (e.g. 31). Weekends are included as paid working days.', recommended: false, example: 'Absent 1 day in July (31 days) → 1/31st of salary deducted.' },
//     { id: 'FULL_MONTH', label: 'Full Month — No Deduction', desc: 'Everyone gets full salary. Best when not tracking attendance for payroll.', recommended: false, example: 'All employees receive 100% of configured salary.' },
//     { id: 'ACTUAL_DAYS', label: 'Actual Days — Pay Per Check-in', desc: 'Pay only for days checked in. Even approved leaves are not paid unless present.', recommended: false, example: '18 check-ins / 22 working days → paid for 18 days only.' }
// ];
//
// function LegacyRunPayrollPage() {
//     const router = useRouter();
//     const qc = useQueryClient();
//     const now = new Date();
//     const [month, setMonth] = useState(now.getMonth() + 1);
//     const [year, setYear] = useState(now.getFullYear());
//     const [mode, setMode] = useState<'LOP_BASED' | 'CALENDAR_DAYS' | 'FULL_MONTH' | 'ACTUAL_DAYS'>('LOP_BASED');
//     const [attendanceSource, setAttendanceSource] = useState<'SYSTEM' | 'TRACKER'>('TRACKER');
//
//     const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(new Set());
//     const [searchQuery, setSearchQuery] = useState('');
//
//     const [exemptLateArrivalIds, setExemptLateArrivalIds] = useState<string[]>([]);
//     const [showLateArrivalToggle, setShowLateArrivalToggle] = useState(false);
//
//     const [exemptMinHoursIds, setExemptMinHoursIds] = useState<string[]>([]);
//     const [showMinHoursToggle, setShowMinHoursToggle] = useState(false);
//
//     const [activeModal, setActiveModal] = useState<'late' | 'minHours' | null>(null);
//
//     const [preCheckResults, setPreCheckResults] = useState<any>(null);
//     const [bypassedWarnings, setBypassedWarnings] = useState(false);
//     const [checkingStep, setCheckingStep] = useState<number>(-1);
//
//     const CHECKS = ['attendance', 'leaves', 'expenses', 'overtime'];
//
//     useEffect(() => {
//         if (checkingStep >= 0 && checkingStep < CHECKS.length && preCheckResults) {
//             const timer = setTimeout(() => {
//                 setCheckingStep(prev => prev + 1);
//             }, 600); // Wait 600ms per step
//             return () => clearTimeout(timer);
//         }
//     }, [checkingStep, preCheckResults]);
//
//     const preCheckMutation = useMutation({
//         mutationFn: () => api.post('/payroll/pre-check', {
//             month, year, employeeIds: Array.from(selectedEmployeeIds)
//         }).then(r => r.data?.data || r.data),
//         onMutate: () => {
//             setCheckingStep(0);
//             setPreCheckResults(null);
//             setBypassedWarnings(false);
//         },
//         onSuccess: (data) => {
//             setPreCheckResults(data);
//         },
//         onError: (err: any) => {
//             setCheckingStep(-1);
//             toast.error(err.response?.data?.message || 'Failed to run pre-check');
//         }
//     });
//
//     const isChecking = checkingStep >= 0 && checkingStep < CHECKS.length;
//     const hasErrors = preCheckResults && checkingStep === CHECKS.length && Object.values(preCheckResults).some((r: any) => r.status === 'ERROR');
//     const hasWarnings = preCheckResults && checkingStep === CHECKS.length && Object.values(preCheckResults).some((r: any) => r.status === 'WARNING');
//     const canGenerate = preCheckResults && checkingStep === CHECKS.length && !hasErrors && (!hasWarnings || bypassedWarnings);
//
//     const { data: employeesData = [] } = useQuery({
//         queryKey: ['active-employees'],
//         queryFn: () => api.get('/employees', { params: { status: 'ACTIVE', limit: 1000 } }).then(r => r.data.data),
//     });
//
//     const employees = Array.isArray(employeesData) ? employeesData : [];
//
//     const estimateQuery = useQuery({
//         queryKey: ['payroll-estimate', month, year, mode, attendanceSource, Array.from(selectedEmployeeIds)],
//         queryFn: () => api.post('/salary/v2/run', {
//             month, year, payrollMode: mode, attendanceSource,
//             employeeIds: Array.from(selectedEmployeeIds), estimateOnly: true
//         }).then(r => r.data?.data || r.data),
//         enabled: selectedEmployeeIds.size > 0,
//     });
//     const estimate = estimateQuery.data;
//
//     const chartData = useMemo(() => {
//         if (!estimate?.totals) return [
//             { name: 'Gross Salary', value: 0, color: '#6366f1' },
//             { name: 'Employee PF', value: 0, color: '#22c55e' },
//             { name: 'Deductions', value: 0, color: '#eab308' },
//             { name: 'Net Pay', value: 0, color: '#3b82f6' },
//         ];
//         const t = estimate.totals;
//         return [
//             { name: 'Gross Salary', value: t.totalGross || 0, color: '#6366f1' },
//             { name: 'Employee PF', value: t.totalEmployeePf || 0, color: '#22c55e' },
//             { name: 'Deductions', value: t.totalDeductions || 0, color: '#eab308' },
//             { name: 'Net Pay', value: t.totalNetPay || 0, color: '#3b82f6' },
//         ];
//     }, [estimate]);
//
//     // Automatically select all employees by default when loaded
//     useMemo(() => {
//         if (employees.length > 0 && selectedEmployeeIds.size === 0 && !searchQuery) {
//             setSelectedEmployeeIds(new Set(employees.map(e => e.id)));
//         }
//     }, [employees]);
//
//     const filteredEmployees = employees.filter((e: any) => {
//         const q = searchQuery.toLowerCase();
//         return `${e.firstName} ${e.lastName}`.toLowerCase().includes(q) ||
//             e.employeeId?.toLowerCase().includes(q) ||
//             e.department?.name?.toLowerCase().includes(q);
//     });
//
//     const isAllSelected = filteredEmployees.length > 0 && filteredEmployees.every((e: any) => selectedEmployeeIds.has(e.id));
//
//     const toggleAll = () => {
//         const next = new Set(selectedEmployeeIds);
//         if (isAllSelected) {
//             filteredEmployees.forEach((emp) => next.delete(emp.id));
//         } else {
//             filteredEmployees.forEach((emp) => next.add(emp.id));
//         }
//         setSelectedEmployeeIds(next);
//     };
//
//     const toggleEmployee = (id: string) => {
//         const next = new Set(selectedEmployeeIds);
//         if (next.has(id)) next.delete(id);
//         else next.add(id);
//         setSelectedEmployeeIds(next);
//     };
//
//     const runMutation = useMutation({
//         mutationFn: () => api.post('/salary/v2/run', {
//             month, year, payrollMode: mode, attendanceSource,
//             employeeIds: Array.from(selectedEmployeeIds),
//             exemptLateArrivalIds: showLateArrivalToggle ? exemptLateArrivalIds : [],
//             exemptMinHoursIds: showMinHoursToggle ? exemptMinHoursIds : [],
//         }),
//         onSuccess: (res) => {
//             toast.success('Payroll generated successfully!');
//             qc.invalidateQueries({ queryKey: ['payroll-records'] });
//             qc.invalidateQueries({ queryKey: ['payroll-runs'] });
//             qc.invalidateQueries({ queryKey: ['payroll-stats'] });
//             router.push('/payroll');
//         },
//         onError: (err: any) => {
//             toast.error(err.response?.data?.message || 'Failed to generate payroll');
//         }
//     });
//
//     return (
//         <div className="min-h-screen bg-gray-50 pb-24">
//             <Topbar title="Run Payroll" breadcrumb={['Finance']} />
//             <div className="px-4 sm:px-6 lg:px-8 py-8">
//                 <div className="flex flex-col lg:flex-row gap-8">
//                     <div className="flex-1 space-y-8 min-w-0">
//                         <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
//                             <div className="flex items-center gap-4">
//                                 <button onClick={() => router.push('/payroll')} className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-gray-200 bg-gray-100 text-gray-600 transition-colors">
//                                     <ArrowLeft className="w-4 h-4" />
//                                 </button>
//                                 <div>
//                                     <h1 className="text-2xl font-bold text-gray-900">Run Payroll</h1>
//                                     <p className="text-sm text-gray-500 mt-1">Configure parameters for {MONTHS_FULL[month - 1]} {year}</p>
//                                 </div>
//                             </div>
//                         </div>
//                         <div className='flex flex-col lg:flex-row gap-8 justify-between'>
//                             <div className='w-full lg:w-[70%] flex flex-col gap-8'>
//                                 <div className="bg-white rounded-md  p-6">
//                                     <h2 className="text-base font-bold text-gray-900 mb-4">Period Selection</h2>
//                                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-lg">
//                                         <div>
//                                             <label className="block text-sm font-medium text-gray-700 mb-1.5">Month</label>
//                                             <Select
//                                                 value={String(month)}
//                                                 onChange={val => setMonth(+val)}
//                                                 options={MONTHS_FULL.map((m, i) => ({ value: String(i + 1), label: m }))}
//                                             />
//                                         </div>
//                                         <div>
//                                             <label className="block text-sm font-medium text-gray-700 mb-1.5">Year</label>
//                                             <Select
//                                                 value={String(year)}
//                                                 onChange={val => setYear(+val)}
//                                                 options={Array.from({ length: 5 }, (_, i) => {
//                                                     const y = new Date().getFullYear() - 1 + i;
//                                                     return { value: String(y), label: String(y) };
//                                                 })}
//                                             />
//                                         </div>
//                                     </div>
//                                 </div>
//                                 <div className="bg-white rounded-md  p-6">
//                                     <h2 className="text-base font-bold text-gray-900 mb-4">Attendance Mode</h2>
//                                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
//                                         {PAYROLL_MODES.map(m => (
//                                             <label key={m.id} className={`relative flex flex-col p-4 rounded-xl border cursor-pointer transition-all ${mode === m.id ? 'border-brand-600 bg-brand-50 shadow-sm' : 'border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50'}`}>
//                                                 <div className="flex items-center justify-between mb-2">
//                                                     <span className={`text-sm font-bold ${mode === m.id ? 'text-brand-900' : 'text-gray-900'}`}>{m.label.split('—')[0]}</span>
//                                                     <Input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id as any)} className="w-4 h-4 text-brand-600 border-gray-300 focus:ring-brand-600" />
//                                                 </div>
//                                                 <p className={`text-xs ${mode === m.id ? 'text-brand-700' : 'text-gray-500'}`}>{m.desc}</p>
//                                             </label>
//                                         ))}
//                                     </div>
//                                 </div>
//                                 <div className="bg-white rounded-md p-6">
//                                     <h2 className="text-base font-bold text-gray-900 mb-4">Attendance Data Source</h2>
//                                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
//                                         {[
//                                             { id: 'SYSTEM', label: 'System Attendance', icon: <Calendar className="w-5 h-5" />, desc: 'Use check-in/check-out records from the HR system' },
//                                             { id: 'TRACKER', label: 'Watchme Tracker', icon: <Clock className="w-5 h-5" />, desc: 'Use work time data from Watchme tracker integration' }
//                                         ].map((src: any) => (
//                                             <label key={src.id} className={`relative flex gap-4 p-4 rounded-xl border cursor-pointer transition-all ${attendanceSource === src.id ? 'border-brand-600 bg-brand-50 shadow-sm' : 'border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50'}`}>
//                                                 <Input type="radio" name="source" value={src.id} checked={attendanceSource === src.id} onChange={() => setAttendanceSource(src.id)} className="mt-1 w-4 h-4 text-brand-600 border-gray-300 focus:ring-brand-600" />
//                                                 <div>
//                                                     <div className="flex items-center gap-2 mb-1">
//                                                         <div className={`${attendanceSource === src.id ? 'text-brand-600' : 'text-gray-400'}`}>{src.icon}</div>
//                                                         <span className={`text-sm font-bold ${attendanceSource === src.id ? 'text-brand-900' : 'text-gray-900'}`}>{src.label}</span>
//                                                     </div>
//                                                     <p className={`text-xs ${attendanceSource === src.id ? 'text-brand-700' : 'text-gray-500'}`}>{src.desc}</p>
//                                                 </div>
//                                             </label>
//                                         ))}
//                                     </div>
//                                 </div>
//                                 <div className="bg-white rounded-md border border-gray-100 overflow-hidden flex flex-col">
//                                     <div className="p-6 border-b border-gray-200">
//                                         <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
//                                             <div>
//                                                 <h2 className="text-base font-bold text-gray-900">Employee Selection</h2>
//                                                 <p className="text-xs text-gray-500 mt-1">Select the employees to include in this payroll run.</p>
//                                             </div>
//                                             <div className="relative w-full sm:w-72">
//                                                 <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
//                                                 <input
//                                                     type="text"
//                                                     placeholder="Search Name, Dept, ID..."
//                                                     className="pl-9 text-sm py-2 w-full bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-600 focus:border-brand-600 outline-none transition-shadow"
//                                                     value={searchQuery}
//                                                     onChange={e => setSearchQuery(e.target.value)}
//                                                 />
//                                             </div>
//                                         </div>
//                                     </div>
//                                     <div className="max-h-[400px] overflow-auto relative border-b border-gray-200">
//                                         <table className="w-full min-w-[700px] text-left border-collapse">
//                                             <thead className="sticky top-0 z-10 bg-gray-50 shadow-sm">
//                                                 <tr>
//                                                     <th className="p-4 w-12 text-center">
//                                                         <Input
//                                                             type="checkbox"
//                                                             checked={isAllSelected && filteredEmployees.length > 0}
//                                                             onChange={toggleAll}
//                                                             className="w-4 h-4 rounded text-brand-600 focus:ring-brand-600 border-gray-300"
//                                                         />
//                                                     </th>
//                                                     <th className="p-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Employee</th>
//                                                     <th className="p-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">ID</th>
//                                                     <th className="p-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Department</th>
//                                                     <th className="p-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
//                                                 </tr>
//                                             </thead>
//                                             <tbody className="divide-y divide-gray-100">
//                                                 {filteredEmployees.length === 0 ? (
//                                                     <tr><td colSpan={5} className="p-8 text-center text-gray-500 text-sm">No employees found matching "{searchQuery}"</td></tr>
//                                                 ) : (
//                                                     filteredEmployees.map((emp: any) => {
//                                                         const isSelected = selectedEmployeeIds.has(emp.id);
//                                                         return (
//                                                             <tr
//                                                                 key={emp.id}
//                                                                 className={`hover:bg-gray-50 transition-colors cursor-pointer ${isSelected ? 'bg-brand-50/30' : ''}`}
//                                                                 onClick={() => toggleEmployee(emp.id)}
//                                                             >
//                                                                 <td className="p-4 text-center">
//                                                                     <Input
//                                                                         type="checkbox"
//                                                                         checked={isSelected}
//                                                                         onChange={() => { }}
//                                                                         className="w-4 h-4 rounded text-brand-600 focus:ring-brand-600 border-gray-300 pointer-events-none"
//                                                                     />
//                                                                 </td>
//                                                                 <td className="p-4">
//                                                                     <div className="flex items-center gap-3">
//                                                                         <img src={emp.profilePhoto || `https://ui-avatars.com/api/?name=${emp.firstName}+${emp.lastName}&background=f3f4f6&color=4b5563`} className="w-8 h-8 rounded-full border border-gray-200 object-cover" alt="" />
//                                                                         <div>
//                                                                             <p className="text-sm font-semibold text-gray-900">{emp.firstName} {emp.lastName}</p>
//                                                                             <p className="text-xs text-gray-500">{emp.employmentType}</p>
//                                                                         </div>
//                                                                     </div>
//                                                                 </td>
//                                                                 <td className="p-4 text-sm text-gray-600 font-mono">{emp.employeeCode || emp.employeeId || '-'}</td>
//                                                                 <td className="p-4 text-sm text-gray-600">{emp.department?.name || '-'}</td>
//                                                                 <td className="p-4">
//                                                                     {isSelected ? (
//                                                                         <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-emerald-100 text-emerald-700">Included</span>
//                                                                     ) : (
//                                                                         <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-600">Excluded</span>
//                                                                     )}
//                                                                 </td>
//                                                             </tr>
//                                                         );
//                                                     })
//                                                 )}
//                                             </tbody>
//                                         </table>
//                                     </div>
//                                     <div className="p-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between text-sm">
//                                         <span className="text-gray-500 font-medium">Selected <span className="text-gray-900 font-bold">{selectedEmployeeIds.size}</span> out of {employees.length} employees</span>
//                                     </div>
//                                 </div>
//                                 <div className="bg-white rounded-md p-6">
//                                     <h2 className="text-base font-bold text-gray-900 mb-6">Overrides & Exceptions</h2>
//                                     <div className="space-y-4 max-w-3xl">
//                                         <div className="flex items-center justify-between py-3 border-b border-gray-100">
//                                             <div>
//                                                 <h3 className="text-sm font-semibold text-gray-900">Exempt from Late Arrival Deduction</h3>
//                                                 <p className="text-xs text-gray-500 mt-1">Select employees who should not face deductions for arriving late.</p>
//                                             </div>
//                                             <label className="relative inline-flex items-center cursor-pointer">
//                                                 <input type="checkbox" className="sr-only peer" checked={showLateArrivalToggle} onChange={e => setShowLateArrivalToggle(e.target.checked)} />
//                                                 <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
//                                             </label>
//                                         </div>
//                                         {showLateArrivalToggle && (
//                                             <div className="pl-4 border-l-2 border-brand-100 py-2 flex items-center justify-between">
//                                                 <div className="text-sm">
//                                                     <span className="font-bold text-gray-900">{exemptLateArrivalIds.length}</span> <span className="text-gray-500">employees selected</span>
//                                                 </div>
//                                                 <button
//                                                     onClick={() => setActiveModal('late')}
//                                                     className="px-4 py-1.5 bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200 rounded-md text-sm font-medium transition-colors"
//                                                 >
//                                                     Select Employees
//                                                 </button>
//                                             </div>
//                                         )}
//                                         <div className="flex items-center justify-between py-3 border-b border-gray-100">
//                                             <div>
//                                                 <h3 className="text-sm font-semibold text-gray-900">Exempt from Min-hours Deduction</h3>
//                                                 <p className="text-xs text-gray-500 mt-1">Select employees who should not face deductions for short working hours.</p>
//                                             </div>
//                                             <label className="relative inline-flex items-center cursor-pointer">
//                                                 <input type="checkbox" className="sr-only peer" checked={showMinHoursToggle} onChange={e => setShowMinHoursToggle(e.target.checked)} />
//                                                 <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
//                                             </label>
//                                         </div>
//                                         {showMinHoursToggle && (
//                                             <div className="pl-4 border-l-2 border-brand-100 py-2 flex items-center justify-between">
//                                                 <div className="text-sm">
//                                                     <span className="font-bold text-gray-900">{exemptMinHoursIds.length}</span> <span className="text-gray-500">employees selected</span>
//                                                 </div>
//                                                 <button
//                                                     onClick={() => setActiveModal('minHours')}
//                                                     className="px-4 py-1.5 bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200 rounded-md text-sm font-medium transition-colors"
//                                                 >
//                                                     Select Employees
//                                                 </button>
//                                             </div>
//                                         )}
//                                     </div>
//                                 </div>
//                             </div>
//                             <div className="w-full lg:w-[30%] flex flex-col gap-8">
//                                 <div className="bg-white rounded-md p-6">
//                                     <h2 className="text-base font-bold text-gray-900 mb-2">Pre-Payroll Checklist</h2>
//                                     <p className="text-sm text-gray-500 mb-6">Run the automated pre-check to verify all modules before payroll.</p>
//                                     <Button
//                                         label={(preCheckMutation.isPending || isChecking) ? 'Running Checks...' : 'Run Global Pre-Check'}
//                                         onClick={() => preCheckMutation.mutate()}
//                                         loading={preCheckMutation.isPending || isChecking}
//                                         disabled={preCheckMutation.isPending || isChecking || selectedEmployeeIds.size === 0}
//                                         className='w-full text-white active:scale-95 mb-6'
//                                     />
//                                     <div className="space-y-4">
//                                         {CHECKS.map((key, index) => {
//                                             const status = index > checkingStep ? 'WAITING' : index === checkingStep ? 'CHECKING' : 'DONE';
//                                             const result = preCheckResults?.[key];
//                                             return (
//                                                 <div key={key} className="flex items-start gap-3">
//                                                     <div className="pt-0.5">
//                                                         {status === 'WAITING' ? (
//                                                             <Circle className="w-5 h-5 text-gray-200" />
//                                                         ) : status === 'CHECKING' ? (
//                                                             <Loader2 className="w-5 h-5 text-brand-600 animate-spin" />
//                                                         ) : result?.status === 'SUCCESS' ? (
//                                                             <CheckCircle className="w-5 h-5 text-emerald-500" />
//                                                         ) : result?.status === 'WARNING' ? (
//                                                             <AlertTriangle className="w-5 h-5 text-amber-500" />
//                                                         ) : (
//                                                             <XCircle className="w-5 h-5 text-red-500" />
//                                                         )}
//                                                     </div>
//                                                     <div>
//                                                         <span className={`text-sm font-medium ${status === 'WAITING' ? 'text-gray-400' :
//                                                             status === 'CHECKING' ? 'text-brand-700' :
//                                                                 result?.status === 'SUCCESS' ? 'text-gray-900' :
//                                                                     result?.status === 'WARNING' ? 'text-amber-700' : 'text-red-700'
//                                                             }`}>
//                                                             {key.charAt(0).toUpperCase() + key.slice(1)} Check
//                                                         </span>
//                                                         <p className="text-xs text-gray-500 mt-0.5">
//                                                             {status === 'WAITING' ? 'Pending verification' :
//                                                                 status === 'CHECKING' ? 'Verifying records...' :
//                                                                     result?.message}
//                                                         </p>
//                                                     </div>
//                                                 </div>
//                                             );
//                                         })}
//                                     </div>
//                                     {!preCheckResults && checkingStep === -1 && (
//                                         <div className="mt-4 p-3 bg-amber-50 rounded-lg flex gap-3 border border-amber-100">
//                                             <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
//                                             <p className="text-sm text-amber-800">You must complete the global check before generating payslips.</p>
//                                         </div>
//                                     )}
//                                     {hasErrors && (
//                                         <div className="mt-6 p-3 bg-red-50 rounded-lg flex gap-3 border border-red-100 animate-fade-in">
//                                             <XCircle className="w-5 h-5 text-red-600 shrink-0" />
//                                             <p className="text-sm text-red-800">Please resolve the errors above before generating payslips.</p>
//                                         </div>
//                                     )}
//                                     {!hasErrors && hasWarnings && (
//                                         <div className="mt-6 p-3 bg-amber-50 rounded-lg flex flex-col gap-3 border border-amber-100 animate-fade-in">
//                                             <div className="flex gap-3">
//                                                 <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
//                                                 <p className="text-sm text-amber-800">There are warnings. You can resolve them or bypass.</p>
//                                             </div>
//                                             <label className="flex items-center gap-2 ml-8 cursor-pointer">
//                                                 <Input type="checkbox" checked={bypassedWarnings} onChange={(e: any) => setBypassedWarnings(e.target.checked)} className="rounded text-amber-600 focus:ring-amber-600 border-amber-300" />
//                                                 <span className="text-sm font-medium text-amber-900">Bypass warnings</span>
//                                             </label>
//                                         </div>
//                                     )}
//                                 </div>
//                             </div>
//                         </div>
//                         <div className="mt-8 pt-8 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-end gap-4">
//                             <button onClick={() => router.push('/payroll')} className="w-full sm:w-auto text-center text-sm font-medium text-gray-700 hover:text-gray-900 px-6 py-2.5 bg-white border border-gray-300 rounded-lg shadow-sm hover:bg-gray-50 transition-colors">
//                                 Cancel
//                             </button>
//                             <button
//                                 onClick={() => runMutation.mutate()}
//                                 disabled={runMutation.isPending || selectedEmployeeIds.size === 0 || !canGenerate}
//                                 className="w-full sm:w-auto justify-center text-sm font-medium text-white px-6 py-2.5 bg-brand-600 border border-transparent rounded-lg shadow-sm hover:bg-brand-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
//                             >
//                                 {runMutation.isPending ? 'Processing...' : 'Generate Payslips'}
//                             </button>
//                         </div>
//                     </div>
//                 </div>
//             </div>
//             <EmployeeSelectModal
//                 isOpen={activeModal === 'late'}
//                 onClose={() => setActiveModal(null)}
//                 title="Select Employees for Late Arrival Exemption"
//                 description="Selected employees will not be deducted for arriving late."
//                 selectedIds={exemptLateArrivalIds}
//                 onSave={setExemptLateArrivalIds}
//             />
//             <EmployeeSelectModal
//                 isOpen={activeModal === 'minHours'}
//                 onClose={() => setActiveModal(null)}
//                 title="Select Employees for Min-hours Exemption"
//                 description="Selected employees will not be deducted for not meeting minimum working hours."
//                 selectedIds={exemptMinHoursIds}
//                 onSave={setExemptMinHoursIds}
//             />
//         </div>
//     );
// }