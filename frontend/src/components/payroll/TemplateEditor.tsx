'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Btn, Panel } from '@/components/ui/primitives';
import Select from '@/components/ui/Select';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { type Draft, isPercent, type Part, partFromComponent, payloadOf, previewOf, statutoryOf } from './template';

const inr = (v: any) => '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const HOW = [
	{ value: 'PERCENT_OF_GROSS', label: '% of gross pay' },
	{ value: 'PERCENT_OF_BASIC', label: '% of basic pay' },
	{ value: 'PERCENT_OF_CTC', label: '% of the whole package' },
	{ value: 'FIXED', label: 'A fixed amount' },
	{ value: 'REMAINDER', label: 'Whatever is left' },
	{ value: 'STATUTORY', label: 'Set by law' },
	{ value: 'FORMULA', label: 'A formula' },
];
const LAW = [{ value: 'PF', label: 'PF' }, { value: 'ESI', label: 'ESI' }, { value: 'PROFESSIONAL_TAX', label: 'Professional tax' }, { value: 'TDS', label: 'Income tax (TDS)' }];
const field = 'h-11 rounded-lg border border-line-strong bg-surface px-3 text-[15px] text-fg focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20';

/** Edit one salary template: what the pay is made of on the left, a worked example on the right. */
export default function TemplateEditor({ id, start, components, names, onSaved, onClose }: { id: string | null; start: Draft; components: any[]; names: string[]; onSaved: (id: string) => void; onClose: () => void }) {
	const qc = useQueryClient();
	const [d, setD] = useState<Draft>(start);
	const [saved, setSaved] = useState(() => (id ? JSON.stringify(payloadOf(start)) : ''));
	const [ctc, setCtc] = useState(600000);
	const [ex, setEx] = useState<any>(null);
	const [exError, setExError] = useState('');
	const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }));
	const edit = (code: string, p: Partial<Part>) => setD(x => ({ ...x, parts: x.parts.map(i => (i.code === code ? { ...i, ...p } : i)) }));

	// The example follows every change, after a short pause; an old answer never replaces a newer one.
	const turn = useRef(0);
	const question = useMemo(() => JSON.stringify(previewOf(d, ctc)), [d, ctc]);
	useEffect(() => {
		if (!d.parts.length || ctc <= 0) { setEx(null); setExError(''); return; }
		const mine = ++turn.current;
		const t = setTimeout(() => {
			api.post('/salary/calculate-preview', JSON.parse(question), { quiet: true } as any)
				.then(r => { if (mine === turn.current) { setEx(r.data.data || r.data); setExError(''); } })
				.catch(e => { if (mine === turn.current) { const m = e?.response?.data?.message; setEx(null); setExError((Array.isArray(m) ? m[0] : m) || 'The example could not be worked out.'); } });
		}, 450);
		return () => clearTimeout(t);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [question]);

	const save = useMutation({
		mutationFn: (p: ReturnType<typeof payloadOf>) => (id ? api.post(`/salary/templates/${id}/versions`, { ...p, changeNotes: `Updated ${p.name}` }) : api.post('/salary/templates', p)),
		onSuccess: (r: any, p) => {
			setSaved(JSON.stringify(p));
			toast.success(`${p.name} is saved`);
			qc.invalidateQueries({ queryKey: ['salary-templates-v2'] });
			const made = r?.data?.data || r?.data;
			if (!id && made?.id) onSaved(made.id);
		},
	});
	const name = d.name.trim();
	const taken = names.some(n => n.trim().toLowerCase() === name.toLowerCase());
	const dirty = JSON.stringify(payloadOf(d)) !== saved;
	const why = !name ? 'Give it a name.' : taken ? 'Another template has this name.' : !d.parts.length ? 'Add at least one part.' : '';
	const leave = () => { if (!dirty || (!id && !d.parts.length && !name) || confirm('Leave without saving your changes?')) onClose(); };

	const group = (earn: boolean) => {
		const list = d.parts.filter(p => (p.type === 'EARNING') === earn);
		// PF, ESI and professional tax come from the switches; offering them again would only confuse.
		const bySwitch: Record<string, boolean> = { PF: d.pfEnabled, ESI: d.esiEnabled, PROFESSIONAL_TAX: d.profTaxEnabled };
		const left = components.filter(c => (c.type === 'EARNING') === earn && !d.parts.some(p => p.code === c.code) && (earn || !bySwitch[statutoryOf(c)]));
		return (
			<Panel title={earn ? 'What is paid' : 'Taken off, or paid by WEFIK'} bodyClassName="!px-0 !pb-3">
				{(list.length === 0 || !earn) && <p className="px-6 pb-3 text-[15px] text-fg-muted">{earn ? 'Start with basic pay.' : 'PF, ESI and professional tax are worked out for you by the switches above.'}</p>}
				<ul>{list.map(p => <Row key={p.code} p={p} amount={ex?.items?.find((i: any) => i.code === p.code)?.fullMonthlyAmount} edit={x => edit(p.code, x)} remove={() => set({ parts: d.parts.filter(i => i.code !== p.code) })} />)}</ul>
				<div className="flex flex-wrap gap-2 px-6 pb-3 pt-3">
					{left.map(c => <button key={c.id} type="button" onClick={() => setD(x => ({ ...x, parts: [...x.parts, partFromComponent(c, x.parts.length)] }))} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-surface-3 px-4 text-[14px] font-medium text-fg transition-colors hover:bg-surface-4"><Plus className="h-4 w-4" />{c.name}</button>)}
				</div>
			</Panel>
		);
	};

	return (
		<div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
			<div className="space-y-5">
				<section className="rounded-2xl bg-surface p-5 sm:p-7">
					<label className="block"><span className="mb-1.5 block text-[14px] font-medium text-fg-2">Name</span><input value={d.name} onChange={e => set({ name: e.target.value })} placeholder="Full time, with PF" maxLength={80} className={cn(field, 'w-full max-w-md')} /></label>
					<div className="mt-5 flex flex-wrap gap-2">
						{([['pfEnabled', 'PF'], ['esiEnabled', 'ESI'], ['profTaxEnabled', 'Professional tax']] as const).map(([k, t]) => (
							<button key={k} type="button" role="switch" aria-checked={d[k]} onClick={() => set({ [k]: !d[k] })} className={cn('inline-flex h-11 items-center gap-2.5 rounded-full px-5 text-[15px] font-medium transition-colors', d[k] ? 'bg-pick text-on-pick' : 'bg-surface-3 text-fg-muted')}>
								<span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', d[k] ? 'bg-brand-500' : 'bg-line-strong')} />{t} {d[k] ? 'on' : 'off'}
							</button>
						))}
					</div>
				</section>
				{group(true)}
				{group(false)}
			</div>

			<aside className="space-y-4 lg:sticky lg:top-20">
				<section className="rounded-3xl bg-focus p-6">
					<h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">Example</h2>
					<label className="mt-3 block"><span className="mb-1.5 block text-[14px] text-fg-muted">Package a year (CTC)</span>
						<span className="flex h-12 items-center rounded-xl bg-focus-row px-4 text-[19px] font-semibold text-fg focus-within:ring-2 focus-within:ring-brand-500"><span className="mr-1.5 text-fg-muted">₹</span><input inputMode="numeric" value={ctc ? ctc.toLocaleString('en-IN') : ''} onChange={e => setCtc(Math.min(1e10, Number(e.target.value.replace(/\D/g, '')) || 0))} className="w-full bg-transparent outline-none" /></span></label>
					{ex ? <Payslip ex={ex} /> : <p className="mt-5 text-[15px] text-fg-muted">{exError || 'Add parts to see what a person takes home.'}</p>}
				</section>
				<div className="flex flex-wrap items-center gap-2">
					<Btn size="lg" className="flex-1" disabled={!dirty || !!why || save.isPending} onClick={() => save.mutate(payloadOf(d))}>{save.isPending ? 'Saving' : dirty || !id ? 'Save template' : 'Saved'}</Btn>
					<Btn size="lg" variant="secondary" onClick={leave}>Close</Btn>
				</div>
				{dirty && why && <p className="px-1 text-[14px] text-fg-muted">{why}</p>}
				{id && dirty && !why && <p className="px-1 text-[14px] text-fg-muted">People who already have this template keep their pay until you give them the new version.</p>}
			</aside>
		</div>
	);
}

function Row({ p, amount, edit, remove }: { p: Part; amount?: number; edit: (x: Partial<Part>) => void; remove: () => void }) {
	const [more, setMore] = useState(false);
	const earn = p.type === 'EARNING';
	return (
		<li className="border-t border-line px-6 py-4 first:border-0">
			<div className="flex flex-wrap items-center gap-x-3 gap-y-3">
				<div className="min-w-0 flex-[1_1_150px]"><p className="text-[16px] font-medium text-fg">{p.name}</p>{amount !== undefined && <p className="text-[14px] text-fg-muted">{inr(amount)} a month</p>}</div>
				{(isPercent(p.calcType) || p.calcType === 'FIXED') && <input type="number" min={0} step="any" aria-label={`${p.name}: ${p.calcType === 'FIXED' ? 'amount' : 'percent'}`} value={p.value === 0 ? '' : p.value} placeholder="0" onChange={e => edit({ value: parseFloat(e.target.value) || 0 })} className={cn(field, 'w-24 text-right font-semibold')} />}
				<div className="w-full sm:w-52"><Select value={p.calcType} onChange={v => edit({ calcType: v })} options={HOW} /></div>
				<button type="button" onClick={remove} aria-label={`Remove ${p.name}`} title="Remove" className="grid h-10 w-10 place-items-center rounded-full text-fg-subtle transition-colors hover:bg-red-50 hover:text-red-600"><Trash2 className="h-[18px] w-[18px]" /></button>
			</div>
			{p.calcType === 'STATUTORY' && <div className="mt-3 flex flex-wrap items-center gap-3 text-[15px] text-fg-muted">Which one?<div className="w-52"><Select value={p.statutoryType} onChange={v => edit({ statutoryType: v })} options={LAW} /></div></div>}
			{p.calcType === 'FORMULA' && (
				<div className="mt-3"><input value={p.formula} onChange={e => edit({ formula: e.target.value })} placeholder="gross - basic - hra" aria-label={`${p.name}: formula`} className={cn(field, 'w-full')} />
					<p className="mt-2 flex flex-wrap items-center gap-1.5 text-[14px] text-fg-muted">You can use {['gross', 'basic', 'hra', 'monthlyCtc', 'annualCtc'].map(v => <button key={v} type="button" onClick={() => edit({ formula: `${p.formula ? `${p.formula} ` : ''}${v}` })} className="rounded-full bg-surface-3 px-3 py-1 font-medium text-fg hover:bg-surface-4">{v}</button>)}</p></div>
			)}
			{earn && (
				<>
					<button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="mt-2 inline-flex items-center gap-1 text-[14px] font-medium text-fg-muted hover:text-fg">More options<ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} /></button>
					{more && (
						<div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-fg-2">
							<label className="flex min-h-9 items-center gap-2.5"><input type="checkbox" className="h-[18px] w-[18px] accent-[#5d9110]" checked={!!p.includeInPFWage} onChange={e => edit({ includeInPFWage: e.target.checked })} />Counts for PF</label>
							<label className="flex min-h-9 items-center gap-2.5"><input type="checkbox" className="h-[18px] w-[18px] accent-[#5d9110]" checked={!!p.includeInESIWage} onChange={e => edit({ includeInESIWage: e.target.checked })} />Counts for ESI</label>
							<label className="flex min-h-9 items-center gap-2.5"><input type="checkbox" className="h-[18px] w-[18px] accent-[#5d9110]" checked={p.roundTo === 0} onChange={e => edit({ roundTo: e.target.checked ? 0 : null })} />Round to whole rupees</label>
						</div>
					)}
				</>
			)}
		</li>
	);
}

function Payslip({ ex }: { ex: any }) {
	const items: any[] = (ex.items ?? []).filter((i: any) => Number(i.fullMonthlyAmount));
	const taken = (i: any) => ['EMPLOYEE_DEDUCTION', 'ADJUSTMENT'].includes(i.type);
	const block = (title: string, list: any[], total?: number) => list.length > 0 && (
		<div className="border-t border-black/10 py-3 dark:border-white/10">
			<p className="mb-1 flex justify-between text-[14px] font-semibold text-fg"><span>{title}</span>{total !== undefined && <span>{inr(total)}</span>}</p>
			{list.map((i: any) => <p key={i.code} className="flex justify-between gap-4 text-[15px] leading-7 text-fg-2"><span className="truncate">{i.name}</span><span>{inr(i.fullMonthlyAmount)}</span></p>)}
		</div>
	);
	const sum = (l: any[]) => l.reduce((a, i) => a + Number(i.fullMonthlyAmount || 0), 0);
	const earn = items.filter(i => i.type === 'EARNING'), off = items.filter(taken), firm = items.filter(i => i.type !== 'EARNING' && !taken(i));
	return (
		<div className="mt-5">
			<p className="text-[14px] text-fg-muted">Takes home each month</p>
			<p className="mb-4 text-[38px] font-semibold leading-tight tracking-[-0.03em] text-fg">{inr(ex.netPay)}</p>
			{block('Paid', earn, ex.grossEarnings)}
			{block('Taken off', off, sum(off))}
			{block('Paid by WEFIK on top', firm, sum(firm))}
			<p className="flex justify-between border-t border-black/10 pt-3 text-[15px] font-semibold text-fg dark:border-white/10"><span>Cost to WEFIK</span><span>{inr(ex.finalCtc)}</span></p>
			{Number(ex.ctcGap) >= 1 && <p className="mt-2 text-[14px] text-fg-muted">{inr(ex.ctcGap)} under the package, because of tax steps and rounding.</p>}
		</div>
	);
}
