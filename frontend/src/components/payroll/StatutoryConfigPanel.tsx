'use client';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Landmark, Plus, Trash2, RotateCcw, Save, Info } from 'lucide-react';
import api from '@/lib/api';

type Cfg = {
	pfCeilings: { from: string; ceiling: number | string }[];
	pfRate: number | string;
	pfAdminRate: number | string;
	esiCeiling: number | string | null;
	esiEmployeeRate: number | string;
	esiEmployerRate: number | string;
	ptSlabs: { upTo: number | string | null; amount: number | string }[];
	employerShareFromGross: boolean;
	ptAsCompanyCost: boolean;
	ptDeductFromPay: boolean;
	employeeSharesFromCtc: boolean;
	pfRoundDecimals: number;
};

const PRESETS: Record<string, { label: string; help: string; flags: Partial<Cfg> }> = {
	CTC_SHEET: {
		label: 'CTC sheet (default)',
		help: 'Salary components add up to the in-hand pay. Employee + employer PF, PF admin and PT are paid out of CTC on top of it.',
		flags: { employerShareFromGross: false, ptAsCompanyCost: true, ptDeductFromPay: false, employeeSharesFromCtc: true },
	},
	FROM_GROSS: {
		label: 'Carved out of gross',
		help: 'Employee and employer PF / ESI shares and PT are deducted from the gross salary.',
		flags: { employerShareFromGross: true, ptAsCompanyCost: false, ptDeductFromPay: false, employeeSharesFromCtc: false },
	},
};
const FLAG_KEYS = ['employerShareFromGross', 'ptAsCompanyCost', 'ptDeductFromPay', 'employeeSharesFromCtc'] as const;
const FLAG_LABELS: Record<(typeof FLAG_KEYS)[number], string> = {
	employerShareFromGross: 'Employer PF / ESI share is taken out of gross pay',
	ptAsCompanyCost: 'PT is part of CTC on top of gross (company pays it from CTC)',
	ptDeductFromPay: 'PT is also deducted from take-home pay',
	employeeSharesFromCtc: 'Employee PF / ESI share is paid out of CTC (does not reduce take-home)',
};

function modelOf(c: Cfg) {
	for (const [k, p] of Object.entries(PRESETS)) {
		if (FLAG_KEYS.every((f) => (c as any)[f] === (p.flags as any)[f])) return k;
	}
	return 'CUSTOM';
}

const box = 'w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 bg-surface';
const lbl = 'block text-xs font-semibold text-fg-2 mb-1';

function NumField({ label, value, onChange, suffix, step = 'any' }: any) {
	return (
		<div>
			<label className={lbl}>{label}</label>
			<div className="relative">
				<input type="number" step={step} min={0} className={box} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
				{suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-fg-subtle">{suffix}</span>}
			</div>
		</div>
	);
}

export default function StatutoryConfigPanel({ canEdit = true }: { canEdit?: boolean }) {
	const qc = useQueryClient();
	const [form, setForm] = useState<Cfg | null>(null);
	const [error, setError] = useState('');
	const [customOpen, setCustomOpen] = useState(false);

	const { data, isLoading } = useQuery({
		queryKey: ['statutory-config'],
		queryFn: () => api.get('/salary/statutory-config').then((r) => r.data.data || r.data),
	});

	useEffect(() => {
		if (data?.config) setForm(JSON.parse(JSON.stringify(data.config)));
	}, [data]);

	const onDone = (msg: string) => (r: any) => {
		const d = r.data.data || r.data;
		qc.setQueryData(['statutory-config'], d);
		setError('');
		toast.success(msg);
	};
	const onFail = (e: any) => {
		const m = e?.response?.data?.message;
		setError(Array.isArray(m) ? m.join(' ') : m || 'Could not save');
	};

	const save = useMutation({
		mutationFn: () => {
			const f = form!;
			const n = (v: any) => (v === '' || v === null || v === undefined ? v : Number(v));
			return api.put('/salary/statutory-config', {
				...f,
				pfRate: n(f.pfRate), pfAdminRate: n(f.pfAdminRate),
				esiEmployeeRate: n(f.esiEmployeeRate), esiEmployerRate: n(f.esiEmployerRate),
				esiCeiling: f.esiCeiling === null || f.esiCeiling === '' ? null : Number(f.esiCeiling),
				pfCeilings: f.pfCeilings.map((c) => ({ from: c.from, ceiling: n(c.ceiling) })),
				ptSlabs: f.ptSlabs.map((s, i) => ({ upTo: i === f.ptSlabs.length - 1 ? null : n(s.upTo), amount: n(s.amount) })),
			});
		},
		onSuccess: onDone('Statutory rules saved. They apply from the next payroll run.'),
		onError: onFail,
	});
	const reset = useMutation({
		mutationFn: () => api.delete('/salary/statutory-config'),
		onSuccess: onDone('Statutory rules reset to the defaults.'),
		onError: onFail,
	});

	if (isLoading || !form) return <div className="h-48 bg-surface-3 rounded-xl animate-pulse" />;

	const set = (k: keyof Cfg, v: any) => setForm((f) => ({ ...(f as Cfg), [k]: v }));
	const model = modelOf(form);
	const dirty = JSON.stringify(form) !== JSON.stringify(data?.config);
	const ro = !canEdit;

	return (
		<fieldset disabled={ro} className="space-y-4 mx-auto pb-10">
			<div className="bg-surface rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-line shadow-xs">
				<div className="flex items-center gap-4">
					<div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
						<Landmark className="w-5 h-5 text-indigo-500" />
					</div>
					<div>
						<p className="text-sm font-semibold text-fg">PF, ESI &amp; Professional Tax rules</p>
						<p className="text-xs text-fg-muted mt-0.5">
							{data?.customised ? 'Your organisation has its own rules.' : 'Using the built-in defaults (West Bengal PT).'}
							{' '}Changes apply to the next payroll run and to new salary assignments; payslips already generated do not change.
						</p>
					</div>
				</div>
				{canEdit && (
					<div className="flex gap-2 shrink-0">
						<button type="button" disabled={!data?.customised || reset.isPending}
							onClick={() => { if (confirm('Reset PF / ESI / PT rules to the built-in defaults?')) reset.mutate(); }}
							className="px-3 py-2 text-sm font-semibold rounded-lg border border-line text-fg-2 hover:bg-surface-2 disabled:opacity-40 flex items-center gap-1.5">
							<RotateCcw className="w-4 h-4" /> Reset to defaults
						</button>
						<button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()}
							className="px-4 py-2 text-sm font-semibold rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40 flex items-center gap-1.5">
							<Save className="w-4 h-4" /> {save.isPending ? 'Saving…' : 'Save'}
						</button>
					</div>
				)}
			</div>

			{error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{error}</div>}

			{/* Money model */}
			<div className="bg-surface rounded-xl p-5 space-y-3 border border-line shadow-xs">
				<p className="text-sm font-semibold text-fg">How CTC is split</p>
				<div className="grid sm:grid-cols-3 gap-2">
					{[...Object.entries(PRESETS), ['CUSTOM', { label: 'Custom', help: 'Pick each rule yourself below.', flags: {} }] as const].map(([k, p]: any) => (
						<label key={k} className={`border rounded-xl p-3 cursor-pointer ${model === k ? 'border-brand-500 bg-brand-50/40' : 'border-line hover:bg-surface-2'}`}>
							<div className="flex items-center gap-2">
								<input type="radio" name="model" checked={model === k}
									onChange={() => { if (k === 'CUSTOM') setCustomOpen(true); else setForm((f) => ({ ...(f as Cfg), ...p.flags })); }} />
								<span className="text-sm font-semibold text-fg">{p.label}</span>
							</div>
							<p className="text-xs text-fg-muted mt-1">{p.help}</p>
						</label>
					))}
				</div>
				{(model === 'CUSTOM' || customOpen) && (
					<div className="space-y-2 border-t border-line pt-3">
						{FLAG_KEYS.map((k) => (
							<label key={k} className="flex items-center gap-2 text-sm text-fg-2">
								<input type="checkbox" checked={!!form[k]} onChange={(e) => set(k, e.target.checked)} />
								{FLAG_LABELS[k]}
							</label>
						))}
					</div>
				)}
			</div>

			{/* PF */}
			<div className="bg-surface rounded-xl p-5 space-y-4 border border-line shadow-xs">
				<p className="text-sm font-semibold text-fg">Provident Fund</p>
				<div className="grid sm:grid-cols-3 gap-3">
					<NumField label="PF rate (employee and employer, each)" value={form.pfRate} suffix="%" onChange={(v: any) => set('pfRate', v)} />
					<NumField label="PF admin charge (incl. EDLI)" value={form.pfAdminRate} suffix="%" onChange={(v: any) => set('pfAdminRate', v)} />
					<div>
						<label className={lbl}>Rounding of PF amounts</label>
						<select className={box} value={form.pfRoundDecimals} onChange={(e) => set('pfRoundDecimals', Number(e.target.value))}>
							<option value={0}>Whole rupees (EPFO)</option>
							<option value={2}>Paise</option>
						</select>
					</div>
				</div>
				<div>
					<label className={lbl}>PF wage ceiling (the ceiling in force on each day of the month is used; a month that changes is day-weighted)</label>
					<div className="space-y-2">
						{form.pfCeilings.map((c, i) => (
							<div key={i} className="flex items-center gap-2">
								<span className="text-xs text-fg-muted w-10">From</span>
								<input type="date" className={`${box} max-w-[180px]`} value={c.from}
									onChange={(e) => set('pfCeilings', form.pfCeilings.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
								<span className="text-xs text-fg-muted">₹</span>
								<input type="number" min={1} className={`${box} max-w-[160px]`} value={c.ceiling}
									onChange={(e) => set('pfCeilings', form.pfCeilings.map((x, j) => (j === i ? { ...x, ceiling: e.target.value } : x)))} />
								<button type="button" aria-label="Remove ceiling" disabled={form.pfCeilings.length < 2}
									onClick={() => set('pfCeilings', form.pfCeilings.filter((_, j) => j !== i))}
									className="p-2 text-fg-subtle hover:text-red-500 disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
							</div>
						))}
						<button type="button" onClick={() => set('pfCeilings', [...form.pfCeilings, { from: '', ceiling: '' }])}
							className="text-xs font-semibold text-brand-600 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add ceiling change</button>
					</div>
				</div>
			</div>

			{/* ESI */}
			<div className="bg-surface rounded-xl p-5 space-y-4 border border-line shadow-xs">
				<p className="text-sm font-semibold text-fg">ESI</p>
				<div className="grid sm:grid-cols-3 gap-3">
					<NumField label="Employee rate" value={form.esiEmployeeRate} suffix="%" onChange={(v: any) => set('esiEmployeeRate', v)} />
					<NumField label="Employer rate" value={form.esiEmployerRate} suffix="%" onChange={(v: any) => set('esiEmployerRate', v)} />
					<div>
						<label className={lbl}>Applies while monthly gross is at most</label>
						<input type="number" min={1} className={box} disabled={form.esiCeiling === null} value={form.esiCeiling ?? ''}
							onChange={(e) => set('esiCeiling', e.target.value)} />
						<label className="flex items-center gap-2 text-xs text-fg-2 mt-1.5">
							<input type="checkbox" checked={form.esiCeiling === null}
								onChange={(e) => set('esiCeiling', e.target.checked ? null : 21000)} /> No limit
						</label>
					</div>
				</div>
			</div>

			{/* PT */}
			<div className="bg-surface rounded-xl p-5 space-y-3 border border-line shadow-xs">
				<p className="text-sm font-semibold text-fg">Professional Tax slabs (monthly)</p>
				<p className="text-xs text-fg-muted flex items-start gap-1.5"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
					The first slab whose upper limit is not below the monthly pay applies. The last slab covers everything above. For a state without PT, keep one slab with amount 0.</p>
				<div className="space-y-2">
					{form.ptSlabs.map((s, i) => {
						const last = i === form.ptSlabs.length - 1;
						return (
							<div key={i} className="flex items-center gap-2">
								<span className="text-xs text-fg-muted w-24">{last ? 'Above that' : 'Pay up to ₹'}</span>
								{last ? <div className="max-w-[160px] w-full" /> : (
									<input type="number" min={0} className={`${box} max-w-[160px]`} value={s.upTo ?? ''}
										onChange={(e) => set('ptSlabs', form.ptSlabs.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)))} />
								)}
								<span className="text-xs text-fg-muted">PT ₹</span>
								<input type="number" min={0} className={`${box} max-w-[120px]`} value={s.amount}
									onChange={(e) => set('ptSlabs', form.ptSlabs.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
								<button type="button" aria-label="Remove slab" disabled={form.ptSlabs.length < 2}
									onClick={() => set('ptSlabs', form.ptSlabs.filter((_, j) => j !== i).map((x, j, a) => (j === a.length - 1 ? { ...x, upTo: null } : x)))}
									className="p-2 text-fg-subtle hover:text-red-500 disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
							</div>
						);
					})}
					<button type="button"
						onClick={() => {
							const slabs = [...form.ptSlabs];
							const prev = slabs.length > 1 ? Number(slabs[slabs.length - 2].upTo) || 0 : 0;
							slabs.splice(slabs.length - 1, 0, { upTo: prev + 10000, amount: 0 });
							set('ptSlabs', slabs);
						}}
						className="text-xs font-semibold text-brand-600 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add slab</button>
				</div>
			</div>
		</fieldset>
	);
}
