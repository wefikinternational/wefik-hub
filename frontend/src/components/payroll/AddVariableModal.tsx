'use client';

import React, { useMemo, useState } from 'react';
import { X, Search } from 'lucide-react';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';

export interface VariableEmployee {
    id: string;
    name: string;
    code: string;
    dept: string;
    initial: string;
}

export interface PayrollVariable {
    id: string;
    type: 'EARNING' | 'DEDUCTION';
    cause: string;
    /** employeeId -> amount (₹) */
    amounts: Record<string, number>;
}

const EARNING_CAUSES = ['Holiday work', 'Extra hours worked', 'Weekend work', 'Bonus', 'Incentive', 'Arrears'];
const DEDUCTION_CAUSES = ['Advance recovery', 'Loan recovery', 'Penalty', 'Damage recovery'];

export default function AddVariableModal({
    employees,
    initial,
    onClose,
    onSave,
}: {
    /** Employees currently selected for the payroll run */
    employees: VariableEmployee[];
    initial?: PayrollVariable | null;
    onClose: () => void;
    onSave: (v: PayrollVariable) => void;
}) {
    const [type, setType] = useState<'EARNING' | 'DEDUCTION'>(initial?.type || 'EARNING');
    const [cause, setCause] = useState(initial?.cause || '');
    const [amounts, setAmounts] = useState<Record<string, string>>(
        Object.fromEntries(Object.entries(initial?.amounts || {}).map(([k, v]) => [k, String(v)])),
    );
    const [checked, setChecked] = useState<Set<string>>(new Set(Object.keys(initial?.amounts || {})));
    const [bulk, setBulk] = useState('');
    const [query, setQuery] = useState('');
    const [error, setError] = useState('');

    const visible = useMemo(() => {
        const q = query.toLowerCase().trim();
        return employees.filter((e) => !q || e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q));
    }, [employees, query]);

    const toggle = (id: string) => {
        const next = new Set(checked);
        next.has(id) ? next.delete(id) : next.add(id);
        setChecked(next);
    };

    const applyBulk = () => {
        if (!bulk) return;
        const next = { ...amounts };
        checked.forEach((id) => (next[id] = bulk));
        setAmounts(next);
    };

    const save = () => {
        if (!cause.trim()) return setError('Enter the cause (this is shown on the payslip).');
        const result: Record<string, number> = {};
        checked.forEach((id) => {
            const n = parseFloat(amounts[id] || '');
            if (n > 0) result[id] = Math.round(n * 100) / 100;
        });
        if (!Object.keys(result).length) return setError('Select at least one employee and enter an amount greater than 0.');
        onSave({ id: initial?.id || `v${Date.now().toString(36)}`, type, cause: cause.trim(), amounts: result });
    };

    const causes = type === 'EARNING' ? EARNING_CAUSES : DEDUCTION_CAUSES;

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4" onClick={onClose}>
            <div
                className="bg-white rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between px-6 pt-5 pb-3 border-b border-gray-100">
                    <div>
                        <h3 className="text-sm font-bold text-gray-900">{initial ? 'Edit variable' : 'Add variable'}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">One-time amount added to (or deducted from) this month&apos;s pay. It appears on the payslip with the cause.</p>
                    </div>
                    <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700 rounded">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-6 py-4 space-y-4 overflow-y-auto">
                    {/* Type */}
                    <div className="inline-flex rounded-md border border-gray-200 overflow-hidden text-xs font-semibold">
                        {(['EARNING', 'DEDUCTION'] as const).map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setType(t)}
                                className={`px-4 py-1.5 ${type === t ? (t === 'EARNING' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white') : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                            >
                                {t === 'EARNING' ? 'Add to pay' : 'Deduct from pay'}
                            </button>
                        ))}
                    </div>

                    {/* Cause */}
                    <div>
                        <label className="text-xs font-medium text-gray-600 mb-1.5 block">Cause (shown on payslip)</label>
                        <Input value={cause} onChange={(e) => setCause(e.target.value)} placeholder="e.g. Worked on Diwali holiday" />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                            {causes.map((c) => (
                                <button
                                    key={c}
                                    type="button"
                                    onClick={() => setCause(c)}
                                    className="text-[11px] px-2 py-0.5 rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50"
                                >
                                    {c}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Employees */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-medium text-gray-600">Employees &amp; amount (₹)</label>
                            <span className="text-[11px] text-gray-500">{checked.size} selected</span>
                        </div>

                        <div className="relative mb-2">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 z-10" />
                            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search employees..." className="!pl-9 !py-2" />
                        </div>

                        <div className="flex items-center gap-2 mb-2">
                            <Input
                                type="number"
                                min={0}
                                value={bulk}
                                onChange={(e) => setBulk(e.target.value)}
                                placeholder="Same amount for all ticked"
                                className="!py-1.5 text-xs"
                            />
                            <button type="button" onClick={applyBulk} className="text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap">
                                Apply
                            </button>
                            <button
                                type="button"
                                onClick={() => setChecked(new Set(checked.size === visible.length ? [] : visible.map((e) => e.id)))}
                                className="text-xs font-semibold text-gray-600 hover:underline whitespace-nowrap"
                            >
                                {checked.size === visible.length && visible.length > 0 ? 'Clear' : 'Tick all'}
                            </button>
                        </div>

                        <div className="border border-gray-100 rounded-md max-h-64 overflow-y-auto divide-y divide-gray-100">
                            {visible.length === 0 && <p className="text-xs text-gray-500 text-center py-6">No employees selected for this payroll run.</p>}
                            {visible.map((e) => (
                                <div key={e.id} className="flex items-center gap-3 px-3 py-2">
                                    <input type="checkbox" checked={checked.has(e.id)} onChange={() => toggle(e.id)} className="w-4 h-4 cursor-pointer" />
                                    <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center justify-center shrink-0">{e.initial}</div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold text-gray-900 truncate">{e.name}</p>
                                        <p className="text-[11px] text-gray-400">{e.code} · {e.dept}</p>
                                    </div>
                                    <div className="w-28">
                                        <Input
                                            type="number"
                                            min={0}
                                            disabled={!checked.has(e.id)}
                                            value={amounts[e.id] ?? ''}
                                            onChange={(ev) => setAmounts({ ...amounts, [e.id]: ev.target.value })}
                                            placeholder="₹ 0"
                                            className="!py-1.5 text-xs text-right"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {error && <p className="text-xs text-rose-600">{error}</p>}
                </div>

                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100">
                    <Button label="Cancel" onClick={onClose} className="!bg-white !border !border-gray-200 !text-gray-700 hover:!bg-gray-50" />
                    <Button label={initial ? 'Save changes' : 'Add variable'} onClick={save} className="text-white" />
                </div>
            </div>
        </div>
    );
}