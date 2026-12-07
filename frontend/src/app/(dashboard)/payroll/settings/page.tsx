'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import {
	ArrowLeft, Save, X, Check, AlertTriangle, Users, Settings,
	Info, Clock, Search, CalendarMinus, ShieldAlert,
	Shield, Calendar, CheckCircle2, Sigma, Eye
} from 'lucide-react';
import { redirect, useRouter } from 'next/navigation';
import { getAvatarUrl } from '@/lib/utils';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import StatutoryConfigPanel from '@/components/payroll/StatutoryConfigPanel';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const ic = "";

// ── Min Hours Panel ───────────────────────────────────────────────────────────
function MinHoursPanel() {
	const qc = useQueryClient();
	const [saved, setSaved] = useState(false);
	const [form, setForm] = useState({
		enabled: false,
		graceHours: 5,
		useShiftMinHours: true,
		fixedMonthlyHours: 0,
	});

	const { data, isLoading } = useQuery({
		queryKey: ['min-hours-policy'],
		queryFn: () => api.get('/payroll/min-hours-policy').then(r => r.data.data || r.data),
	});

	useEffect(() => {
		if (data) setForm({
			enabled: data.enabled ?? false,
			graceHours: data.graceHours ?? 5,
			useShiftMinHours: data.useShiftMinHours ?? true,
			fixedMonthlyHours: data.fixedMonthlyHours ?? 0,
		});
	}, [data]);

	const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

	const mutation = useMutation({
		mutationFn: () => api.patch('/payroll/min-hours-policy', form),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['min-hours-policy'] }); setSaved(true); setTimeout(() => setSaved(false), 3000); },
	});

	const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

	// Live example
	const exWorkingDays = 21;
	const exShiftMinHrs = 8.5;
	const exWorkedHrs = 172.5;
	const requiredHrs = form.useShiftMinHours ? exWorkingDays * exShiftMinHrs : form.fixedMonthlyHours;
	const threshold = requiredHrs - form.graceHours;
	const shortfall = exWorkedHrs >= threshold ? 0 : Math.round((threshold - exWorkedHrs) * 100) / 100;
	const exBasic = 30000;
	const hourlyRate = exWorkingDays > 0 && exShiftMinHrs > 0
		? Math.round(exBasic / (exWorkingDays * exShiftMinHrs) * 100) / 100
		: 0;
	const exDeduction = form.enabled ? Math.round(shortfall * hourlyRate * 100) / 100 : 0;

	if (isLoading) return <div className="h-48 bg-surface-3 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">

			{/* Enable */}
			<div className="bg-surface rounded-xl p-5 flex items-center justify-between gap-4 border border-line shadow-xs">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Shield className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">Non-Maintenance Min Hours Deduction</p>
						<p className="text-xs text-fg-muted mt-0.5">Deduct from salary when employee works fewer hours than required per month</p>
					</div>
				</div>
				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-line-strong'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/min-hours-policy', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['min-hours-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-surface transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
						{/* First Section */}
						<div className="space-y-6">
							{/* Required hours source */}
							<div className="bg-surface rounded-xl p-6 space-y-4 border border-line shadow-xs">
								<div>
									<p className="text-[13px] font-semibold text-fg">Required Hours Source</p>
									<p className="text-xs text-fg-muted">Choose how required working hours are determined</p>
								</div>

								<div className="flex flex-col gap-4">
									<label className={`flex flex-1 items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer ${form.useShiftMinHours ? 'border-indigo-400 bg-indigo-50/30' : 'border-line bg-surface hover:border-line'}`}>
										<div className="mt-1">
											<div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${form.useShiftMinHours ? 'border-indigo-600 bg-surface' : 'border-line-strong bg-surface'}`}>
												{form.useShiftMinHours && <div className="w-2.5 h-2.5 rounded-full bg-brand-600" />}
											</div>
										</div>
										<div className="flex gap-4">
											<div className="w-9 h-9 rounded-lg bg-indigo-100/50 flex items-center justify-center shrink-0">
												<Calendar className="w-4 h-4 text-indigo-600" />
											</div>
											<div>
												<p className="text-[13px] font-semibold text-fg">From Shift Configuration (Recommended)</p>
												<p className="text-xs text-fg-muted mt-1 leading-relaxed">Required = workingDays × shift.minHours per employee.<br />Each employee uses their assigned shift.</p>
											</div>
										</div>
										<Input type="radio" className="hidden" checked={form.useShiftMinHours} onChange={() => set('useShiftMinHours', true)} />
									</label>

									<label className={`flex flex-1 items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer ${!form.useShiftMinHours ? 'border-indigo-400 bg-indigo-50/30' : 'border-line bg-surface hover:border-line'}`}>
										<div className="mt-1">
											<div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${!form.useShiftMinHours ? 'border-indigo-600 bg-surface' : 'border-line-strong bg-surface'}`}>
												{!form.useShiftMinHours && <div className="w-2.5 h-2.5 rounded-full bg-brand-600" />}
											</div>
										</div>
										<div className="flex gap-4">
											<div className="w-9 h-9 rounded-lg bg-surface-2 flex items-center justify-center shrink-0 border border-line">
												<Clock className="w-4 h-4 text-fg-muted" />
											</div>
											<div>
												<p className="text-[13px] font-semibold text-fg">Fixed Monthly Hours (Override)</p>
												<p className="text-xs text-fg-muted mt-1 leading-relaxed">Same required hours for all employees<br />regardless of shift.</p>
												{!form.useShiftMinHours && (
													<div className="flex items-center gap-2 mt-3">
														<Input type="number" min={1} max={744} step={0.5} value={form.fixedMonthlyHours} onChange={e => set('fixedMonthlyHours', parseFloat(e.target.value) || 0)} className="w-20 px-2 py-1 text-sm border border-line rounded-md" />
														<span className="text-xs text-fg-muted">hours/month</span>
													</div>
												)}
											</div>
										</div>
										<Input type="radio" className="hidden" checked={!form.useShiftMinHours} onChange={() => set('useShiftMinHours', false)} />
									</label>
								</div>
							</div>

							{/* Grace buffer */}
							<div className="bg-surface rounded-xl p-6 flex flex-col gap-6 border border-line shadow-xs">
								<div className="flex items-start gap-4">
									<div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0 border border-emerald-100">
										<Shield className="w-5 h-5 text-emerald-500" />
									</div>
									<div>
										<p className="text-[13px] font-semibold text-fg">Grace Buffer</p>
										<p className="text-xs text-fg-muted mt-0.5">Deduction triggers only when worked hours fall below (required - grace hours).</p>
									</div>
								</div>

								<div className="flex flex-col sm:flex-row items-center gap-6">
									<div className="flex items-center gap-3">
										<Input type="number" min={0} max={100} step={0.5} value={form.graceHours}
											onChange={e => set('graceHours', parseFloat(e.target.value) || 0)}
											className="w-16 px-3 py-1.5 border border-line rounded-lg text-sm font-semibold text-fg text-center focus:outline-none focus:border-brand-500 bg-surface" />
										<span className="text-sm font-medium text-fg-2">hours grace</span>
									</div>

									<div className="bg-emerald-50/50 border border-emerald-100 rounded-lg px-4 py-2.5 flex items-center gap-3 w-full">
										<CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
										<p className="text-[11px] text-fg-2 font-medium">Deduction triggers below <br /><strong className="text-emerald-700">required - {form.graceHours} hrs</strong></p>
									</div>
								</div>
							</div>
						</div>

						{/* Second Section */}
						<div className="space-y-6">
							{/* Deduction Formula */}
							<div className="bg-surface rounded-xl p-6 flex flex-col border border-line shadow-xs">
								<div className="flex items-center gap-3 mb-5">
									<div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
										<Sigma className="w-4 h-4 text-indigo-500" />
									</div>
									<p className="text-[13px] font-semibold text-fg">Deduction Formula</p>
								</div>

								<div className="bg-surface-2/80 rounded-xl p-5 font-mono text-[11px] space-y-2.5 text-fg-2 flex-1 border border-line">
									<p>Hourly Rate  = Basic / (WorkingDays * Shift.MinHours)</p>
									<p>Required Hrs = WorkingDays * Shift.MinHours</p>
									<p>Threshold    = Required Hrs - {form.graceHours} (grace)</p>
									<p>Shortfall    = max(0, Threshold - Actual Hours Worked)</p>
									<p className="text-indigo-600 font-semibold">Deduction    = Shortfall * Hourly Rate</p>
								</div>

								<div className="flex items-center gap-2 mt-4 text-[10px] text-fg-muted">
									<Info className="w-3.5 h-3.5 text-brand-500" />
									<span>Formula is applied to calculate minimum hours deduction.</span>
								</div>
							</div>

							{/* Live Example */}
							<div className="bg-surface rounded-xl p-6 flex flex-col border border-line shadow-xs">
								<div className="flex justify-between items-start mb-4">
									<div>
										<p className="text-[13px] font-semibold text-indigo-700 flex items-center gap-1.5">Live Example</p>
										<p className="text-[10px] font-medium text-fg-subtle mt-0.5">
											Basic: ₹30,000 &middot; 21 working days &middot; Shift min: 8.5h/day &middot; Worked: 172.5 hrs
										</p>
									</div>
									<Eye className="w-4 h-4 text-fg-subtle shrink-0 ml-2" />
								</div>

								<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-center mb-5">
									<div className="border border-line rounded-xl py-3 px-1 flex flex-col justify-center bg-surface">
										<p className="text-[14px] sm:text-[15px] font-semibold text-indigo-900">{requiredHrs}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-fg-muted mt-0.5">Required Hrs</p>
									</div>
									<div className="border border-line rounded-xl py-3 px-1 flex flex-col justify-center bg-surface-2">
										<p className="text-[14px] sm:text-[15px] font-semibold text-fg-2">{threshold}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-fg-muted mt-0.5">Threshold<br />(-{form.graceHours}h)</p>
									</div>
									<div className="border border-line rounded-xl py-3 px-1 flex flex-col justify-center bg-surface">
										<p className="text-[14px] sm:text-[15px] font-semibold text-emerald-600">{exWorkedHrs}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-fg-muted mt-0.5">Worked Hrs</p>
									</div>
									<div className="border border-red-50 rounded-xl py-3 px-1 flex flex-col justify-center bg-red-50/30">
										<p className="text-[14px] sm:text-[15px] font-semibold text-red-500">{shortfall}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-fg-muted mt-0.5">Shortfall</p>
									</div>
								</div>

								<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-line pt-4 gap-4">
									<div>
										<p className="text-[11px] font-semibold text-fg mb-0.5">Min Hours Deduction</p>
										<p className="text-xl font-semibold text-red-500">{INR(exDeduction)}</p>
										<p className="text-[10px] font-medium text-fg-subtle mt-0.5">{shortfall}h x {INR(hourlyRate)}/hr</p>
									</div>
									<div className="text-left sm:text-right space-y-1 bg-surface-2 px-3 py-2 rounded-lg border border-line w-full sm:w-auto">
										<p className="text-[10px] font-medium text-fg-muted">Hourly rate: {INR(hourlyRate)}/hr</p>
										<p className="text-[11px] font-medium text-fg-muted">After deduction: <span className="text-emerald-600 font-semibold">{INR(30000 - exDeduction)}</span></p>
									</div>
								</div>

								<p className="text-[9px] font-medium text-fg-subtle text-center mt-5 bg-surface-2/50 py-1.5 px-2 rounded leading-tight">
									Your example: {exWorkingDays} days x {exShiftMinHrs}h = {requiredHrs}h required - minus {form.graceHours}h grace = {threshold}h threshold
								</p>
							</div>
						</div>
					</div>

					{/* Save inside panel so it works without header modification */}
					<div className="flex justify-end pt-4">
						<Button
							onClick={() => mutation.mutate()}
							disabled={mutation.isPending}
							loading={mutation.isPending}
							icon={<Save className="w-4 h-4" />}
							label={mutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Policy'}
							className='text-white'
						/>
					</div>
				</>
			)}
		</div>
	);
}

// ── Strict Attendance Policy Panel ────────────────────────────────────────────
function StrictAttendancePanel() {
	const qc = useQueryClient();
	const [saved, setSaved] = useState(false);
	const [form, setForm] = useState({
		enabled: false,
		absentThreshold: 3.5,
		halfDayThreshold: 7.0,
	});

	const { data, isLoading } = useQuery({
		queryKey: ['strict-attendance-policy'],
		queryFn: () => api.get('/payroll/strict-attendance-policy').then(r => r.data.data || r.data),
	});

	useEffect(() => {
		if (data) setForm({
			enabled: data.enabled ?? false,
			absentThreshold: data.absentThreshold ?? 3.5,
			halfDayThreshold: data.halfDayThreshold ?? 7.0,
		});
	}, [data]);

	const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

	const mutation = useMutation({
		mutationFn: () => api.patch('/payroll/policies/strict-attendance', form),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ['strict-attendance-policy'] });
			setSaved(true);
			setTimeout(() => setSaved(false), 3000);
			toast.success('Strict Attendance Policy saved successfully!');
		},
		onError: (err: any) => {
			toast.error(err.response?.data?.message || 'Failed to save policy');
		}
	});

	if (isLoading) return <div className="h-48 bg-surface-3 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-surface rounded-xl p-5 flex items-center justify-between gap-4 border border-line shadow-xs">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<ShieldAlert className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">Strict Attendance Rule</p>
						<p className="text-xs text-fg-muted mt-0.5">Automatically mark employees as Absent or Half Day based on total hours worked at checkout.</p>
					</div>
				</div>
				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-line-strong'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/policies/strict-attendance', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['strict-attendance-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-surface transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="bg-surface rounded-xl p-6 space-y-6 border border-line shadow-xs">
						<div>
							<p className="text-[13px] font-semibold text-fg">Hour Thresholds</p>
							<p className="text-xs text-fg-muted mt-0.5">Define minimum hours required for attendance markers</p>
						</div>

						<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
							{/* Absent Threshold */}
							<div className="border border-line rounded-xl p-5 bg-surface-2 flex flex-col gap-4">
								<div className="flex justify-between items-start">
									<div>
										<p className="text-sm font-semibold text-fg">Absent Threshold</p>
										<p className="text-xs text-fg-muted mt-1">Minimum hours to avoid Full Day LOP</p>
									</div>
									<div className="bg-red-100 text-red-600 px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide">ABSENT</div>
								</div>

								<div className="flex items-center gap-3">
									<Input type="number" min={0} step={0.5} value={form.absentThreshold}
										onChange={e => set('absentThreshold', parseFloat(e.target.value) || 0)}
										className="w-20 px-3 py-1.5 border border-line rounded-lg text-sm font-semibold text-fg text-center bg-surface shadow-sm" />
									<span className="text-xs text-fg-2 font-medium">If work &lt; {form.absentThreshold}h</span>
								</div>
							</div>

							{/* Half Day Threshold */}
							<div className="border border-line rounded-xl p-5 bg-surface-2 flex flex-col gap-4">
								<div className="flex justify-between items-start">
									<div>
										<p className="text-sm font-semibold text-fg">Half Day Threshold</p>
										<p className="text-xs text-fg-muted mt-1">Minimum hours to avoid Half Day LOP</p>
									</div>
									<div className="bg-amber-100 text-amber-600 px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide">HALF DAY</div>
								</div>

								<div className="flex items-center gap-3">
									<Input type="number" min={0} step={0.5} value={form.halfDayThreshold}
										onChange={e => set('halfDayThreshold', parseFloat(e.target.value) || 0)}
										className="w-20 px-3 py-1.5 border border-line rounded-lg text-sm font-semibold text-fg text-center bg-surface shadow-sm" />
									<span className="text-xs text-fg-2 font-medium">If work &lt; {form.halfDayThreshold}h</span>
								</div>
							</div>
						</div>

						<div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 flex gap-3 text-xs text-fg-2">
							<Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
							<div className="space-y-1">
								<p className="font-semibold text-indigo-900 mb-1">Logic Summary</p>
								<p>• Works <strong>less than {form.absentThreshold} hours</strong> = Full Day LOP (Absent)</p>
								<p>• Works <strong>between {form.absentThreshold} and {form.halfDayThreshold} hours</strong> = Half Day LOP</p>
								<p>• Works <strong>{form.halfDayThreshold} hours or more</strong> = Present</p>
							</div>
						</div>
					</div>

					<div className="flex justify-end pt-4">
						<Button
							onClick={() => mutation.mutate()}
							disabled={mutation.isPending}
							loading={mutation.isPending}
							icon={<Save className="w-4 h-4" />}
							label={mutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Policy'}
							className='text-white'
						/>
					</div>
				</>
			)}
		</div>
	);
}

// ── Unapproved Leave Policy Panel ───────────────────────────────────────────
function UnapprovedLeavePanel() {
	const qc = useQueryClient();
	const [saved, setSaved] = useState(false);
	const [form, setForm] = useState({
		enabled: false,
		multiplier: 1.0,
	});

	const { data, isLoading } = useQuery({
		queryKey: ['unapproved-leave-policy'],
		queryFn: () => api.get('/payroll/policies/unapproved-leave').then(r => r.data.data || r.data),
	});

	useEffect(() => {
		if (data) setForm({
			enabled: data.enabled ?? false,
			multiplier: data.multiplier ?? 1.0,
		});
	}, [data]);

	const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

	const mutation = useMutation({
		mutationFn: () => api.patch('/payroll/policies/unapproved-leave', form),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ['unapproved-leave-policy'] });
			setSaved(true);
			setTimeout(() => setSaved(false), 3000);
			toast.success('Unapproved Leave Policy saved successfully!');
		},
		onError: (err: any) => {
			toast.error(err.response?.data?.message || 'Failed to save policy');
		}
	});

	if (isLoading) return <div className="h-48 bg-surface-3 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-surface rounded-xl p-5 flex items-center justify-between gap-4 border border-line shadow-xs">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<CalendarMinus className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">Unapproved Leave Penalty</p>
						<p className="text-xs text-fg-muted mt-0.5">Apply an extra penalty multiplier for unapproved absences.</p>
					</div>
				</div>

				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-line-strong'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/policies/unapproved-leave', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['unapproved-leave-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-surface transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="bg-surface rounded-xl p-6 space-y-6 border border-line shadow-xs">
						<div className="flex flex-col sm:flex-row gap-6">
							<div className="flex-1 space-y-3">
								<div>
									<label className="text-[13px] font-semibold text-fg block mb-1">Deduction Multiplier</label>
									<p className="text-xs text-fg-muted">Configure how much an unapproved absence deducts from salary</p>
								</div>

								<div className="relative w-32 mt-2">
									<Input type="number" min={1.0} step={0.1} value={form.multiplier}
										onChange={e => set('multiplier', parseFloat(e.target.value) || 1.0)}
										className="pl-4 pr-8 py-2 border border-line rounded-lg text-sm font-semibold text-fg focus:outline-none focus:border-brand-500 shadow-sm" />
									<span className="absolute right-4 top-1/2 -translate-y-1/2 text-fg-subtle font-semibold text-xs">X</span>
								</div>
							</div>

							<div className="flex-1 bg-indigo-50/50 border border-indigo-100 rounded-xl p-5 flex flex-col justify-center">
								<div className="flex items-center gap-2 mb-2">
									<Info className="w-4 h-4 text-indigo-500" />
									<p className="text-xs font-semibold text-indigo-900">How it works</p>
								</div>
								<p className="text-[11px] text-fg-2 leading-relaxed">
									By default, an absent day reduces the Gross Salary by 1 day (1.0X). <br />
									If you set this to 1.5X, an extra 0.5X penalty will be added to the employee's Deductions.
								</p>
							</div>
						</div>
					</div>

					<div className="flex justify-end pt-4">
						<Button
							onClick={() => mutation.mutate()}
							disabled={mutation.isPending}
							loading={mutation.isPending}
							icon={<Save className="w-4 h-4" />}
							label={mutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Policy'}
							className='text-white'
						/>
					</div>
				</>
			)}
		</div>
	);
}



// ── Late Deduction Panel ──────────────────────────────────────────────────────
function LateDeductionPanel() {
	const qc = useQueryClient();
	const [saved, setSaved] = useState(false);
	const [form, setForm] = useState({
		enabled: false, graceLateCount: 3,
		deductionMethod: 'PERCENT_BASIC', ratePercent: 1,
		fixedAmount: 0, halfDayAfterN: 2, maxDeductionPercent: 0,
	});

	const { data, isLoading } = useQuery({
		queryKey: ['late-deduction-policy'],
		queryFn: () => api.get('/payroll/late-deduction-policy').then(r => r.data.data || r.data),
	});

	useEffect(() => {
		if (data) setForm({
			enabled: data.enabled ?? false,
			graceLateCount: data.graceLateCount ?? 3,
			deductionMethod: data.deductionMethod ?? 'PERCENT_BASIC',
			ratePercent: data.ratePercent ?? 1,
			fixedAmount: data.fixedAmount ?? 0,
			halfDayAfterN: data.halfDayAfterN ?? 2,
			maxDeductionPercent: data.maxDeductionPercent ?? 0,
		});
	}, [data]);

	const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

	const mutation = useMutation({
		mutationFn: () => api.patch('/payroll/late-deduction-policy', form),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['late-deduction-policy'] }); setSaved(true); setTimeout(() => setSaved(false), 3000); },
	});

	const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	const ic = " bg-surface";

	// Live example
	const exBasic = 30000, exLate = 5;
	const deductible = Math.max(0, exLate - form.graceLateCount);
	let exDed = 0;
	if (form.enabled && deductible > 0) {
		if (form.deductionMethod === 'PERCENT_BASIC') exDed = Math.round(exBasic * deductible * form.ratePercent / 100 * 100) / 100;
		else if (form.deductionMethod === 'PER_LATE_FIXED') exDed = deductible * form.fixedAmount;
		else if (form.deductionMethod === 'HALF_DAY_AFTER') exDed = Math.round(Math.floor(deductible / form.halfDayAfterN) * 0.5 * (exBasic / 26) * 100) / 100;
		if (form.maxDeductionPercent > 0) exDed = Math.min(exDed, exBasic * form.maxDeductionPercent / 100);
	}

	if (isLoading) return <div className="h-48 bg-surface-3 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-surface rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<AlertTriangle className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">Late Deduction Policy</p>
						<p className="text-xs text-fg-muted mt-0.5">Deduct from salary when employee is late beyond grace period</p>
					</div>
				</div>
				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-line-strong'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/late-deduction-policy', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['late-deduction-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-surface transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
						{/* First Section */}
						<div className="space-y-6">
							{/* Grace & Cap in one row */}
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								{/* Grace period */}
								<div className="bg-surface rounded-xl p-5 border border-line flex flex-col justify-between">
									<div>
										<p className="text-[11px] font-semibold text-fg-subtle uppercase tracking-widest mb-3">Grace Period</p>
										<div className="flex items-center gap-3">
											<Input type="number" min={0} max={31} value={form.graceLateCount}
												onChange={e => set('graceLateCount', parseInt(e.target.value) || 0)}
												className="w-16 px-2 py-1.5 rounded-md text-sm text-center font-semibold text-fg focus:outline-none focus:border-brand-500 bg-surface-2 border border-line" />
											<span className="text-sm font-medium text-fg-2">Lates / Month</span>
										</div>
									</div>
									<p className="text-[11px] text-fg-muted leading-relaxed bg-surface-2/80 px-3 py-2 rounded-lg border border-line mt-4">
										First <strong className="text-fg">{form.graceLateCount}</strong> lates are completely free.
									</p>
								</div>

								{/* Cap */}
								<div className="bg-surface rounded-xl p-5 border border-line flex flex-col justify-between">
									<div>
										<p className="text-[11px] font-semibold text-fg-subtle uppercase tracking-widest mb-3">
											Max Deduction Cap <span className="font-medium text-fg-subtle/80 normal-case ml-1">(0 = No Cap)</span>
										</p>
										<div className="flex items-center gap-3">
											<div className="relative">
												<Input type="number" min={0} max={100} step={1} value={form.maxDeductionPercent}
													onChange={e => set('maxDeductionPercent', parseFloat(e.target.value) || 0)}
													className="w-16 pl-3 pr-6 py-1.5 rounded-md text-sm text-center font-semibold text-fg focus:outline-none focus:border-brand-500 bg-surface-2 border border-line" />
												<span className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-subtle font-medium text-xs">%</span>
											</div>
											<span className="text-sm font-medium text-fg-2">of Basic</span>
										</div>
									</div>
									<p className="text-[11px] text-fg-muted leading-relaxed bg-surface-2/80 px-3 py-2 rounded-lg border border-line mt-4">
										Hard limit on maximum penalty per month.
									</p>
								</div>
							</div>

							{/* Method */}
							<div className="bg-surface rounded-xl p-6 border border-line space-y-4">
								<p className="text-[13px] font-semibold text-fg">Deduction Method & Rate</p>

								<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
									{[
										{ id: 'PERCENT_BASIC', label: '% of Basic', desc: 'Percentage based' },
										{ id: 'PER_LATE_FIXED', label: 'Fixed Amount', desc: 'Flat ₹ deduction' },
										{ id: 'HALF_DAY_AFTER', label: 'Half-Day LOP', desc: 'Every N lates' },
									].map(opt => {
										const active = form.deductionMethod === opt.id;
										return (
											<label key={opt.id} className={`relative overflow-hidden flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all duration-200 ${active ? 'border-indigo-400 bg-indigo-50/30' : 'border-line bg-surface hover:border-line'}`}>
												<Input type="radio" name="dmethod" value={opt.id} checked={active}
													onChange={() => set('deductionMethod', opt.id)} className="sr-only" />

												<div className="mt-0.5">
													<div className={`w-4 h-4 rounded-full border-[2px] p-0.5 flex items-center justify-center ${active ? 'border-indigo-600' : 'border-line-strong'}`}>
														{active && <div className="w-2 h-2 rounded-full bg-brand-600" />}
													</div>
												</div>

												<div>
													<p className={`text-[12px] font-semibold ${active ? 'text-fg' : 'text-fg-2'}`}>{opt.label}</p>
													<p className={`text-[10px] mt-0.5 ${active ? 'text-fg-2' : 'text-fg-muted'}`}>{opt.desc}</p>
												</div>
											</label>
										)
									})}
								</div>

								<div className="mt-4 p-4 bg-indigo-50/30 rounded-xl border border-indigo-100/50 flex flex-col gap-3">
									<div className="flex items-center gap-2">
										<Info className="w-4 h-4 text-indigo-500" />
										<p className="text-xs font-semibold text-indigo-900">Configuration</p>
									</div>
									<div className="flex items-center flex-wrap gap-2 text-[12px] text-fg-2 font-medium">
										{form.deductionMethod === 'PERCENT_BASIC' && (
											<>
												<span>Deduct</span>
												<div className="relative">
													<Input type="number" min={0.1} max={100} step={0.1} value={form.ratePercent}
														onChange={e => set('ratePercent', parseFloat(e.target.value) || 0)}
														className="w-16 pl-2 pr-6 py-1 rounded border border-line bg-surface text-center font-semibold" />
													<span className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-subtle text-xs">%</span>
												</div>
												<span>of basic salary per late mark.</span>
											</>
										)}
										{form.deductionMethod === 'PER_LATE_FIXED' && (
											<>
												<span>Deduct exactly</span>
												<div className="relative">
													<span className="absolute left-2 top-1/2 -translate-y-1/2 text-fg-subtle">₹</span>
													<Input type="number" min={0} step={50} value={form.fixedAmount}
														onChange={e => set('fixedAmount', parseFloat(e.target.value) || 0)}
														className="w-20 pl-5 pr-2 py-1 rounded border border-line bg-surface text-center font-semibold" />
												</div>
												<span>per late mark.</span>
											</>
										)}
										{form.deductionMethod === 'HALF_DAY_AFTER' && (
											<>
												<span>For every</span>
												<Input type="number" min={1} max={10} step={1} value={form.halfDayAfterN}
													onChange={e => set('halfDayAfterN', parseInt(e.target.value) || 1)}
													className="w-14 px-2 py-1 rounded border border-line bg-surface text-center font-semibold" />
												<span>lates, deduct 0.5 LOP day.</span>
											</>
										)}
									</div>
								</div>
							</div>
						</div>

						{/* Second Section */}
						<div className="space-y-6">
							{/* Live example */}
							<div className="bg-surface rounded-xl p-6 border border-line flex flex-col shadow-sm">
								<div className="flex justify-between items-start mb-4">
									<div>
										<p className="text-[13px] font-semibold text-indigo-700 flex items-center gap-1.5">Live Example Preview</p>
										<p className="text-[10px] font-medium text-fg-subtle mt-0.5">
											Basic: ₹30,000 &middot; {exLate} late marks this month
										</p>
									</div>
									<Eye className="w-4 h-4 text-fg-subtle shrink-0 ml-2" />
								</div>

								<div className="grid grid-cols-3 gap-2 text-center mb-5">
									<div className="border border-line rounded-xl py-3 px-1 flex flex-col justify-center bg-surface shadow-sm">
										<p className="text-[15px] font-semibold text-indigo-900">{exLate}</p>
										<p className="text-[10px] font-medium text-fg-muted mt-0.5">Total Lates</p>
									</div>
									<div className="border border-line rounded-xl py-3 px-1 flex flex-col justify-center bg-surface-2 shadow-sm">
										<p className="text-[15px] font-semibold text-fg-2">{Math.min(form.graceLateCount, exLate)}</p>
										<p className="text-[10px] font-medium text-fg-muted mt-0.5">Grace (free)</p>
									</div>
									<div className="border border-line rounded-xl py-3 px-1 flex flex-col justify-center bg-surface shadow-sm">
										<p className={`text-[15px] font-semibold ${deductible > 0 ? 'text-amber-600' : 'text-fg-subtle'}`}>{deductible}</p>
										<p className="text-[10px] font-medium text-fg-muted mt-0.5">Deductible</p>
									</div>
								</div>

								<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-line pt-4 gap-4">
									<div>
										<p className="text-[11px] font-semibold text-fg mb-0.5">Late Deduction</p>
										<p className="text-xl font-semibold text-red-500">{INR(exDed)}</p>
									</div>
									<div className="text-left sm:text-right space-y-1 bg-surface-2 px-3 py-2 rounded-lg border border-line w-full sm:w-auto">
										<p className="text-[10px] font-medium text-fg-muted">Gross Basic: {INR(exBasic)}</p>
										<p className="text-[11px] font-medium text-fg-muted">After Late Ded: <span className="text-emerald-600 font-semibold">{INR(exBasic - exDed)}</span></p>
										{form.maxDeductionPercent > 0 && exDed >= exBasic * form.maxDeductionPercent / 100 && (
											<p className="text-[10px] text-amber-600 font-semibold">Cap applied ✓</p>
										)}
									</div>
								</div>

								{deductible === 0 && (
									<p className="text-[10px] text-emerald-600 font-medium text-center mt-5 bg-emerald-50/50 py-1.5 px-2 rounded border border-emerald-100/50">
										Within grace period — no deduction applied
									</p>
								)}
							</div>
						</div>
					</div>

					<div className="flex justify-end pt-4">
						<Button
							onClick={() => mutation.mutate()}
							disabled={mutation.isPending}
							loading={mutation.isPending}
							icon={<Save className="w-4 h-4" />}
							label={mutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Policy'}
							className='text-white'
						/>
					</div>
				</>
			)}
		</div>
	);
}


// ── PF Settings Panel ─────────────────────────────────────────────────────────
function PfSettingsPanel() {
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
		<div className="rounded-xl overflow-hidden mx-auto pb-0 space-y-0 border-none">
			<div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 border-b border-line bg-surface gap-4 rounded-xl  border mb-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Users className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">PF & ESI Registrations</p>
						<p className="text-xs text-fg-muted mt-0.5">Manage employee statutory compliance and voluntary contributions.</p>
					</div>
				</div>
				<div className="relative">
					<Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
					<Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee..."
						className="pl-9 pr-4 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 w-full sm:w-64 bg-surface-2" />
				</div>
			</div>

			<div className="divide-y divide-line bg-surface rounded-xl overflow-hidden">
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

						<div key={emp.id} className={`p-4 transition-colors ${isEditing ? 'bg-brand-50/30' : 'hover:bg-surface-2/50'}`}>
							<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
								<div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
									<img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt=""
										className="w-10 h-10 rounded-full object-cover border border-line shadow-sm shrink-0" />
									<div className="min-w-0">
										<p className="text-sm font-semibold text-fg flex flex-wrap items-center gap-2">
											<span className="truncate">{emp.firstName} {emp.lastName}</span>
											{mandatory && <span className="text-[9px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold shrink-0">PF Mandatory</span>}
										</p>
										<div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-fg-muted font-medium">
											<span>{emp.department?.name || 'No Dept'}</span>
											<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
											<span>Gross: {INR(emp.grossSalary)}</span>
											<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
											<span className={`${isOptedIn ? 'text-emerald-600' : 'text-fg-subtle'}`}>
												{isOptedIn ? 'PF Active' : 'PF Opted Out'}
											</span>
											<span className="w-1 h-1 bg-line-strong rounded-full shrink-0"></span>
											<span className={`${isEsiOptedIn ? 'text-blue-600' : 'text-fg-subtle'}`}>
												{isEsiOptedIn ? 'ESI Active' : 'ESI Opted Out'}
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
									}} className="px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50 rounded-lg transition-colors border border-transparent hover:border-brand-200 self-start sm:self-auto shrink-0">
										Edit Settings
									</button>
								)}
							</div>

							{isEditing && (
								<div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
									<div className="bg-surface rounded-xl w-full max-w-2xl shadow-xl animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col overflow-hidden">
										<div className="flex items-center justify-between p-5 sm:p-6 pb-4 sm:pb-5 border-b border-line shrink-0">
											<h3 className="text-lg font-semibold text-fg">Edit Settings for {emp.firstName}</h3>
											<button onClick={() => setEditId(null)} className="p-2 hover:bg-surface-3 rounded-full text-fg-muted transition-colors">
												<X className="w-5 h-5" />
											</button>
										</div>
										<div className="p-5 sm:p-6 overflow-y-auto">
											<div className="grid grid-cols-1 md:grid-cols-2 gap-8">
												{/* Column 1: Financials */}
												<div className="space-y-4">
													<div>
														<p className="text-xs font-semibold text-fg uppercase tracking-wide mb-3">Contributions</p>
														<div className="space-y-3">
															<div className="flex items-center justify-between p-3 border border-line bg-surface-2 rounded-lg">
																<div>
																	<p className="text-sm font-semibold text-fg">PF Opt-In</p>
																	<p className="text-[10px] text-fg-muted mt-0.5">Deduct standard 12% PF</p>
																</div>
																<button onClick={() => setEditForm((f: any) => ({ ...f, pfOptIn: !f.pfOptIn }))}
																	className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editForm.pfOptIn ? 'bg-brand-500' : 'bg-line-strong'}`}>
																	<span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-surface transition-transform ${editForm.pfOptIn ? 'translate-x-5' : 'translate-x-1'}`} />
																</button>
															</div>

															<div className="flex items-center justify-between p-3 border border-line bg-surface-2 rounded-lg">
																<div>
																	<p className="text-sm font-semibold text-fg">ESI Opt-In</p>
																	<p className="text-[10px] text-fg-muted mt-0.5">Deduct standard ESI (0.75% emp / 3.25% employer)</p>
																</div>
																<button onClick={() => setEditForm((f: any) => ({ ...f, esiOptIn: !f.esiOptIn }))}
																	className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editForm.esiOptIn ? 'bg-brand-500' : 'bg-line-strong'}`}>
																	<span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-surface transition-transform ${editForm.esiOptIn ? 'translate-x-5' : 'translate-x-1'}`} />
																</button>
															</div>
														</div>
													</div>
													<div>
														<label className="block text-xs font-semibold text-fg-2 mb-1">Voluntary PF (VPF) Amount</label>
														<div className="relative">
															<span className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle text-sm">₹</span>
															<Input type="number" min={0} value={editForm.vpfAmount || ''}
																onChange={e => setEditForm((f: any) => ({ ...f, vpfAmount: parseFloat(e.target.value) || 0 }))}
																className="w-full pl-7 pr-3 py-2 border border-line-strong rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" placeholder="0" />
														</div>
														<p className="text-[10px] text-fg-subtle mt-1">Extra fixed amount deducted per month.</p>
													</div>
												</div>

												{/* Column 2: Gov IDs */}
												<div className="space-y-4">
													<p className="text-xs font-semibold text-fg uppercase tracking-wide mb-3">Statutory Registrations</p>
													<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
														<div className="sm:col-span-1">
															<label className="block text-[10px] font-semibold text-fg-muted uppercase mb-1">UAN Number</label>
															<Input type="text" value={editForm.uanNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, uanNumber: e.target.value }))}
																placeholder="100XXXXXXXXX" />
														</div>
														<div className="sm:col-span-1">
															<label className="block text-[10px] font-semibold text-fg-muted uppercase mb-1">PF Account</label>
															<Input type="text" value={editForm.pfAccountNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, pfAccountNumber: e.target.value }))}
																placeholder="MH/BAN/XXXX/XXX" />
														</div>
														<div className="col-span-1 sm:col-span-2">
															<label className="block text-[10px] font-semibold text-fg-muted uppercase mb-1">ESI Number / IP Number</label>
															<Input type="text" value={editForm.esiNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, esiNumber: e.target.value }))}
																placeholder="3100XXXXXX000XXXX" />
														</div>
													</div>
												</div>
											</div>
										</div>

										<div className="p-5 sm:p-6 pt-4 sm:pt-5 border-t border-line flex flex-col-reverse sm:flex-row justify-end gap-3 shrink-0 bg-surface-2/50">
											<button onClick={() => setEditId(null)} className="px-5 py-2 text-sm font-semibold text-fg-2 bg-surface border border-line hover:bg-surface-2 hover:border-line-strong rounded-lg transition-colors w-full sm:w-auto shadow-sm">
												Cancel
											</button>
											<Button
												onClick={() => mutation.mutate({ id: emp.id, form: editForm })}
												disabled={mutation.isPending}
												loading={mutation.isPending}
												icon={<Check className="w-4 h-4 shrink-0" />}
												label={mutation.isPending ? 'Saving...' : 'Save Settings'}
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

// ── Overtime Policy Panel ───────────────────────────────────────────────────
function OvertimePanel() {
	const qc = useQueryClient();
	const [saved, setSaved] = useState(false);

	const { data, isLoading } = useQuery({
		queryKey: ['overtime-policy'],
		queryFn: () => api.get('/overtime/policy').then(r => r.data.data || r.data),
	});

	const [form, setForm] = useState({
		enabled: false,
		thresholdHours: 2,
	});

	useEffect(() => {
		if (data) {
			setForm({
				enabled: data.enabled ?? false,
				thresholdHours: data.thresholdHours ?? 2,
			});
		}
	}, [data]);

	const mutation = useMutation({
		mutationFn: () => api.put('/overtime/policy', form),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ['overtime-policy'] });
			setSaved(true);
			setTimeout(() => setSaved(false), 3000);
			toast.success('Overtime Policy saved');
		},
		onError: (e: any) => {
			toast.error(e.response?.data?.message || 'Failed to save');
		},
	});

	if (isLoading) return <div className="h-48 bg-surface-3 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-surface rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Clock className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">Overtime Policy</p>
						<p className="text-xs text-fg-muted mt-0.5">Configure threshold for automatic overtime tracking based on shift times.</p>
					</div>
				</div>

				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-line-strong'}`} onClick={() => setForm(f => ({ ...f, enabled: !f.enabled }))}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-surface transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="bg-surface rounded-xl p-6 space-y-6">
						<div className="flex flex-col sm:flex-row gap-6">
							<div className="flex-1 space-y-3">
								<div>
									<label className="text-[13px] font-semibold text-fg block mb-1">Threshold Hours</label>
									<p className="text-xs text-fg-muted">Count overtime only after this many hours past the shift duration.</p>
								</div>

								<div className="relative w-32 mt-2">
									<Input type="number" min={0} step={0.5} value={form.thresholdHours}
										onChange={e => setForm(f => ({ ...f, thresholdHours: parseFloat(e.target.value) || 0 }))}
										className="pl-4 pr-12 py-2 border border-line rounded-lg text-sm font-semibold text-fg focus:outline-none focus:border-brand-500 shadow-sm" />
									<span className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-subtle font-semibold text-xs">hours</span>
								</div>
							</div>

							<div className="flex-1 bg-indigo-50/50 border border-indigo-100 rounded-xl p-5 flex flex-col justify-center">
								<div className="flex items-center gap-2 mb-2">
									<Info className="w-4 h-4 text-indigo-500" />
									<p className="text-xs font-semibold text-indigo-900">How it works</p>
								</div>
								<p className="text-[11px] text-fg-2 leading-relaxed">
									If an employee's total tracked hours exceeds their shift minimum hours plus the threshold set below, an overtime request will be automatically created and sent to their manager at the end of the day.
								</p>
							</div>
						</div>
					</div>

					<div className="flex justify-end pt-4">
						<Button
							onClick={() => mutation.mutate()}
							disabled={mutation.isPending}
							loading={mutation.isPending}
							icon={<Save className="w-4 h-4" />}
							label={mutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Policy'}
							className='text-white'
						/>
					</div>
				</>
			)}
		</div>
	);
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function PayrollSettingsPage() {
	const { canManagePayrollSettings, loading } = useEffectiveRole();
	const router = useRouter();
	// Salary templates live on the V2 page (/payroll/templates); the tab below links there.
	const [tab, setTab] = useState<'pf' | 'statutory' | 'late' | 'minhours' | 'overtime' | 'strict' | 'unapproved'>('pf');

	if (!loading && !canManagePayrollSettings) redirect('/404');


	return (
		<div>
			<Topbar title="Payroll Settings" breadcrumb={['Finance', 'Payroll']} />
			<div className="px-5 py-4 space-y-4">
				<Link href="/payroll" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg-2">
					<ArrowLeft className="w-4 h-4" /> Back to Payroll
				</Link>

				<div className="flex border-b border-line mb-6 overflow-x-auto hide-scrollbar">
					{[{ id: 'templates', label: 'Salary Templates', icon: Settings }, { id: 'pf', label: 'PF / ESI Settings', icon: Users }, { id: 'statutory', label: 'Statutory Rules', icon: Shield }, { id: 'late', label: 'Late Deduction', icon: AlertTriangle }, { id: 'minhours', label: 'Min Hours', icon: Clock }, { id: 'overtime', label: 'Overtime', icon: Clock }, { id: 'strict', label: 'Strict Attendance', icon: ShieldAlert }, { id: 'unapproved', label: 'Unapproved Leaves', icon: CalendarMinus }].map(t => (
						<button
							key={t.id}
							onClick={() => (t.id === 'templates' ? router.push('/payroll/templates') : setTab(t.id as any))}
							className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 transition-colors whitespace-nowrap ${tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-fg-muted hover:text-fg-2 hover:border-line-strong'}`}
						>
							<t.icon className="w-4 h-4 shrink-0" />
							{t.label}
						</button>
					))}
				</div>

				{tab === 'pf' && <PfSettingsPanel />}
				{tab === 'statutory' && <StatutoryConfigPanel />}
				{tab === 'late' && <LateDeductionPanel />}
				{tab === 'minhours' && <MinHoursPanel />}
				{tab === 'overtime' && <OvertimePanel />}
				{tab === 'strict' && <StrictAttendancePanel />}
				{tab === 'unapproved' && <UnapprovedLeavePanel />}

			</div>

		</div>
	);
}