'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import UpgradeGate from '@/components/ui/UpgradeGate';
import {
	ArrowLeft, Plus, Pencil, Trash2, Save, X, Check,
	GripVertical, AlertTriangle, Users, Settings, ChevronDown, ChevronRight,
	Zap, Info, Clock, Search, CalendarMinus, ShieldAlert,
	Shield, Calendar, CheckCircle2, Sigma, Eye, Layers, Sliders
} from 'lucide-react';
import { redirect, useRouter } from 'next/navigation';
import { getAvatarUrl } from '@/lib/utils';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { Button } from '@/components/common/Button';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const TEMPLATE_TYPES = [
	{ value: 'FULL_TIME_NO_PF', label: 'Full Time — No PF', color: 'bg-blue-100 text-blue-700' },
	{ value: 'FULL_TIME_PF', label: 'Full Time — With PF', color: 'bg-emerald-100 text-emerald-700' },
	{ value: 'CONTRACTUAL', label: 'Contractual', color: 'bg-amber-100 text-amber-700' },
	{ value: 'INTERNSHIP', label: 'Internship', color: 'bg-purple-100 text-purple-700' },
	{ value: 'CUSTOM', label: 'Custom', color: 'bg-gray-100 text-gray-600' },
];

const CALC_TYPES = [
	{ value: 'pct_ctc', label: '% of CTC (monthly gross)' },
	{ value: 'pct_basic', label: '% of Basic' },
	{ value: 'fixed', label: 'Fixed ₹ amount' },
	{ value: 'remainder', label: 'Remainder (auto-balance)' },
	{ value: 'slab', label: 'Slab-based (Prof. Tax)' },
];

const PTAX_SLABS = [
	{ upto: '₹10,000', amount: 'Nil' },
	{ upto: '₹15,000', amount: '₹110' },
	{ upto: '₹25,000', amount: '₹130' },
	{ upto: '₹40,000', amount: '₹150' },
	{ upto: 'Above', amount: '₹200' },
];

const ic = "";

// ── Component Row ─────────────────────────────────────────────────────────────
function ComponentRow({ comp, onUpdate, onDelete }: any) {
	const [open, setOpen] = useState(false);

	return (
		<div className={`border rounded-xl ${comp.componentType === 'EARNING' ? 'border-emerald-200 bg-emerald-50/30' : 'border-red-200 bg-red-50/30'} shadow-sm transition-all hover:shadow-md mb-3`}>
			<div className="flex items-center justify-between px-4 py-3 border-b border-gray-100/60 bg-white/40 rounded-t-xl">
				<div className="flex items-center gap-3 flex-1">
					<GripVertical className="w-4 h-4 text-gray-400 cursor-move shrink-0" />
					<div className="relative group flex items-center max-w-[220px] w-full">
						<Input value={comp.name} onChange={e => onUpdate({ ...comp, name: e.target.value })}
							placeholder="Component name"
							className="w-full pl-2 pr-7 py-1.5 border border-gray-200 hover:border-brand-400 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 rounded-md text-sm font-bold text-gray-800 bg-white focus:outline-none" />
						<Pencil className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity" />
					</div>
					{comp.isMandatory && <span className="text-[10px] uppercase font-bold text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded shrink-0">Required</span>}
				</div>
				<div className="flex items-center gap-1 shrink-0 ml-2">
					<button onClick={() => setOpen(o => !o)} className="p-1.5 hover:bg-white rounded-md text-gray-500 transition-colors shadow-sm bg-white/50 border border-transparent hover:border-gray-200">
						{open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
					</button>
					{!comp.isMandatory && (
						<button onClick={onDelete} className="p-1.5 hover:bg-red-50 rounded-md text-gray-400 hover:text-red-500 transition-colors">
							<Trash2 className="w-4 h-4" />
						</button>
					)}
				</div>
			</div>

			<div className={`px-4 py-3 flex items-start gap-4 ${!open ? 'rounded-b-xl' : ''}`}>
				<div className="flex-1 min-w-0">
					<label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Calculation Type</label>
					<Select
						value={comp.calcType}
						onChange={val => onUpdate({ ...comp, calcType: val })}
						options={(comp.componentType === 'EARNING' ? CALC_TYPES.filter(c => c.value !== 'slab') : CALC_TYPES.filter(c => c.value !== 'remainder')).map(ct => ({ value: ct.value, label: ct.label }))}
					/>
				</div>

				{comp.calcType !== 'remainder' && comp.calcType !== 'slab' && (
					<div className="w-32 shrink-0">
						<label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Value</label>
						<div className="relative">
							<Input type="number" min={0} step={comp.calcType.includes('pct') ? 1 : 100}
								value={comp.calcValue || ''}
								onChange={e => onUpdate({ ...comp, calcValue: parseFloat(e.target.value) || 0 })}
								className="pr-8 shadow-sm bg-white"
								placeholder="0" />
							<span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400">{comp.calcType.includes('pct') ? '%' : '₹'}</span>
						</div>
					</div>
				)}

				{comp.calcType === 'slab' && (
					<div className="w-32 shrink-0 flex items-end pb-0.5 h-[56px]">
						<span className="text-xs text-violet-700 font-bold bg-violet-100 px-3 py-2 rounded-xl w-full text-center">Slab table</span>
					</div>
				)}
				{comp.calcType === 'remainder' && (
					<div className="w-32 shrink-0 flex items-end pb-0.5 h-[56px]">
						<span className="text-xs text-gray-500 font-bold bg-gray-100 px-3 py-2 rounded-xl w-full text-center italic border border-gray-200">Auto Remainder</span>
					</div>
				)}
			</div>

			{comp.componentType === 'EARNING' && (
				<div className={`px-4 pb-3 flex items-center gap-6 ${!open ? 'rounded-b-xl' : ''}`}>
					<span className="text-gray-500 text-[10px] uppercase font-bold tracking-wider w-28 shrink-0">Statutory Rules</span>
					<label className="flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
						<Input type="checkbox" checked={!!comp.includeInPFWage}
							onChange={e => onUpdate({ ...comp, includeInPFWage: e.target.checked })} className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4" />
						Include in PF Wage
					</label>
					<label className="flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
						<Input type="checkbox" checked={!!comp.includeInESIWage}
							onChange={e => onUpdate({ ...comp, includeInESIWage: e.target.checked })} className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4" />
						Include in ESI Wage
					</label>
				</div>
			)}

			{open && (
				<div className="px-5 py-4 bg-white/80 border-t border-gray-100 flex flex-col gap-4 text-sm shadow-inner rounded-b-xl">
					<div className="flex items-center gap-3">
						<label className="text-gray-500 font-medium text-xs w-28">Component Type</label>
						<div className="w-48">
							<Select
								value={comp.componentType}
								onChange={val => onUpdate({ ...comp, componentType: val, calcType: val === 'DEDUCTION' && comp.calcType === 'remainder' ? 'fixed' : comp.calcType })}
								options={[{ value: 'EARNING', label: 'Earning' }, { value: 'DEDUCTION', label: 'Deduction' }]}
							/>
						</div>
					</div>
					<div className="flex items-center gap-3">
						<label className="text-gray-500 font-medium text-xs w-28">Component Code</label>
						<Input value={comp.code} onChange={e => onUpdate({ ...comp, code: e.target.value.toLowerCase().replace(/\s+/g, '_') })}
							placeholder="code_name" className={`${ic} font-mono w-48 py-1.5 text-xs bg-gray-50`} />
					</div>
					<div className="flex items-center gap-6">
						<label className="flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
							<Input type="checkbox" checked={comp.showInPayslip !== false}
								onChange={e => onUpdate({ ...comp, showInPayslip: e.target.checked })} className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4" />
							Show in payslip
						</label>
						<label className="flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
							<Input type="checkbox" checked={!!comp.isActive}
								onChange={e => onUpdate({ ...comp, isActive: e.target.checked })} className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4" />
							Active
						</label>
						<div className="flex items-center gap-2">
							<span className="text-gray-500 text-xs font-medium">Sort Order</span>
							<Input type="number" value={comp.sortOrder ?? 0}
								onChange={e => onUpdate({ ...comp, sortOrder: parseInt(e.target.value) || 0 })}
								className="w-16 px-2 py-1 border border-gray-300 rounded-md text-xs text-center" />
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

// ── Toggle Component ──────────────────────────────────────────────────────────
function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
	return (
		<button
			type="button"
			onClick={() => onChange(!value)}
			className={`relative rounded-full transition-colors duration-200 flex-shrink-0 ${value ? 'bg-brand-500' : 'bg-gray-300'}`}
			style={{ width: 32, height: 18 }}
		>
			<span
				className="absolute left-0 top-0.5 bg-white rounded-full shadow-sm transition-transform duration-200"
				style={{ width: 14, height: 14, transform: value ? 'translateX(16px)' : 'translateX(2px)' }}
			/>
		</button>
	);
}

// ── Template Editor ───────────────────────────────────────────────────────────
function TemplateEditor({ template, onClose }: any) {
	const qc = useQueryClient();
	const isNew = !template?.id;

	const [form, setForm] = useState({
		name: template?.name || '',
		description: template?.description || '',
		templateType: template?.templateType || 'FULL_TIME_NO_PF',
		pfEnabled: template?.pfEnabled ?? false,
		pfRate: template?.pfRate ?? 12,
		pfAdminCharge: template?.pfAdminCharge ?? 0.5,
		esiEnabled: template?.esiEnabled ?? false,
		profTaxEnabled: template?.profTaxEnabled ?? true,
		profTaxSlab: template?.profTaxSlab ?? true,
		profTaxFixed: template?.profTaxFixed ?? 0,
	});

	const initComponents = () => {
		if (template?.components?.length) return template.components;
		const defaults: Record<string, any[]> = {
			FULL_TIME_NO_PF: [
				{ name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 57, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'HRA', code: 'hra', componentType: 'EARNING', calcType: 'pct_basic', calcValue: 40, sortOrder: 2, isActive: true, showInPayslip: true, includeInESIWage: true },
				{ name: 'Travel Allowance', code: 'ta', componentType: 'EARNING', calcType: 'remainder', calcValue: 0, sortOrder: 3, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'Professional Tax', code: 'prof_tax', componentType: 'DEDUCTION', calcType: 'slab', calcValue: 0, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true },
			],
			FULL_TIME_PF: [
				{ name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 51, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'HRA', code: 'hra', componentType: 'EARNING', calcType: 'pct_basic', calcValue: 40, sortOrder: 2, isActive: true, showInPayslip: true, includeInESIWage: true },
				{ name: 'Travel Allowance', code: 'ta', componentType: 'EARNING', calcType: 'remainder', calcValue: 0, sortOrder: 3, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'Professional Tax', code: 'prof_tax', componentType: 'DEDUCTION', calcType: 'slab', calcValue: 0, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true },
			],
			CONTRACTUAL: [
				{ name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 100, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'Beverage Allowance', code: 'bev_allow', componentType: 'EARNING', calcType: 'fixed', calcValue: 0, sortOrder: 2, isActive: true, showInPayslip: true },
			],
			INTERNSHIP: [
				{ name: 'Stipend', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 100, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
			],
		};
		return defaults[form.templateType] || defaults.FULL_TIME_NO_PF;
	};

	const [components, setComponents] = useState<any[]>(initComponents);
	const [ctcPreview, setCtcPreview] = useState('');
	const [preview, setPreview] = useState<any>(null);
	const [error, setError] = useState('');

	const earnings = components.filter(c => c.componentType === 'EARNING');
	const deductions = components.filter(c => c.componentType === 'DEDUCTION');

	const updateComp = (idx: number, updated: any) => {
		setComponents(cs => cs.map((c, i) => i === idx ? updated : c));
		setPreview(null);
	};
	const deleteComp = (idx: number) => setComponents(cs => cs.filter((_, i) => i !== idx));
	const addComp = (type: 'EARNING' | 'DEDUCTION') => {
		const newComp = {
			name: type === 'EARNING' ? 'New Allowance' : 'New Deduction',
			code: `comp_${Date.now()}`,
			componentType: type,
			calcType: 'fixed',
			calcValue: 0,
			sortOrder: components.length,
			isActive: true,
			isMandatory: false,
			showInPayslip: true,
		};
		setComponents(cs => [...cs, newComp]);
	};

	// Local preview calculation
	const calcPreview = () => {
		const ctc = parseFloat(ctcPreview);
		if (!ctc) { setError('Enter CTC to preview'); return; }
		const monthly = ctc / 12;
		const earns: Record<string, number> = {};
		const deds: Record<string, number> = {};
		let basic = 0;

		const active = components.filter(c => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder);

		// Pass 1: pct_ctc, pct_basic, fixed (EARNING)
		for (const c of active.filter(c => c.componentType === 'EARNING' && c.calcType !== 'remainder' && c.calcType !== 'pct_gross')) {
			if (c.calcType === 'pct_ctc') { earns[c.code] = Math.round(monthly * c.calcValue / 100 * 100) / 100; }
			if (c.calcType === 'pct_basic') { earns[c.code] = Math.round((earns['basic'] || 0) * c.calcValue / 100 * 100) / 100; }
			if (c.calcType === 'fixed') { earns[c.code] = c.calcValue; }
			if (c.code === 'basic') basic = earns['basic'] || 0;
		}

		// Pass 2: remainder (EARNING)
		const sumBeforeRemainder = Object.values(earns).reduce((s, v) => s + v, 0);
		for (const c of active.filter(c => c.componentType === 'EARNING' && c.calcType === 'remainder')) {
			earns[c.code] = Math.max(0, Math.round((monthly - sumBeforeRemainder) * 100) / 100);
		}

		const earnedGross = Math.round(Object.values(earns).reduce((s, v) => s + v, 0) * 100) / 100;

		// Pass 3: pct_gross (EARNING)
		let nightShiftAdd = 0;
		for (const c of active.filter(c => c.componentType === 'EARNING' && c.calcType === 'pct_gross')) {
			const amount = Math.round(earnedGross * c.calcValue / 100 * 100) / 100;
			earns[c.code] = amount;
			nightShiftAdd += amount;
		}

		const gross = Math.round((earnedGross + nightShiftAdd) * 100) / 100;

		// Statutory PF Calculation with 15,000 ceiling cap
		let pfWage = 0;
		for (const c of active.filter(c => c.componentType === 'EARNING' && (c.includeInPFWage ?? true))) {
			pfWage += (earns[c.code] ?? 0);
		}
		if (pfWage > 15000) {
			pfWage = 15000;
		}

		const pfEmp = form.pfEnabled ? Math.round(pfWage * form.pfRate / 100 * 100) / 100 : 0;
		const pfEr = pfEmp;
		let pfAdm = form.pfEnabled ? Math.round(pfWage * form.pfAdminCharge / 100 * 100) / 100 : 0;
		if (form.pfEnabled && pfWage >= 15000) {
			pfAdm = 150;
		}
		const esiEmp = form.esiEnabled && monthly <= 21000 ? Math.round(gross * 0.0075 * 100) / 100 : 0;
		const esiEr = form.esiEnabled && monthly <= 21000 ? Math.round(gross * 0.0325 * 100) / 100 : 0;
		const misc = 0;

		// Custom deductions
		for (const c of active.filter(c => c.componentType === 'DEDUCTION')) {
			if (c.code === 'prof_tax') continue; // handled specially below for slab logic
			let amount = 0;
			if (c.calcType === 'fixed') amount = c.calcValue;
			if (c.calcType === 'pct_basic') amount = Math.round(basic * c.calcValue / 100 * 100) / 100;
			if (c.calcType === 'pct_gross') amount = Math.round(gross * c.calcValue / 100 * 100) / 100;
			if (c.calcType === 'slab') amount = 0; // fallback if any other slab is added
			deds[c.code] = amount;
		}

		const ptax = form.profTaxEnabled
			? (form.profTaxSlab
				? (gross <= 10000 ? 0 : gross <= 15000 ? 110 : gross <= 25000 ? 130 : gross <= 40000 ? 150 : 200)
				: form.profTaxFixed)
			: 0;

		if (pfEmp > 0) deds['pf_employee'] = pfEmp;
		if (esiEmp > 0) deds['esi_employee'] = esiEmp;
		if (ptax > 0) deds['prof_tax'] = ptax;

		const dedTotal = Math.round(Object.values(deds).reduce((s, v) => s + v, 0) * 100) / 100;
		const inHand = Math.round((gross - dedTotal) * 100) / 100;
		const finalCtc = Math.round((gross + pfEr + pfAdm + misc) * 100) / 100;

		setPreview({ earns, deds, gross, pfEmp, pfEr, pfAdm, esiEmp, esiEr, ptax, misc, dedTotal, inHand, finalCtc, basic, ctc });
	};

	const mutation = useMutation({
		mutationFn: (data: any) => template?.id
			? api.patch(`/payroll/templates/${template.id}`, data)
			: api.post('/payroll/templates', data),
		onSuccess: () => { qc.invalidateQueries({ queryKey: ['salary-templates'] }); onClose(); },
		onError: (e: any) => setError(e.response?.data?.message || 'Save failed'),
	});

	const handleTypeChange = (type: string) => {
		setForm(f => ({
			...f, templateType: type,
			pfEnabled: type === 'FULL_TIME_PF',
			esiEnabled: type === 'FULL_TIME_PF',
			profTaxEnabled: type !== 'CONTRACTUAL' && type !== 'INTERNSHIP',
		}));
		const defaults: Record<string, any[]> = {
			FULL_TIME_NO_PF: [
				{ name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 57, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'HRA', code: 'hra', componentType: 'EARNING', calcType: 'pct_basic', calcValue: 40, sortOrder: 2, isActive: true, showInPayslip: true, includeInESIWage: true },
				{ name: 'Travel Allowance', code: 'ta', componentType: 'EARNING', calcType: 'remainder', calcValue: 0, sortOrder: 3, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'Professional Tax', code: 'prof_tax', componentType: 'DEDUCTION', calcType: 'slab', calcValue: 0, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true },
			],
			FULL_TIME_PF: [
				{ name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 51, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'HRA', code: 'hra', componentType: 'EARNING', calcType: 'pct_basic', calcValue: 40, sortOrder: 2, isActive: true, showInPayslip: true, includeInESIWage: true },
				{ name: 'Travel Allowance', code: 'ta', componentType: 'EARNING', calcType: 'remainder', calcValue: 0, sortOrder: 3, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'Professional Tax', code: 'prof_tax', componentType: 'DEDUCTION', calcType: 'slab', calcValue: 0, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true },
			],
			CONTRACTUAL: [
				{ name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 100, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
				{ name: 'Beverage Allowance', code: 'bev_allow', componentType: 'EARNING', calcType: 'fixed', calcValue: 0, sortOrder: 2, isActive: true, showInPayslip: true },
			],
			INTERNSHIP: [
				{ name: 'Stipend', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 100, sortOrder: 1, isMandatory: true, isActive: true, showInPayslip: true, includeInPFWage: true, includeInESIWage: true },
			],
		};
		if (!template?.components?.length) setComponents(defaults[type] || defaults.FULL_TIME_NO_PF);
		setPreview(null);
	};

	useEffect(() => {
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = 'unset';
		};
	}, []);

	const typeConfig = TEMPLATE_TYPES.find(t => t.value === form.templateType);

	return (
		<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 sm:p-6" onClick={onClose}>
			<div className="bg-white rounded-md w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-scale-up" onClick={e => e.stopPropagation()}>
				{/* Header */}
				<div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0 bg-white">
					<div>
						<h2 className="text-base font-bold text-gray-900">{isNew ? 'New' : 'Edit'} Salary Template</h2>
						<p className="text-xs text-gray-500 mt-0.5">Define earning components, deductions, and statutory rules</p>
					</div>
					<button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"><X className="w-4 h-4" /></button>
				</div>

				<div className="grid grid-cols-1 lg:grid-cols-5 gap-0 flex-1 min-h-0 overflow-hidden">
					{/* Left — config */}
					<div className="lg:col-span-3 p-6 space-y-5 border-r border-gray-100 overflow-y-auto max-h-[calc(85vh-75px)]">

						{/* Name + type */}
						<div className="grid grid-cols-2 gap-3">
							<div>
								<label className="block text-xs font-medium text-gray-700 mb-1">Template Name *</label>
								<Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
									placeholder="e.g. Full Time with PF" className={ic} />
							</div>
							<div>
								<label className="block text-xs font-medium text-gray-700 mb-1">Template Type</label>
								<Select
									value={form.templateType}
									onChange={val => handleTypeChange(val)}
									options={TEMPLATE_TYPES.map(t => ({ value: t.value, label: t.label }))}
								/>
							</div>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
							<Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
								placeholder="Who this template is for" className={ic} />
						</div>

						{/* Statutory settings */}
						<div className="border border-gray-200 rounded-lg p-4 space-y-3">
							<p className="text-xs font-semibold text-gray-700 uppercase tracking-wide flex items-center gap-2">
								<Settings className="w-3.5 h-3.5" /> Statutory Rules
							</p>

							{/* PF */}
							<div className="space-y-2">
								<div className="flex items-start justify-between gap-3">
									<label className="flex items-center gap-2 cursor-pointer">
										<button onClick={() => setForm(f => ({ ...f, pfEnabled: !f.pfEnabled }))}
											className={`shrink-0 rounded-full transition-colors relative ${form.pfEnabled ? 'bg-brand-500' : 'bg-gray-300'}`}
											style={{ width: 32, height: 18, minWidth: 32 }}>
											<span className={`absolute left-0 top-0.5 w-3.5 h-3.5 bg-white rounded-full shadow transition-transform ${form.pfEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
										</button>
										<span className="text-xs font-medium text-gray-700">PF (Provident Fund)</span>
									</label>
									{form.pfEnabled && (
										<div className="flex items-center gap-2 text-xs">
											<span className="text-gray-400">Rate:</span>
											<Input type="number" value={form.pfRate} min={0} max={100} step={0.5}
												onChange={e => setForm(f => ({ ...f, pfRate: parseFloat(e.target.value) || 12 }))}
												className="w-14 px-2 py-1 border border-gray-300 rounded text-center text-xs focus:outline-none" />
											<span className="text-gray-400">% · Admin:</span>
											<Input type="number" value={form.pfAdminCharge} min={0} max={5} step={0.1}
												onChange={e => setForm(f => ({ ...f, pfAdminCharge: parseFloat(e.target.value) || 0.5 }))}
												className="w-14 px-2 py-1 border border-gray-300 rounded text-center text-xs focus:outline-none" />
											<span className="text-gray-400">%</span>
										</div>
									)}
								</div>
							</div>

							{/* ESI */}
							<div className="flex items-center justify-between">
								<label className="flex items-center gap-2 cursor-pointer">
									<button onClick={() => setForm(f => ({ ...f, esiEnabled: !f.esiEnabled }))}
										className={`rounded-full transition-colors relative flex-shrink-0 ${form.esiEnabled ? 'bg-brand-500' : 'bg-gray-300'}`}
										style={{ width: 32, height: 18, minWidth: 32 }}>
										<span className={`absolute left-0 top-0.5 w-3.5 h-3.5 bg-white rounded-full shadow transition-transform ${form.esiEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
									</button>
									<span className="text-xs font-medium text-gray-700">ESI (0.75% emp / 3.25% employer)</span>
								</label>
								{form.esiEnabled && <span className="text-[10px] text-blue-600">Auto-disabled if gross &gt; ₹21,000</span>}
							</div>

							{/* Prof Tax */}
							<div className="space-y-2">
								<div className="flex items-center gap-2">
									<button onClick={() => setForm(f => ({ ...f, profTaxEnabled: !f.profTaxEnabled }))}
										className={`rounded-full transition-colors relative ${form.profTaxEnabled ? 'bg-brand-500' : 'bg-gray-300'}`}
										style={{ width: 32, height: 18, minWidth: 32, flexShrink: 0 }}>
										<span className={`absolute left-0 top-0.5 w-3.5 h-3.5 bg-white rounded-full shadow transition-transform ${form.profTaxEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
									</button>
									<span className="text-xs font-medium text-gray-700">Professional Tax</span>
									{form.profTaxEnabled && (
										<div className="flex items-center gap-2 ml-auto text-xs">
											<button onClick={() => setForm(f => ({ ...f, profTaxSlab: true }))}
												className={`px-2 py-1 rounded text-xs ${form.profTaxSlab ? 'bg-brand-100 text-brand-700 font-semibold' : 'text-gray-400 hover:bg-gray-100'}`}>
												Slab-based
											</button>
											<button onClick={() => setForm(f => ({ ...f, profTaxSlab: false }))}
												className={`px-2 py-1 rounded text-xs ${!form.profTaxSlab ? 'bg-brand-100 text-brand-700 font-semibold' : 'text-gray-400 hover:bg-gray-100'}`}>
												Fixed ₹
											</button>
											{!form.profTaxSlab && (
												<Input type="number" value={form.profTaxFixed}
													onChange={e => setForm(f => ({ ...f, profTaxFixed: parseFloat(e.target.value) || 0 }))}
													className="w-20 px-2 py-1 border border-gray-300 rounded text-xs" placeholder="200" />
											)}
										</div>
									)}
								</div>
								{form.profTaxEnabled && form.profTaxSlab && (
									<div className="grid grid-cols-5 gap-1 bg-violet-50 rounded-lg p-2">
										{PTAX_SLABS.map(s => (
											<div key={s.upto} className="text-center">
												<p className="text-[9px] text-violet-500 font-medium">{s.upto}</p>
												<p className="text-[10px] font-bold text-violet-800">{s.amount}</p>
											</div>
										))}
									</div>
								)}
							</div>
						</div>

						{/* Earnings */}
						<div className="space-y-2">
							<div className="flex items-center justify-between">
								<p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Earnings</p>
								<button onClick={() => addComp('EARNING')}
									className="flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-800 font-medium">
									<Plus className="w-3.5 h-3.5" /> Add
								</button>
							</div>
							<div className="space-y-1.5">
								{earnings.map((c, i) => {
									const globalIdx = components.indexOf(c);
									return <ComponentRow key={i} comp={c} onUpdate={u => updateComp(globalIdx, u)} onDelete={() => deleteComp(globalIdx)} />;
								})}
								{earnings.length === 0 && <p className="text-xs text-gray-400 py-2 text-center">No earnings — add at least Basic</p>}
							</div>
						</div>

						{/* Deductions */}
						<div className="space-y-2">
							<div className="flex items-center justify-between">
								<p className="text-xs font-semibold text-red-600 uppercase tracking-wide">Deductions</p>
								<button onClick={() => addComp('DEDUCTION')}
									className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-medium">
									<Plus className="w-3.5 h-3.5" /> Add
								</button>
							</div>
							<div className="space-y-1.5">
								{deductions.map((c, i) => {
									const globalIdx = components.indexOf(c);
									return <ComponentRow key={i} comp={c} onUpdate={u => updateComp(globalIdx, u)} onDelete={() => deleteComp(globalIdx)} />;
								})}
								{form.pfEnabled && <div className="border border-brand-200 rounded-lg px-3 py-2 bg-brand-50 flex items-center justify-between text-xs">
									<span className="text-brand-700 font-medium">PF Employee (12% of Basic)</span>
									<span className="text-brand-500">auto-calculated</span>
								</div>}
								{form.esiEnabled && <div className="border border-blue-200 rounded-lg px-3 py-2 bg-blue-50 flex items-center justify-between text-xs">
									<span className="text-blue-700 font-medium">ESI Employee (0.75% of Gross)</span>
									<span className="text-blue-500">auto if ≤ ₹21k</span>
								</div>}
							</div>
						</div>

						{error && (
							<div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs">
								<AlertTriangle className="w-3.5 h-3.5 shrink-0" />{error}
							</div>
						)}
					</div>

					{/* Right — preview */}
					<div className="lg:col-span-2 p-6 space-y-4 bg-gray-50/50 flex flex-col justify-between overflow-y-auto max-h-[calc(85vh-75px)]">
						<div>
							<p className="text-xs font-semibold text-gray-700 mb-2">Live CTC Preview</p>
							<div className="flex gap-2">
								<div className="relative flex-1">
									<span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs">₹</span>
									<Input type="number" value={ctcPreview} onChange={e => { setCtcPreview(e.target.value); setPreview(null); }}
										placeholder="Annual CTC"
										className={`${ic} pl-6 text-sm`} />
								</div>
								<button onClick={calcPreview}
									className="px-3 py-2 bg-brand-600 text-white text-xs font-semibold rounded-lg hover:bg-brand-700 whitespace-nowrap">
									Calculate
								</button>
							</div>
						</div>

						{preview ? (
							<div className="bg-white rounded-xl border border-gray-200 overflow-hidden text-xs">
								<div className="px-4 py-2.5 bg-gray-900 text-white flex justify-between items-center">
									<span className="font-semibold">Breakdown — {INR(preview.ctc / 12)}/mo</span>
									<span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${typeConfig?.color}`}>{typeConfig?.label}</span>
								</div>

								<div className="p-4 space-y-1">
									<p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Earnings</p>
									{Object.entries(preview.earns).map(([k, v]) => {
										const compName = components.find(c => c.code === k)?.name || k.replace(/_/g, ' ');
										return (
											<div key={k} className="flex justify-between">
												<span className="text-gray-600 capitalize">{compName}</span>
												<span className="font-medium text-gray-800">{INR(v as number)}</span>
											</div>
										);
									})}
									<div className="flex justify-between border-t border-gray-100 pt-1.5 font-semibold">
										<span>Gross</span><span>{INR(preview.gross)}</span>
									</div>
								</div>

								<div className="px-4 pb-4 space-y-1">
									<p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Deductions</p>
									{Object.entries(preview.deds).map(([k, v]) => {
										let compName = components.find(c => c.code === k)?.name || k.replace(/_/g, ' ');
										let special = '';
										if (k === 'pf_employee') { compName = 'PF (Employee)'; special = ` (${form.pfRate}%)`; }
										if (k === 'esi_employee') { compName = 'ESI (Employee)'; special = ' (0.75%)'; }
										if (k === 'prof_tax') { compName = 'Professional Tax'; }
										return (
											<div key={k} className="flex justify-between text-red-600">
												<span className="capitalize">{compName}{special}</span>
												<span>{INR(v as number)}</span>
											</div>
										);
									})}
									<div className="flex justify-between border-t border-gray-100 pt-1.5 font-semibold text-red-600">
										<span>Total Deductions</span><span>{INR(preview.dedTotal)}</span>
									</div>
								</div>

								<div className="bg-emerald-600 px-4 py-3 flex justify-between text-white font-bold">
									<span>In Hand Salary</span><span>{INR(preview.inHand)}</span>
								</div>

								{(preview.pfEr > 0 || preview.pfAdm > 0) && (
									<div className="px-4 py-3 border-t border-gray-100 space-y-1 text-xs">
										<p className="text-[10px] font-semibold text-gray-400 uppercase">Final CTC Breakdown</p>
										{preview.pfEr > 0 && <div className="flex justify-between text-gray-500"><span>+ PF Employer</span><span>{INR(preview.pfEr)}</span></div>}
										{preview.pfAdm > 0 && <div className="flex justify-between text-gray-500"><span>+ PF Admin Charge</span><span>{INR(preview.pfAdm)}</span></div>}
										<div className="flex justify-between font-bold text-amber-700 border-t border-gray-100 pt-1.5">
											<span>Final CTC/month</span><span>{INR(preview.finalCtc)}</span>
										</div>
										<div className="flex justify-between text-[10px] text-amber-500">
											<span>Annual CTC</span><span>{INR(preview.finalCtc * 12)}</span>
										</div>
									</div>
								)}
							</div>
						) : (
							<div className="bg-white rounded-xl border border-dashed border-gray-300 p-6 text-center text-gray-400">
								<Zap className="w-8 h-8 mx-auto mb-2 opacity-30" />
								<p className="text-xs">Enter an annual CTC above to see the full component breakdown</p>
							</div>
						)}

						{/* Save button in right panel */}
						<div className="flex gap-2 pt-2">
							<button onClick={() => mutation.mutate({ ...form, components })} disabled={!form.name || mutation.isPending}
								className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-medium py-2.5 rounded-lg">
								<Save className="w-4 h-4" />{mutation.isPending ? 'Saving…' : 'Save Template'}
							</button>
							<button onClick={onClose} className="px-4 py-2.5 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50">Cancel</button>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}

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

	if (isLoading) return <div className="h-48 bg-gray-100 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">

			{/* Enable */}
			<div className="bg-white rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Shield className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-bold text-gray-900">Non-Maintenance Min Hours Deduction</p>
						<p className="text-xs text-gray-500 mt-0.5">Deduct from salary when employee works fewer hours than required per month</p>
					</div>
				</div>
				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-gray-300'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/min-hours-policy', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['min-hours-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
						{/* First Section */}
						<div className="space-y-6">
							{/* Required hours source */}
							<div className="bg-white rounded-xl p-6 space-y-4">
								<div>
									<p className="text-[13px] font-bold text-gray-900">Required Hours Source</p>
									<p className="text-xs text-gray-500">Choose how required working hours are determined</p>
								</div>

								<div className="flex flex-col gap-4">
									<label className={`flex flex-1 items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer ${form.useShiftMinHours ? 'border-indigo-400 bg-indigo-50/30' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
										<div className="mt-1">
											<div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${form.useShiftMinHours ? 'border-indigo-600 bg-white' : 'border-gray-300 bg-white'}`}>
												{form.useShiftMinHours && <div className="w-2.5 h-2.5 rounded-full bg-indigo-600" />}
											</div>
										</div>
										<div className="flex gap-4">
											<div className="w-9 h-9 rounded-lg bg-indigo-100/50 flex items-center justify-center shrink-0">
												<Calendar className="w-4 h-4 text-indigo-600" />
											</div>
											<div>
												<p className="text-[13px] font-bold text-gray-900">From Shift Configuration (Recommended)</p>
												<p className="text-xs text-gray-500 mt-1 leading-relaxed">Required = workingDays × shift.minHours per employee.<br />Each employee uses their assigned shift.</p>
											</div>
										</div>
										<Input type="radio" className="hidden" checked={form.useShiftMinHours} onChange={() => set('useShiftMinHours', true)} />
									</label>

									<label className={`flex flex-1 items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer ${!form.useShiftMinHours ? 'border-indigo-400 bg-indigo-50/30' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
										<div className="mt-1">
											<div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${!form.useShiftMinHours ? 'border-indigo-600 bg-white' : 'border-gray-300 bg-white'}`}>
												{!form.useShiftMinHours && <div className="w-2.5 h-2.5 rounded-full bg-indigo-600" />}
											</div>
										</div>
										<div className="flex gap-4">
											<div className="w-9 h-9 rounded-lg bg-gray-50 flex items-center justify-center shrink-0 border border-gray-100">
												<Clock className="w-4 h-4 text-gray-500" />
											</div>
											<div>
												<p className="text-[13px] font-bold text-gray-900">Fixed Monthly Hours (Override)</p>
												<p className="text-xs text-gray-500 mt-1 leading-relaxed">Same required hours for all employees<br />regardless of shift.</p>
												{!form.useShiftMinHours && (
													<div className="flex items-center gap-2 mt-3">
														<Input type="number" min={1} max={744} step={0.5} value={form.fixedMonthlyHours} onChange={e => set('fixedMonthlyHours', parseFloat(e.target.value) || 0)} className="w-20 px-2 py-1 text-sm border border-gray-200 rounded-md" />
														<span className="text-xs text-gray-500">hours/month</span>
													</div>
												)}
											</div>
										</div>
										<Input type="radio" className="hidden" checked={!form.useShiftMinHours} onChange={() => set('useShiftMinHours', false)} />
									</label>
								</div>
							</div>

							{/* Grace buffer */}
							<div className="bg-white rounded-xl p-6 flex flex-col gap-6">
								<div className="flex items-start gap-4">
									<div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0 border border-emerald-100">
										<Shield className="w-5 h-5 text-emerald-500" />
									</div>
									<div>
										<p className="text-[13px] font-bold text-gray-900">Grace Buffer</p>
										<p className="text-xs text-gray-500 mt-0.5">Deduction triggers only when worked hours fall below (required - grace hours).</p>
									</div>
								</div>

								<div className="flex flex-col sm:flex-row items-center gap-6">
									<div className="flex items-center gap-3">
										<Input type="number" min={0} max={100} step={0.5} value={form.graceHours}
											onChange={e => set('graceHours', parseFloat(e.target.value) || 0)}
											className="w-16 px-3 py-1.5 border border-gray-200 rounded-lg text-sm font-semibold text-gray-900 text-center focus:outline-none focus:border-brand-500 bg-white" />
										<span className="text-sm font-medium text-gray-600">hours grace</span>
									</div>

									<div className="bg-emerald-50/50 border border-emerald-100 rounded-lg px-4 py-2.5 flex items-center gap-3 w-full">
										<CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
										<p className="text-[11px] text-gray-600 font-medium">Deduction triggers below <br /><strong className="text-emerald-700">required - {form.graceHours} hrs</strong></p>
									</div>
								</div>
							</div>
						</div>

						{/* Second Section */}
						<div className="space-y-6">
							{/* Deduction Formula */}
							<div className="bg-white rounded-xl p-6 flex flex-col">
								<div className="flex items-center gap-3 mb-5">
									<div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
										<Sigma className="w-4 h-4 text-indigo-500" />
									</div>
									<p className="text-[13px] font-bold text-gray-900">Deduction Formula</p>
								</div>

								<div className="bg-slate-50/80 rounded-xl p-5 font-mono text-[11px] space-y-2.5 text-slate-600 flex-1 border border-slate-100">
									<p>Hourly Rate  = Basic / (WorkingDays * Shift.MinHours)</p>
									<p>Required Hrs = WorkingDays * Shift.MinHours</p>
									<p>Threshold    = Required Hrs - {form.graceHours} (grace)</p>
									<p>Shortfall    = max(0, Threshold - Actual Hours Worked)</p>
									<p className="text-indigo-600 font-bold">Deduction    = Shortfall * Hourly Rate</p>
								</div>

								<div className="flex items-center gap-2 mt-4 text-[10px] text-gray-500">
									<Info className="w-3.5 h-3.5 text-brand-500" />
									<span>Formula is applied to calculate minimum hours deduction.</span>
								</div>
							</div>

							{/* Live Example */}
							<div className="bg-white rounded-xl p-6 flex flex-col">
								<div className="flex justify-between items-start mb-4">
									<div>
										<p className="text-[13px] font-bold text-indigo-700 flex items-center gap-1.5">Live Example</p>
										<p className="text-[10px] font-medium text-gray-400 mt-0.5">
											Basic: ₹30,000 &middot; 21 working days &middot; Shift min: 8.5h/day &middot; Worked: 172.5 hrs
										</p>
									</div>
									<Eye className="w-4 h-4 text-gray-300 shrink-0 ml-2" />
								</div>

								<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-center mb-5">
									<div className="border border-gray-100 rounded-xl py-3 px-1 flex flex-col justify-center bg-white">
										<p className="text-[14px] sm:text-[15px] font-bold text-indigo-900">{requiredHrs}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-gray-500 mt-0.5">Required Hrs</p>
									</div>
									<div className="border border-gray-100 rounded-xl py-3 px-1 flex flex-col justify-center bg-slate-50">
										<p className="text-[14px] sm:text-[15px] font-bold text-slate-700">{threshold}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-gray-500 mt-0.5">Threshold<br />(-{form.graceHours}h)</p>
									</div>
									<div className="border border-gray-100 rounded-xl py-3 px-1 flex flex-col justify-center bg-white">
										<p className="text-[14px] sm:text-[15px] font-bold text-emerald-600">{exWorkedHrs}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-gray-500 mt-0.5">Worked Hrs</p>
									</div>
									<div className="border border-red-50 rounded-xl py-3 px-1 flex flex-col justify-center bg-red-50/30">
										<p className="text-[14px] sm:text-[15px] font-bold text-red-500">{shortfall}h</p>
										<p className="text-[9px] sm:text-[10px] font-medium text-gray-500 mt-0.5">Shortfall</p>
									</div>
								</div>

								<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-gray-100 pt-4 gap-4">
									<div>
										<p className="text-[11px] font-semibold text-gray-800 mb-0.5">Min Hours Deduction</p>
										<p className="text-xl font-bold text-red-500">{INR(exDeduction)}</p>
										<p className="text-[10px] font-medium text-gray-400 mt-0.5">{shortfall}h x {INR(hourlyRate)}/hr</p>
									</div>
									<div className="text-left sm:text-right space-y-1 bg-gray-50 px-3 py-2 rounded-lg border border-gray-100 w-full sm:w-auto">
										<p className="text-[10px] font-medium text-gray-500">Hourly rate: {INR(hourlyRate)}/hr</p>
										<p className="text-[11px] font-medium text-gray-500">After deduction: <span className="text-emerald-600 font-bold">{INR(30000 - exDeduction)}</span></p>
									</div>
								</div>

								<p className="text-[9px] font-medium text-gray-400 text-center mt-5 bg-gray-50/50 py-1.5 px-2 rounded leading-tight">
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

	if (isLoading) return <div className="h-48 bg-gray-100 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-white rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<ShieldAlert className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-bold text-gray-900">Strict Attendance Rule</p>
						<p className="text-xs text-gray-500 mt-0.5">Automatically mark employees as Absent or Half Day based on total hours worked at checkout.</p>
					</div>
				</div>
				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-gray-300'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/policies/strict-attendance', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['strict-attendance-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="bg-white rounded-xl p-6 space-y-6">
						<div>
							<p className="text-[13px] font-bold text-gray-900">Hour Thresholds</p>
							<p className="text-xs text-gray-500 mt-0.5">Define minimum hours required for attendance markers</p>
						</div>

						<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
							{/* Absent Threshold */}
							<div className="border border-gray-100 rounded-xl p-5 bg-slate-50 flex flex-col gap-4">
								<div className="flex justify-between items-start">
									<div>
										<p className="text-sm font-bold text-gray-800">Absent Threshold</p>
										<p className="text-xs text-gray-500 mt-1">Minimum hours to avoid Full Day LOP</p>
									</div>
									<div className="bg-red-100 text-red-600 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide">ABSENT</div>
								</div>

								<div className="flex items-center gap-3">
									<Input type="number" min={0} step={0.5} value={form.absentThreshold}
										onChange={e => set('absentThreshold', parseFloat(e.target.value) || 0)}
										className="w-20 px-3 py-1.5 border border-gray-200 rounded-lg text-sm font-semibold text-gray-900 text-center bg-white shadow-sm" />
									<span className="text-xs text-gray-600 font-medium">If work &lt; {form.absentThreshold}h</span>
								</div>
							</div>

							{/* Half Day Threshold */}
							<div className="border border-gray-100 rounded-xl p-5 bg-slate-50 flex flex-col gap-4">
								<div className="flex justify-between items-start">
									<div>
										<p className="text-sm font-bold text-gray-800">Half Day Threshold</p>
										<p className="text-xs text-gray-500 mt-1">Minimum hours to avoid Half Day LOP</p>
									</div>
									<div className="bg-amber-100 text-amber-600 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide">HALF DAY</div>
								</div>

								<div className="flex items-center gap-3">
									<Input type="number" min={0} step={0.5} value={form.halfDayThreshold}
										onChange={e => set('halfDayThreshold', parseFloat(e.target.value) || 0)}
										className="w-20 px-3 py-1.5 border border-gray-200 rounded-lg text-sm font-semibold text-gray-900 text-center bg-white shadow-sm" />
									<span className="text-xs text-gray-600 font-medium">If work &lt; {form.halfDayThreshold}h</span>
								</div>
							</div>
						</div>

						<div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 flex gap-3 text-xs text-gray-600">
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

	if (isLoading) return <div className="h-48 bg-gray-100 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-white rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<CalendarMinus className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-bold text-gray-900">Unapproved Leave Penalty</p>
						<p className="text-xs text-gray-500 mt-0.5">Apply an extra penalty multiplier for unapproved absences.</p>
					</div>
				</div>

				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-gray-300'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/policies/unapproved-leave', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['unapproved-leave-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="bg-white rounded-xl p-6 space-y-6">
						<div className="flex flex-col sm:flex-row gap-6">
							<div className="flex-1 space-y-3">
								<div>
									<label className="text-[13px] font-bold text-gray-900 block mb-1">Deduction Multiplier</label>
									<p className="text-xs text-gray-500">Configure how much an unapproved absence deducts from salary</p>
								</div>

								<div className="relative w-32 mt-2">
									<Input type="number" min={1.0} step={0.1} value={form.multiplier}
										onChange={e => set('multiplier', parseFloat(e.target.value) || 1.0)}
										className="pl-4 pr-8 py-2 border border-gray-200 rounded-lg text-sm font-semibold text-gray-900 focus:outline-none focus:border-brand-500 shadow-sm" />
									<span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs">X</span>
								</div>
							</div>

							<div className="flex-1 bg-indigo-50/50 border border-indigo-100 rounded-xl p-5 flex flex-col justify-center">
								<div className="flex items-center gap-2 mb-2">
									<Info className="w-4 h-4 text-indigo-500" />
									<p className="text-xs font-bold text-indigo-900">How it works</p>
								</div>
								<p className="text-[11px] text-gray-600 leading-relaxed">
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
	const ic = " bg-white";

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

	if (isLoading) return <div className="h-48 bg-gray-100 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-white rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<AlertTriangle className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-bold text-gray-900">Late Deduction Policy</p>
						<p className="text-xs text-gray-500 mt-0.5">Deduct from salary when employee is late beyond grace period</p>
					</div>
				</div>
				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-gray-300'}`} onClick={() => {
					const v = !form.enabled;
					set('enabled', v);
					api.patch('/payroll/late-deduction-policy', { ...form, enabled: v })
						.then(() => qc.invalidateQueries({ queryKey: ['late-deduction-policy'] }));
				}}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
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
								<div className="bg-white rounded-xl p-5 border border-gray-100 flex flex-col justify-between">
									<div>
										<p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3">Grace Period</p>
										<div className="flex items-center gap-3">
											<Input type="number" min={0} max={31} value={form.graceLateCount}
												onChange={e => set('graceLateCount', parseInt(e.target.value) || 0)}
												className="w-16 px-2 py-1.5 rounded-md text-sm text-center font-bold text-gray-900 focus:outline-none focus:border-brand-500 bg-gray-50 border border-gray-200" />
											<span className="text-sm font-medium text-gray-700">Lates / Month</span>
										</div>
									</div>
									<p className="text-[11px] text-gray-500 leading-relaxed bg-gray-50/80 px-3 py-2 rounded-lg border border-gray-100 mt-4">
										First <strong className="text-gray-800">{form.graceLateCount}</strong> lates are completely free.
									</p>
								</div>

								{/* Cap */}
								<div className="bg-white rounded-xl p-5 border border-gray-100 flex flex-col justify-between">
									<div>
										<p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3">
											Max Deduction Cap <span className="font-medium text-gray-400/80 normal-case ml-1">(0 = No Cap)</span>
										</p>
										<div className="flex items-center gap-3">
											<div className="relative">
												<Input type="number" min={0} max={100} step={1} value={form.maxDeductionPercent}
													onChange={e => set('maxDeductionPercent', parseFloat(e.target.value) || 0)}
													className="w-16 pl-3 pr-6 py-1.5 rounded-md text-sm text-center font-bold text-gray-900 focus:outline-none focus:border-brand-500 bg-gray-50 border border-gray-200" />
												<span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-xs">%</span>
											</div>
											<span className="text-sm font-medium text-gray-700">of Basic</span>
										</div>
									</div>
									<p className="text-[11px] text-gray-500 leading-relaxed bg-gray-50/80 px-3 py-2 rounded-lg border border-gray-100 mt-4">
										Hard limit on maximum penalty per month.
									</p>
								</div>
							</div>

							{/* Method */}
							<div className="bg-white rounded-xl p-6 border border-gray-100 space-y-4">
								<p className="text-[13px] font-bold text-gray-900">Deduction Method & Rate</p>

								<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
									{[
										{ id: 'PERCENT_BASIC', label: '% of Basic', desc: 'Percentage based' },
										{ id: 'PER_LATE_FIXED', label: 'Fixed Amount', desc: 'Flat ₹ deduction' },
										{ id: 'HALF_DAY_AFTER', label: 'Half-Day LOP', desc: 'Every N lates' },
									].map(opt => {
										const active = form.deductionMethod === opt.id;
										return (
											<label key={opt.id} className={`relative overflow-hidden flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all duration-200 ${active ? 'border-indigo-400 bg-indigo-50/30' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
												<Input type="radio" name="dmethod" value={opt.id} checked={active}
													onChange={() => set('deductionMethod', opt.id)} className="sr-only" />

												<div className="mt-0.5">
													<div className={`w-4 h-4 rounded-full border-[2px] p-0.5 flex items-center justify-center ${active ? 'border-indigo-600' : 'border-gray-300'}`}>
														{active && <div className="w-2 h-2 rounded-full bg-indigo-600" />}
													</div>
												</div>

												<div>
													<p className={`text-[12px] font-bold ${active ? 'text-gray-900' : 'text-gray-700'}`}>{opt.label}</p>
													<p className={`text-[10px] mt-0.5 ${active ? 'text-gray-600' : 'text-gray-500'}`}>{opt.desc}</p>
												</div>
											</label>
										)
									})}
								</div>

								<div className="mt-4 p-4 bg-indigo-50/30 rounded-xl border border-indigo-100/50 flex flex-col gap-3">
									<div className="flex items-center gap-2">
										<Info className="w-4 h-4 text-indigo-500" />
										<p className="text-xs font-bold text-indigo-900">Configuration</p>
									</div>
									<div className="flex items-center flex-wrap gap-2 text-[12px] text-gray-700 font-medium">
										{form.deductionMethod === 'PERCENT_BASIC' && (
											<>
												<span>Deduct</span>
												<div className="relative">
													<Input type="number" min={0.1} max={100} step={0.1} value={form.ratePercent}
														onChange={e => set('ratePercent', parseFloat(e.target.value) || 0)}
														className="w-16 pl-2 pr-6 py-1 rounded border border-gray-200 bg-white text-center font-bold" />
													<span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">%</span>
												</div>
												<span>of basic salary per late mark.</span>
											</>
										)}
										{form.deductionMethod === 'PER_LATE_FIXED' && (
											<>
												<span>Deduct exactly</span>
												<div className="relative">
													<span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400">₹</span>
													<Input type="number" min={0} step={50} value={form.fixedAmount}
														onChange={e => set('fixedAmount', parseFloat(e.target.value) || 0)}
														className="w-20 pl-5 pr-2 py-1 rounded border border-gray-200 bg-white text-center font-bold" />
												</div>
												<span>per late mark.</span>
											</>
										)}
										{form.deductionMethod === 'HALF_DAY_AFTER' && (
											<>
												<span>For every</span>
												<Input type="number" min={1} max={10} step={1} value={form.halfDayAfterN}
													onChange={e => set('halfDayAfterN', parseInt(e.target.value) || 1)}
													className="w-14 px-2 py-1 rounded border border-gray-200 bg-white text-center font-bold" />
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
							<div className="bg-white rounded-xl p-6 border border-gray-100 flex flex-col shadow-sm">
								<div className="flex justify-between items-start mb-4">
									<div>
										<p className="text-[13px] font-bold text-indigo-700 flex items-center gap-1.5">Live Example Preview</p>
										<p className="text-[10px] font-medium text-gray-400 mt-0.5">
											Basic: ₹30,000 &middot; {exLate} late marks this month
										</p>
									</div>
									<Eye className="w-4 h-4 text-gray-300 shrink-0 ml-2" />
								</div>

								<div className="grid grid-cols-3 gap-2 text-center mb-5">
									<div className="border border-gray-100 rounded-xl py-3 px-1 flex flex-col justify-center bg-white shadow-sm">
										<p className="text-[15px] font-bold text-indigo-900">{exLate}</p>
										<p className="text-[10px] font-medium text-gray-500 mt-0.5">Total Lates</p>
									</div>
									<div className="border border-gray-100 rounded-xl py-3 px-1 flex flex-col justify-center bg-slate-50 shadow-sm">
										<p className="text-[15px] font-bold text-slate-700">{Math.min(form.graceLateCount, exLate)}</p>
										<p className="text-[10px] font-medium text-gray-500 mt-0.5">Grace (free)</p>
									</div>
									<div className="border border-gray-100 rounded-xl py-3 px-1 flex flex-col justify-center bg-white shadow-sm">
										<p className={`text-[15px] font-bold ${deductible > 0 ? 'text-amber-600' : 'text-gray-400'}`}>{deductible}</p>
										<p className="text-[10px] font-medium text-gray-500 mt-0.5">Deductible</p>
									</div>
								</div>

								<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-gray-100 pt-4 gap-4">
									<div>
										<p className="text-[11px] font-semibold text-gray-800 mb-0.5">Late Deduction</p>
										<p className="text-xl font-bold text-red-500">{INR(exDed)}</p>
									</div>
									<div className="text-left sm:text-right space-y-1 bg-gray-50 px-3 py-2 rounded-lg border border-gray-100 w-full sm:w-auto">
										<p className="text-[10px] font-medium text-gray-500">Gross Basic: {INR(exBasic)}</p>
										<p className="text-[11px] font-medium text-gray-500">After Late Ded: <span className="text-emerald-600 font-bold">{INR(exBasic - exDed)}</span></p>
										{form.maxDeductionPercent > 0 && exDed >= exBasic * form.maxDeductionPercent / 100 && (
											<p className="text-[10px] text-amber-600 font-bold">Cap applied ✓</p>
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
			<div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 border-b border-gray-100 bg-white gap-4 rounded-xl  border mb-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Users className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-bold text-gray-900">PF & ESI Registrations</p>
						<p className="text-xs text-gray-500 mt-0.5">Manage employee statutory compliance and voluntary contributions.</p>
					</div>
				</div>
				<div className="relative">
					<Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
					<Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee..."
						className="pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 w-full sm:w-64 bg-gray-50" />
				</div>
			</div>

			<div className="divide-y divide-gray-100 bg-white rounded-xl overflow-hidden">
				{isLoading ? (
					<div className="p-6 space-y-4">
						<div className="h-16 bg-gray-100 rounded-xl animate-pulse" />
						<div className="h-16 bg-gray-100 rounded-xl animate-pulse" />
					</div>
				) : employees.length === 0 ? (
					<div className="p-8 text-center text-gray-400 text-sm">No employees found.</div>
				) : employees.map((emp: any) => {
					const pf = emp.pfSettings || {};
					const mandatory = emp.pfMandatory;
					const isEditing = editId === emp.id;
					const isOptedIn = pf.pfOptIn !== false || mandatory;
					const isEsiOptedIn = pf.esiOptIn !== false;

					return (

						<div key={emp.id} className={`p-4 transition-colors ${isEditing ? 'bg-brand-50/30' : 'hover:bg-gray-50/50'}`}>
							<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
								<div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
									<img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt=""
										className="w-10 h-10 rounded-full object-cover border border-gray-200 shadow-sm shrink-0" />
									<div className="min-w-0">
										<p className="text-sm font-bold text-gray-900 flex flex-wrap items-center gap-2">
											<span className="truncate">{emp.firstName} {emp.lastName}</span>
											{mandatory && <span className="text-[9px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded uppercase tracking-wider font-bold shrink-0">PF Mandatory</span>}
										</p>
										<div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-gray-500 font-medium">
											<span>{emp.department?.name || 'No Dept'}</span>
											<span className="w-1 h-1 bg-gray-300 rounded-full shrink-0"></span>
											<span>Gross: {INR(emp.grossSalary)}</span>
											<span className="w-1 h-1 bg-gray-300 rounded-full shrink-0"></span>
											<span className={`${isOptedIn ? 'text-emerald-600' : 'text-gray-400'}`}>
												{isOptedIn ? 'PF Active' : 'PF Opted Out'}
											</span>
											<span className="w-1 h-1 bg-gray-300 rounded-full shrink-0"></span>
											<span className={`${isEsiOptedIn ? 'text-blue-600' : 'text-gray-400'}`}>
												{isEsiOptedIn ? 'ESI Active' : 'ESI Opted Out'}
											</span>
											{pf.vpfAmount > 0 && (
												<>
													<span className="w-1 h-1 bg-gray-300 rounded-full shrink-0"></span>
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
									<div className="bg-white rounded-xl w-full max-w-2xl shadow-xl animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col overflow-hidden">
										<div className="flex items-center justify-between p-5 sm:p-6 pb-4 sm:pb-5 border-b border-gray-100 shrink-0">
											<h3 className="text-lg font-bold text-gray-900">Edit Settings for {emp.firstName}</h3>
											<button onClick={() => setEditId(null)} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
												<X className="w-5 h-5" />
											</button>
										</div>
										<div className="p-5 sm:p-6 overflow-y-auto">
											<div className="grid grid-cols-1 md:grid-cols-2 gap-8">
												{/* Column 1: Financials */}
												<div className="space-y-4">
													<div>
														<p className="text-xs font-bold text-gray-800 uppercase tracking-wide mb-3">Contributions</p>
														<div className="space-y-3">
															<div className="flex items-center justify-between p-3 border border-gray-100 bg-gray-50 rounded-lg">
																<div>
																	<p className="text-sm font-semibold text-gray-800">PF Opt-In</p>
																	<p className="text-[10px] text-gray-500 mt-0.5">Deduct standard 12% PF</p>
																</div>
																<button onClick={() => setEditForm((f: any) => ({ ...f, pfOptIn: !f.pfOptIn }))}
																	className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editForm.pfOptIn ? 'bg-brand-500' : 'bg-gray-300'}`}>
																	<span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${editForm.pfOptIn ? 'translate-x-5' : 'translate-x-1'}`} />
																</button>
															</div>

															<div className="flex items-center justify-between p-3 border border-gray-100 bg-gray-50 rounded-lg">
																<div>
																	<p className="text-sm font-semibold text-gray-800">ESI Opt-In</p>
																	<p className="text-[10px] text-gray-500 mt-0.5">Deduct standard ESI (0.75% emp / 3.25% employer)</p>
																</div>
																<button onClick={() => setEditForm((f: any) => ({ ...f, esiOptIn: !f.esiOptIn }))}
																	className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editForm.esiOptIn ? 'bg-brand-500' : 'bg-gray-300'}`}>
																	<span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${editForm.esiOptIn ? 'translate-x-5' : 'translate-x-1'}`} />
																</button>
															</div>
														</div>
													</div>
													<div>
														<label className="block text-xs font-semibold text-gray-700 mb-1">Voluntary PF (VPF) Amount</label>
														<div className="relative">
															<span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">₹</span>
															<Input type="number" min={0} value={editForm.vpfAmount || ''}
																onChange={e => setEditForm((f: any) => ({ ...f, vpfAmount: parseFloat(e.target.value) || 0 }))}
																className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" placeholder="0" />
														</div>
														<p className="text-[10px] text-gray-400 mt-1">Extra fixed amount deducted per month.</p>
													</div>
												</div>

												{/* Column 2: Gov IDs */}
												<div className="space-y-4">
													<p className="text-xs font-bold text-gray-800 uppercase tracking-wide mb-3">Statutory Registrations</p>
													<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
														<div className="sm:col-span-1">
															<label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">UAN Number</label>
															<Input type="text" value={editForm.uanNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, uanNumber: e.target.value }))}
																placeholder="100XXXXXXXXX" />
														</div>
														<div className="sm:col-span-1">
															<label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">PF Account</label>
															<Input type="text" value={editForm.pfAccountNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, pfAccountNumber: e.target.value }))}
																placeholder="MH/BAN/XXXX/XXX" />
														</div>
														<div className="col-span-1 sm:col-span-2">
															<label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">ESI Number / IP Number</label>
															<Input type="text" value={editForm.esiNumber}
																onChange={e => setEditForm((f: any) => ({ ...f, esiNumber: e.target.value }))}
																placeholder="3100XXXXXX000XXXX" />
														</div>
													</div>
												</div>
											</div>
										</div>

										<div className="p-5 sm:p-6 pt-4 sm:pt-5 border-t border-gray-100 flex flex-col-reverse sm:flex-row justify-end gap-3 shrink-0 bg-gray-50/50">
											<button onClick={() => setEditId(null)} className="px-5 py-2 text-sm font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 rounded-lg transition-colors w-full sm:w-auto shadow-sm">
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
				<div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between bg-gray-50/30">
					<p className="text-xs text-gray-500">
						Showing {(page - 1) * perPage + 1} to {Math.min(page * perPage, allEmployees.length)} of {allEmployees.length} employees
					</p>
					<div className="flex gap-2">
						<button
							disabled={page === 1}
							onClick={() => setPage(p => Math.max(1, p - 1))}
							className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 transition-colors">
							Previous
						</button>
						<button
							disabled={page === totalPages}
							onClick={() => setPage(p => Math.min(totalPages, p + 1))}
							className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 transition-colors">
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

	if (isLoading) return <div className="h-48 bg-gray-100 rounded-xl animate-pulse" />;

	return (
		<div className="space-y-4 mx-auto pb-10">
			{/* Enable */}
			<div className="bg-white rounded-xl p-5 flex items-center justify-between gap-4">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Clock className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-bold text-gray-900">Overtime Policy</p>
						<p className="text-xs text-gray-500 mt-0.5">Configure threshold for automatic overtime tracking based on shift times.</p>
					</div>
				</div>

				<div className={`relative inline-block w-[38px] h-5 rounded-full cursor-pointer transition-colors shrink-0 ${form.enabled ? 'bg-brand-500' : 'bg-gray-300'}`} onClick={() => setForm(f => ({ ...f, enabled: !f.enabled }))}>
					<div className={`absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all shadow-sm ${form.enabled ? 'left-[20px]' : 'left-[2px]'}`} />
				</div>
			</div>

			{form.enabled && (
				<>
					<div className="bg-white rounded-xl p-6 space-y-6">
						<div className="flex flex-col sm:flex-row gap-6">
							<div className="flex-1 space-y-3">
								<div>
									<label className="text-[13px] font-bold text-gray-900 block mb-1">Threshold Hours</label>
									<p className="text-xs text-gray-500">Count overtime only after this many hours past the shift duration.</p>
								</div>

								<div className="relative w-32 mt-2">
									<Input type="number" min={0} step={0.5} value={form.thresholdHours}
										onChange={e => setForm(f => ({ ...f, thresholdHours: parseFloat(e.target.value) || 0 }))}
										className="pl-4 pr-12 py-2 border border-gray-200 rounded-lg text-sm font-semibold text-gray-900 focus:outline-none focus:border-brand-500 shadow-sm" />
									<span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs">hours</span>
								</div>
							</div>

							<div className="flex-1 bg-indigo-50/50 border border-indigo-100 rounded-xl p-5 flex flex-col justify-center">
								<div className="flex items-center gap-2 mb-2">
									<Info className="w-4 h-4 text-indigo-500" />
									<p className="text-xs font-bold text-indigo-900">How it works</p>
								</div>
								<p className="text-[11px] text-gray-600 leading-relaxed">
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
	const [modal, setModal] = useState<any>(null);
	const router = useRouter();
	// Salary templates now live on the V2 page (/payroll/templates); the V1 editor below is no longer opened from here.
	const [tab, setTab] = useState<'templates' | 'pf' | 'late' | 'minhours' | 'overtime' | 'strict' | 'unapproved'>('pf');
	const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
	const qc = useQueryClient();

	const { data, isLoading, error: templatesError } = useQuery({
		queryKey: ['salary-templates'],
		queryFn: () => api.get('/payroll/templates').then(r => r.data.data || r.data),
		retry: false,
		enabled: false, // V1 templates are retired in this screen (they need the Growth plan and V2 payroll ignores them)
	});
	const templatesPlanError = (templatesError as any)?.response?.status === 403;
	const templatesPlanMsg = (templatesError as any)?.response?.data?.message;

	const deleteMutation = useMutation({
		mutationFn: (id: string) => api.delete(`/payroll/templates/${id}`),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ['salary-templates'] });
			setDeleteConfirmId(null);
		},
		onError: (e: any) => {
			alert(e.response?.data?.message || 'Cannot delete');
			setDeleteConfirmId(null);
		},
	});

	if (!loading && !canManagePayrollSettings) redirect('/404');

	const templates: any[] = data || [];

	return (
		<div>
			<Topbar title="Payroll Settings" breadcrumb={['Finance', 'Payroll']} />
			<div className="px-5 py-4 space-y-4">
				<Link href="/payroll" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700">
					<ArrowLeft className="w-4 h-4" /> Back to Payroll
				</Link>

				<div className="flex border-b border-gray-200 mb-6 overflow-x-auto hide-scrollbar">
					{[{ id: 'templates', label: 'Salary Templates', icon: Settings }, { id: 'pf', label: 'PF / ESI Settings', icon: Users }, { id: 'late', label: 'Late Deduction', icon: AlertTriangle }, { id: 'minhours', label: 'Min Hours', icon: Clock }, { id: 'overtime', label: 'Overtime', icon: Clock }, { id: 'strict', label: 'Strict Attendance', icon: ShieldAlert }, { id: 'unapproved', label: 'Unapproved Leaves', icon: CalendarMinus }].map(t => (
						<button
							key={t.id}
							onClick={() => (t.id === 'templates' ? router.push('/payroll/templates') : setTab(t.id as any))}
							className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 transition-colors whitespace-nowrap ${tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
						>
							<t.icon className="w-4 h-4 shrink-0" />
							{t.label}
						</button>
					))}
				</div>

				{tab === 'templates' && templatesPlanError && (
					<div className="bg-white rounded-xl border border-gray-200">
						<UpgradeGate message={templatesPlanMsg} feature="Salary Templates" />
					</div>
				)}
				{tab === 'templates' && !templatesPlanError && (
					<div className="space-y-4">
						<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
							<div>
								<h3 className="font-bold text-gray-900 text-sm">Salary Templates & Components</h3>
								<p className="text-xs text-gray-500">Manage structure templates and standard pay components for your organization.</p>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Link href="/payroll/components">
									<Button
										icon={<Layers className="w-3.5 h-3.5 text-brand-600" />}
										label="Manage Components"
										className="bg-white border border-gray-300 hover:bg-brand-50 text-gray-700 font-medium text-xs py-2 shadow-sm"
									/>
								</Link>
								<Link href="/payroll/templates">
									<Button
										icon={<Sliders className="w-3.5 h-3.5 text-purple-600" />}
										label="Dynamic Builder"
										className="bg-white border border-gray-300 hover:bg-purple-50 text-gray-700 font-medium text-xs py-2 shadow-sm"
									/>
								</Link>
								<Button
									onClick={() => setModal({})}
									icon={<Plus className="w-3.5 h-3.5" />}
									label="New Template"
									className="text-white bg-brand-600 hover:bg-brand-700 text-xs py-2"
								/>
							</div>
						</div>

						<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
							{isLoading ? [...Array(4)].map((_, i) => <div key={i} className="h-64 bg-gray-100 rounded-xl animate-pulse" />) :
								templates.map((t: any) => {
									const typeConf = TEMPLATE_TYPES.find(x => x.value === t.templateType);
									const earnings = (t.components || []).filter((c: any) => c.componentType === 'EARNING');
									const deductions = (t.components || []).filter((c: any) => c.componentType === 'DEDUCTION');

									return (
										<div key={t.id} className="bg-white rounded-2xl overflow-hidden flex flex-col">
											{/* Header */}
											<div className="p-5 border-b border-gray-100 bg-gradient-to-br from-gray-50 to-white flex items-start justify-between gap-2">
												<div className="min-w-0">
													<div className="flex flex-wrap items-center gap-2 mb-1">
														<h3 className="font-bold text-gray-900 text-[15px] truncate max-w-full">{t.name}</h3>
														<span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 ${typeConf?.color}`}>
															{typeConf?.label}
														</span>
													</div>
													{t.description && <p className="text-xs text-gray-500 leading-relaxed truncate">{t.description}</p>}
												</div>
												<div className="flex gap-1 shrink-0">
													<button onClick={() => setModal(t)} className="p-1.5 bg-white border border-gray-200 hover:border-gray-300 rounded-lg text-gray-500 hover:text-gray-700 transition-colors shadow-sm"><Pencil className="w-3.5 h-3.5" /></button>
													<button onClick={() => setDeleteConfirmId(t.id)} className="p-1.5 bg-white border border-gray-200 hover:border-red-200 rounded-lg text-gray-500 hover:text-red-600 transition-colors shadow-sm"><Trash2 className="w-3.5 h-3.5" /></button>
												</div>
											</div>

											{/* Component Lists */}
											<div className="p-5 flex-1 grid grid-cols-1 sm:grid-cols-2 gap-6 bg-white">
												<div>
													<p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
														<span className="w-2 h-2 rounded-full bg-emerald-400"></span> Earnings
													</p>
													{earnings.length > 0 ? (
														<ul className="space-y-2">
															{earnings.map((c: any) => (
																<li key={c.id} className="text-xs font-medium text-gray-700">{c.name}</li>
															))}
														</ul>
													) : (
														<p className="text-xs text-gray-400 italic">No earnings</p>
													)}
												</div>
												<div>
													<p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
														<span className="w-2 h-2 rounded-full bg-red-400"></span> Deductions
													</p>
													{deductions.length > 0 ? (
														<ul className="space-y-2">
															{deductions.map((c: any) => (
																<li key={c.id} className="text-xs font-medium text-gray-700">{c.name}</li>
															))}
														</ul>
													) : (
														<p className="text-xs text-gray-400 italic">No deductions</p>
													)}
												</div>
											</div>

											{/* Footer statutory */}
											<div className="px-5 py-3.5 bg-gray-50/80 border-t border-gray-100 flex items-center gap-2 flex-wrap">
												{t.pfEnabled && <span className="text-[10px] bg-brand-100 text-brand-700 px-2 py-1 rounded font-bold border border-brand-200">PF {t.pfRate}%</span>}
												{t.esiEnabled && <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-1 rounded font-bold border border-blue-200">ESI</span>}
												{t.profTaxEnabled && <span className="text-[10px] bg-violet-100 text-violet-700 px-2 py-1 rounded font-bold border border-violet-200">{t.profTaxSlab ? 'PTax slab' : `PTax ₹${t.profTaxFixed}`}</span>}

												<div className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 bg-white px-2 py-1 rounded border border-gray-200 shadow-sm">
													<Users className="w-3.5 h-3.5" />
													{t._count?.structures ?? 0}
												</div>
											</div>
										</div>
									);
								})}
							{!isLoading && templates.length === 0 && (
								<div className="col-span-3 bg-white rounded-2xl border border-dashed border-gray-300 py-16 text-center text-gray-400 flex flex-col items-center justify-center">
									<Settings className="w-10 h-10 mx-auto mb-3 opacity-30 text-brand-600" />
									<p className="font-semibold text-gray-700">No salary templates yet</p>
									<p className="text-xs text-gray-500 mt-1 max-w-sm">Create templates matching your org's salary groups or customize your component library.</p>
									<div className="flex items-center gap-3 mt-5">
										<Link href="/payroll/components">
											<Button
												icon={<Layers className="w-3.5 h-3.5 text-brand-600" />}
												label="Manage Components"
												className="bg-white border border-gray-300 hover:bg-brand-50 text-gray-700 text-xs shadow-sm"
											/>
										</Link>
										<Button
											onClick={() => setModal({})}
											icon={<Plus className="w-3.5 h-3.5" />}
											label="Create New Template"
											className="text-white text-xs bg-brand-600 hover:bg-brand-700"
										/>
									</div>
								</div>
							)}
						</div>
					</div>
				)}

				{tab === 'pf' && <PfSettingsPanel />}
				{tab === 'late' && <LateDeductionPanel />}
				{tab === 'minhours' && <MinHoursPanel />}
				{tab === 'overtime' && <OvertimePanel />}
				{tab === 'strict' && <StrictAttendancePanel />}
				{tab === 'unapproved' && <UnapprovedLeavePanel />}

			</div>

			{modal !== null && (
				<TemplateEditor
					template={Object.keys(modal).length ? modal : null}
					onClose={() => setModal(null)}
				/>
			)}

			<ConfirmAlertModal
				isOpen={!!deleteConfirmId}
				title="Delete Salary Template?"
				message="Are you sure you want to delete this salary template? This cannot be undone."
				icon={<Trash2 className="w-8 h-8 text-red-500" />}
				confirmText="Yes, delete it"
				onConfirm={() => deleteConfirmId && deleteMutation.mutate(deleteConfirmId)}
				onCancel={() => setDeleteConfirmId(null)}
				isLoading={deleteMutation.isPending}
				danger={true}
			/>
		</div>
	);
}