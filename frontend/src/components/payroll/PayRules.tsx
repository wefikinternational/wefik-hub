'use client';
import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Btn, Skeleton } from '@/components/ui/primitives';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

const inr = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const pl = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
type Form = Record<string, any>;
type Rule = {
	key: string; read: string; write: string; method?: 'patch' | 'put'; name: string; defaults: Form;
	/** The rule as it stands, in one sentence. */
	says: (f: Form) => string;
	off: string;
	/** What it means for one made-up person. */
	example?: (f: Form) => string;
	fields: (f: Form, set: (k: string, v: any) => void) => React.ReactNode;
};

/** A number inside a sentence. */
function Num({ value, onChange, unit, before, label, step = 1, min = 0, max }: { value: number; onChange: (v: number) => void; unit?: string; before?: string; label: string; step?: number; min?: number; max?: number }) {
	return (
		<span className="mx-1.5 inline-flex items-center rounded-lg border border-line-strong bg-surface px-3 focus-within:border-brand-500 focus-within:ring-[3px] focus-within:ring-brand-500/20">
			{before && <span className="mr-1 text-fg-muted">{before}</span>}
			<input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={e => onChange(e.target.value === '' ? min : Number(e.target.value))} className="h-10 w-16 bg-transparent text-center text-[16px] font-semibold text-fg outline-none" />
			{unit && <span className="ml-1 text-fg-muted">{unit}</span>}
		</span>
	);
}
function Choice({ on, onPick, title, children }: { on: boolean; onPick: () => void; title: string; children?: React.ReactNode }) {
	return (
		<button type="button" role="radio" aria-checked={on} onClick={onPick} className={cn('rounded-2xl px-5 py-4 text-left transition-colors', on ? 'bg-pick text-on-pick' : 'bg-surface-3 text-fg-2 hover:bg-surface-4')}>
			<span className="block text-[15px] font-semibold">{title}</span>{children && <span className="mt-0.5 block text-[14px] opacity-80">{children}</span>}
		</button>
	);
}
const line = 'text-[16px] leading-[3.1rem] text-fg-2';

const RULES: Rule[] = [
	{
		key: 'late-deduction-policy', read: '/payroll/late-deduction-policy', write: '/payroll/late-deduction-policy', name: 'Coming late',
		defaults: { enabled: false, graceLateCount: 3, deductionMethod: 'PERCENT_BASIC', ratePercent: 1, fixedAmount: 0, halfDayAfterN: 2, maxDeductionPercent: 0 },
		off: 'Late marks do not change anyone’s pay.',
		says: f => `${f.graceLateCount ? `${pl(f.graceLateCount, 'late mark')} a month ${f.graceLateCount === 1 ? 'is' : 'are'} free, then` : 'From the first late mark,'} ${f.deductionMethod === 'PERCENT_BASIC' ? `${f.ratePercent}% of basic pay each` : f.deductionMethod === 'PER_LATE_FIXED' ? `${inr(f.fixedAmount)} each` : `half a day’s pay for every ${pl(f.halfDayAfterN, 'late mark')}`}${f.maxDeductionPercent > 0 ? `, at most ${f.maxDeductionPercent}% of basic pay` : ''}.`,
		example: f => {
			const n = Math.max(0, 5 - f.graceLateCount), basic = 30000;
			let d = f.deductionMethod === 'PERCENT_BASIC' ? (basic * n * f.ratePercent) / 100 : f.deductionMethod === 'PER_LATE_FIXED' ? n * f.fixedAmount : Math.floor(n / Math.max(1, f.halfDayAfterN)) * 0.5 * (basic / 26);
			if (f.maxDeductionPercent > 0) d = Math.min(d, (basic * f.maxDeductionPercent) / 100);
			return `Someone with ₹30,000 basic pay and 5 late marks loses ${inr(d)}.`;
		},
		fields: (f, set) => <>
			<p className={line}>Each month, the first<Num label="Free late marks" value={f.graceLateCount} max={31} onChange={v => set('graceLateCount', v)} />late marks are free. After that, take:</p>
			<div role="radiogroup" aria-label="What to take" className="grid gap-2 sm:grid-cols-3">
				<Choice on={f.deductionMethod === 'PERCENT_BASIC'} onPick={() => set('deductionMethod', 'PERCENT_BASIC')} title="A share of basic pay" />
				<Choice on={f.deductionMethod === 'PER_LATE_FIXED'} onPick={() => set('deductionMethod', 'PER_LATE_FIXED')} title="A fixed amount" />
				<Choice on={f.deductionMethod === 'HALF_DAY_AFTER'} onPick={() => set('deductionMethod', 'HALF_DAY_AFTER')} title="Half a day" />
			</div>
			<p className={line}>
				{f.deductionMethod === 'PERCENT_BASIC' && <>Take<Num label="Share of basic pay" value={f.ratePercent} step={0.1} max={100} unit="%" onChange={v => set('ratePercent', v)} />of basic pay for each late mark.</>}
				{f.deductionMethod === 'PER_LATE_FIXED' && <>Take<Num label="Amount" value={f.fixedAmount} step={50} before="₹" onChange={v => set('fixedAmount', v)} />for each late mark.</>}
				{f.deductionMethod === 'HALF_DAY_AFTER' && <>Take half a day’s pay for every<Num label="Late marks" value={f.halfDayAfterN} min={1} max={10} onChange={v => set('halfDayAfterN', v)} />late marks.</>}
			</p>
			<p className={line}>Never take more than<Num label="Most to take" value={f.maxDeductionPercent} max={100} unit="%" onChange={v => set('maxDeductionPercent', v)} />of basic pay. {f.maxDeductionPercent > 0 ? '' : 'Now 0: there is no limit.'}</p>
		</>,
	},
	{
		key: 'min-hours-policy', read: '/payroll/min-hours-policy', write: '/payroll/min-hours-policy', name: 'Too few hours in a month',
		defaults: { enabled: false, graceHours: 5, useShiftMinHours: true, fixedMonthlyHours: 0 },
		off: 'Hours worked in a month do not change anyone’s pay.',
		says: f => `Hours missing from ${f.useShiftMinHours ? 'the person’s shift' : `${f.fixedMonthlyHours} hours a month`} are not paid, after ${pl(f.graceHours, 'free hour')}.`,
		example: f => {
			const need = f.useShiftMinHours ? 21 * 8.5 : f.fixedMonthlyHours, short = Math.max(0, need - f.graceHours - 160);
			return `Needed: ${need} hours. Someone with ₹30,000 basic pay who works 160 hours loses ${inr(short * (30000 / (21 * 8.5)))}.`;
		},
		fields: (f, set) => <>
			<p className="mb-3 text-[16px] text-fg-2">How many hours must a person work in a month?</p>
			<div role="radiogroup" aria-label="Hours needed" className="grid gap-2 sm:grid-cols-2">
				<Choice on={f.useShiftMinHours} onPick={() => set('useShiftMinHours', true)} title="What their shift says">Working days times the shift’s hours. Best for most teams.</Choice>
				<Choice on={!f.useShiftMinHours} onPick={() => set('useShiftMinHours', false)} title="The same for everyone">You set one number.</Choice>
			</div>
			{!f.useShiftMinHours && <p className={line}>Everyone works at least<Num label="Hours a month" value={f.fixedMonthlyHours} step={0.5} max={744} onChange={v => set('fixedMonthlyHours', v)} />hours a month.</p>}
			<p className={line}>The first<Num label="Free hours" value={f.graceHours} step={0.5} max={100} onChange={v => set('graceHours', v)} />missing hours are free.</p>
		</>,
	},
	{
		key: 'strict-attendance-policy', read: '/payroll/strict-attendance-policy', write: '/payroll/policies/strict-attendance', name: 'Short days',
		defaults: { enabled: false, absentThreshold: 3.5, halfDayThreshold: 7 },
		off: 'A day counts as worked, however short it was.',
		says: f => `Under ${f.absentThreshold} hours counts as absent, under ${f.halfDayThreshold} hours as half a day.`,
		fields: (f, set) => <>
			<p className={line}>A day shorter than<Num label="Absent below" value={f.absentThreshold} step={0.5} max={24} onChange={v => set('absentThreshold', v)} />hours counts as absent.</p>
			<p className={line}>A day shorter than<Num label="Half day below" value={f.halfDayThreshold} step={0.5} max={24} onChange={v => set('halfDayThreshold', v)} />hours counts as half a day.</p>
			{f.absentThreshold >= f.halfDayThreshold && <p className="text-[15px] text-red-600">The second number must be higher than the first.</p>}
		</>,
	},
	{
		key: 'unapproved-leave-policy', read: '/payroll/policies/unapproved-leave', write: '/payroll/policies/unapproved-leave', name: 'Away without approved leave',
		defaults: { enabled: false, multiplier: 1 },
		off: 'A missing day costs one day’s pay, nothing more.',
		says: f => `A missing day costs ${pl(f.multiplier, 'day', 'days')} of pay.`,
		example: f => `Someone who earns ₹1,000 a day and is away for a day loses ${inr(1000 * f.multiplier)}.`,
		fields: (f, set) => <p className={line}>A day away without approved leave costs<Num label="Days of pay" value={f.multiplier} step={0.5} min={1} max={10} onChange={v => set('multiplier', v)} />days of pay.</p>,
	},
	{
		key: 'overtime-policy', read: '/overtime/policy', write: '/overtime/policy', method: 'put', name: 'Overtime',
		defaults: { enabled: false, thresholdHours: 2 },
		off: 'Extra hours are not counted.',
		says: f => `Working ${pl(f.thresholdHours, 'hour')} past the shift sends a request to the manager.`,
		fields: (f, set) => <p className={line}>When someone works<Num label="Extra hours" value={f.thresholdHours} step={0.5} max={12} onChange={v => set('thresholdHours', v)} />hours longer than their shift, ask their manager to approve the overtime.</p>,
	},
];

/** The rules that change pay, each as one sentence with a switch. Open one to change its numbers. */
export default function PayRules() {
	return (
		<div className="max-w-4xl">
			<ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{RULES.map(r => <RuleRow key={r.key} rule={r} />)}</ul>
			<p className="mt-4 px-1 text-[14px] text-fg-muted">Changes count from the next payroll run. Payslips that are already made stay as they are.</p>
		</div>
	);
}

function RuleRow({ rule }: { rule: Rule }) {
	const qc = useQueryClient();
	const id = useId();
	const [form, setForm] = useState<Form>(rule.defaults);
	const [open, setOpen] = useState(false);
	const { data, isLoading } = useQuery({ queryKey: [rule.key], queryFn: () => api.get(rule.read).then(r => r.data.data || r.data) });
	const saved: Form = Object.fromEntries(Object.entries(rule.defaults).map(([k, v]) => [k, data?.[k] ?? v]));
	// Take over the saved numbers only when they really changed, so a refresh never wipes what is being typed.
	const stored = JSON.stringify(saved);
	useEffect(() => { setForm(JSON.parse(stored)); }, [stored]);

	const save = useMutation({
		mutationFn: (f: Form) => api[rule.method ?? 'patch'](rule.write, f),
		onSuccess: (_r, f) => { qc.setQueryData([rule.key], (o: any) => ({ ...o, ...f })); qc.invalidateQueries({ queryKey: [rule.key] }); toast.success(`${rule.name}: ${f.enabled ? 'saved' : 'switched off'}`); },
		onError: () => setForm(saved),
	});
	const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
	const on = !!form.enabled;
	const dirty = Object.keys(saved).some(k => saved[k] !== form[k]);
	const wrong = rule.key === 'strict-attendance-policy' && form.absentThreshold >= form.halfDayThreshold;
	const flip = () => { const f = { ...(dirty ? form : saved), enabled: !on }; setForm(f); setOpen(!on); save.mutate(f); };

	if (isLoading) return <li className="p-6"><Skeleton className="h-10" /></li>;
	return (
		<li>
			<div className="flex items-center gap-4 px-5 py-5 sm:px-7">
				<button type="button" onClick={() => on && setOpen(!open)} aria-expanded={on ? open : undefined} aria-controls={on ? id : undefined} className={cn('min-w-0 flex-1 text-left', !on && 'cursor-default')}>
					<span className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-fg">{rule.name}{on && <ChevronDown className={cn('h-5 w-5 text-fg-subtle transition-transform', open && 'rotate-180')} aria-hidden />}</span>
					<span className="mt-0.5 block text-[15px] text-fg-muted">{on ? rule.says(form) : rule.off}</span>
				</button>
				<button type="button" role="switch" aria-checked={on} aria-label={rule.name} disabled={save.isPending} onClick={flip} className={cn('relative h-8 w-[52px] shrink-0 rounded-full transition-colors', on ? 'bg-[#5d9110] dark:bg-[#7fb526]' : 'bg-line-strong')}>
					<span className={cn('absolute left-1 top-1 h-6 w-6 rounded-full bg-white transition-transform', on && 'translate-x-5')} />
				</button>
			</div>
			{on && open && (
				<fieldset id={id} disabled={save.isPending} className="min-w-0 px-5 pb-6 sm:px-7">
					<div className="rounded-2xl bg-surface-2 px-5 py-4 sm:px-6">{rule.fields(form, set)}</div>
					<div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
						<p className="flex-1 basis-60 text-[15px] text-fg-muted">{rule.example ? <><b className="font-semibold text-fg">For example:</b> {rule.example(form)}</> : null}</p>
						{dirty && <Btn variant="ghost" onClick={() => setForm(saved)}>Undo changes</Btn>}
						<Btn disabled={!dirty || wrong || save.isPending} onClick={() => save.mutate(form)}>{dirty ? 'Save' : 'Saved'}</Btn>
					</div>
				</fieldset>
			)}
		</li>
	);
}
