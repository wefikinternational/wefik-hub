'use client';
import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import { Clock, Check, X as XIcon, Calendar as CalendarIcon, Search, Eye, Undo2, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Button } from '@/components/common/Button';
import Select from '@/components/ui/Select';

export default function OvertimeApprovalsPage() {
	const { isHR, systemRole, loading } = useEffectiveRole();
	const isManager = systemRole === 'REPORTING_MANAGER' || systemRole === 'HR_MANAGER' || systemRole === 'ORG_ADMIN';
	const qc = useQueryClient();
	const [isMounted, setIsMounted] = useState(false);

	const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED'>('ALL');
	const [search, setSearch] = useState('');
	const [month, setMonth] = useState(new Date().getMonth() + 1);
	const [year, setYear] = useState(new Date().getFullYear());
	const [editedHours, setEditedHours] = useState<Record<string, number>>({});
	const [actionModal, setActionModal] = useState<{ isOpen: boolean, reqId: string | null, status: 'APPROVED' | 'REJECTED' | 'EXPIRED' | null, notes: string }>({ isOpen: false, reqId: null, status: null, notes: '' });

	useEffect(() => {
		// Delay enabling animation to bypass React Strict Mode double-mount glitch
		const timer = setTimeout(() => setIsMounted(true), 100);
		return () => clearTimeout(timer);
	}, []);

	const { data: apiRequests = [], isLoading } = useQuery({
		queryKey: ['overtime-requests', month, year],
		queryFn: () => api.get('/overtime/requests', { params: { month, year } }).then(r => r.data),
		enabled: !loading && (isHR || isManager),
	});

	const baseRequests = Array.isArray(apiRequests) ? apiRequests : (apiRequests?.data || []);

	const mutation = useMutation({
		mutationFn: ({ id, status, overtimeHours, reason }: { id: string, status: string, overtimeHours?: number, reason?: string }) => api.patch(`/overtime/requests/${id}`, { status, overtimeHours, reason }),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ['overtime-requests'] });
			toast.success('Overtime request processed');
			setActionModal({ isOpen: false, reqId: null, status: null, notes: '' });
		},
		onError: (e: any) => {
			toast.error(e.response?.data?.message || 'Failed to process request');
		}
	});

	const filteredRequests = useMemo(() => {
		return baseRequests?.filter((req: any) => {
			if (filter !== 'ALL' && req.status !== filter) return false;
			if (search) {
				const q = search.toLowerCase();
				const name = `${req.employee.firstName} ${req.employee.lastName}`.toLowerCase();
				if (!name.includes(q) && !req.employee.employeeCode.toLowerCase().includes(q)) return false;
			}
			return true;
		});
	}, [baseRequests, filter, search]);

	const pendingCount = baseRequests.filter((r: any) => r.status === 'PENDING').length;
	const approvedCount = baseRequests.filter((r: any) => r.status === 'APPROVED').length;
	const rejectedCount = baseRequests.filter((r: any) => r.status === 'REJECTED').length;
	const expiredCount = baseRequests.filter((r: any) => r.status === 'EXPIRED').length;
	const totalHours = baseRequests.reduce((sum: number, r: any) => sum + (r.hours || r.overtimeHours || 0), 0);
	const totalCount = baseRequests.length;


	const getAvatarColor = (name: string) => {
		const colors = ['bg-brand-500', 'bg-blue-500', 'bg-amber-500', 'bg-emerald-500', 'bg-rose-500', 'bg-cyan-500'];
		const index = name.charCodeAt(0) % colors.length;
		return colors[index];
	};

	const approvalData = [
		{ name: 'Approved', value: approvedCount, color: '#10b981' },
		{ name: 'Pending', value: pendingCount, color: '#f59e0b' },
		{ name: 'Rejected', value: rejectedCount, color: '#ef4444' },
		{ name: 'Expired', value: expiredCount, color: 'var(--fg-subtle)' },
	].filter(d => d.value > 0);

	const approvedHours = baseRequests.filter((r: any) => r.status === 'APPROVED').reduce((sum: number, r: any) => sum + (r.hours || r.overtimeHours || 0), 0);
	const pendingHours = baseRequests.filter((r: any) => r.status === 'PENDING').reduce((sum: number, r: any) => sum + (r.hours || r.overtimeHours || 0), 0);
	const rejectedHours = baseRequests.filter((r: any) => r.status === 'REJECTED').reduce((sum: number, r: any) => sum + (r.hours || r.overtimeHours || 0), 0);
	const expiredHours = baseRequests.filter((r: any) => r.status === 'EXPIRED').reduce((sum: number, r: any) => sum + (r.hours || r.overtimeHours || 0), 0);

	const hoursData = [
		{ name: 'Approved', value: approvedHours, color: '#10b981' },
		{ name: 'Pending', value: pendingHours, color: '#f59e0b' },
		{ name: 'Rejected', value: rejectedHours, color: '#ef4444' },
		{ name: 'Expired', value: expiredHours, color: 'var(--fg-subtle)' },
	].filter(d => d.value > 0);

	const topEmployees = useMemo(() => {
		const employeeMap = new Map<string, any>();
		baseRequests.forEach((req: any) => {
			const empCode = req.employee.employeeCode;
			if (!employeeMap.has(empCode)) {
				employeeMap.set(empCode, {
					...req.employee,
					totalHours: 0
				});
			}
			employeeMap.get(empCode).totalHours += (req.hours || req.overtimeHours || 0);
		});
		return Array.from(employeeMap.values())
			.sort((a, b) => b.totalHours - a.totalHours)
			.slice(0, 3);
	}, [baseRequests]);

	if (!loading && !isHR && !isManager) return (
		<div><Topbar title="Overtime Approvals" /><NoPermission action="manage overtime" /></div>
	);

	return (
		<div>
			<Topbar title="Overtime Approvals" breadcrumb={['Attendance', 'Overtime']} />
			<div className="p-4 sm:p-6 space-y-6 sm:space-y-8 bg-surface-2/30 min-h-screen">

				<div>
					<h1 className="text-xl font-semibold text-fg tracking-tight">Overtime Requests</h1>
					<p className="text-sm text-fg-muted mt-1">Review and approve overtime submitted by your team.</p>
				</div>

				<div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
					<div className="bg-surface rounded-md p-6 border border-line shadow-xs">
						<div className="flex items-center gap-2 mb-6">
							<div className="w-1 h-4 bg-brand-600 rounded-full"></div>
							<h3 className="font-semibold text-fg text-sm">Approval Status</h3>
						</div>
						<div className="flex flex-col lg:flex-row items-center">
							<div className="w-32 h-32 relative shrink-0">
								<div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
									<span className="text-xl font-semibold text-fg leading-none">{totalCount}</span>
								</div>
								{isMounted && (
									<ResponsiveContainer width="100%" height="100%" className="relative z-10">
										<PieChart>
											<Pie
												data={approvalData.length > 0 ? approvalData : [{ name: 'No Requests', value: 1, fill: 'var(--surface-3)', color: 'var(--fg-subtle)' }]}
												cx="50%"
												cy="50%"
												innerRadius={40}
												outerRadius={55}
												dataKey="value"
												stroke="none"
												animationDuration={1000}
											>
												{(approvalData.length > 0 ? approvalData : [{ fill: 'var(--surface-3)', color: 'var(--fg-subtle)' }]).map((entry: any, index) => (
													<Cell key={`cell-${index}`} fill={entry.fill || entry.color} />
												))}
											</Pie>
											<Tooltip contentStyle={{ background: 'var(--surface)', color: 'var(--fg)', fontSize: '12px', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} itemStyle={{ color: 'var(--fg)', fontWeight: 500 }} formatter={(value, name) => [name === 'No Requests' ? 0 : value, name]} />
										</PieChart>
									</ResponsiveContainer>
								)}
							</div>
							<div className="flex-1 ml-0 lg:ml-4 mt-4 lg:mt-0 w-full space-y-2">
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-surface-4"></span>
										<span className="text-fg-2">Total</span>
									</div>
									<span className="font-semibold">{totalCount}</span>
								</div>
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
										<span className="text-fg-2">Approved</span>
									</div>
									<span className="font-semibold">{approvedCount}</span>
								</div>
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
										<span className="text-fg-2">Pending</span>
									</div>
									<span className="font-semibold">{pendingCount}</span>
								</div>
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
										<span className="text-fg-2">Rejected</span>
									</div>
									<span className="font-semibold">{rejectedCount}</span>
								</div>
							</div>
						</div>
					</div>

					<div className="bg-surface rounded-md p-6 border border-line shadow-xs">
						<div className="flex items-center gap-2 mb-6">
							<div className="w-1 h-4 bg-brand-600 rounded-full"></div>
							<h3 className="font-semibold text-fg text-sm">Overtime Hours</h3>
						</div>
						<div className="flex flex-col lg:flex-row items-center">
							<div className="w-32 h-32 relative shrink-0">
								<div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
									<span className="text-xl font-semibold text-fg leading-none">{totalHours.toFixed(1)}</span>
								</div>
								{isMounted && (
									<ResponsiveContainer width="100%" height="100%" className="relative z-10">
										<PieChart>
											<Pie
												data={hoursData.length > 0 ? hoursData : [{ name: 'No Hours', value: 1, fill: 'var(--surface-3)', color: 'var(--fg-subtle)' }]}
												cx="50%"
												cy="50%"
												innerRadius={40}
												outerRadius={55}
												dataKey="value"
												stroke="none"
												animationDuration={1000}
											>
												{(hoursData.length > 0 ? hoursData : [{ fill: 'var(--surface-3)', color: 'var(--fg-subtle)' }]).map((entry: any, index) => (
													<Cell key={`cell-${index}`} fill={entry.fill || entry.color} />
												))}
											</Pie>
											<Tooltip contentStyle={{ background: 'var(--surface)', color: 'var(--fg)', fontSize: '12px', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} itemStyle={{ color: 'var(--fg)', fontWeight: 500 }} formatter={(value: any, name) => [name === 'No Hours' ? 0 : Number(value).toFixed(1), name]} />
										</PieChart>
									</ResponsiveContainer>
								)}
							</div>
							<div className="flex-1 ml-0 lg:ml-4 mt-4 lg:mt-0 w-full space-y-2">
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-brand-500"></span>
										<span className="text-fg-2">Total Hours</span>
									</div>
									<span className="font-semibold">{totalHours.toFixed(1)}</span>
								</div>
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
										<span className="text-fg-2">Approved</span>
									</div>
									<span className="font-semibold">{approvedHours.toFixed(1)}</span>
								</div>
								<div className="flex justify-between items-center text-sm">
									<div className="flex items-center gap-1.5">
										<span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
										<span className="text-fg-2">Pending</span>
									</div>
									<span className="font-semibold">{pendingHours.toFixed(1)}</span>
								</div>
							</div>
						</div>
					</div>

					<div className="bg-surface rounded-md p-6 border border-line shadow-xs">
						<div className="flex items-center gap-2 mb-6">
							<div className="w-1 h-4 bg-brand-600 rounded-full"></div>
							<h3 className="font-semibold text-fg text-sm">Top Overtime</h3>
						</div>
						{topEmployees.length > 0 ? (
							<div className="space-y-4">
								{topEmployees.map((emp, index) => (
									<div key={emp.employeeCode} className="flex items-center justify-between">
										<div className="flex items-center gap-3 overflow-hidden">
											<div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium text-white shrink-0 ${getAvatarColor(emp.firstName)}`}>
												{emp.firstName.charAt(0)}{emp.lastName.charAt(0)}
											</div>
											<div className="truncate">
												<p className="text-sm font-semibold text-fg truncate">{emp.firstName} {emp.lastName}</p>
												<p className="text-xs text-fg-muted truncate">{emp.employeeCode}</p>
											</div>
										</div>
										<div className="text-sm font-semibold text-fg bg-surface-2 px-2.5 py-1 rounded-lg">
											{emp.totalHours.toFixed(1)}<span className="text-xs font-medium text-fg-muted ml-1">hrs</span>
										</div>
									</div>
								))}
							</div>
						) : (
							<div className="flex items-center justify-center h-32 text-sm text-fg-subtle">
								No overtime recorded
							</div>
						)}
					</div>
				</div>
				<div className="flex flex-col md:flex-row items-center justify-between gap-4 mt-8">
					<div className="flex gap-2 overflow-x-auto w-full md:w-auto scrollbar-thin">
						<FilterTab label="All" count={totalCount} active={filter === 'ALL'} onClick={() => setFilter('ALL')} />
						<FilterTab label="Pending" count={pendingCount} active={filter === 'PENDING'} onClick={() => setFilter('PENDING')} />
						<FilterTab label="Approved" count={approvedCount} active={filter === 'APPROVED'} onClick={() => setFilter('APPROVED')} />
						<FilterTab label="Rejected" count={rejectedCount} active={filter === 'REJECTED'} onClick={() => setFilter('REJECTED')} />
						<FilterTab label="Expired" count={expiredCount} active={filter === 'EXPIRED'} onClick={() => setFilter('EXPIRED')} />
					</div>

					<div className="flex items-center gap-3 w-full sm:w-auto">
						<div className="flex items-center gap-2">
							<Select
								value={String(month)}
								onChange={(val) => setMonth(Number(val))}
								options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: new Date(0, i).toLocaleString('en', { month: 'short' }) }))}
								className="w-28"
							/>
							<Select
								value={String(year)}
								onChange={(val) => setYear(Number(val))}
								options={[2024, 2025, 2026, 2027, 2028].map(y => ({ value: String(y), label: String(y) }))}
								className="w-24"
							/>
						</div>
						<div className="relative w-full sm:w-64">
							<Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" />
							<input
								type="text"
								placeholder="Search employee or ID..."
								value={search}
								onChange={e => setSearch(e.target.value)}
								className="w-full pl-10 pr-4 py-2.5 text-sm text-fg-2 bg-surface border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
							/>
						</div>
					</div>
				</div>

				<div className="bg-surface rounded-md border border-line overflow-x-auto scrollbar-thin">
					<table className="w-full text-left border-collapse min-w-[800px]">
						<thead>
							<tr className="border-b border-line text-[11px] font-semibold text-fg-muted uppercase tracking-wider whitespace-nowrap">
								<th className="px-6 py-4">Employee</th>
								<th className="px-6 py-4">Date</th>
								<th className="px-6 py-4">Notes</th>
								<th className="px-6 py-4">Overtime Hours</th>
								<th className="px-6 py-4">Status</th>
								<th className="px-6 py-4">Action By</th>
								<th className="px-6 py-4 text-right">Actions</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-line">
							{isLoading ? (
								[...Array(3)].map((_, i) => (
									<tr key={i} className="animate-pulse">
										<td className="px-6 py-4"><div className="h-10 bg-surface-3 rounded-lg w-48"></div></td>
										<td className="px-6 py-4"><div className="h-6 bg-surface-3 rounded w-32"></div></td>
										<td className="px-6 py-4"><div className="h-10 bg-surface-3 rounded-lg w-48"></div></td>
										<td className="px-6 py-4"><div className="h-6 bg-surface-3 rounded-full w-24"></div></td>
										<td className="px-6 py-4"><div className="h-6 bg-surface-3 rounded-full w-24"></div></td>
										<td className="px-6 py-4"><div className="h-6 bg-surface-3 rounded-full w-24"></div></td>
										<td className="px-6 py-4"><div className="h-8 bg-surface-3 rounded-lg w-16 float-right"></div></td>
									</tr>
								))
							) : filteredRequests.length === 0 ? (
								<tr>
									<td colSpan={7} className="px-6 py-16 text-center text-fg-muted">
										<Clock className="w-12 h-12 mx-auto text-fg-subtle mb-4" />
										<p className="text-lg font-semibold text-fg">No requests found</p>
										<div className="max-w-xs mx-auto">
											<p className="text-sm mt-1 whitespace-normal">There are no overtime requests matching your criteria.</p>
										</div>
									</td>
								</tr>
							) : (
								filteredRequests.map((req: any) => (
									<tr key={req.id} className="hover:bg-surface-2/50 transition-colors">
										<td className="px-6 py-4">
											<div className="flex items-center gap-3">
												{req.employee.profilePhoto ? (
													<img src={req.employee.profilePhoto} alt="" className="w-10 h-10 rounded-full object-cover" />
												) : (
													<div className={`w-10 h-10 rounded-full ${getAvatarColor(req.employee.firstName)} text-white flex items-center justify-center font-semibold text-sm`}>
														{req.employee.firstName[0]}{req.employee.lastName[0]}
													</div>
												)}
												<div>
													<p className="text-sm font-semibold text-fg">{req.employee.firstName} {req.employee.lastName}</p>
													<p className="text-xs text-fg-muted font-medium">{req.employee.employeeCode}</p>
												</div>
											</div>
										</td>
										<td className="px-6 py-4">
											<div className="flex items-center gap-1.5 text-sm font-medium text-fg-2 whitespace-nowrap">
												<CalendarIcon className="w-4 h-4 text-fg-subtle" />
												{new Date(req.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
											</div>
										</td>
										<td className="px-6 py-4 max-w-[240px]">
											{!req.note && !req.managerNotes && (
												<span className="text-xs text-fg-subtle italic">No notes</span>
											)}

											{req.managerNotes && (
												<div className="bg-surface-2 rounded-lg border border-line">

													<div className="px-2 pb-2">
														<ExpandableNote text={req.managerNotes} />
													</div>
												</div>
											)}
										</td>
										<td className="px-6 py-4">
											<div className="inline-flex items-center gap-2 bg-brand-50 px-3 py-1.5 rounded-full">
												{req.status === 'PENDING' ? (
													<input type="number" min="0" step="0.5" max={req.hours || req.overtimeHours}
														value={editedHours[req.id] !== undefined ? editedHours[req.id] : String(req.hours || req.overtimeHours)}
														onChange={(e) => {
															let valStr = e.target.value;
															if (/^0[0-9]+/.test(valStr)) {
																valStr = valStr.replace(/^0+/, '');
																if (valStr === '') valStr = '0';
															}
															const valNum = Number(valStr);
															const maxVal = req.hours || req.overtimeHours;
															if (valNum <= maxVal) {
																setEditedHours({ ...editedHours, [req.id]: valStr });
															}
														}}
														className="w-14 h-6 px-1 text-xs font-semibold text-brand-600 bg-surface border border-brand-200 rounded outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
													/>
												) : (
													<span className="text-xs font-semibold text-brand-600">{req.hours || req.overtimeHours}</span>
												)}
												<span className="text-xs font-semibold text-brand-600">hrs</span>
												<div className="w-12 h-1.5 bg-brand-200 rounded-full overflow-hidden">
													<div className="h-full bg-brand-500 rounded-full" style={{ width: `${Math.min(100, (Number(editedHours[req.id] ?? (req.hours || req.overtimeHours || 0))) / 4 * 100)}%` }}></div>
												</div>
											</div>
										</td>
										<td className="px-6 py-4">
											<span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold tracking-wide uppercase ${req.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' :
												req.status === 'REJECTED' ? 'bg-rose-50 text-rose-700' :
													(req.status === 'CANCELLED' || req.status === 'EXPIRED') ? 'bg-surface-3 text-fg-2' :
														'bg-amber-50 text-amber-700'
												}`}>
												<span className={`w-1.5 h-1.5 rounded-full ${req.status === 'APPROVED' ? 'bg-emerald-500' :
													req.status === 'REJECTED' ? 'bg-rose-500' :
														(req.status === 'CANCELLED' || req.status === 'EXPIRED') ? 'bg-gray-500' :
															'bg-amber-500'
													}`} />
												{req.status}
											</span>
										</td>
										<td className="px-6 py-4">
											{req.manager && (req.status === 'APPROVED' || req.status === 'REJECTED') ? (
												<div className="flex flex-col">
													<span className="text-sm font-semibold text-fg">{req.manager.firstName} {req.manager.lastName}</span>
												</div>
											) : (
												<span className="text-sm text-fg-subtle italic">-</span>
											)}
										</td>
										<td className="px-6 py-4 text-right">
											{req.status === 'PENDING' ? (
												<div className="flex items-center justify-end gap-2">
													<button onClick={() => setActionModal({ isOpen: true, reqId: req.id, status: 'APPROVED', notes: '' })} disabled={mutation.isPending}
														className="w-8 h-8 flex items-center  cursor-pointer justify-center bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white rounded-lg transition-colors" title="Approve">
														<Check className="w-4 h-4 stroke-[3]" />
													</button>
													<button onClick={() => setActionModal({ isOpen: true, reqId: req.id, status: 'REJECTED', notes: '' })} disabled={mutation.isPending}
														className="w-8 h-8 flex items-center justify-center bg-red-50 text-red-600 hover:bg-red-600  cursor-pointer hover:text-white rounded-lg transition-colors" title="Reject">
														<XIcon className="w-4 h-4 stroke-[3]" />
													</button>
												</div>
											) : (
												<div className="flex items-center justify-end h-8">
													{!req.payrollMonth && (req.status === 'APPROVED' || req.status === 'REJECTED') ? (
														<button onClick={() => mutation.mutate({ id: req.id, status: 'PENDING' })} disabled={mutation.isPending}
															className="w-8 h-8 flex items-center justify-center bg-surface-2 text-fg-muted hover:bg-surface-4 hover:text-fg-2 rounded-lg transition-colors" title="Undo (Revert to Pending)">
															<Undo2 className="w-4 h-4 stroke-[3]" />
														</button>
													) : (
														<div className="flex items-center justify-end gap-2">
															<button disabled className="w-8 h-8 flex items-center justify-center bg-surface-2 text-fg-subtle cursor-not-allowed rounded-lg" title={req.status === 'EXPIRED' ? 'Expired' : req.status === 'REJECTED' ? 'Rejected (Locked)' : 'Approved (Locked)'}>
																<Check className="w-4 h-4 stroke-[3]" />
															</button>
															<button disabled className="w-8 h-8 flex items-center justify-center bg-surface-2 text-fg-subtle cursor-not-allowed rounded-lg" title={req.status === 'EXPIRED' ? 'Expired' : req.status === 'REJECTED' ? 'Rejected (Locked)' : 'Approved (Locked)'}>
																<XIcon className="w-4 h-4 stroke-[3]" />
															</button>
														</div>
													)}
												</div>
											)}
										</td>
									</tr>
								))
							)}
						</tbody>
					</table>
				</div>

				<div className="text-center mt-6">
					<p className="text-[11px] font-medium text-fg-subtle">
						Showing {filteredRequests.length} of {totalCount} overtime requests · Updated {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, {new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
					</p>
				</div>

				{actionModal.isOpen && (
					<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50">
						<div className="bg-surface rounded-md w-full max-w-md p-6 shadow-xl relative border border-line shadow-xs">
							<h3 className="text-lg font-semibold text-fg mb-2">
								{actionModal.status === 'APPROVED' ? 'Approve' : actionModal.status === 'REJECTED' ? 'Reject' : 'Expire'} Request
							</h3>
							<p className="text-sm text-fg-muted mb-6">Add an optional note for the employee.</p>

							<textarea
								value={actionModal.notes}
								onChange={(e) => setActionModal({ ...actionModal, notes: e.target.value })}
								placeholder="Enter your notes here..."
								className="w-full h-24 p-3 text-sm text-fg bg-surface-2 border border-line rounded-md outline-none focus:bg-surface focus:border-brand-400 focus:ring-1 focus:ring-brand-400 resize-none"
							/>

							<div className="flex items-center justify-end gap-3 mt-6">
								<button
									onClick={() => setActionModal({ isOpen: false, reqId: null, status: null, notes: '' })}
									className="px-4 py-2 text-sm font-semibold text-fg-2 bg-surface border border-line rounded-md hover:bg-surface-2 cursor-pointer"
								>
									Cancel
								</button>
								<button
									onClick={() => {
										mutation.mutate({
											id: actionModal.reqId!,
											status: actionModal.status!,
											overtimeHours: editedHours[actionModal.reqId!] !== undefined ? Number(editedHours[actionModal.reqId!]) : undefined,
											reason: actionModal.notes
										});
									}}
									disabled={mutation.isPending}
									className={`px-4 py-2 cursor-pointer text-sm font-semibold text-white rounded-md transition-colors ${actionModal.status === 'APPROVED' ? 'bg-emerald-500 hover:bg-emerald-600' :
										actionModal.status === 'REJECTED' ? 'bg-red-600 hover:bg-red-700' :
											'bg-gray-500 hover:bg-gray-600'
										}`}
								>
									{mutation.isPending ? 'Processing...' : 'Confirm'}
								</button>
							</div>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}

function FilterTab({ label, count, active, onClick }: { label: string, count: number, active: boolean, onClick: () => void }) {
	return (
		<Button
			label={label + " " + count}
			onClick={onClick}
			className={`whitespace-nowrap text-white !border-0 !rounded-full ${active ? '' : 'bg-surface !text-fg-2 hover:!text-fg hover:bg-surface'}`}
		/>
	);
}

function ExpandableNote({ text, maxLength = 60 }: { text: string, maxLength?: number }) {
	const [expanded, setExpanded] = useState(false);

	if (!text) return null;

	const cleanText = text.replace(/\n{3,}/g, '\n\n');

	if (cleanText.length <= maxLength) {
		return <p className="text-xs leading-[18px] tracking-tight text-fg-2 whitespace-pre-wrap mt-0.5">{cleanText}</p>;
	}

	return (
		<p className="text-xs leading-[18px] tracking-tight text-fg-2 whitespace-pre-wrap mt-0.5">
			{expanded ? cleanText : `${cleanText.slice(0, maxLength)}...`}
			<button
				onClick={() => setExpanded(!expanded)}
				className="text-brand-600 font-semibold ml-1 hover:underline focus:outline-none cursor-pointer"
			>
				{expanded ? 'View less' : 'View more'}
			</button>
		</p>
	);
}
