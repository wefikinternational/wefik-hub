'use client';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Search, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

/** Who pays PF and ESI, their numbers and extra PF. */
export default function PfPeople() {
	const qc = useQueryClient();
	const [editId, setEditId] = useState<string | null>(null);
	const [editForm, setEditForm] = useState<any>({});
	const [search, setSearch] = useState('');
	const [page, setPage] = useState(1);
	const perPage = 10;

	useEffect(() => {
		setPage(1);
	}, [search]);

	const { data, isLoading } = useQuery({
		queryKey: ['bulk-pf-settings'],
		queryFn: () => api.get('/payroll/pf-settings').then(r => r.data.data || r.data),
	});

	const mutation = useMutation({
		mutationFn: ({ id, form }: any) => api.patch(`/payroll/pf-settings/${id}`, form),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['bulk-pf-settings'] }); setEditId(null); },
	});

	const allEmployees: any[] = (data || []).filter((e: any) =>
		!search || `${e.firstName} ${e.lastName} ${e.employeeCode}`.toLowerCase().includes(search.toLowerCase())
	);

	const totalPages = Math.ceil(allEmployees.length / perPage);
	const employees = allEmployees.slice((page - 1) * perPage, page * perPage);

	return (
		<div className="max-w-4xl">
			<div className="relative mb-4 max-w-sm">
				<Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden />
				<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a person" aria-label="Find a person" className="h-11 w-full rounded-full bg-surface pl-11 pr-4 text-[15px] text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-brand-500" />
			</div>
			<div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
				{isLoading ? (
					<div className="p-6 space-y-4">
						<div className="h-16 bg-surface-3 rounded-xl animate-pulse" />
						<div className="h-16 bg-surface-3 rounded-xl animate-pulse" />
					</div>
				) : employees.length === 0 ? (
					<div className="p-8 text-center text-fg-subtle text-sm">No employees found.</div>
				) : employees.map((emp: any) => {
					const pf = emp.pfSettings || {};
					const mandatory = emp.pfMandatory;
					const isEditing = editId === emp.id;
					const isOptedIn = pf.pfOptIn !== false || mandatory;
					const isEsiOptedIn = pf.esiOptIn !== false;

					return (

						<div key={emp.id} className={`px-5 py-4 transition-colors sm:px-7 ${isEditing ? 'bg-brand-50/30' : 'hover:bg-surface-2/50'}`}>
							<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
								<div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
									<img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt=""
										className="w-10 h-10 rounded-full object-cover border border-line shadow-sm shrink-0" />
									<div className="min-w-0">
										<p className="text-[16px] font-medium text-fg flex flex-wrap items-center gap-2">
											<span className="truncate">{emp.firstName} {emp.lastName}</span>
											{mandatory && <span className="text-2xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded tracking-wider font-semibold shrink-0">PF required by law</span>}
										</p>
										<div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-[14px] text-fg-muted">
											<span>{emp.department?.name || 'No department'}</span>
											<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
											<span>Gross: {INR(emp.grossSalary)}</span>
											<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
											<span className={`${isOptedIn ? 'text-emerald-600' : 'text-fg-subtle'}`}>
												{isOptedIn ? 'PF on' : 'No PF'}
											</span>
											<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
											<span className={`${isEsiOptedIn ? 'text-blue-600' : 'text-fg-subtle'}`}>
												{isEsiOptedIn ? 'ESI on' : 'No ESI'}
											</span>
											{pf.vpfAmount > 0 && (
												<>
													<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
													<span className="text-brand-600">VPF: {INR(pf.vpfAmount)}</span>
												</>
											)}
										</div>
									</div>
								</div>

								{!isEditing && (
									<button onClick={() => {
										setEditId(emp.id);
										setEditForm({ pfOptIn: pf.pfOptIn !== false, esiOptIn: pf.esiOptIn !== false, vpfAmount: pf.vpfAmount ?? 0, uanNumber: pf.uanNumber || '', pfAccountNumber: pf.pfAccountNumber || '', esiNumber: pf.esiNumber || '' });
									}} className="h-10 rounded-full bg-surface-3 px-5 text-[14px] font-medium text-fg transition-colors hover:bg-surface-4 self-start sm:self-auto shrink-0">
										Change
									</button>
								)}
							</div>

							{isEditing && (
								<div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
									<div className="bg-surface rounded-3xl w-full max-w-2xl shadow-xl animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col overflow-hidden">
										<div className="flex items-center justify-between p-5 sm:p-6 pb-4 sm:pb-5 border-b border-line shrink-0">
											<h3 className="text-lg font-semibold text-fg">PF and ESI for {emp.firstName}</h3>
											<button onClick={() => setEditId(null)} className="p-2 hover:bg-surface-3 rounded-full text-fg-muted transition-colors">
												<X className="w-5 h-5" />
											</button>
										</div>
										<div className="p-5 sm:p-6 overflow-y-auto">
											<div className="grid grid-cols-1 md:grid-cols-2 gap-8">
												{/* Column 1: Financials */}
												<div className="space-y-4">
													<div>
														<p className="text-xs font-semibold text-fg tracking-wide mb-3">Contributions</p>
														<div className="space-y-3">
															<div className="flex items-center justify-between p-3 border border-line bg-surface-2 rounded-lg">
																<div>
																	<p className="text-sm font-semibold text-fg">PF</p>
																	<p className="text-2xs text-fg-muted mt-0.5">Take the usual 12% from pay</p>
																</div>
																<button onClick={() => setEditForm((f: any) => ({ ...f, pfOptIn: !f.pfOptIn }))}
																	className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editForm.pfOptIn ? 'bg-brand-500' : 'bg-line-strong'}`}>
																	<span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-surface transition-transform ${editForm.pfOptIn ? 'translate-x-5' : 'translate-x-1'}`} />
																</button>
															</div>

															<div className="flex items-center justify-between p-3 border border-line bg-surface-2 rounded-lg">
																<div>
																	<p className="text-sm font-semibold text-fg">ESI</p>
																	<p className="text-2xs text-fg-muted mt-0.5">Take the usual ESI share from pay</p>
																</div>
																<button onClick={() => setEditForm((f: any) => ({ ...f, esiOptIn: !f.esiOptIn }))}
																	className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editForm.esiOptIn ? 'bg-brand-500' : 'bg-line-strong'}`}>
																	<span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-surface transition-transform ${editForm.esiOptIn ? 'translate-x-5' : 'translate-x-1'}`} />
																</button>
															</div>
														</div>
													</div>
													<div>
														<label className="block text-xs font-semibold text-fg-2 mb-1">Extra PF a month (VPF)</label>
														<div className="relative">
															<span className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle text-sm">₹</span>
															<Input type="number" min={0} value={editForm.vpfAmount || ''}
																onChange={e => setEditForm((f: any) => ({ ...f, vpfAmount: parseFloat(e.target.value) || 0 }))}
																className="w-full pl-7 pr-3 py-2 border border-line-strong rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" placeholder="0" />
														</div>
														<p className="text-2xs text-fg-subtle mt-1">On top of the usual PF.</p>
													</div>
												</div>

												{/* Column 2: Gov IDs */}
												<div className="space-y-4">
													<p className="text-xs font-semibold text-fg tracking-wide mb-3">Numbers</p>
													<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
														<div className="sm:col-span-1">
															<label className="block text-2xs font-semibold text-fg-muted mb-1">UAN Number</label>
															<Input type="text" value={editForm.uanNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, uanNumber: e.target.value }))}
																placeholder="100XXXXXXXXX" />
														</div>
														<div className="sm:col-span-1">
															<label className="block text-2xs font-semibold text-fg-muted mb-1">PF Account</label>
															<Input type="text" value={editForm.pfAccountNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, pfAccountNumber: e.target.value }))}
																placeholder="MH/BAN/XXXX/XXX" />
														</div>
														<div className="col-span-1 sm:col-span-2">
															<label className="block text-2xs font-semibold text-fg-muted mb-1">ESI Number / IP Number</label>
															<Input type="text" value={editForm.esiNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, esiNumber: e.target.value }))}
																placeholder="3100XXXXXX000XXXX" />
														</div>
													</div>
												</div>
											</div>
										</div>

										<div className="p-5 sm:p-6 pt-4 sm:pt-5 border-t border-line flex flex-col-reverse sm:flex-row justify-end gap-3 shrink-0 bg-surface-2/50">
											<button onClick={() => setEditId(null)} className="px-5 py-2 text-sm font-semibold text-fg-2 bg-surface border border-line hover:bg-surface-2 hover:border-line-strong rounded-2xl transition-colors w-full sm:w-auto shadow-sm">
												Cancel
											</button>
											<Button
												onClick={() => mutation.mutate({ id: emp.id, form: editForm })}
												disabled={mutation.isPending}
												loading={mutation.isPending}
												icon={<Check className="w-4 shrink-0" />}
												label={mutation.isPending ? 'Saving' : 'Save'}
												className="text-white bg-brand-600 hover:bg-brand-700 w-full sm:w-auto whitespace-nowrap shadow-sm"
											/>
										</div>
									</div>
								</div>
							)}
						</div>
					);
				})}
			</div>

			{totalPages > 1 && (
				<div className="px-6 py-4 border-t border-line flex items-center justify-between bg-surface-2/30">
					<p className="text-xs text-fg-muted">
						Showing {(page - 1) * perPage + 1} to {Math.min(page * perPage, allEmployees.length)} of {allEmployees.length} employees
					</p>
					<div className="flex gap-2">
						<button
							disabled={page === 1}
							onClick={() => setPage(p => Math.max(1, p - 1))}
							className="px-3 py-1.5 text-xs font-medium text-fg-2 bg-surface border border-line-strong rounded-md hover:bg-surface-2 disabled:opacity-50 transition-colors">
							Previous
						</button>
						<button
							disabled={page === totalPages}
							onClick={() => setPage(p => Math.min(totalPages, p + 1))}
							className="px-3 py-1.5 text-xs font-medium text-fg-2 bg-surface border border-line-strong rounded-md hover:bg-surface-2 disabled:opacity-50 transition-colors">
							Next
						</button>
					</div>
				</div>
			)}
		</div>
	);
}
