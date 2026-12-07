import { useState, useEffect } from 'react';
import { X, Plus, Trash2, RefreshCw } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '../common/Button';
import Select from '../ui/Select';
import Input from '../ui/Input';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export function RegeneratePayslipModal({
    record,
    onClose,
    month,
    year
}: {
    record: any;
    onClose: () => void;
    month: number;
    year: number;
}) {
    const qc = useQueryClient();
    const snapshot = record?.componentSnapshot || [];

    // Track edits to existing components
    const [editedComponents, setEditedComponents] = useState<Record<string, number>>({});
    const [deletedComponents, setDeletedComponents] = useState<string[]>(
        snapshot.filter((c: any) => c.isDeleted).map((c: any) => c.code)
    );
    // Track new custom components
    const [customComponents, setCustomComponents] = useState<{ code: string; name: string; type: 'EARNING' | 'DEDUCTION'; amount: number }[]>([]);

    useEffect(() => {
        // Reset when modal opens
        setEditedComponents({});
        setDeletedComponents(snapshot.filter((c: any) => c.isDeleted).map((c: any) => c.code));
        setCustomComponents([]);
    }, [record]);

    const addComponent = () => {
        setCustomComponents([
            ...customComponents,
            { code: `custom_${Date.now()}`, name: '', type: 'EARNING', amount: 0 }
        ]);
    };

    const updateCustomComponent = (index: number, field: string, value: any) => {
        const newComps = [...customComponents];
        newComps[index] = { ...newComps[index], [field]: value } as any;
        setCustomComponents(newComps);
    };

    const removeCustomComponent = (index: number) => {
        const newComps = [...customComponents];
        newComps.splice(index, 1);
        setCustomComponents(newComps);
    };

    const handleEditExisting = (code: string, amount: number) => {
        setEditedComponents(prev => ({ ...prev, [code]: amount }));
    };

    const toggleExempt = (code: string) => {
        if (deletedComponents.includes(code)) {
            setDeletedComponents(deletedComponents.filter(c => c !== code));
        } else {
            setDeletedComponents([...deletedComponents, code]);
        }
    };

    const regenerateMutation = useMutation({
        mutationFn: () => {
            // Build the final array of custom components to send
            const toSend: any[] = [];

            // Add edited existing components
            snapshot.forEach((c: any) => {
                if (deletedComponents.includes(c.code)) {
                    toSend.push({
                        code: c.code,
                        name: c.name,
                        type: c.type,
                        amount: 0,
                        isDeleted: true
                    });
                } else if (editedComponents[c.code] !== undefined && editedComponents[c.code] !== c.amount) {
                    toSend.push({
                        code: c.code,
                        name: c.name,
                        type: c.type,
                        amount: editedComponents[c.code]
                    });
                } else if (c.isCustom && !c.isDeleted) {
                    // Preserve previously added custom components and previous edits that weren't changed this time!
                    toSend.push({
                        code: c.code,
                        name: c.name,
                        type: c.type,
                        amount: c.amount
                    });
                }
            });

            // Add explicitly exempted components even if they aren't in snapshot
            const exemptionCodes = ['late_deduction', 'min_hours_deduction', 'unapproved_leave_deduction'];
            exemptionCodes.forEach(code => {
                if (deletedComponents.includes(code) && !snapshot.some((c: any) => c.code === code)) {
                    toSend.push({
                        code,
                        amount: 0,
                        isDeleted: true
                    });
                }
            });

            // Add new valid custom components
            customComponents.filter(c => c.name.trim() && c.amount > 0).forEach(c => {
                toSend.push(c);
            });

            return api.post('/salary/v2/run', {
                month,
                year,
                employeeIds: [record.employeeId],
                customComponents: toSend
            });
        },
        onSuccess: () => {
            toast.success('Payslip regenerated successfully');
            qc.invalidateQueries({ queryKey: ['payroll-records'] });
            qc.invalidateQueries({ queryKey: ['payroll-runs'] });
            qc.invalidateQueries({ queryKey: ['payroll-stats'] });
            qc.invalidateQueries({ queryKey: ['payslip-full'] });
            onClose();
        },
        onError: (e: any) => {
            toast.error(e.response?.data?.message || 'Failed to regenerate payslip');
        }
    });

    const activeEarnings = [
        ...snapshot.filter((c: any) => c.showInPayslip && c.type === 'EARNING' && !deletedComponents.includes(c.code)),
        ...customComponents.filter(c => c.type === 'EARNING')
    ];
    const activeDeductions = [
        ...snapshot.filter((c: any) => c.showInPayslip && c.type === 'DEDUCTION' && !deletedComponents.includes(c.code)),
        ...customComponents.filter(c => c.type === 'DEDUCTION')
    ];

    const getAmount = (c: any) => {
        if (c.code && editedComponents[c.code] !== undefined) return Number(editedComponents[c.code]) || 0;
        return Number(c.amount) || 0;
    };

    const grossEarnings = activeEarnings.reduce((acc, c) => acc + getAmount(c), 0);
    const totalDeductions = activeDeductions.reduce((acc, c) => acc + getAmount(c), 0);
    const netPay = grossEarnings - totalDeductions;
    const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

    const emp = record.employee;
    const avatarLetter = (emp?.firstName || 'E').charAt(0);

    if (!record) return null;

    return (
        <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[120] p-4">
            <div className="bg-surface rounded-md w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden shadow-2xl border border-line shadow-xs">

                {/* Header */}
                <div className="px-6 py-5 flex items-start justify-between bg-surface shrink-0">
                    <div>
                        <h2 className="text-xl font-semibold text-fg mb-3">Edit salary components</h2>
                        <div className="flex items-center gap-2 text-sm">
                            <div className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-semibold text-xs">
                                {avatarLetter}
                            </div>
                            <span className="font-semibold text-fg">{emp?.firstName} {emp?.lastName}</span>
                            <span className="text-fg-subtle">•</span>
                            <span className="text-fg-muted">{emp?.department?.name || 'Department'}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] bg-brand-50 text-brand-600 font-semibold ml-2 uppercase tracking-wider">
                                {MONTHS[month - 1]} {year}
                            </span>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-surface-3 border border-line rounded-md text-fg-subtle transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-3 border-y border-line bg-surface shrink-0 divide-x divide-line">
                    <div className="p-5">
                        <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1">Gross Earnings</p>
                        <p className="text-2xl font-semibold text-emerald-500 mb-0.5">{INR(grossEarnings)}</p>
                        <p className="text-[10px] text-fg-subtle truncate">
                            {activeEarnings.map(c => c.name).filter(Boolean).join(' + ') || 'No earnings'}
                        </p>
                    </div>
                    <div className="p-5">
                        <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1">Total Deductions</p>
                        <p className="text-2xl font-semibold text-red-500 mb-0.5">{INR(totalDeductions)}</p>
                        <p className="text-[10px] text-fg-subtle truncate">
                            {activeDeductions.map(c => c.name).filter(Boolean).join(' + ') || 'No deductions'}
                        </p>
                    </div>
                    <div className="p-5">
                        <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1">Net Pay</p>
                        <p className="text-2xl font-semibold text-brand-600 mb-0.5">{INR(netPay)}</p>
                        <p className="text-[10px] text-fg-subtle">Payable for {MONTHS[month - 1].charAt(0) + MONTHS[month - 1].slice(1).toLowerCase()}</p>
                    </div>
                </div>

                {/* Lists */}
                <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-surface">
                    {/* Earnings */}
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                            <h3 className="text-xs font-semibold text-fg-2 uppercase tracking-wider">Earnings</h3>
                        </div>
                        <div className="border border-line rounded-xl divide-y divide-line bg-surface">
                            {activeEarnings.map((c, i) => (
                                <div key={`earn-${c.code || i}`} className="flex items-center gap-4 p-3.5 hover:bg-surface-2/50 transition-colors">
                                    {c.code && snapshot.includes(c) ? (
                                        <div className="flex-1 font-semibold text-fg text-sm">{c.name}</div>
                                    ) : (
                                        <div className="flex-1">
                                            <Input
                                                type="text"
                                                value={c.name}
                                                placeholder={`Custom Earning`}
                                                onChange={(e) => {
                                                    const customIdx = customComponents.findIndex(cc => cc === c);
                                                    if (customIdx !== -1) updateCustomComponent(customIdx, 'name', e.target.value);
                                                }}
                                                className="w-full !py-1.5 !text-sm bg-transparent border-line focus:bg-surface"
                                            />
                                        </div>
                                    )}
                                    <div className="px-2 py-0.5 bg-emerald-50 text-emerald-600 font-semibold text-[10px] rounded uppercase tracking-widest shrink-0">
                                        Earning
                                    </div>
                                    <div className="flex items-center relative shrink-0">
                                        <span className="absolute left-3 text-fg-subtle text-sm z-10 pointer-events-none">₹</span>
                                        <Input
                                            type="number"
                                            value={getAmount(c) || ''}
                                            onChange={(e) => {
                                                const val = e.target.value === '' ? 0 : Number(e.target.value);
                                                if (c.code && snapshot.includes(c)) {
                                                    handleEditExisting(c.code, val);
                                                } else {
                                                    const customIdx = customComponents.findIndex(cc => cc === c);
                                                    if (customIdx !== -1) updateCustomComponent(customIdx, 'amount', val);
                                                }
                                            }}
                                            className="w-32 !pl-7 !py-1.5 !text-sm text-fg font-semibold bg-transparent border-line focus:bg-surface"
                                            min="0"
                                        />
                                    </div>
                                    <button
                                        onClick={() => {
                                            if (c.code && snapshot.includes(c)) {
                                                setDeletedComponents(prev => [...prev, c.code]);
                                            } else {
                                                const customIdx = customComponents.findIndex(cc => cc === c);
                                                if (customIdx !== -1) removeCustomComponent(customIdx);
                                            }
                                        }}
                                        className="p-2 text-fg-subtle hover:text-red-500 transition-colors shrink-0"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                            <div className="p-2">
                                <button
                                    onClick={() => setCustomComponents([...customComponents, { code: `custom_${Date.now()}`, name: '', type: 'EARNING', amount: 0 }])}
                                    className="w-full py-2 border border-dashed border-line rounded-lg text-sm text-fg-muted font-semibold hover:bg-surface-2 hover:text-fg transition-colors"
                                >
                                    + Add Earning
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Deductions */}
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                            <h3 className="text-xs font-semibold text-fg-2 uppercase tracking-wider">Deductions</h3>
                        </div>
                        <div className="border border-line rounded-xl divide-y divide-line bg-surface">
                            {activeDeductions.map((c, i) => (
                                <div key={`ded-${c.code || i}`} className="flex items-center gap-4 p-3.5 hover:bg-surface-2/50 transition-colors">
                                    {c.code && snapshot.includes(c) ? (
                                        <div className="flex-1 font-semibold text-fg text-sm">{c.name}</div>
                                    ) : (
                                        <div className="flex-1">
                                            <Input
                                                type="text"
                                                value={c.name}
                                                placeholder={`Custom Deduction`}
                                                onChange={(e) => {
                                                    const customIdx = customComponents.findIndex(cc => cc === c);
                                                    if (customIdx !== -1) updateCustomComponent(customIdx, 'name', e.target.value);
                                                }}
                                                className="w-full !py-1.5 !text-sm bg-transparent border-line focus:bg-surface"
                                            />
                                        </div>
                                    )}
                                    <div className="px-2 py-0.5 bg-red-50 text-red-600 font-semibold text-[10px] rounded uppercase tracking-widest shrink-0">
                                        Deduction
                                    </div>
                                    <div className="flex items-center relative shrink-0">
                                        <span className="absolute left-3 text-fg-subtle text-sm z-10 pointer-events-none">₹</span>
                                        <Input
                                            type="number"
                                            value={getAmount(c) || ''}
                                            onChange={(e) => {
                                                const val = e.target.value === '' ? 0 : Number(e.target.value);
                                                if (c.code && snapshot.includes(c)) {
                                                    handleEditExisting(c.code, val);
                                                } else {
                                                    const customIdx = customComponents.findIndex(cc => cc === c);
                                                    if (customIdx !== -1) updateCustomComponent(customIdx, 'amount', val);
                                                }
                                            }}
                                            className="w-32 !pl-7 !py-1.5 !text-sm text-fg font-semibold bg-transparent border-line focus:bg-surface"
                                            min="0"
                                        />
                                    </div>
                                    <button
                                        onClick={() => {
                                            if (c.code && snapshot.includes(c)) {
                                                setDeletedComponents(prev => [...prev, c.code]);
                                            } else {
                                                const customIdx = customComponents.findIndex(cc => cc === c);
                                                if (customIdx !== -1) removeCustomComponent(customIdx);
                                            }
                                        }}
                                        className="p-2 text-fg-subtle hover:text-red-500 transition-colors shrink-0"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                            <div className="p-2">
                                <button
                                    onClick={() => setCustomComponents([...customComponents, { code: `custom_${Date.now()}`, name: '', type: 'DEDUCTION', amount: 0 }])}
                                    className="w-full py-2 border border-dashed border-line rounded-lg text-sm text-fg-muted font-semibold hover:bg-surface-2 hover:text-fg transition-colors"
                                >
                                    + Add Deduction
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Exemptions Block */}
                <div className="px-6 py-4 bg-surface-2 border-t border-line flex items-center justify-between shrink-0 flex-wrap gap-4">
                    <span className="text-sm font-semibold text-fg-2">Exempt from Attendance Deductions:</span>
                    <div className="flex gap-4">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={deletedComponents.includes('late_deduction')}
                                onChange={() => toggleExempt('late_deduction')}
                                className="rounded border-line-strong text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                            />
                            <span className="text-sm font-medium text-fg-2">Late</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={deletedComponents.includes('min_hours_deduction')}
                                onChange={() => toggleExempt('min_hours_deduction')}
                                className="rounded border-line-strong text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                            />
                            <span className="text-sm font-medium text-fg-2">Min Hour</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={deletedComponents.includes('unapproved_leave_deduction')}
                                onChange={() => toggleExempt('unapproved_leave_deduction')}
                                className="rounded border-line-strong text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                            />
                            <span className="text-sm font-medium text-fg-2">Absent</span>
                        </label>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-5 border-t border-line flex items-center justify-between shrink-0 bg-surface">
                    <span className="text-xs text-fg-subtle font-medium">
                        Changes apply to {MONTHS[month - 1].charAt(0) + MONTHS[month - 1].slice(1).toLowerCase()} {year} only
                    </span>
                    <div className="flex gap-3">
                        <Button
                            onClick={onClose}
                            label="Cancel"
                            className='!bg-surface !text-fg-2 !border !border-line hover:!bg-surface-2 font-semibold px-5'
                        />
                        <Button
                            onClick={() => regenerateMutation.mutate()}
                            loading={regenerateMutation.isPending}
                            disabled={regenerateMutation.isPending}
                            label="Regenerate payslip"
                            className='text-white font-semibold bg-brand-600 hover:bg-brand-700 shadow-sm shadow-brand-500/20 px-5'
                            icon={<RefreshCw className="w-4 h-4" />}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
