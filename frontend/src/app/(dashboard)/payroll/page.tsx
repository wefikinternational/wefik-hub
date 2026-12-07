'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SuperAdminOrgNotice } from '@/components/common/SuperAdminOrgNotice';
import NoPermission from '@/components/ui/NoPermission';
import api from '@/lib/api';

import {
	DollarSign, Play, CheckCircle, Users, TrendingUp, AlertCircle, FileText, Settings,
	Square, CheckSquare, MinusSquare, X, Search, RefreshCw, Pencil
} from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Select from '@/components/ui/Select';
import { PayslipDetailModal } from '@/components/payroll/PayslipDetailModal';
import { RegeneratePayslipModal } from '@/components/payroll/RegeneratePayslipModal';
import Input from '@/components/ui/Input';

const STATUS: Record<string, { label: string; color: string }> = {
	DRAFT: { label: 'Draft', color: 'bg-surface-3 text-fg-2' },
	CALCULATED: { label: 'Calculated', color: 'bg-blue-100 text-blue-700' },
	APPROVED: { label: 'Approved', color: 'bg-indigo-100 text-indigo-700' },
	PROCESSED: { label: 'Processed', color: 'bg-amber-100 text-amber-700' },
	PAID: { label: 'Paid', color: 'bg-emerald-100 text-emerald-700' },
	ON_HOLD: { label: 'On Hold', color: 'bg-red-100 text-red-700' },
};

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];


// ── Main Page ─────────────────────────────────────────────────────────────────
export default function PayrollPage() {
	const { user, loading } = useAuth();
	const qc = useQueryClient();
	const router = useRouter();
	const {
		isPayroll: isHR,
		loading: rolesLoading,
		canRunPayroll,
		canMarkPaid,
		canManagePayrollSettings,
		canEditPayslip
	} = useEffectiveRole();

	const now = new Date();
	const [month, setMonth] = useState(now.getMonth() + 1);
	const [year, setYear] = useState(now.getFullYear());
	const [payslipRecord, setPayslipRecord] = useState<any>(null);
	const [regenerateRecord, setRegenerateRecord] = useState<any>(null);
	const [selected, setSelected] = useState<Set<string>>(new Set());

	// Confirmation dialog state
	const [confirm, setConfirm] = useState<{
		action: 'paid' | 'unpaid'; ids?: string[];
	} | null>(null);



	const { data: recordsData, isLoading: loadingRecords } = useQuery({
		queryKey: ['payroll-records', month, year],
		queryFn: () => api.get('/payroll/records', { params: { month, year } }).then(r => {
			// Interceptor puts records array at r.data.data, summary at r.data.summary
			const records = Array.isArray(r.data.data) ? r.data.data : (r.data.data?.data || r.data.data || []);
			const summary = r.data.summary || r.data.data?.summary || {};
			const meta = r.data.meta || r.data.data?.meta || {};
			return { data: records, summary, meta };
		}),
		enabled: isHR,
	});

	const { data: stats } = useQuery({
		queryKey: ['payroll-stats', month, year],
		queryFn: () => api.get('/payroll/stats', { params: { month, year } }).then(r => r.data.data || r.data),
		enabled: isHR,
	});

	const markPaidMutation = useMutation({
		mutationFn: (ids?: string[]) => api.patch('/payroll/records/mark-paid', { month, year, ...(ids?.length ? { employeeIds: ids } : {}) }),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['payroll-records'] }); qc.invalidateQueries({ queryKey: ['payroll-stats'] }); qc.invalidateQueries({ queryKey: ['payslip-full'] }); setSelected(new Set()); setConfirm(null); },
	});

	const markUnpaidMutation = useMutation({
		mutationFn: (ids?: string[]) => api.patch('/payroll/records/mark-unpaid', { month, year, ...(ids?.length ? { employeeIds: ids } : {}) }),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['payroll-records'] }); qc.invalidateQueries({ queryKey: ['payroll-stats'] }); qc.invalidateQueries({ queryKey: ['payslip-full'] }); setSelected(new Set()); setConfirm(null); },
	});

	const regenerateMutation = useMutation({
		mutationFn: (employeeId: string) => api.post('/salary/v2/run', { month, year, employeeIds: [employeeId] }),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['payroll-records'] }); qc.invalidateQueries({ queryKey: ['payroll-runs'] }); qc.invalidateQueries({ queryKey: ['payroll-stats'] }); qc.invalidateQueries({ queryKey: ['payslip-full'] }); },
	});

	const handleConfirm = () => {
		const ids = confirm?.ids;
		if (confirm?.action === 'paid') markPaidMutation.mutate(ids);
		else markUnpaidMutation.mutate(ids);
	};

	const records: any[] = Array.isArray(recordsData) ? recordsData : (recordsData?.data || []);
	const summary = recordsData?.summary || {};
	const meta = recordsData?.meta || {};

	if (!loading && !rolesLoading && user?.role === 'SUPER_ADMIN') {
		return <div><Topbar title="Payroll" /><SuperAdminOrgNotice page="Payroll" /></div>;
	}

	if (!loading && !rolesLoading && !isHR) {
		if (user?.employeeId) {
			router.replace('/payroll/my');
			return null;
		}
		return <div><Topbar title="Payroll" /><NoPermission action="manage payroll" /></div>;
	}

	// Wait for roles to load before showing the UI
	if (loading || rolesLoading) {
		return <div className="p-6">Loading...</div>;
	}

	const processedRecords = records.filter(r => r.status === 'CALCULATED' || r.status === 'APPROVED' || r.status === 'PROCESSED');
	const paidRecords = records.filter(r => r.status === 'PAID');
	const selectedIds = Array.from(selected);
	const selectedRecords = records.filter(r => selected.has(r.employeeId));
	const selectedProcessed = selectedRecords.filter(r => r.status === 'CALCULATED' || r.status === 'APPROVED' || r.status === 'PROCESSED');
	const selectedPaid = selectedRecords.filter(r => r.status === 'PAID');

	const selectableRecords = records.filter(r => r.status === 'CALCULATED' || r.status === 'APPROVED' || r.status === 'PROCESSED' || r.status === 'PAID');
	const allSelectableSelected = selectableRecords.length > 0 && selectableRecords.every(r => selected.has(r.employeeId));
	const someSelected = selected.size > 0;

	const toggleRow = (empId: string, status: string) => {
		if (!['CALCULATED', 'APPROVED', 'PROCESSED', 'PAID'].includes(status)) return;
		setSelected(prev => { const n = new Set(prev); n.has(empId) ? n.delete(empId) : n.add(empId); return n; });
	};

	const toggleAll = () => {
		if (allSelectableSelected) setSelected(new Set());
		else setSelected(new Set(selectableRecords.map(r => r.employeeId)));
	};

	const CheckboxIcon = allSelectableSelected ? CheckSquare : someSelected ? MinusSquare : Square;

	return (
		<div className="bg-gradient-to-b from-surface-2/50 to-surface min-h-screen">
			<Topbar title="Payroll" breadcrumb={['Finance']} />
			<div className="px-5 py-6 space-y-6">

				{isHR && (
					<>
						{/* Stats */}
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
							<div className=" rounded-md bg-surface px-5 py-4 flex items-center gap-4 hover:shadow-md hover:border-line-strong hover:border-line-strong transition-all duration-300 group border border-line shadow-xs">
								<div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-brand-500 group-hover:scale-110 transition-transform">
									<DollarSign className="w-5 h-5 text-white" />
								</div>
								<div className="min-w-0">
									<p className="text-xs text-fg-muted leading-none">Gross → Net — {MONTHS[month - 1]}</p>
									<p className="text-lg font-semibold text-fg mt-0.5 leading-none">{INR(stats?.totalNet)}</p>
									{stats?.totalGross > 0
										? <p className="text-[10px] text-fg-subtle mt-0.5">Gross {INR(stats?.totalGross)} · Ded {INR(stats?.totalDeductions)}</p>
										: <p className="text-[10px] text-amber-500 mt-0.5">No payroll run yet</p>}
								</div>
							</div>
							<div className="bg-surface rounded-md px-5 py-4 flex items-center gap-4 hover:shadow-md hover:border-line-strong hover:border-line-strong transition-all duration-300 group border border-line shadow-xs">
								<div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-emerald-500 shadow-sm group-hover:scale-110 transition-transform">
									<Users className="w-5 h-5 text-white" />
								</div>
								<div>
									<p className="text-xs text-fg-muted leading-none">Employees Processed</p>
									<p className="text-lg font-semibold text-fg mt-0.5 leading-none">
										{stats?.employeesOnPayroll ?? 0}
										<span className="text-xs text-fg-subtle font-normal"> / {stats?.activeEmployees ?? 0}</span>
									</p>
									{stats?.coveragePct > 0 && <p className="text-[10px] text-fg-subtle mt-0.5">{stats.coveragePct}% coverage</p>}
									{stats?.employeesOnPayroll === 0 && <p className="text-[10px] text-amber-500 mt-0.5">Run payroll to process</p>}
								</div>
							</div>
							<div className="bg-surface rounded-md px-5 py-4 flex items-center gap-4 hover:shadow-md hover:border-line-strong hover:border-line-strong transition-all duration-300 group border border-line shadow-xs">
								<div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-violet-500 shadow-sm group-hover:scale-110 transition-transform">
									<Settings className="w-5 h-5 text-white" />
								</div>
								<div>
									<p className="text-xs text-fg-muted leading-none">Salary Structures</p>
									<p className="text-lg font-semibold text-fg mt-0.5 leading-none">{stats?.structuresConfigured ?? 0}</p>
									{stats?.activeEmployees > 0 && stats?.structuresConfigured < stats?.activeEmployees && (
										<p className="text-[10px] text-amber-500 mt-0.5">{stats.activeEmployees - stats.structuresConfigured} missing</p>
									)}
								</div>
							</div>
							<div className="bg-surface rounded-md px-5 py-4 flex items-center gap-4 hover:shadow-md hover:border-line-strong hover:border-line-strong transition-all duration-300 group border border-line shadow-xs">
								<div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-amber-500 shadow-sm group-hover:scale-110 transition-transform">
									<TrendingUp className="w-5 h-5 text-white" />
								</div>
								<div>
									<p className="text-xs text-fg-muted leading-none">YTD {year} Total</p>
									<p className="text-lg font-semibold text-fg mt-0.5 leading-none">{INR(stats?.ytdTotal)}</p>

								</div>
							</div>
						</div>

						{/* Toolbar */}
						<div className="flex flex-col md:flex-row md:items-center justify-between gap-3 flex-wrap">
							<div className="flex flex-wrap gap-2 w-full md:w-auto">
								<div className="w-[48%] sm:w-[110px]">
									<Select
										value={String(month)}
										onChange={val => { setMonth(+val); setSelected(new Set()); }}
										options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
									/>
								</div>
								<div className="w-[48%] sm:w-[90px]">
									<Select
										value={String(year)}
										onChange={val => { setYear(+val); setSelected(new Set()); }}
										options={[2024, 2025, 2026, 2027].map(y => ({ value: String(y), label: String(y) }))}
									/>
								</div>

								{canManagePayrollSettings && (
									<>
										<Link href="/payroll/settings"
											className="flex items-center justify-center gap-1.5 text-sm font-medium text-fg-2 bg-surface border border-line hover:border-line-strong px-3.5 py-2.5 rounded-md transition-colors leading-none shrink-0 flex-1 sm:flex-none">
											<Settings className="w-4 h-4" /> Settings
										</Link>
										<Link href="/payroll/salaries"
											className="flex items-center justify-center gap-1.5 text-sm font-medium text-fg-2 bg-surface border border-line hover:border-line-strong px-3.5 py-2.5 rounded-md transition-colors leading-none shrink-0 flex-1 sm:flex-none">
											Salary Structures
										</Link>
									</>
								)}

							</div>

							<div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
								{/* Mark Unpaid (selected paid rows) */}
								{canMarkPaid && someSelected && selectedPaid.length > 0 && (
									<button
										onClick={() => setConfirm({ action: 'unpaid', ids: selectedIds })}
										className="flex items-center justify-center gap-1.5 text-sm font-medium text-red-600 border border-red-300 hover:bg-red-50 px-3.5 py-2.5 rounded-md transition-colors leading-none w-full sm:w-auto">
										<X className="w-4 h-4" />
										Revert {selectedPaid.length} to Unpaid
									</button>
								)}
								{/* Mark Paid (selected processed rows) */}
								{canMarkPaid && someSelected && selectedProcessed.length > 0 && (
									<button
										onClick={() => setConfirm({ action: 'paid', ids: selectedIds })}
										className="flex items-center justify-center gap-1.5 text-sm font-medium text-emerald-700 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2.5 rounded-md transition-colors leading-none w-full sm:w-auto">
										<CheckCircle className="w-4 h-4" />
										Mark {selectedProcessed.length > 1 ? `${selectedProcessed.length} ` : ''}as Paid
									</button>
								)}
								{canRunPayroll && (
									<Link href="/payroll/run">
										<button className="flex items-center justify-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 h-10 rounded-md transition-colors leading-none shadow-sm w-full sm:w-auto">
											<Play className="w-4 h-4" /> Run Payroll
										</button>
									</Link>
								)}
							</div>
						</div>

						{/* Table */}
						<div className="bg-surface rounded-md border border-line overflow-hidden">
							<div className="overflow-x-auto">
								<table className="w-full text-sm">
									<thead>
										<tr className="px-6 py-4 border-b border-line bg-gradient-to-r from-surface-2 to-surface">
											<th className="px-6 py-3 w-10">
												{selectableRecords.length > 0 && (
													<button onClick={toggleAll} className="text-fg-subtle hover:text-brand-600 transition-colors">
														<CheckboxIcon className="w-4 h-4" />
													</button>
												)}
											</th>
											{['Employee', 'Working Days', 'Present', 'LOP', 'Gross', 'Deductions', 'Net Pay', 'Status', 'Action'].map(h => (
												<th key={h} className="text-left px-6 py-3 text-[11px] font-semibold text-fg-muted uppercase tracking-wider whitespace-nowrap">{h}</th>
											))}
										</tr>
									</thead>
									<tbody className="divide-y divide-line">
										{loadingRecords ? [...Array(5)].map((_, i) => (
											<tr key={i}><td colSpan={9} className="px-6 py-3"><div className="h-7 bg-surface-3 rounded animate-pulse" /></td></tr>
										)) : records.map((r: any) => {
											const isSelected = selected.has(r.employeeId);
											const canSelect = ['CALCULATED', 'APPROVED', 'PROCESSED', 'PAID'].includes(r.status);
											return (
												<tr key={r.id} className={`transition-colors ${isSelected ? 'bg-brand-50' : 'hover:bg-surface-2'}`}>
													<td className="px-6 py-3">
														<button onClick={() => toggleRow(r.employeeId, r.status)}
															className={`transition-colors ${canSelect ? 'text-fg-subtle hover:text-brand-600 cursor-pointer' : 'text-gray-200 cursor-default'}`}>
															{isSelected ? <CheckSquare className="w-4 h-4 text-brand-600" /> : <Square className="w-4 h-4" />}
														</button>
													</td>
													<td className="px-6 py-3">
														<div className="flex items-center gap-2">
															<img src={r.employee?.profilePhoto || getAvatarUrl(`${r.employee?.firstName} ${r.employee?.lastName}`)} alt=""
																className="w-6 h-6 rounded-full object-cover shrink-0" />
															<div>
																<p className="text-[13px] font-semibold text-fg leading-tight">{r.employee?.firstName} {r.employee?.lastName}</p>
																<p className="text-[10px] text-fg-subtle">{r.employee?.department?.name}</p>
															</div>
														</div>
													</td>
													<td className="px-6 py-3 text-sm text-fg-2 text-left">{r.workingDays}</td>
													<td className="px-6 py-3 text-sm text-left">
														<span className={r.presentDays > 0 ? 'text-emerald-700 font-semibold' : 'text-fg-subtle'}>{r.presentDays}</span>
													</td>
													<td className="px-6 py-3 text-sm text-left">
														<span className={r.lopDays > 0 ? 'text-red-600 font-semibold' : 'text-fg-subtle'}>{r.lopDays || '—'}</span>
													</td>
													<td className="px-6 py-3 text-sm text-fg font-semibold">{INR(r.grossEarnings)}</td>
													<td className="px-6 py-3 text-sm text-red-500 font-medium">{INR(r.totalDeductions)}</td>
													<td className="px-6 py-3 text-[15px] text-fg font-semibold">{INR(r.netPay)}</td>
													<td className="px-6 py-3">
														<span className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full ${STATUS[r.status]?.color}`}>
															{STATUS[r.status]?.label}
														</span>
													</td>
													<td className="px-6 py-3">
														<div className="flex items-center gap-1">
															<button onClick={() => setPayslipRecord(r)}
																title="View Payslip"
																className="p-1 hover:bg-brand-50 rounded text-fg-subtle hover:text-brand-600 transition-colors">
																<FileText className="w-3.5 h-3.5" />
															</button>
															{(r.status === 'CALCULATED' || r.status === 'APPROVED' || r.status === 'PROCESSED') && canEditPayslip && (
																<button
																	onClick={() => setRegenerateRecord(r)}
																	title="Edit Payslip"
																	className="p-1 hover:bg-brand-50 rounded text-fg-subtle hover:text-brand-600 transition-colors">
																<Pencil className="w-3.5 h-3.5" />
																</button>
															)}
														</div>
													</td>
												</tr>
											);
										})}
										{!loadingRecords && records.length === 0 && (
											<tr><td colSpan={9} className="px-3 py-10 text-center text-sm text-fg-subtle">
												No payroll records for {MONTHS[month - 1]} {year}. Run payroll to generate.
											</td></tr>
										)}
									</tbody>
								</table>
							</div>
						</div>
					</>
				)}
			</div>

			{payslipRecord && <PayslipDetailModal record={payslipRecord} onClose={() => setPayslipRecord(null)} />}
			{regenerateRecord && (
				<RegeneratePayslipModal
					record={regenerateRecord}
					onClose={() => setRegenerateRecord(null)}
					month={month}
					year={year}
				/>
			)}

			{/* Confirmation dialog */}
			{confirm && (
				<ConfirmDialog
					title={confirm.action === 'paid'
						? `Mark ${confirm.ids ? confirm.ids.length : processedRecords.length} Payroll${(confirm.ids?.length ?? processedRecords.length) > 1 ? 's' : ''} as Paid`
						: `Revert ${confirm.ids ? confirm.ids.length : paidRecords.length} Payroll${(confirm.ids?.length ?? paidRecords.length) > 1 ? 's' : ''} to Unpaid`}
					message={confirm.action === 'paid'
						? `You are about to mark payroll for ${MONTHS_FULL[month - 1]} ${year} as paid. This will change the status from "Processed" to "Paid".`
						: `You are about to revert payroll back to "Processed" status. This is typically done to correct a mistake.`}
					warning={confirm.action === 'paid'
						? 'Once marked paid, employees will see their payslip as Paid. You can still revert this if needed.'
						: 'Reverting to Processed means the salary has not actually been disbursed. Employees will see "Processed" status on their payslip.'}
					confirmLabel={confirm.action === 'paid' ? 'Yes, Mark as Paid' : 'Yes, Revert to Unpaid'}
					confirmColor={confirm.action === 'paid' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}
					onConfirm={handleConfirm}
					onCancel={() => setConfirm(null)}
					loading={markPaidMutation.isPending || markUnpaidMutation.isPending}
				/>
			)}
		</div>
	);
}
