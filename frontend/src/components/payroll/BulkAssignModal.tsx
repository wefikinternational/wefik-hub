'use client';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X, Search, Users, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '@/lib/api';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const box = 'px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white';

/**
 * One salary template for many employees, each with their own annual CTC.
 * "Preview" runs the calculation on the server without saving; "Assign" saves all rows at once
 * (nothing is saved if any row has a problem).
 */
export default function BulkAssignModal({ salaries, onClose }: { salaries: any[]; onClose: () => void }) {
	const qc = useQueryClient();
	const today = new Date().toISOString().slice(0, 10);
	const ctcOf = useMemo(() => new Map(salaries.map((s: any) => [s.employeeId, Number(s.ctcAnnual) || 0])), [salaries]);
	const [templateId, setTemplateId] = useState('');
	const [effectiveFrom, setEffectiveFrom] = useState(today);
	const [reason, setReason] = useState('');
	const [search, setSearch] = useState('');
	const [onlyMissing, setOnlyMissing] = useState(false);
	const [picked, setPicked] = useState<Record<string, string>>({}); // employeeId -> annual CTC text
	const [sameCtc, setSameCtc] = useState('');
	const [preview, setPreview] = useState<any>(null);

	const { data: empData } = useQuery({
		queryKey: ['employees-bulk-assign'],
		queryFn: () => api.get('/employees', { params: { limit: 500 } }).then((r) => r.data.data?.data || r.data?.data || []),
	});
	const employees: any[] = empData || [];

	const { data: templates } = useQuery({
		queryKey: ['salary-templates-v2'],
		queryFn: () => api.get('/salary/templates').then((r) => r.data.data || r.data),
	});

	const shown = employees.filter((e) => {
		if (onlyMissing && ctcOf.has(e.id)) return false;
		const q = search.trim().toLowerCase();
		return !q || `${e.firstName} ${e.lastName} ${e.employeeCode}`.toLowerCase().includes(q);
	});
	const ids = Object.keys(picked);
	const change = (fn: () => void) => { fn(); setPreview(null); };
	const toggle = (e: any) => change(() => setPicked((p) => {
		const n = { ...p };
		if (e.id in n) delete n[e.id];
		else n[e.id] = ctcOf.get(e.id) ? String(ctcOf.get(e.id)) : '';
		return n;
	}));
	const allShownPicked = shown.length > 0 && shown.every((e) => e.id in picked);
	const toggleAll = () => change(() => setPicked((p) => {
		const n = { ...p };
		if (allShownPicked) shown.forEach((e) => delete n[e.id]);
		else shown.forEach((e) => { if (!(e.id in n)) n[e.id] = ctcOf.get(e.id) ? String(ctcOf.get(e.id)) : ''; });
		return n;
	}));

	const missingCtc = ids.filter((id) => !(Number(picked[id]) > 0));
	const ready = !!templateId && !!effectiveFrom && ids.length > 0 && missingCtc.length === 0;

	const send = (dryRun: boolean) => api.post('/salary/bulk-assign-template', {
		templateId, effectiveFrom, reason: reason || undefined, dryRun,
		items: ids.map((id) => ({ employeeId: id, annualCtc: Number(picked[id]) })),
	}).then((r) => r.data.data || r.data);
	const err = (e: any) => {
		const m = e?.response?.data?.message;
		toast.error(Array.isArray(m) ? m.join(', ') : m || 'Something went wrong');
	};

	const previewMut = useMutation({ mutationFn: () => send(true), onSuccess: setPreview, onError: err });
	const assignMut = useMutation({
		mutationFn: () => send(false),
		onSuccess: (r) => {
			if (r.saved) {
				toast.success(`Template assigned to ${r.saved} employee${r.saved === 1 ? '' : 's'}`);
				qc.invalidateQueries({ queryKey: ['salary-list'] });
				qc.invalidateQueries({ queryKey: ['employees-all'] });
				qc.invalidateQueries({ queryKey: ['salary-assignment-v2'] });
				onClose();
			} else {
				setPreview(r);
				toast.error('Nothing was saved: fix the rows marked in red.');
			}
		},
		onError: err,
	});

	const failed = preview?.failed ?? 0;

	return (
		<div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Assign template to many employees">
			<div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col">
				<div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
					<div className="flex items-center gap-2">
						<Users className="w-5 h-5 text-brand-600" />
						<p className="font-bold text-gray-900">Assign template to many employees</p>
					</div>
					<button onClick={onClose} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400"><X className="w-4 h-4" /></button>
				</div>

				<div className="px-5 py-4 grid sm:grid-cols-3 gap-3 border-b border-gray-100">
					<div>
						<label className="block text-xs font-semibold text-gray-600 mb-1">Salary template</label>
						<select className={`${box} w-full`} value={templateId} onChange={(e) => change(() => setTemplateId(e.target.value))}>
							<option value="">Choose…</option>
							{(templates || []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
						</select>
					</div>
					<div>
						<label className="block text-xs font-semibold text-gray-600 mb-1">Effective from</label>
						<input type="date" className={`${box} w-full`} value={effectiveFrom} onChange={(e) => change(() => setEffectiveFrom(e.target.value))} />
					</div>
					<div>
						<label className="block text-xs font-semibold text-gray-600 mb-1">Reason (optional)</label>
						<input className={`${box} w-full`} value={reason} maxLength={200} placeholder="e.g. Annual revision 2027" onChange={(e) => setReason(e.target.value)} />
					</div>
				</div>

				<div className="flex-1 overflow-y-auto">
					{!preview ? (
						<>
							<div className="px-5 py-3 flex flex-wrap items-center gap-3 border-b border-gray-100 bg-gray-50/60">
								<div className="relative">
									<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
									<input className={`${box} pl-8 w-56`} placeholder="Search employees…" value={search} onChange={(e) => setSearch(e.target.value)} />
								</div>
								<label className="flex items-center gap-2 text-xs text-gray-600">
									<input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> Only employees without a salary
								</label>
								<div className="flex items-center gap-2 ml-auto">
									<input type="number" min={1} className={`${box} w-36`} placeholder="Annual CTC ₹" value={sameCtc} onChange={(e) => setSameCtc(e.target.value)} />
									<button type="button" disabled={!ids.length || !(Number(sameCtc) > 0)}
										onClick={() => change(() => setPicked((p) => Object.fromEntries(Object.keys(p).map((k) => [k, sameCtc]))))}
										className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40">
										Use for all selected
									</button>
								</div>
							</div>
							<table className="w-full text-sm">
								<thead>
									<tr className="text-left text-[11px] uppercase tracking-wider text-gray-500 border-b border-gray-100">
										<th className="px-5 py-2 w-10"><input type="checkbox" aria-label="Select all shown" checked={allShownPicked} onChange={toggleAll} /></th>
										<th className="px-2 py-2">Employee</th>
										<th className="px-2 py-2">Current CTC</th>
										<th className="px-2 py-2">New annual CTC</th>
									</tr>
								</thead>
								<tbody>
									{shown.map((e) => {
										const on = e.id in picked;
										return (
											<tr key={e.id} className={`border-b border-gray-50 ${on ? 'bg-brand-50/30' : ''}`}>
												<td className="px-5 py-2"><input type="checkbox" aria-label={`Select ${e.firstName}`} checked={on} onChange={() => toggle(e)} /></td>
												<td className="px-2 py-2">
													<p className="font-medium text-gray-800">{e.firstName} {e.lastName}</p>
													<p className="text-[11px] text-gray-400">{e.employeeCode}</p>
												</td>
												<td className="px-2 py-2 text-xs text-gray-500">{ctcOf.get(e.id) ? INR(ctcOf.get(e.id)!) : '—'}</td>
												<td className="px-2 py-2">
													{on && (
														<input type="number" min={1} className={`${box} w-40 ${!(Number(picked[e.id]) > 0) ? 'border-red-300' : ''}`}
															value={picked[e.id]} aria-label={`Annual CTC for ${e.firstName}`}
															onChange={(ev) => change(() => setPicked((p) => ({ ...p, [e.id]: ev.target.value })))} />
													)}
												</td>
											</tr>
										);
									})}
									{!shown.length && <tr><td colSpan={4} className="px-5 py-8 text-center text-gray-400 text-sm">No employees found.</td></tr>}
								</tbody>
							</table>
						</>
					) : (
						<div>
							<div className={`mx-5 mt-4 rounded-xl px-4 py-3 text-sm flex items-start gap-2 ${failed ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
								{failed ? <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />}
								{failed
									? `${failed} of ${preview.rows.length} cannot be assigned. Fix or untick them, then preview again. Nothing is saved while any row has a problem.`
									: `${preview.template}: ready for ${preview.rows.length} employee${preview.rows.length === 1 ? '' : 's'}. Amounts are monthly.`}
							</div>
							<table className="w-full text-sm mt-3">
								<thead>
									<tr className="text-left text-[11px] uppercase tracking-wider text-gray-500 border-b border-gray-100">
										{['Employee', 'Annual CTC', 'Monthly CTC', 'Gross', 'Employee PF', 'PT', 'Net pay'].map((h) => <th key={h} className="px-3 py-2 first:pl-5">{h}</th>)}
									</tr>
								</thead>
								<tbody>
									{preview.rows.map((r: any) => (
										<tr key={r.employeeId} className={`border-b border-gray-50 ${r.ok ? '' : 'bg-red-50/50'}`}>
											<td className="pl-5 px-3 py-2">
												<p className="font-medium text-gray-800">{r.name || r.employeeId}</p>
												<p className="text-[11px] text-gray-400">{r.employeeCode}</p>
											</td>
											<td className="px-3 py-2 text-xs">{INR(r.annualCtc)}</td>
											{r.ok ? (
												<>
													<td className="px-3 py-2 text-xs">{INR(r.monthlyCtc)}</td>
													<td className="px-3 py-2 text-xs font-semibold">{INR(r.grossEarnings)}</td>
													<td className="px-3 py-2 text-xs">{INR(r.employeePf)}</td>
													<td className="px-3 py-2 text-xs">{INR(r.profTax)}</td>
													<td className="px-3 py-2 text-xs font-bold text-emerald-700">{INR(r.netPay)}</td>
												</>
											) : (
												<td colSpan={5} className="px-3 py-2 text-xs text-red-600">{r.error}</td>
											)}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</div>

				<div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-gray-100">
					<p className="text-xs text-gray-500">
						{ids.length} selected{missingCtc.length ? ` · ${missingCtc.length} without a CTC` : ''}
					</p>
					<div className="flex gap-2">
						{preview ? (
							<>
								<button type="button" onClick={() => setPreview(null)} className="px-4 py-2 text-sm font-semibold rounded-lg border border-gray-200 hover:bg-gray-50">Back</button>
								<button type="button" disabled={!!failed || assignMut.isPending} onClick={() => assignMut.mutate()}
									className="px-4 py-2 text-sm font-semibold rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40">
									{assignMut.isPending ? 'Assigning…' : `Assign to ${preview.rows.length}`}
								</button>
							</>
						) : (
							<button type="button" disabled={!ready || previewMut.isPending} onClick={() => previewMut.mutate()}
								className="px-4 py-2 text-sm font-semibold rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40">
								{previewMut.isPending ? 'Calculating…' : 'Preview'}
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
