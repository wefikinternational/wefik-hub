'use client';
import Textarea from '@/components/ui/Textarea';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { Plus, Pencil, Trash2, Shield, Users, TrendingUp, AlertCircle, CheckCircle, Clock, X, Save, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import Input from '@/components/ui/Input';
import AddOrganizationModal from '@/components/ui/AddOrganizationModal';
import { Button } from '@/components/common/Button';

const PLANS = {
	STARTER: { label: 'Starter', color: 'bg-surface-3 text-fg-2', limit: 25, price: '₹2,999/mo' },
	GROWTH: { label: 'Growth', color: 'bg-blue-100 text-blue-700', limit: 100, price: '₹7,999/mo' },
	ENTERPRISE: { label: 'Enterprise', color: 'bg-violet-100 text-violet-700', limit: 0, price: '₹18,999/mo' },
};

const STATUS_ICON: Record<string, any> = {
	active: { icon: CheckCircle, color: 'text-emerald-500' },
	trial: { icon: Clock, color: 'text-amber-500' },
	expired: { icon: AlertCircle, color: 'text-red-500' },
	suspended: { icon: AlertCircle, color: 'text-fg-subtle' },
};

function PlanBadge({ plan }: { plan: string }) {
	const p = PLANS[plan as keyof typeof PLANS] ?? PLANS.STARTER;
	return <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${p.color}`}>{p.label}</span>;
}

// ── Plan Edit Modal ───────────────────────────────────────────────────────────
function PlanModal({ org, onClose }: { org: any; onClose: () => void }) {
	const qc = useQueryClient();
	const planConfig = PLANS[org.plan as keyof typeof PLANS] ?? PLANS.STARTER;

	// Quick renew: set expiry to 1 year from today
	const oneYearFromNow = new Date();
	oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);
	const defaultExpiry = org._quickRenew
		? oneYearFromNow.toISOString().split('T')[0]
		: (org.planExpiresAt ? org.planExpiresAt.split('T')[0] : '');

	const [form, setForm] = useState({
		plan: org.plan ?? 'STARTER',
		employeeLimit: org.employeeLimit ?? planConfig.limit,
		planExpiresAt: defaultExpiry,
		trialEndsAt: org.trialEndsAt ? org.trialEndsAt.split('T')[0] : '',
		billingEmail: org.billingEmail ?? '',
		notes: org.notes ?? '',
	});

	const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

	const mutation = useMutation({
		mutationFn: () => api.patch(`/organizations/${org.id}/plan`, {
			...form,
			employeeLimit: parseInt(form.employeeLimit) || 0,
			planExpiresAt: form.planExpiresAt || null,
			trialEndsAt: form.trialEndsAt || null,
		}),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['orgs-plan-overview'] }); onClose(); },
	});

	const ic = " bg-surface";

	const selectedPlan = PLANS[form.plan as keyof typeof PLANS];

	return (
		<div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
			<div className="bg-surface rounded-xl shadow-xl w-full max-w-lg p-6 border border-line shadow-xs">
				<div className="flex items-center justify-between mb-5">
					<div>
						<h2 className="text-[15px]  font-medium text-fg">Manage Plan</h2>
						<p className="text-xs text-fg-subtle mt-0.5">{org.name}</p>
					</div>
					<button onClick={onClose} className="p-1.5 hover:bg-surface-3 rounded-lg"><X className="w-4 h-4" /></button>
				</div>

				<div className="space-y-4">
					{/* Plan selector */}
					<div>
						<label className="block text-xs font-medium text-fg-2 mb-2">Plan</label>
						<div className="grid grid-cols-3 gap-2">
							{Object.entries(PLANS).map(([key, p]) => (
								<button key={key} onClick={() => {
									set('plan', key);
									set('employeeLimit', p.limit);
								}} className={`p-3 rounded-xl border-2 text-left transition-all ${form.plan === key ? 'border-brand-500 bg-brand-50' : 'border-line hover:border-line-strong'
									}`}>
									<p className={`text-xs font-semibold ${form.plan === key ? 'text-brand-700' : 'text-fg-2'}`}>{p.label}</p>
									<p className="text-[10px] text-fg-subtle mt-0.5">{p.limit === 0 ? 'Unlimited' : `${p.limit} employees`}</p>
									<p className={`text-[10px] font-medium mt-1 ${form.plan === key ? 'text-brand-600' : 'text-fg-subtle'}`}>{p.price}</p>
								</button>
							))}
						</div>
					</div>

					{/* Features included */}
					<div className="bg-surface-2 rounded-lg p-3">
						<p className="text-[10px] font-semibold text-fg-muted uppercase mb-2">Features included in {selectedPlan?.label}</p>
						<div className="flex flex-wrap gap-1.5">
							{form.plan === 'STARTER' && ['Core HR', 'Attendance', 'Leave', 'Basic Payroll'].map(f => (
								<span key={f} className="text-[10px] bg-surface-4 text-fg-2 px-2 py-0.5 rounded-full">{f}</span>
							))}
							{form.plan === 'GROWTH' && ['All Starter', 'Salary Templates', 'Advanced Payroll', 'Full Reports', 'Company Branding', 'Audit Log'].map(f => (
								<span key={f} className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{f}</span>
							))}
							{form.plan === 'ENTERPRISE' && ['All Growth', 'RBAC', 'Multi-location', 'API Access', 'Unlimited Employees'].map(f => (
								<span key={f} className="text-[10px] bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full">{f}</span>
							))}
						</div>
					</div>

					<div className="grid grid-cols-2 gap-3">
						{/* Employee limit override */}
						<div>
							<label className="block text-xs font-medium text-fg-2 mb-1">Employee Limit <span className="text-fg-subtle">(0 = unlimited)</span></label>
							<Input type="number" min={0} value={form.employeeLimit}
								onChange={e => set('employeeLimit', e.target.value)}
								className={ic} />
						</div>
						{/* Billing email */}
						<div>
							<label className="block text-xs font-medium text-fg-2 mb-1">Billing Email</label>
							<Input type="email" value={form.billingEmail}
								onChange={e => set('billingEmail', e.target.value)}
								className={ic} placeholder="billing@company.com" />
						</div>
						{/* Plan expiry */}
						<div>
							<label className="block text-xs font-medium text-fg-2 mb-1">Plan Expires On <span className="text-fg-subtle">(blank = never)</span></label>
							<Input type="date" value={form.planExpiresAt}
								onChange={e => set('planExpiresAt', e.target.value)}
								className={ic} />
						</div>
						{/* Trial end */}
						<div>
							<label className="block text-xs font-medium text-fg-2 mb-1">Trial Ends On <span className="text-fg-subtle">(blank = no trial)</span></label>
							<Input type="date" value={form.trialEndsAt}
								onChange={e => set('trialEndsAt', e.target.value)}
								className={ic} />
						</div>
					</div>

					{/* Notes */}
					<div>
						<label className="block text-xs font-medium text-fg-2 mb-1">Internal Notes</label>
						<Textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2}
							placeholder="Notes visible only to Super Admin"
							className="resize-none" />
					</div>

					{/* Current usage */}
					<div className="bg-brand-50 border border-brand-100 rounded-lg px-4 py-3">
						<div className="flex items-center justify-between text-xs">
							<span className="text-brand-700 font-medium">Current Employees</span>
							<span className="text-brand-900 font-semibold">{org.employeeCount} / {form.employeeLimit == 0 ? '∞' : form.employeeLimit}</span>
						</div>
						{form.employeeLimit > 0 && (
							<div className="mt-1.5 h-1.5 bg-brand-100 rounded-full overflow-hidden">
								<div className="h-full bg-brand-500 rounded-full"
									style={{ width: `${Math.min(100, Math.round(org.employeeCount / form.employeeLimit * 100))}%` }} />
							</div>
						)}
					</div>
				</div>

				<div className="flex gap-3 mt-5">
					<button onClick={() => mutation.mutate()} disabled={mutation.isPending}
						className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-medium py-2.5 rounded-lg">
						<Save className="w-4 h-4" />{mutation.isPending ? 'Saving…' : 'Save Plan'}
					</button>
					<button onClick={onClose} className="px-4 py-2.5 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2">Cancel</button>
				</div>
				{mutation.isError && (
					<p className="text-xs text-red-600 mt-2">{(mutation.error as any)?.response?.data?.message || 'Save failed'}</p>
				)}
			</div>
		</div>
	);
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function OrganizationsPage() {
	const qc = useQueryClient();
	const [planModal, setPlanModal] = useState<any>(null);
	const [deleteConfirm, setDeleteConfirm] = useState<any>(null);
	const [showAddModal, setShowAddModal] = useState(false)

	const deleteMutation = useMutation({
		mutationFn: (id: string) => api.delete(`/organizations/${id}`),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['orgs-plan-overview'] }); setDeleteConfirm(null); },
	});

	const reseedMutation = useMutation({
		mutationFn: (id: string) => api.post(`/organizations/${id}/reseed`),
		onSuccess: () => alert('Default data re-seeded successfully'),
	});

	const { data, isLoading } = useQuery({
		queryKey: ['orgs-plan-overview'],
		queryFn: () => api.get('/organizations/plan-overview').then(r => r.data.data || r.data),
	});

	const orgs: any[] = data || [];

	// Summary stats
	const total = orgs.length;
	const active = orgs.filter(o => o.active).length;
	const byPlan = {
		STARTER: orgs.filter(o => o.plan === 'STARTER').length,
		GROWTH: orgs.filter(o => o.plan === 'GROWTH').length,
		ENTERPRISE: orgs.filter(o => o.plan === 'ENTERPRISE').length,
	};
	const expiringSoon = orgs.filter(o => o.planStatus?.status === 'active' && o.planStatus?.daysLeft <= 30).length;
	const trials = orgs.filter(o => o.planStatus?.status === 'trial').length;

	return (
		<div>
			<Topbar title="Organizations" breadcrumb={['Super Admin']} />
			<div className="px-5 py-4 space-y-4">

				{/* Summary cards */}
				<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
					{[
						{ label: 'Total Orgs', value: total, icon: Shield, color: 'bg-brand-500' },
						{ label: 'Active', value: active, icon: CheckCircle, color: 'bg-emerald-500' },
						{ label: 'On Trial', value: trials, icon: Clock, color: 'bg-amber-500' },
						{ label: 'Expiring Soon', value: expiringSoon, icon: AlertCircle, color: expiringSoon > 0 ? 'bg-red-400' : 'bg-gray-400' },
					].map(s => (
						<div key={s.label} className="bg-surface rounded-xl border border-line px-4 py-3 flex items-center gap-3">
							<div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${s.color}`}>
								<s.icon className="w-4 h-4 text-white" />
							</div>
							<div>
								<p className="text-xs text-fg-muted">{s.label}</p>
								<p className="text-xl font-semibold text-fg">{s.value}</p>
							</div>
						</div>
					))}
				</div>

				{/* Plan distribution */}
				<div className="grid grid-cols-3 gap-3">
					{Object.entries(byPlan).map(([plan, count]) => {
						const p = PLANS[plan as keyof typeof PLANS];
						return (
							<div key={plan} className="bg-surface rounded-xl border border-line px-4 py-3 flex items-center justify-between">
								<div>
									<PlanBadge plan={plan} />
									<p className="text-2xl font-semibold text-fg mt-1">{count}</p>
								</div>
								<div className="text-right">
									<p className="text-xs text-fg-subtle">{p.price}</p>
									<p className="text-xs text-fg-subtle mt-0.5">{p.limit === 0 ? 'Unlimited' : `≤${p.limit} emp`}</p>
								</div>
							</div>
						);
					})}
				</div>

				{/* Orgs table */}
				<div className="bg-surface rounded-xl border border-line overflow-hidden">
					<div className="flex items-center justify-between px-5 py-3 border-b border-line bg-surface-2">
						<p className="text-xs font-semibold text-fg-2 uppercase tracking-wide">All Organizations</p>
						<Button
							label='New Org'
							icon={<Plus className="w-3.5 h-3.5" />}
							className='text-white'
							onClick={() => setShowAddModal(true)}
						/>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="border-b border-line">
									{['Organization', 'Plan', 'Status', 'Employees', 'Expiry', 'Billing Email', 'Notes', 'Actions'].map(h => (
										<th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-fg-muted uppercase tracking-wide whitespace-nowrap">{h}</th>
									))}
								</tr>
							</thead>
							<tbody className="divide-y divide-line">
								{isLoading ? [...Array(4)].map((_, i) => (
									<tr key={i}><td colSpan={8} className="px-4 py-2.5"><div className="h-6 bg-surface-3 rounded animate-pulse" /></td></tr>
								)) : orgs.map((org: any) => {
									const StatusComp = STATUS_ICON[org.planStatus?.status ?? 'active'];
									const limit = org.employeeLimit ?? 25;
									const usagePct = limit > 0 ? Math.round(org.employeeCount / limit * 100) : 0;

									return (
										<tr key={org.id} className="hover:bg-surface-2">
											<td className="px-4 py-3">
												<p className="text-sm font-semibold text-fg">{org.name}</p>
												<p className="text-xs text-fg-subtle">{org.id.slice(0, 8)}…</p>
											</td>
											<td className="px-4 py-3"><PlanBadge plan={org.plan} /></td>
											<td className="px-4 py-3">
												<div className="flex items-center gap-1.5">
													<StatusComp.icon className={`w-3.5 h-3.5 ${StatusComp.color}`} />
													<span className="text-xs capitalize text-fg-2">{org.planStatus?.status}</span>
													{org.planStatus?.daysLeft && (
														<span className={`text-[10px] ${org.planStatus.daysLeft <= 7 ? 'text-red-500' : 'text-fg-subtle'}`}>
															({org.planStatus.daysLeft}d)
														</span>
													)}
												</div>
											</td>
											<td className="px-4 py-3">
												<div className="flex items-center gap-2">
													<span className={`text-xs font-medium ${usagePct >= 90 ? 'text-red-600' : usagePct >= 70 ? 'text-amber-600' : 'text-fg-2'}`}>
														{org.employeeCount} / {limit === 0 ? '∞' : limit}
													</span>
													{limit > 0 && (
														<div className="w-12 h-1.5 bg-surface-3 rounded-full overflow-hidden">
															<div className={`h-full rounded-full ${usagePct >= 90 ? 'bg-red-400' : usagePct >= 70 ? 'bg-amber-400' : 'bg-emerald-400'}`}
																style={{ width: `${Math.min(usagePct, 100)}%` }} />
														</div>
													)}
												</div>
											</td>
											<td className="px-4 py-3 text-xs text-fg-muted">
												{org.planExpiresAt ? format(new Date(org.planExpiresAt), 'dd MMM yyyy') : '—'}
											</td>
											<td className="px-4 py-3 text-xs text-fg-muted">{org.billingEmail || '—'}</td>
											<td className="px-4 py-3 text-xs text-fg-subtle max-w-[120px] truncate">{org.notes || '—'}</td>
											<td className="px-4 py-3">
												<div className="flex items-center gap-1.5 flex-wrap">
													<button onClick={() => setPlanModal(org)}
														className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 border border-brand-200 hover:bg-brand-50 px-2.5 py-1.5 rounded-lg transition-colors">
														<Pencil className="w-3 h-3" /> Plan
													</button>
													{(org.planStatus?.status === 'expired' || org.planStatus?.status === 'grace') && (
														<button onClick={() => setPlanModal({ ...org, _quickRenew: true })}
															className="flex items-center gap-1 text-xs font-semibold text-white bg-amber-500 hover:bg-amber-600 px-2.5 py-1.5 rounded-lg transition-colors">
															Renew
														</button>
													)}
													<button onClick={() => reseedMutation.mutate(org.id)}
														disabled={reseedMutation.isPending}
														title="Re-seed default data"
														className="flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg-2 border border-line hover:bg-surface-2 px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-40">
														<RefreshCw className="w-3 h-3" />
													</button>
													<button onClick={() => setDeleteConfirm(org)}
														className="flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-700 border border-red-200 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors">
														<Trash2 className="w-3 h-3" />
													</button>
												</div>
											</td>
										</tr>
									);
								})}
								{!isLoading && orgs.length === 0 && (
									<tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-fg-subtle">No organizations yet</td></tr>
								)}
							</tbody>
						</table>
					</div>
				</div>
			</div>

			{planModal && <PlanModal org={planModal} onClose={() => setPlanModal(null)} />}
			<AddOrganizationModal isOpen={showAddModal} onClose={() => setShowAddModal(false)} />

			{deleteConfirm && (
				<div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
					<div className="bg-surface rounded-xl shadow-xl w-full max-w-sm p-6 border border-line shadow-xs">
						<div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center mb-4">
							<Trash2 className="w-5 h-5 text-red-500" />
						</div>
						<h3 className="text-[15px]  font-medium text-fg">Delete Organization?</h3>
						<p className="text-sm text-fg-muted mt-2 mb-5">
							This will permanently delete <strong>{deleteConfirm.name}</strong> and all its data including employees, payroll records, and attendance. This cannot be undone.
						</p>
						<div className="flex gap-3">
							<button onClick={() => deleteMutation.mutate(deleteConfirm.id)} disabled={deleteMutation.isPending}
								className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold py-2.5 rounded-lg">
								{deleteMutation.isPending ? 'Deleting…' : 'Yes, Delete'}
							</button>
							<button onClick={() => setDeleteConfirm(null)}
								className="flex-1 border border-line-strong text-fg-2 text-sm font-medium py-2.5 rounded-lg hover:bg-surface-2">
								Cancel
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
