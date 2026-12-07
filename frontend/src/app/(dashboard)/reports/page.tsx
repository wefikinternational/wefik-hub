'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import {
	Users, Clock, Calendar, DollarSign, Download,
	TrendingUp, TrendingDown, AlertCircle, ChevronDown, UserPlus
} from 'lucide-react';
import { format } from 'date-fns';
import { getAvatarUrl } from '@/lib/utils';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import Pagination from '@/components/ui/Pagination';
import { Button } from '@/components/common/Button';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const COMPACT_INR = (n: number) => '₹' + formatCompactNumber(n || 0);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_F = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function formatCompactNumber(number: number) {
	if (number < 1000) return String(number);
	if (number >= 1000 && number < 100000) return (number / 1000).toFixed(number % 1000 === 0 ? 0 : 1) + 'k';
	if (number >= 100000) return (number / 100000).toFixed(number % 100000 === 0 ? 0 : 2) + 'L';
	return String(number);
}

// ── Simple bar chart ──────────────────────────────────────────────────────────
function BarChart({ data, valueKey, labelKey, color = 'bg-brand-500', fmt = (v: number) => String(v), height = 120 }: any) {
	const max = Math.max(...data.map((d: any) => d[valueKey] || 0), 1);
	const adjustedMax = max * 1.15;

	return (
		<div className="flex gap-1" style={{ height }}>
			{data.map((d: any, i: number) => {
				const pct = (d[valueKey] || 0) / adjustedMax * 100;
				return (
					<div key={i} className="flex-1 flex flex-col justify-end items-center group relative h-full">
						<div className="w-full flex-1 flex flex-col justify-end items-center">
							<div className="relative w-full max-w-[60px] flex flex-col justify-end items-center" style={{ height: `${Math.max(pct, 1)}%` }}>
								<div className="absolute bottom-full mb-5 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
									{d[labelKey]}: {fmt(d[valueKey] || 0)}
								</div>
								{(d[valueKey] || 0) > 0 && (
									<span className="absolute bottom-full mb-0.5 text-[9px] font-semibold text-fg-muted truncate max-w-full">
										{formatCompactNumber(d[valueKey])}
									</span>
								)}
								<div className={`w-full h-full rounded-t-sm ${color} transition-all`} />
							</div>
						</div>
						<p className="text-[9px] text-fg-subtle leading-none mt-2 shrink-0">{d[labelKey]}</p>
					</div>
				);
			})}
		</div>
	);
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, icon: Icon, color, trend }: any) {
	return (
		<div className="bg-surface rounded-xl p-3 sm:px-5 sm:py-4 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 hover:shadow-md hover:border-line-strong hover:border-line-strong transition-all duration-300 group h-full border border-line shadow-xs">
			<div className={`w-8 h-8 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 ${color} shadow-sm sm:shadow-lg`}>
				<Icon className="w-4 h-4 sm:w-6 sm:h-6 text-white" />
			</div>
			<div className="flex-1 min-w-0 w-full flex flex-col justify-center">
				<p className="text-[9px] sm:text-xs text-fg-muted font-semibold uppercase tracking-wide leading-tight line-clamp-2">{label}</p>
				<p className="text-base sm:text-2xl font-semibold text-fg mt-0.5 sm:mt-1.5 leading-tight truncate">{value ?? '—'}</p>
				{sub && <p className="text-[9px] sm:text-[12px] text-fg-subtle mt-0.5 sm:mt-1 truncate">{sub}</p>}
			</div>
			{trend !== undefined && (
				<div className={`flex items-center gap-1 text-[9px] sm:text-xs font-semibold px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full mt-1 sm:mt-0 ${trend >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
					{trend >= 0 ? <TrendingUp className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" /> : <TrendingDown className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />}
					{Math.abs(trend)}%
				</div>
			)}
		</div>
	);
}

// ── Export CSV ────────────────────────────────────────────────────────────────
function exportCsv(filename: string, headers: string[], rows: any[][]) {
	const lines = [headers.join(','), ...rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))];
	const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
	const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
	a.download = filename; a.click();
}

// ── TABS ──────────────────────────────────────────────────────────────────────
const TABS = [
	{ id: 'employees', label: 'Employee', icon: Users },
	{ id: 'attendance', label: 'Attendance', icon: Clock },
	{ id: 'leaves', label: 'Leave', icon: Calendar },
	{ id: 'payroll', label: 'Payroll', icon: DollarSign },
];

// ═══════════════════════════════════════════════════════════════════════════════
// EMPLOYEE REPORT
// ═══════════════════════════════════════════════════════════════════════════════
function EmployeeReport({ canExportReports }: { canExportReports?: boolean }) {
	const [search, setSearch] = useState('');
	const [status, setStatus] = useState('ACTIVE');
	const [page, setPage] = useState(1);
	const [limit, setLimit] = useState(10);

	const { data: hc } = useQuery({
		queryKey: ['report-emp-hc'],
		queryFn: () => api.get('/reports/employees/headcount').then(r => r.data.data || r.data),
	});

	const { data: list, isLoading } = useQuery({
		queryKey: ['report-emp-list', status, search],
		queryFn: () => api.get('/reports/employees/list', { params: { status: status || undefined, search: search || undefined } })
			.then(r => r.data.data || r.data),
	});

	const employees: any[] = list || [];
	const totalPages = Math.ceil(employees.length / limit);
	const paginatedEmployees = employees.slice((page - 1) * limit, page * limit);

	const doExport = () => {
		exportCsv('employee_directory.csv',
			['Code', 'Name', 'Email', 'Mobile', 'Gender', 'DOB', 'Department', 'Designation', 'Manager',
				'Employment Type', 'Work Location', 'Status', 'Joining Date', 'Probation End',
				'Confirmation Date', 'City', 'State', 'Emergency Contact', 'Emergency Phone', 'Gross Salary'],
			employees.map(e => [
				e.employeeCode, `${e.firstName} ${e.lastName}`, e.email,
				e.mobile ?? '', e.gender ?? '', e.dob ? format(new Date(e.dob), 'dd/MM/yyyy') : '',
				e.department?.name ?? '', e.designation?.name ?? '',
				e.manager ? `${e.manager.firstName} ${e.manager.lastName}` : '',
				e.employmentType ?? '', e.workLocation ?? '', e.status,
				e.joiningDate ? format(new Date(e.joiningDate), 'dd/MM/yyyy') : '',
				e.probationEnd ? format(new Date(e.probationEnd), 'dd/MM/yyyy') : '',
				e.confirmationDate ? format(new Date(e.confirmationDate), 'dd/MM/yyyy') : '',
				e.city ?? '', e.state ?? '',
				e.emergencyName ?? '', e.emergencyPhone ?? '',
				e.salaryStructure?.grossSalary ?? '',
			])
		);
	};

	const doStatutoryExport = async () => {
		try {
			const res = await api.get('/reports/employees/statutory');
			const data = res.data.data || res.data;
			exportCsv('employee_statutory.csv',
				['Code', 'Name', 'Email', 'Mobile', 'DOB', 'Gender', 'Department', 'Designation',
					'Employment Type', 'Joining Date', 'Gross', 'Basic',
					'PF Opted In', 'PF Account No', 'UAN Number', 'ESI Number', 'VPF Amount'],
				data.map((e: any) => [
					e.employeeCode, `${e.firstName} ${e.lastName}`, e.email,
					e.mobile ?? '', e.dob ? format(new Date(e.dob), 'dd/MM/yyyy') : '',
					e.gender ?? '', e.department?.name ?? '', e.designation?.name ?? '',
					e.employmentType ?? '',
					e.joiningDate ? format(new Date(e.joiningDate), 'dd/MM/yyyy') : '',
					e.salaryStructure?.grossSalary ?? '', e.salaryStructure?.basic ?? '',
					e.pfSettings?.pfOptIn ? 'Yes' : 'No',
					e.pfSettings?.pfAccountNumber ?? '',
					e.pfSettings?.uanNumber ?? '',
					e.pfSettings?.esiNumber ?? '',
					e.pfSettings?.vpfAmount ?? 0,
				])
			);
		} catch { alert('Export failed'); }
	};

	return (
		<div className="space-y-5">
			{/* Summary cards */}
			{hc && (
				<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
					<StatCard label="Total Employees" value={hc.summary.total} icon={Users} color="bg-brand-500" />
					<StatCard label="Active" value={hc.summary.active} icon={TrendingUp} color="bg-emerald-500" />
					<StatCard label="Inactive/Left" value={hc.summary.inactive} icon={TrendingDown} color="bg-red-400" />
					<StatCard label="New Joiners (30d)" value={hc.summary.newJoiners} icon={UserPlus} color="bg-blue-500" />
				</div>
			)}

			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				{/* By department */}
				{hc?.byDepartment?.length > 0 && (
					<div className="bg-surface rounded-xl p-4 sm:p-6 transition-shadow border border-line shadow-xs">
						<p className="text-sm font-semibold text-fg mb-4 sm:mb-5 border-b border-line pb-2 sm:pb-3">By Department</p>
						<div className="space-y-2">
							{hc.byDepartment.slice(0, 6).map((d: any) => (
								<div key={d.name} className="flex items-center gap-3">
									<span className="text-xs text-fg-2 w-32 truncate">{d.name}</span>
									<div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
										<div className="h-2 bg-brand-500 rounded-full"
											style={{ width: `${Math.round(d.count / hc.summary.active * 100)}%` }} />
									</div>
									<span className="text-xs font-semibold text-fg-2 w-6 text-right">{d.count}</span>
								</div>
							))}
						</div>
					</div>
				)}

				{/* Joining trend */}
				{hc?.joiningTrend?.length > 0 && (
					<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
						<p className="text-sm font-semibold text-fg mb-4 sm:mb-5 border-b border-line pb-2 sm:pb-3">Joinings (Last 12 Months)</p>
						<BarChart data={hc.joiningTrend} valueKey="count" labelKey="month" color="bg-brand-500" height={200} />
					</div>
				)}
			</div>

			{/* Employee list */}
			<div className="bg-surface rounded-2xl overflow-hidden border border-line shadow-xs">
				<div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 sm:px-6 py-4 flex-wrap">
					<p className="text-sm font-semibold text-fg flex-1 w-full sm:w-auto">Employee Directory</p>
					<div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
						<div className="flex gap-2 w-full sm:w-auto">
							<div className="flex-1 sm:w-28 shrink-0">
								<Select
									value={status}
									onChange={val => setStatus(val)}
									placeholder="All Status"
									options={[
										{ value: 'ACTIVE', label: 'Active' },
										{ value: 'INACTIVE', label: 'Inactive' }
									]}
								/>
							</div>
							<div className="flex-1 sm:w-28 shrink-0">
								<Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
								/>
							</div>
						</div>
						{canExportReports && (
							<div className="flex gap-2 w-full sm:w-auto">
								<button onClick={doExport} title="Export Directory"
									className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 text-xs font-medium bg-brand-600 text-white hover:bg-brand-700 px-3 py-2 sm:py-1.5 rounded-md transition-colors ">
									<Download className="w-3.5 h-3.5" /> <span>Directory</span>
								</button>
								<button onClick={doStatutoryExport} title="Export Statutory"
									className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 text-xs font-medium text-violet-700 border border-violet-200 hover:bg-violet-50 bg-surface px-3 py-2 sm:py-1.5 rounded-md transition-colors ">
									<Download className="w-3.5 h-3.5" /> <span>Statutory</span>
								</button>
							</div>
						)}
					</div>
				</div>
				<div className="overflow-x-auto">
					<table className="w-full text-sm min-w-[700px]">
						<thead>
							<tr className="border-b border-line bg-surface-2/50">
								{['Employee', 'Code', 'Department', 'Designation', 'Status', 'Joining Date', 'Gross'].map(h => (
									<th key={h} className="text-left px-6 py-3 text-[11px] font-semibold text-fg-muted uppercase tracking-wider whitespace-nowrap">{h}</th>
								))}
							</tr>
						</thead>
						<tbody className="divide-y divide-line">
							{isLoading ? [...Array(5)].map((_, i) => (
								<tr key={i}><td colSpan={7} className="px-3 py-2"><div className="h-6 bg-surface-3 rounded animate-pulse" /></td></tr>
							)) : paginatedEmployees.map((e: any) => (
								<tr key={e.id} className="hover:bg-surface-2/80 transition-colors group">
									<td className="px-6 py-3">
										<div className="flex items-center gap-2">
											<img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName}`)} alt=""
												className="w-6 h-6 rounded-full object-cover shrink-0" />
											<span className="text-[13px] font-semibold text-fg">{e.firstName} {e.lastName}</span>
										</div>
									</td>
									<td className="px-6 py-3 text-xs text-fg-muted font-mono">{e.employeeCode}</td>
									<td className="px-6 py-3 text-xs text-fg-2">{e.department?.name ?? '—'}</td>
									<td className="px-6 py-3 text-xs text-fg-2">{e.designation?.name ?? '—'}</td>
									<td className="px-6 py-3">
										<span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${e.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-3 text-fg-muted'}`}>
											{e.status}
										</span>
									</td>
									<td className="px-6 py-3 text-xs text-fg-muted">{e.joiningDate ? format(new Date(e.joiningDate), 'dd MMM yyyy') : '—'}</td>
									<td className="px-6 py-3 text-xs font-medium text-fg-2">{e.salaryStructure ? INR(e.salaryStructure.grossSalary) : '—'}</td>
								</tr>
							))}
							{!isLoading && employees.length === 0 && (
								<tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-fg-subtle">No employees found</td></tr>
							)}
						</tbody>
					</table>
				</div>
				{!isLoading && employees.length > 0 && (
					<Pagination page={page} totalPages={totalPages} setPage={setPage} limit={limit} setLimit={setLimit} totalItems={employees.length} />
				)}
			</div>
		</div>
	);
}

// ═══════════════════════════════════════════════════════════════════════════════
// ATTENDANCE REPORT
// ═══════════════════════════════════════════════════════════════════════════════
function AttendanceReport({ canExportReports }: { canExportReports?: boolean }) {
	const now = new Date();
	const [month, setMonth] = useState(now.getMonth() + 1);
	const [year, setYear] = useState(now.getFullYear());
	const [page, setPage] = useState(1);
	const ITEMS_PER_PAGE = 10;

	const { data, isLoading } = useQuery({
		queryKey: ['report-att', month, year],
		queryFn: () => api.get('/reports/attendance/summary', { params: { month, year } }).then(r => r.data.data || r.data),
	});

	const { data: trend } = useQuery({
		queryKey: ['report-att-trend', year],
		queryFn: () => api.get('/reports/attendance/trend', { params: { year } }).then(r => r.data.data || r.data),
	});

	const rows: any[] = data?.rows || [];
	const totalPages = Math.ceil(rows.length / ITEMS_PER_PAGE);
	const paginatedRows = rows.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

	const doExport = () => {
		exportCsv(`attendance_${MONTHS[month - 1]}_${year}.csv`,
			['Code', 'Name', 'Department', 'Working Days', 'Present', 'Absent', 'Half Days', 'Late Marks', 'Avg Hours', 'OT Hours', 'Attendance %'],
			rows.map(r => [
				r.employee.employeeCode, `${r.employee.firstName} ${r.employee.lastName}`,
				r.employee.department?.name, r.workingDays, r.present, r.absent,
				r.halfDay, r.late, r.avgHours, r.overtimeHours, `${r.attendancePct}%`,
			])
		);
	};

	return (
		<div className="space-y-5">
			{/* Controls */}
			<div className="flex items-center gap-2 flex-wrap">
				<div className="flex gap-2">
					<div className="w-28">
						<Select
							value={String(month)}
							onChange={val => setMonth(+val)}
							options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
						/>
					</div>
					<div className="w-24">
						<Select
							value={String(year)}
							onChange={val => setYear(+val)}
							options={[2024, 2025, 2026, 2027].map(y => ({ value: String(y), label: String(y) }))}
						/>
					</div>
				</div>
				{canExportReports && (
					<div className="ml-auto">
						<button onClick={doExport} className="flex items-center gap-1.5 text-xs font-medium text-fg-2 border border-line-strong hover:bg-surface-2 px-2.5 py-1.5 rounded-lg transition-colors">
							<Download className="w-3.5 h-3.5" /> CSV
						</button>
					</div>
				)}
			</div>

			{/* Summary */}
			{data?.orgSummary && (
				<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
					<StatCard label="Avg Attendance" value={`${data.orgSummary.avgAttendancePct}%`} icon={Clock} color="bg-brand-500" />
					<StatCard label="Employees Tracked" value={data.orgSummary.employeesTracked} icon={Users} color="bg-emerald-500" />
					<StatCard label="Total Late Marks" value={data.orgSummary.totalLateMarks} icon={AlertCircle} color="bg-amber-500" />
					<StatCard label="Total Overtime Hrs" value={`${data.orgSummary.totalOvertimeHrs}h`} icon={TrendingUp} color="bg-violet-500" />
				</div>
			)}

			{/* Yearly trend */}
			{trend?.length > 0 && (
				<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
					<p className="text-sm font-semibold text-fg mb-4 sm:mb-5 border-b border-line pb-2 sm:pb-3">Monthly Present Days — {year}</p>
					<BarChart data={trend.map((t: any) => ({ ...t, label: MONTHS[t.month - 1] }))}
						valueKey="present" labelKey="label" color="bg-emerald-400" height={200}
						fmt={(v: number) => `${v} days`} />
				</div>
			)}

			{/* Table */}
			<div className="bg-surface mt-6 rounded-2xl overflow-hidden border border-line shadow-xs">
				<div className="flex items-center p-4 sm:p-6 border-b border-line bg-surface">
					<p className="text-sm font-semibold text-fg flex-1">
						Attendance Detail — {MONTHS_F[month - 1]} {year}
					</p>
					{canExportReports && (
						<button onClick={doExport} className="flex items-center gap-1.5 text-xs font-medium text-fg-2 border border-line-strong hover:bg-surface-2 px-2.5 py-1.5 rounded-lg ml-2">
							<Download className="w-3.5 h-3.5" /> Export
						</button>
					)}
				</div>
				<div className="overflow-x-auto">
					<table className="w-full text-sm min-w-[750px]">
						<thead>
							<tr className="border-b border-line bg-surface-2/50">
								{['Employee', 'Dept', 'Working', 'Present', 'Absent', 'Half-Day', 'Late', 'Avg Hrs', 'OT Hrs', 'Att%'].map(h => (
									<th key={h} className="text-left px-6 py-3 text-[11px] font-semibold text-fg-muted uppercase tracking-wider whitespace-nowrap">{h}</th>
								))}
							</tr>
						</thead>
						<tbody className="divide-y divide-line">
							{isLoading ? [...Array(5)].map((_, i) => (
								<tr key={i}><td colSpan={10}><div className="h-6 bg-surface-3 rounded m-3 animate-pulse" /></td></tr>
							)) : paginatedRows.map((r: any) => (
								<tr key={r.employee.id} className="hover:bg-surface-2/80 transition-colors group">
									<td className="px-6 py-3">
										<div className="flex items-center gap-2">
											<img src={getAvatarUrl(`${r.employee.firstName} ${r.employee.lastName}`)} alt="" className="w-6 h-6 rounded-full shrink-0" />
											<span className="text-[13px] font-semibold text-fg">{r.employee.firstName} {r.employee.lastName}</span>
										</div>
									</td>
									<td className="px-6 py-3 text-xs text-fg-muted">{r.employee.department?.name ?? '—'}</td>
									<td className="px-6 py-3 text-xs text-fg-2 text-center">{r.workingDays}</td>
									<td className="px-6 py-3 text-xs text-emerald-600 font-medium text-center">{r.present}</td>
									<td className="px-6 py-3 text-xs text-red-500 text-center">{r.absent || '—'}</td>
									<td className="px-6 py-3 text-xs text-fg-muted text-center">{r.halfDay || '—'}</td>
									<td className="px-6 py-3 text-xs text-center">
										{r.late > 0 ? <span className="text-amber-600 font-medium">{r.late}</span> : <span className="text-fg-subtle">—</span>}
									</td>
									<td className="px-6 py-3 text-xs text-fg-2 text-center">{r.avgHours}h</td>
									<td className="px-6 py-3 text-xs text-center">
										{r.overtimeHours > 0 ? <span className="text-violet-600 font-medium">{r.overtimeHours}h</span> : <span className="text-fg-subtle">—</span>}
									</td>
									<td className="px-6 py-3">
										<div className="flex items-center gap-1.5">
											<div className="w-14 h-1.5 bg-surface-3 rounded-full overflow-hidden">
												<div className={`h-1.5 rounded-full ${r.attendancePct >= 90 ? 'bg-emerald-500' : r.attendancePct >= 75 ? 'bg-amber-400' : 'bg-red-400'}`}
													style={{ width: `${r.attendancePct}%` }} />
											</div>
											<span className={`text-[10px] font-semibold ${r.attendancePct >= 90 ? 'text-emerald-600' : r.attendancePct >= 75 ? 'text-amber-600' : 'text-red-500'}`}>
												{r.attendancePct}%
											</span>
										</div>
									</td>
								</tr>
							))}
							{!isLoading && rows.length === 0 && (
								<tr><td colSpan={10} className="px-3 py-8 text-center text-sm text-fg-subtle">No attendance data for {MONTHS_F[month - 1]} {year}</td></tr>
							)}
						</tbody>
					</table>
				</div>
				{!isLoading && rows.length > ITEMS_PER_PAGE && (
					<Pagination page={page} totalPages={totalPages} setPage={setPage} />
				)}
			</div>
		</div>
	);
}

// ═══════════════════════════════════════════════════════════════════════════════
// LEAVE REPORT
// ═══════════════════════════════════════════════════════════════════════════════
function LeaveReport({ canExportReports }: { canExportReports?: boolean }) {
	const [year, setYear] = useState(new Date().getFullYear());
	const [page, setPage] = useState(1);
	const ITEMS_PER_PAGE = 10;

	const { data, isLoading } = useQuery({
		queryKey: ['report-leave', year],
		queryFn: () => api.get('/reports/leaves/summary', { params: { year } }).then(r => r.data.data || r.data),
	});

	const rows: any[] = data?.recentRequests || [];
	const totalPages = Math.ceil(rows.length / ITEMS_PER_PAGE);
	const paginatedRows = rows.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

	const doExport = () => {
		if (!data) return;
		exportCsv(`leave_requests_${year}.csv`,
			['Employee', 'Code', 'Leave Type', 'From', 'To', 'Days', 'Status', 'Action By', 'Half Day', 'Reason'],
			(data.recentRequests || []).map((r: any) => [
				`${r.employee.firstName} ${r.employee.lastName}`, r.employee.employeeCode,
				r.leaveType, format(new Date(r.fromDate), 'dd/MM/yyyy'), format(new Date(r.toDate), 'dd/MM/yyyy'),
				r.days, r.status, r.reviewerName || '—', r.isHalfDay ? 'Yes' : 'No', r.reason,
			])
		);
	};

	const STATUS_COLOR: Record<string, string> = {
		APPROVED: 'bg-emerald-100 text-emerald-700',
		PENDING: 'bg-amber-100 text-amber-700',
		REJECTED: 'bg-red-100 text-red-600',
	};

	return (
		<div className="space-y-5">
			<div className="flex items-center gap-2">
				<div className="w-28">
					<Select
						value={String(year)}
						onChange={val => setYear(+val)}
						options={[2024, 2025, 2026, 2027].map(y => ({ value: String(y), label: String(y) }))}
					/>
				</div>
				{canExportReports && (
					<button onClick={doExport} className="ml-auto flex items-center gap-1.5 text-xs font-medium text-fg-2 border border-line-strong hover:bg-surface-2 px-2.5 py-1.5 rounded-lg">
						<Download className="w-3.5 h-3.5" /> Export
					</button>
				)}
			</div>

			{data && (
				<>
					<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
						<StatCard label="Total Requests" value={data.total} icon={Calendar} color="bg-brand-500" />
						<StatCard label="Approved" value={data.approved} icon={TrendingUp} color="bg-emerald-500" />
						<StatCard label="Pending" value={data.pending} icon={AlertCircle} color="bg-amber-500" />
						<StatCard label="Rejected" value={data.rejected} icon={TrendingDown} color="bg-red-400" />
					</div>

					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						{/* By type */}
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<p className="text-sm font-semibold text-fg mb-4 sm:mb-5 border-b border-line pb-2 sm:pb-3">By Leave Type</p>
							<div className="space-y-2">
								{data.byType.map((t: any) => (
									<div key={t.type} className="flex items-center gap-3">
										<span className="text-xs text-fg-2 w-28 truncate">{t.type}</span>
										<div className="flex-1 flex gap-1 items-center">
											<div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
												<div className="h-2 bg-emerald-500 rounded-full"
													style={{ width: `${data.approved > 0 ? Math.round(t.approved / (data.approved || 1) * 100) : 0}%` }} />
											</div>
										</div>
										<div className="flex gap-2 text-[10px]">
											<span className="text-emerald-600 font-medium">{t.approved} approved</span>
											<span className="text-fg-subtle">·</span>
											<span className="text-fg-muted">{t.totalDays} days</span>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* Monthly trend */}
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<p className="text-sm font-semibold text-fg mb-4 sm:mb-5 border-b border-line pb-2 sm:pb-3">Monthly Leave Days Approved — {year}</p>
							<BarChart
								data={data.monthlyTrend.map((t: any) => ({ ...t, label: MONTHS[t.month - 1] }))}
								valueKey="days" labelKey="label" color="bg-emerald-400" height={200}
								fmt={(v: number) => `${v} days`} />
						</div>
					</div>

					{/* Top consumers */}
					{data.topEmployees?.length > 0 && (
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<p className="text-sm font-semibold text-fg mb-4 sm:mb-5 border-b border-line pb-2 sm:pb-3">Top Leave Consumers — {year}</p>
							<div className="grid grid-cols-2 md:grid-cols-5 gap-2">
								{data.topEmployees.map((e: any, i: number) => (
									<div key={i} className="text-center bg-surface-2 rounded-lg px-3 py-2.5">
										<p className="text-lg font-semibold text-fg">{e.days}</p>
										<p className="text-xs font-medium text-fg-2 mt-0.5 truncate">{e.name}</p>
										<p className="text-[10px] text-fg-subtle">{e.dept}</p>
									</div>
								))}
							</div>
						</div>
					)}

					{/* Recent requests */}
					<div className="bg-surface rounded-2xl border border-line shadow-xs">
						<div className="flex items-center p-4 sm:p-6 border-b border-line">
							<p className="text-sm font-semibold text-fg flex-1">Leave Requests — {year}</p>
						</div>
						<div className="overflow-x-auto">
							<table className="w-full text-sm min-w-[650px]">
								<thead>
									<tr className="border-b border-line bg-surface-2/50">
										{['Employee', 'Leave Type', 'From', 'To', 'Days', 'Status', 'Action By', 'Half Day'].map(h => (
											<th key={h} className="text-left px-6 py-3 text-[11px] font-semibold text-fg-muted uppercase tracking-wider whitespace-nowrap">{h}</th>
										))}
									</tr>
								</thead>
								<tbody className="divide-y divide-line">
									{isLoading ? [...Array(5)].map((_, i) => (
										<tr key={i}><td colSpan={7}><div className="h-6 bg-surface-3 rounded m-3 animate-pulse" /></td></tr>
									)) : paginatedRows.map((r: any) => (
										<tr key={r.id} className="hover:bg-surface-2/80 transition-colors group">
											<td className="px-6 py-3">
												<p className="text-[13px] font-semibold text-fg">{r.employee.firstName} {r.employee.lastName}</p>
												<p className="text-[10px] text-fg-subtle">{r.employee.department?.name}</p>
											</td>
											<td className="px-6 py-3 text-xs text-fg-2">{r.leaveType}</td>
											<td className="px-6 py-3 text-xs text-fg-muted">{format(new Date(r.fromDate), 'dd MMM')}</td>
											<td className="px-6 py-3 text-xs text-fg-muted">{r.isHalfDay ? '—' : format(new Date(r.toDate), 'dd MMM')}</td>
											<td className="px-6 py-3 text-xs font-medium text-fg-2 text-center">{r.days}</td>
											<td className="px-6 py-3">
												<span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${STATUS_COLOR[r.status] ?? 'bg-surface-3 text-fg-muted'}`}>
													{r.status}
												</span>
											</td>
											<td className="px-6 py-3 text-xs text-fg-2">
												{r.reviewerName || '—'}
											</td>
											<td className="px-6 py-3 text-xs text-center">
												{r.isHalfDay ? <span className="text-violet-600 text-[10px] font-medium">{r.session === 'SECOND_HALF' ? '2nd' : '1st'} Half</span> : '—'}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						{!isLoading && rows.length > ITEMS_PER_PAGE && (
							<Pagination page={page} totalPages={totalPages} setPage={setPage} />
						)}
					</div>
				</>
			)}
		</div>
	);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAYROLL REPORT
// ═══════════════════════════════════════════════════════════════════════════════
function PayrollReport({ canExportReports }: { canExportReports?: boolean }) {
	const [year, setYear] = useState(new Date().getFullYear());
	const [viewMonth, setViewMonth] = useState<number | null>(null);
	const [page, setPage] = useState(1);
	const ITEMS_PER_PAGE = 10;

	const { data, isLoading } = useQuery({
		queryKey: ['report-payroll', year],
		queryFn: () => api.get('/reports/payroll/summary', { params: { year } }).then(r => r.data.data || r.data),
	});

	const doExport = () => {
		if (!data) return;
		const rows = viewMonth
			? data.records.filter((r: any) => r.month === viewMonth)
			: data.records;
		exportCsv(`payroll_${viewMonth ? MONTHS[viewMonth - 1] + '_' : ''}${year}.csv`,
			['Employee', 'Code', 'Department', 'Month', 'Gross', 'PF', 'ESI', 'Prof Tax', 'Late Ded', 'MinHrs Ded', 'Total Ded', 'Net Pay', 'Status', 'LOP Days', 'Late Count'],
			rows.map((r: any) => [
				r.employeeName, r.employee?.employeeCode ?? '', r.department,
				MONTHS[r.month - 1], r.grossEarnings, r.pfDeduction, r.esiDeduction,
				r.profTax, r.lateDeduction ?? 0, r.minHoursDeduction ?? 0,
				r.totalDeductions, r.netPay, r.status, r.lopDays, r.lateCount ?? 0,
			])
		);
	};

	const filteredRecords: any[] = (data?.records || []).filter((r: any) => !viewMonth || r.month === viewMonth);
	const totalPages = Math.ceil(filteredRecords.length / ITEMS_PER_PAGE);
	const paginatedRecords = filteredRecords.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

	return (
		<div className="space-y-5">
			<div className="flex items-center gap-2 flex-wrap">
				<div className="w-28">
					<Select
						value={String(year)}
						onChange={val => setYear(+val)}
						options={[2024, 2025, 2026, 2027].map(y => ({ value: String(y), label: String(y) }))}
					/>
				</div>
				<div className="w-36">
					<Select
						value={String(viewMonth ?? '')}
						onChange={val => setViewMonth(val ? +val : null)}
						placeholder="All Months"
						options={[
							...MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))
						]}
					/>
				</div>
				{canExportReports && (
					<button onClick={doExport} className="ml-auto flex items-center gap-1.5 text-xs font-medium text-fg-2 border border-line-strong hover:bg-surface-2 px-2.5 py-1.5 rounded-lg">
						<Download className="w-3.5 h-3.5" /> Export
					</button>
				)}
			</div>

			{data?.ytd && (
				<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
					<StatCard label={`YTD ${year} Gross`} value={COMPACT_INR(data.ytd.gross)} icon={DollarSign} color="bg-brand-500" />
					<StatCard label={`YTD ${year} Net`} value={COMPACT_INR(data.ytd.net)} icon={TrendingUp} color="bg-emerald-500" />
					<StatCard label={`YTD ${year} PF`} value={COMPACT_INR(data.ytd.pf)} icon={AlertCircle} color="bg-violet-500" />
					<StatCard label={`YTD ${year} ESI`} value={COMPACT_INR(data.ytd.esi)} icon={AlertCircle} color="bg-amber-500" />
				</div>
			)}

			{/* Monthly trend chart */}
			{data?.monthlyTrend && (
				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div className="bg-surface rounded-2xl border border-line shadow-xs">
						<p className="text-sm font-semibold text-fg mb-5 border-b border-line p-6">Monthly Net Pay — {year}</p>
						<BarChart data={data.monthlyTrend.map((t: any) => ({ ...t, label: MONTHS[t.month - 1] }))}
							valueKey="net" labelKey="label" color="bg-emerald-400" height={200} fmt={INR} />
					</div>
					<div className="bg-surface rounded-2xl border border-line shadow-xs">
						<p className="text-sm font-semibold text-fg mb-5 border-b border-line p-6">Monthly Deductions — {year}</p>
						<BarChart data={data.monthlyTrend.map((t: any) => ({ ...t, label: MONTHS[t.month - 1] }))}
							valueKey="deductions" labelKey="label" color="bg-red-400" height={200} fmt={INR} />
					</div>
				</div>
			)}

			{/* Late + MinHours deductions trend */}
			{data?.monthlyTrend?.some((t: any) => t.lateDeductions > 0 || t.minHoursDeductions > 0) && (
				<div className="bg-surface rounded-2xl border border-line shadow-xs">
					<p className="text-sm font-semibold text-fg mb-5 border-b border-line p-6">Policy Deductions (Late + Min Hours) — {year}</p>
					<div className="flex px-6 gap-4 text-xs text-fg-muted mb-2">
						<span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-amber-400 rounded-sm inline-block" /> Late Deductions</span>
						<span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-violet-400 rounded-sm inline-block" /> Min Hours Deductions</span>
					</div>
					<div className="flex items-end gap-1" style={{ height: 200 }}>
						{data.monthlyTrend.map((t: any, i: number) => {
							const maxVal = Math.max(...data.monthlyTrend.map((x: any) => (x.lateDeductions || 0) + (x.minHoursDeductions || 0)), 1);
							const adjustedMaxVal = maxVal * 1.15;
							const latePct = ((t.lateDeductions || 0) / adjustedMaxVal) * 100;
							const minPct = ((t.minHoursDeductions || 0) / adjustedMaxVal) * 100;
							const totalPct = latePct + minPct;
							const totalValue = (t.lateDeductions || 0) + (t.minHoursDeductions || 0);

							return (
								<div key={i} className="flex-1 flex flex-col justify-end items-center group relative h-full">
									<div className="w-full flex-1 flex flex-col justify-end items-center">
										<div className="relative w-full max-w-[60px] flex flex-col justify-end items-center" style={{ height: `${Math.max(totalPct, 1)}%` }}>
											<div className="absolute bottom-full mb-5 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
												{MONTHS[t.month - 1]}: {INR(totalValue)}
											</div>
											{totalValue > 0 && (
												<span className="absolute bottom-full mb-0.5 text-[9px] font-semibold text-fg-muted truncate max-w-full">
													{formatCompactNumber(totalValue)}
												</span>
											)}

											{totalPct > 0 ? (
												<div className="w-full h-full flex flex-col justify-end rounded-t-sm overflow-hidden">
													{minPct > 0 && <div className="w-full bg-violet-400 shrink-0" style={{ height: `${(minPct / totalPct) * 100}%` }} />}
													{latePct > 0 && <div className="w-full bg-amber-400 shrink-0" style={{ height: `${(latePct / totalPct) * 100}%` }} />}
												</div>
											) : (
												<div className="w-full h-full bg-surface-3 rounded-t-sm" />
											)}
										</div>
									</div>
									<p className="text-[9px] text-fg-subtle leading-none mt-2 shrink-0">{MONTHS[t.month - 1]}</p>
								</div>
							);
						})}
					</div>
				</div>
			)}

			{/* By department */}
			{data?.byDepartment?.length > 0 && (
				<div className="bg-surface rounded-2xl overflow-hidden p-6 mb-6 shadow-sm border border-line">
					<p className="text-sm font-semibold text-fg mb-5 border-b border-line pb-4">Net Pay by Department — YTD {year}</p>
					<div className="space-y-3">
						{data.byDepartment.map((d: any, index: number, arr: any[]) => {
							const maxNet = Math.max(...arr.map(item => item.net || 0), 1);
							const percentage = Math.round((d.net / maxNet) * 100);
							return (
								<div key={d.dept} className="flex items-center gap-3">
									<span className="text-xs text-fg-2 w-28 truncate">{d.dept}</span>
									<div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
										<div className="h-2 bg-brand-500 rounded-full" style={{ width: `${percentage}%` }} />
									</div>
									<span className="text-xs font-semibold text-fg-2 w-24 text-right">{INR(d.net)}</span>
									<span className="text-[10px] text-fg-subtle w-20 text-right">avg {INR(d.avgNet)}</span>
								</div>
							);
						})}
					</div>
				</div>
			)}

			{/* Records table */}
			<div className="bg-surface rounded-2xl border border-line shadow-xs">
				<div className="flex items-center p-6 border-b border-line ">
					<p className="text-sm font-semibold text-fg flex-1">
						Payroll Records — {viewMonth ? `${MONTHS_F[viewMonth - 1]} ` : ''}{year}
						<span className="text-fg-subtle font-normal ml-1">({filteredRecords.length} records)</span>
					</p>
				</div>
				<div className="overflow-x-auto">
					<table className="w-full text-sm min-w-[900px]">
						<thead>
							<tr className="border-b border-line bg-surface-2/50">
								{[
									{ name: 'Employee', align: 'left' },
									{ name: 'Dept', align: 'left' },
									{ name: 'Month', align: 'left' },
									{ name: 'Gross', align: 'right' },
									{ name: 'PF', align: 'right' },
									{ name: 'ESI', align: 'right' },
									{ name: 'Prof Tax', align: 'right' },
									{ name: 'Late Ded', align: 'right' },
									{ name: 'MinHrs Ded', align: 'right' },
									{ name: 'Net Pay', align: 'right' },
									{ name: 'LOP', align: 'center' },
									{ name: 'Status', align: 'center' }
								].map(h => (
									<th key={h.name} className={`px-6 py-3 text-[11px] font-semibold text-fg-muted uppercase tracking-wider whitespace-nowrap text-${h.align}`}>{h.name}</th>
								))}
							</tr>
						</thead>
						<tbody className="divide-y divide-line">
							{isLoading ? [...Array(6)].map((_, i) => (
								<tr key={i}><td colSpan={12}><div className="h-6 bg-surface-3 rounded m-3 animate-pulse" /></td></tr>
							)) : paginatedRecords.map((r: any) => (
								<tr key={r.id} className="hover:bg-surface-2/80 transition-colors group">
									<td className="px-6 py-3 text-[13px] font-semibold text-fg">{r.employeeName}</td>
									<td className="px-6 py-3 text-xs text-fg-muted">{r.department}</td>
									<td className="px-6 py-3 text-xs text-fg-muted">{MONTHS[r.month - 1]}</td>
									<td className="px-6 py-3 text-[13px] font-semibold text-fg text-right">{INR(r.grossEarnings)}</td>
									<td className="px-6 py-3 text-xs text-fg-muted text-right">{r.pfDeduction > 0 ? INR(r.pfDeduction) : <span className="text-fg-subtle">—</span>}</td>
									<td className="px-6 py-3 text-xs text-fg-muted text-right">{r.esiDeduction > 0 ? INR(r.esiDeduction) : <span className="text-fg-subtle">—</span>}</td>
									<td className="px-6 py-3 text-xs text-fg-muted text-right">{r.profTax > 0 ? INR(r.profTax) : <span className="text-fg-subtle">—</span>}</td>
									<td className="px-6 py-3 text-xs text-right">{(r.lateDeduction ?? 0) > 0 ? <span className="text-amber-600 font-medium">{INR(r.lateDeduction)}</span> : <span className="text-fg-subtle">—</span>}</td>
									<td className="px-6 py-3 text-xs text-right">{(r.minHoursDeduction ?? 0) > 0 ? <span className="text-violet-600 font-medium">{INR(r.minHoursDeduction)}</span> : <span className="text-fg-subtle">—</span>}</td>
									<td className="px-6 py-3 text-[13px] font-semibold text-fg text-right">{INR(r.netPay)}</td>
									<td className="px-6 py-3 text-xs text-center">{r.lopDays > 0 ? <span className="text-red-500 font-semibold">{r.lopDays}</span> : <span className="text-fg-subtle">—</span>}</td>
									<td className="px-6 py-3 text-center">
										<span className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${r.status === 'PAID' ? 'bg-emerald-100 text-emerald-700' :
											r.status === 'PROCESSED' ? 'bg-amber-100 text-amber-700' : 'bg-surface-3 text-fg-muted'
											}`}>{r.status}</span>
									</td>
								</tr>
							))}
							{!isLoading && filteredRecords.length === 0 && (
								<tr><td colSpan={12} className="px-3 py-8 text-center text-sm text-fg-subtle">No payroll records for {viewMonth ? MONTHS_F[viewMonth - 1] + ' ' : ''}{year}</td></tr>
							)}
						</tbody>
					</table>
				</div>
				{!isLoading && filteredRecords.length > ITEMS_PER_PAGE && (
					<Pagination page={page} totalPages={totalPages} setPage={setPage} />
				)}
			</div>
		</div>
	);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════════════════════
export default function ReportsPage() {
	const { isReports, loading, canViewAttendanceReports, canViewLeaveReports, canViewPayrollReports, canExportReports } = useEffectiveRole();
	const [tab, setTab] = useState('employees');
	
	if (!loading && !isReports) return (
		<div><Topbar title="Reports" breadcrumb={['Finance']} /><NoPermission action="view reports" /></div>
	);

	const availableTabs = TABS.filter(t => {
		if (t.id === 'employees') return true;
		if (t.id === 'attendance') return canViewAttendanceReports;
		if (t.id === 'leaves') return canViewLeaveReports;
		if (t.id === 'payroll') return canViewPayrollReports;
		return false;
	});

	// If the current tab is not in availableTabs, switch to the first available one
	if (!loading && availableTabs.length > 0 && !availableTabs.find(t => t.id === tab)) {
		setTab(availableTabs[0].id);
	}

	return (
		<div className="min-h-screen bg-surface-2/30">
			<Topbar title="Reports" breadcrumb={['Finance']} />
			<div className="px-5 py-6 space-y-6 bg-gradient-to-b from-surface-2/50 to-surface min-h-[calc(100vh-64px)]">
				{/* Tabs */}
				<div className="flex border-b border-line mb-6 overflow-x-auto hide-scrollbar">
					{availableTabs.map(t => (
						<button
							key={t.id}
							onClick={() => setTab(t.id)}
							className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 transition-colors whitespace-nowrap ${tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-fg-muted hover:text-fg-2 hover:border-line-strong'}`}
						>
							<t.icon className="w-4 h-4 shrink-0" />
							{t.label}
						</button>
					))}
				</div>

				{tab === 'employees' && <EmployeeReport canExportReports={canExportReports} />}
				{tab === 'attendance' && canViewAttendanceReports && <AttendanceReport canExportReports={canExportReports} />}
				{tab === 'leaves' && canViewLeaveReports && <LeaveReport canExportReports={canExportReports} />}
				{tab === 'payroll' && canViewPayrollReports && <PayrollReport canExportReports={canExportReports} />}
			</div>
		</div>
	);
}
