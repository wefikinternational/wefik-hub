'use client';
import Textarea from '@/components/ui/Textarea';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { LeaveCustomFields } from '@/components/ui/CustomFieldsInlineLeave';
import { MultiDayLeaveModal } from '@/components/ui/MultiDayLeaveModal';
import Select from '@/components/ui/Select';
import { format, differenceInCalendarDays } from 'date-fns';
import {
    Plus, CheckCircle, XCircle, X, Save, Calendar,
    Settings, AlertTriangle, MoreVertical, Eye, Trash2, Clock, UploadCloud, FileText, Loader2
} from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
const STATUS: Record<string, { label: string; color: string }> = {
    PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
    APPROVED: { label: 'Approved', color: 'bg-emerald-100 text-emerald-700' },
    REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
    CANCELLED: { label: 'Cancelled', color: 'bg-surface-3 text-fg-muted' },
};


// ── Apply Leave Modal ─────────────────────────────────────────────────────────
function ApplyModal({ policies, pendingLeaves = [], onClose }: { policies: any[]; pendingLeaves?: any[]; onClose: () => void }) {
    const qc = useQueryClient();
    const [form, setForm] = useState({
        leaveType: policies[0]?.leaveType || '',
        fromDate: '',
        toDate: '',
        isHalfDay: false,
        session: 'FIRST_HALF',
        reason: '',
    });
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [error, setError] = useState('');
    const [customValues, setCustomValues] = useState<Record<string, any>>({});

    const days = form.isHalfDay
        ? 0.5
        : form.fromDate && form.toDate
            ? differenceInCalendarDays(new Date(form.toDate), new Date(form.fromDate)) + 1
            : 0;

    const selectedBalance = policies.find(p => p.leaveType === form.leaveType);

    const mutation = useMutation({
        mutationFn: async (formData: FormData) => {
            const token = localStorage.getItem('accessToken');
            const res = await fetch('/api/v1/leaves/apply', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to submit');
            return data;
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['my-leaves'] });
            qc.invalidateQueries({ queryKey: ['leave-requests'] });
            toast.success('Leave request submitted successfully');
            onClose();
        },
        onError: (e: any) => {
            const msg = e.message || 'Failed to submit';
            setError(msg);
            toast.error(msg);
        },
    });

    const handleApply = () => {
        if (!form.reason.trim()) { setError('Reason is required'); return; }
        if (!form.fromDate) { setError('Please select a date'); return; }

        const available = selectedBalance?.balance ?? 0;
        if (available === 0) {
            setError('You have 0 days available for this leave type.');
            return;
        }
        if (days > available) {
            setError(`Cannot apply for ${days} days. Only ${available} days available.`);
            return;
        }

        const hasPendingOfSameType = pendingLeaves.some(l => l.leaveType === form.leaveType);
        if (hasPendingOfSameType) {
            toast.error(`You already have a pending request for ${form.leaveType}. Please wait for it to be processed before applying again.`);
            return;
        }

        setError('');

        const formData = new FormData();
        formData.append('leaveType', form.leaveType);
        if (form.isHalfDay) formData.append('isHalfDay', 'true');
        formData.append('fromDate', form.fromDate);
        formData.append('toDate', form.toDate || form.fromDate);
        formData.append('reason', form.reason);
        if (Object.keys(customValues).length > 0) {
            formData.append('customFields', JSON.stringify(customValues));
        }

        if (form.isHalfDay) formData.append('session', form.session);
        selectedFiles.forEach(file => formData.append('files', file));

        mutation.mutate(formData);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;

        if (files.some(f => f.size > 5 * 1024 * 1024)) {
            setError('Each file size must be less than 5MB');
            return;
        }
        setError('');
        setSelectedFiles(prev => [...prev, ...files]);
        if (e.target) e.target.value = '';
    };

    const removeFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const toggleHalfDay = (v: boolean) => {
        setForm(f => ({
            ...f, isHalfDay: v,
            toDate: v ? f.fromDate : f.toDate,
        }));
    };

    const ic = "";

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-surface rounded-md w-full max-w-lg flex flex-col max-h-[90vh] overflow-hidden border border-line shadow-xs">
                <div className="flex items-center justify-between p-6 border-b border-line shrink-0">
                    <h2 className="text-[15px]  font-medium text-fg">Apply for Leave</h2>
                    <button onClick={onClose} className="p-1 hover:bg-surface-3 rounded-lg"><X className="w-4 h-4" /></button>
                </div>

                <div className="p-6 overflow-y-auto flex-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                    <div className="space-y-4">
                        {/* Leave type */}
                        <div>
                            <label className="block text-sm font-medium text-fg-2 mb-1.5">Leave Type *</label>
                            <Select
                                value={form.leaveType}
                                onChange={(val) => setForm(f => ({ ...f, leaveType: val }))}
                                placeholder="Select Leave Type"
                                options={policies.filter((p: any) => p.leaveType !== 'COMP_OFF' && p.leaveType !== 'Compensatory Leave').map((p: any) => ({
                                    value: p.leaveType,
                                    label: `${p.leaveType} (${p.balance ?? 0} days available)`
                                }))}
                            />
                        </div>

                        {/* Full day / Half day toggle */}
                        <div>
                            <label className="block text-sm font-medium text-fg-2 mb-1.5">Duration</label>
                            <div className="flex gap-2">
                                {[
                                    { v: false, label: 'Full Day(s)' },
                                    { v: true, label: 'Half Day' },
                                ].map(opt => (
                                    <button key={String(opt.v)}
                                        onClick={() => toggleHalfDay(opt.v)}
                                        className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-all ${form.isHalfDay === opt.v
                                            ? 'border-brand-500 bg-brand-50 text-brand-700'
                                            : 'border-line text-fg-2 hover:border-line-strong'
                                            }`}>
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Date(s) */}
                        {form.isHalfDay ? (
                            <div>
                                <label className="block text-sm font-medium text-fg-2 mb-1.5">Date *</label>
                                <Input type="date" value={form.fromDate}
                                    onChange={e => setForm(f => ({ ...f, fromDate: e.target.value, toDate: e.target.value }))}
                                    className={ic} />
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-fg-2 mb-1.5">From *</label>
                                    <Input type="date" value={form.fromDate}
                                        onChange={e => setForm(f => ({ ...f, fromDate: e.target.value, toDate: f.toDate < e.target.value ? e.target.value : f.toDate }))}
                                        className={ic} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-fg-2 mb-1.5">To *</label>
                                    <Input type="date" value={form.toDate} min={form.fromDate}
                                        onChange={e => setForm(f => ({ ...f, toDate: e.target.value }))}
                                        className={ic} />
                                </div>
                            </div>
                        )}

                        {/* Session selector — only for half day */}
                        {form.isHalfDay && (
                            <div>
                                <label className="block text-sm font-medium text-fg-2 mb-1.5">Session</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { v: 'FIRST_HALF', label: 'First Half', sub: 'Morning session' },
                                        { v: 'SECOND_HALF', label: 'Second Half', sub: 'Afternoon session' },
                                    ].map(s => (
                                        <button key={s.v}
                                            onClick={() => setForm(f => ({ ...f, session: s.v }))}
                                            className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-all ${form.session === s.v
                                                ? 'border-brand-500 bg-brand-50'
                                                : 'border-line hover:border-line-strong'
                                                }`}>
                                            <p className={`font-medium ${form.session === s.v ? 'text-brand-700' : 'text-fg'}`}>{s.label}</p>
                                            <p className="text-xs text-fg-subtle mt-0.5">{s.sub}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Summary pill */}
                        {(days > 0 || form.isHalfDay) && form.fromDate && (
                            <div className={`flex items-center justify-between rounded-lg px-4 py-3 text-sm ${selectedBalance && days > (selectedBalance.balance ?? selectedBalance.entitled)
                                ? 'bg-red-50 border border-red-200'
                                : 'bg-brand-50 border border-brand-100'
                                }`}>
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-fg">
                                        {form.isHalfDay ? '0.5 day' : `${days} day${days > 1 ? 's' : ''}`}
                                    </span>
                                    {form.isHalfDay && (
                                        <span className="text-xs bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full font-medium">
                                            {form.session === 'FIRST_HALF' ? 'First Half' : 'Second Half'}
                                        </span>
                                    )}
                                </div>
                                {selectedBalance && (
                                    <span className={`text-xs font-medium ${days > (selectedBalance.balance ?? selectedBalance.entitled) ? 'text-red-600' : 'text-brand-600'}`}>
                                        {selectedBalance.balance ?? selectedBalance.entitled} days available
                                    </span>
                                )}
                            </div>
                        )}

                        {/* Reason */}
                        <div>
                            <label className="block text-sm font-medium text-fg-2 mb-1.5">Reason <span className="text-red-500">*</span></label>
                            <Textarea value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                                rows={3} placeholder="Required — provide reason for your leave request"
                                className="resize-none" />
                        </div>

                        {/* Attachments */}
                        <div>
                            <label className="block text-sm font-medium text-fg-2 mb-1.5">Attachments (Optional)</label>
                            <div className="space-y-3">
                                {selectedFiles.map((file, idx) => (
                                    <div key={idx} className="flex items-center justify-between p-3 bg-surface-2 border border-line rounded-lg">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <FileText className="w-4 h-4 text-brand-500 shrink-0" />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-medium text-fg truncate">{file.name}</p>
                                                <p className="text-[10px] text-fg-muted">{(file.size / 1024).toFixed(1)} KB</p>
                                            </div>
                                        </div>
                                        <button onClick={() => removeFile(idx)} className="text-fg-subtle hover:text-red-500 p-1 shrink-0 ml-2">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}

                                <div>
                                    <Input type="file" id="leave-attachment" multiple className="hidden" onChange={handleFileSelect} accept=".pdf,.png,.jpg,.jpeg" />
                                    <label htmlFor="leave-attachment" className="flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-line-strong rounded-lg text-sm text-fg-2 hover:border-brand-500 hover:text-brand-600 cursor-pointer transition-colors bg-surface-2/50 hover:bg-brand-50/50">
                                        <UploadCloud className="w-4 h-4" />
                                        Click to attach document(s)
                                    </label>
                                    <p className="text-[11px] text-fg-subtle text-center mt-1.5">Supported formats: PDF, JPG, PNG (Max 5MB each)</p>
                                </div>
                            </div>
                        </div>
                        <LeaveCustomFields values={customValues} onChange={setCustomValues} />

                        {error && (
                            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2.5 text-sm">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <p>{error}</p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex gap-3 p-6 border-t border-line bg-surface-2/50 shrink-0">
                    <button
                        onClick={handleApply}
                        disabled={!form.leaveType || !form.fromDate || (form.isHalfDay ? false : !form.toDate || days <= 0) || !form.reason.trim() || mutation.isPending}
                        className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg transition-colors">
                        {mutation.isPending ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Submitting…
                            </>
                        ) : (
                            <>
                                <Save className="w-4 h-4" />
                                Submit Request
                            </>
                        )}
                    </button>
                    <button onClick={onClose}
                        className="px-4 py-2.5 border border-line-strong text-fg-2 text-sm font-medium rounded-lg hover:bg-surface-2 bg-surface">
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    );
}

import { Umbrella, HeartPulse, Briefcase, Ban, Hourglass, ShieldCheck, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import Input from '@/components/ui/Input';
import Pagination from '@/components/ui/Pagination';
import { LeaveDetailsModal } from '@/components/modal/LeaveDetails';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { Button } from '@/components/common/Button';

const getLeaveStyle = (leaveType: string) => {
    const t = (leaveType || '').toLowerCase();
    if (t.includes('casual')) return { icon: Umbrella, bg: 'bg-emerald-50 text-emerald-600 border-emerald-100', bar: 'bg-emerald-500' };
    if (t.includes('sick') || t.includes('medical')) return { icon: HeartPulse, bg: 'bg-blue-50 text-blue-600 border-blue-100', bar: 'bg-blue-600' };
    if (t.includes('comp')) return { icon: Clock, bg: 'bg-purple-50 text-purple-600 border-purple-100', bar: 'bg-purple-500' };
    if (t.includes('unpaid')) return { icon: Ban, bg: 'bg-rose-50 text-rose-600 border-rose-100', bar: 'bg-rose-500' };
    return { icon: Briefcase, bg: 'bg-amber-50 text-amber-600 border-amber-100', bar: 'bg-amber-500' };
};

// ── Top KPI Stat Cards & Middle Balances ──────────────────────────────────────
function BalanceCards({ balances, holidays, requests }: { balances: any[], holidays?: any[], requests?: any[] }) {
    const { isLeaveApprover: isHR } = useEffectiveRole();
    const activeBalances = balances.filter(b => b.entitled > 0 || b.used > 0);
    const myRequests = requests || [];

    const isPaidLeave = (b: any) => {
        if (b.policy && typeof b.policy.isPaid === 'boolean') {
            return b.policy.isPaid;
        }
        const t = (b.leaveType || '').toLowerCase();
        return !t.includes('unpaid') && !t.includes('loss of pay') && !t.includes('lop');
    };

    const paidBalances = activeBalances.filter(isPaidLeave);

    const totalEntitled = paidBalances.reduce((sum, b) => sum + (b.entitled || 0), 0);
    const totalUsed = paidBalances.reduce((sum, b) => sum + (b.used || 0), 0);
    const totalAvailable = Math.max(0, totalEntitled - totalUsed);

    const availablePct = totalEntitled > 0 ? Math.round((totalAvailable / totalEntitled) * 100) : 0;
    const usedPct = totalEntitled > 0 ? Math.round((totalUsed / totalEntitled) * 100) : 0;

    const pendingRequests = myRequests.filter((r: any) => r.status === 'PENDING');
    const pendingCount = pendingRequests.length;
    const pendingPct = myRequests.length > 0 ? Math.round((pendingCount / myRequests.length) * 100) : 0;

    const primaryLeave = paidBalances[0]?.leaveType || 'Paid Leave';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcomingHolidays = (holidays || [])
        .filter((h: any) => new Date(h.date) >= today)
        .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const nextHoliday = upcomingHolidays[0];

    return (
        <div className="space-y-6">
            {/* Top 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Available Leave */}
                <div className="bg-surface rounded-md p-4.5 flex flex-col justify-between border border-line shadow-xs">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100/60 flex items-center justify-center shrink-0">
                            <Calendar className="w-4.5 h-4.5" />
                        </div>
                        <span className="text-xs font-semibold text-fg-2">Available Leave</span>
                    </div>
                    <div>
                        <div className="text-xl font-semibold text-fg leading-none">{totalAvailable} days</div>
                        <div className="text-[11px] text-fg-subtle font-medium mt-1">of {totalEntitled} days ({primaryLeave})</div>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                        <div className="flex-1 bg-surface-3 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-emerald-500 h-full rounded-full transition-all duration-300" style={{ width: `${availablePct}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-fg-muted shrink-0">{availablePct}%</span>
                    </div>
                </div>

                {/* 2. Used Leave */}
                <div className="bg-surface rounded-md p-4.5 flex flex-col justify-between border border-line shadow-xs">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 border border-blue-100/60 flex items-center justify-center shrink-0">
                            <Clock className="w-4.5 h-4.5" />
                        </div>
                        <span className="text-xs font-semibold text-fg-2">Used Leave</span>
                    </div>
                    <div>
                        <div className="text-xl font-semibold text-fg leading-none">{totalUsed} days</div>
                        <div className="text-[11px] text-fg-subtle font-medium mt-1">this year</div>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                        <div className="flex-1 bg-surface-3 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-blue-600 h-full rounded-full transition-all duration-300" style={{ width: `${usedPct}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-fg-muted shrink-0">{usedPct}%</span>
                    </div>
                </div>

                {/* 3. Pending Requests */}
                <div className="bg-surface rounded-md p-4.5 flex flex-col justify-between border border-line shadow-xs">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 border border-amber-100/60 flex items-center justify-center shrink-0">
                            <Hourglass className="w-4.5 h-4.5" />
                        </div>
                        <span className="text-xs font-semibold text-fg-2">Pending Requests</span>
                    </div>
                    <div>
                        <div className="text-xl font-semibold text-fg leading-none">{pendingCount}</div>
                        <div className="text-[11px] text-fg-subtle font-medium mt-1">awaiting approval</div>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                        <div className="flex-1 bg-surface-3 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-amber-500 h-full rounded-full transition-all duration-300" style={{ width: `${pendingPct}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-fg-muted shrink-0">{pendingPct}%</span>
                    </div>
                </div>

                {/* 4. Upcoming Holiday */}
                <div className="bg-surface rounded-md p-4.5 flex flex-col justify-between relative group border border-line shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 border border-purple-100/60 flex items-center justify-center shrink-0">
                                <Calendar className="w-4.5 h-4.5" />
                            </div>
                            <span className="text-xs font-semibold text-fg-2 truncate">Upcoming Holiday</span>
                        </div>
                        {isHR && (
                            <Link href="/leaves/holidays" className="text-fg-subtle hover:text-fg-2 transition-colors shrink-0">
                                <ChevronRight className="w-4 h-4" />
                            </Link>
                        )}
                    </div>
                    <div>
                        <div className="text-base font-semibold text-fg truncate">{nextHoliday?.name || 'No upcoming holiday'}</div>
                        <div className="text-[11px] text-fg-subtle font-medium mt-1">
                            {nextHoliday ? `${format(new Date(nextHoliday.date), 'dd MMM yyyy')} (${format(new Date(nextHoliday.date), 'EEEE')})` : 'Enjoy your days!'}
                        </div>
                    </div>
                </div>
            </div>

            {/* Middle Section: Leave Balances + Upcoming Holidays */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Left 2 Cols: Leave Balances */}
                <div className="lg:col-span-2 bg-surface rounded-md p-5 flex flex-col border border-line shadow-xs">
                    <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
                        <h3 className="text-[15px]  font-medium text-fg">Leave Balances</h3>
                        {isHR && (
                            <Link href="/leaves/policies" className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1">
                                View All Policies <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        )}
                    </div>

                    <div className="space-y-4 flex-1 max-h-[220px] overflow-y-auto pr-1.5">
                        {activeBalances.length === 0 ? (
                            <p className="text-xs text-fg-subtle py-6 text-center">No leave balances allocated</p>
                        ) : (
                            activeBalances.map((b, idx) => {
                                const used = b.used || 0;
                                const total = b.entitled || 0;
                                const remaining = b.remaining !== undefined ? b.remaining : Math.max(0, total - used);
                                const pct = total > 0 ? Math.round((remaining / total) * 100) : 0;
                                const style = getLeaveStyle(b.leaveType);
                                const IconComp = style.icon;

                                return (
                                    <div key={b.leaveType || idx} className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 py-2 border-b border-line last:border-none">
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full ${style.bg} border flex items-center justify-center shrink-0`}>
                                                <IconComp className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h4 className="text-xs font-semibold text-fg truncate">{b.leaveType}</h4>
                                                <p className="text-[11px] text-fg-muted sm:hidden font-medium">{remaining} / {total} days</p>
                                            </div>
                                        </div>
                                        <div className="hidden sm:block text-xs font-semibold text-fg-2 shrink-0 w-28 text-left">
                                            {remaining} / {total} days
                                        </div>
                                        <div className="w-full sm:w-44 md:w-52 flex items-center gap-2.5">
                                            <div className="flex-1 bg-surface-3 h-2 rounded-full overflow-hidden">
                                                <div className={`${style.bar} h-full rounded-full transition-all duration-300`} style={{ width: `${pct}%` }} />
                                            </div>
                                            <span className="text-xs font-semibold text-fg-subtle w-9 text-right shrink-0">{pct}%</span>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Right 1 Col: Upcoming Holidays */}
                <div className="bg-surface rounded-md p-5 flex flex-col border border-line shadow-xs">
                    <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
                        <h3 className="text-[15px]  font-medium text-fg">Upcoming Holidays</h3>
                        {isHR && (
                            <Link href="/leaves/holidays" className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1">
                                View Calendar <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        )}
                    </div>

                    <div className="space-y-3.5 flex-1 max-h-[220px] overflow-y-auto pr-1.5">
                        {upcomingHolidays.length === 0 ? (
                            <p className="text-xs text-fg-subtle py-6 text-center">No upcoming holidays</p>
                        ) : (
                            upcomingHolidays.map((h: any, i: number) => (
                                <div key={i} className="flex items-center gap-3.5 p-2 rounded-lg hover:bg-surface-2/80 transition-colors">
                                    <div className="bg-blue-50/70 border border-blue-100 rounded-lg px-3 py-1.5 text-center min-w-[50px] shrink-0">
                                        <div className="text-[10px] font-semibold text-blue-600 uppercase tracking-wider leading-none">
                                            {format(new Date(h.date), 'MMM')}
                                        </div>
                                        <div className="text-sm font-semibold text-blue-800 leading-none mt-1">
                                            {format(new Date(h.date), 'dd')}
                                        </div>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-fg truncate">{h.name}</p>
                                        <p className="text-[11px] text-fg-subtle font-medium mt-0.5">{format(new Date(h.date), 'EEEE')}</p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

            </div>
        </div>
    );
}

// ── My Leave Requests Table & Recent Activity Sidebar ──────────────────────────
function MyRequests({ requests, policies, holidays }: { requests: any[], policies: any[], holidays?: any[] }) {
    const qc = useQueryClient();
    const [confirmWithdraw, setConfirmWithdraw] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [openMenu, setOpenMenu] = useState<{ id: string | null; rect: DOMRect | null }>({ id: null, rect: null });
    const [viewDetails, setViewDetails] = useState<{ isOpen: boolean; leave: any }>({ isOpen: false, leave: null });
    const [multiDayModal, setMultiDayModal] = useState<{ isOpen: boolean; leave: any }>({ isOpen: false, leave: null });

    const [typeFilter, setTypeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(5);

    useEffect(() => {
        const handleClickOutside = () => setOpenMenu({ id: null, rect: null });
        if (openMenu.id) {
            document.addEventListener('click', handleClickOutside);
            return () => document.removeEventListener('click', handleClickOutside);
        }
    }, [openMenu.id]);

    const cancelMutation = useMutation({
        mutationFn: (id: string) => api.patch(`/leaves/${id}/cancel`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['my-leaves'] });
            setConfirmWithdraw({ isOpen: false, id: null });
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Cannot withdraw leave request'),
    });

    const filteredRequests = requests.filter(r => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (typeFilter && r.leaveType !== typeFilter) return false;
        return true;
    });

    const totalPages = Math.ceil(filteredRequests.length / limit) || 1;
    const paginatedRequests = filteredRequests.slice((page - 1) * limit, page * limit);

    useEffect(() => {
        setPage(1);
    }, [statusFilter, typeFilter]);

    // Build Recent Activity items dynamically
    const recentActivities = [
        ...requests.slice(0, 3).map((r: any) => {
            const isApproved = r.status === 'APPROVED';
            const isRejected = r.status === 'REJECTED';
            const dateStr = format(new Date(r.fromDate), 'MMM dd, yyyy');
            return {
                icon: isApproved ? CheckCircle2 : isRejected ? XCircle : Clock,
                bg: isApproved ? 'bg-emerald-50 border border-emerald-100' : isRejected ? 'bg-rose-50 border border-rose-100' : 'bg-amber-50 border border-amber-100',
                iconColor: isApproved ? 'text-emerald-600' : isRejected ? 'text-rose-600' : 'text-amber-600',
                title: `Your leave request (${dateStr}) was ${r.status.toLowerCase()}`,
                subtext: r.reason ? `"${r.reason}"` : undefined,
                timeAgo: format(new Date(r.createdAt), 'dd MMM yyyy'),
            };
        }),
        ...(holidays || []).slice(0, 1).map((h: any) => ({
            icon: Calendar,
            bg: 'bg-blue-50 border border-blue-100',
            iconColor: 'text-blue-600',
            title: 'New holiday added',
            subtext: `${h.name} (${format(new Date(h.date), 'MMM dd, yyyy')})`,
            timeAgo: 'Recently',
        }))
    ].slice(0, 3);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Left 2 Cols: Table Card */}
            <div className="lg:col-span-2 bg-surface rounded-md border border-line overflow-hidden flex flex-col">
                {/* Header Controls */}
                <div className="p-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface">
                    <h3 className="text-[15px]  font-medium text-fg shrink-0">My Leave Requests</h3>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <div className="flex-1 sm:flex-none sm:w-36 min-w-[130px]">
                            <Select
                                value={typeFilter}
                                onChange={(val) => setTypeFilter(val)}
                                placeholder="All Leave Types"
                                options={policies.map((p: any) => ({ value: p.leaveType, label: p.leaveType }))}
                            />
                        </div>

                        <div className="flex-1 sm:flex-none sm:w-32 min-w-[110px]">
                            <Select
                                value={statusFilter}
                                onChange={(val) => setStatusFilter(val)}
                                placeholder="All Statuses"
                                options={[
                                    { value: 'PENDING', label: 'Pending' },
                                    { value: 'APPROVED', label: 'Approved' },
                                    { value: 'REJECTED', label: 'Rejected' }
                                ]}
                            />
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto flex-1 min-h-[200px]">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-surface-2/50 border-b border-line text-[11px] font-semibold text-fg-2 uppercase tracking-wide">
                                <th className="px-4 py-3">Leave Type</th>
                                <th className="px-4 py-3">Dates Requested</th>
                                <th className="px-4 py-3">Duration</th>
                                <th className="px-4 py-3">Reason</th>
                                <th className="px-4 py-3">Submitted On</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line text-xs font-medium text-fg-2">
                            {paginatedRequests.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-4 py-8 text-center text-fg-subtle">
                                        No leave requests found
                                    </td>
                                </tr>
                            ) : (
                                paginatedRequests.map((r: any, idx: number) => {
                                    const style = getLeaveStyle(r.leaveType);
                                    const IconComp = style.icon;
                                    const diff = differenceInCalendarDays(new Date(r.toDate), new Date(r.fromDate)) + 1;
                                    const durationText = r.isHalfDay ? '0.5 day' : `${diff} day${diff > 1 ? 's' : ''}`;

                                    const isLastRow = idx > 0 && idx >= paginatedRequests.length - 2;

                                    return (
                                        <tr key={r.id} className="hover:bg-surface-2/50 transition-colors">
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-6 h-6 rounded-full ${style.bg} border flex items-center justify-center shrink-0`}>
                                                        <IconComp className="w-3 h-3" />
                                                    </div>
                                                    <span className="font-semibold text-fg">{r.leaveType}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-fg-2 font-semibold">
                                                {r.fromDate === r.toDate
                                                    ? format(new Date(r.fromDate), 'MMM dd, yyyy')
                                                    : `${format(new Date(r.fromDate), 'MMM dd')} – ${format(new Date(r.toDate), 'MMM dd, yyyy')}`}
                                            </td>
                                            <td className="px-4 py-3 text-fg-muted">{durationText}</td>
                                            <td className="px-4 py-3 text-fg-2 max-w-[150px] truncate">{r.reason || '—'}</td>
                                            <td className="px-4 py-3 text-fg-muted">{format(new Date(r.createdAt), 'MMM dd, yyyy')}</td>
                                            <td className="px-4 py-3">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${r.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' :
                                                    r.status === 'PENDING' ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                                                        'bg-rose-50 text-rose-600 border border-rose-100'
                                                    }`}>
                                                    {r.status.charAt(0) + r.status.slice(1).toLowerCase()}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="relative inline-block text-left">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
                                                            setOpenMenu(openMenu.id === r.id ? { id: null, rect: null } : { id: r.id, rect });
                                                        }}
                                                        className="p-1 hover:bg-surface-3 rounded-md text-fg-subtle hover:text-fg-2 transition-colors"
                                                    >
                                                        <MoreVertical className="w-4 h-4" />
                                                    </button>

                                                    {openMenu.id === r.id && (
                                                        <div className={`absolute right-0 ${isLastRow ? 'bottom-full mb-1' : 'top-full mt-1'} bg-surface border border-line rounded-lg shadow-lg z-50 min-w-[140px] py-1 text-left`} onClick={(e) => e.stopPropagation()}>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setOpenMenu({ id: null, rect: null });
                                                                    setViewDetails({ isOpen: true, leave: r });
                                                                }}
                                                                className="w-full text-left px-3.5 py-2 text-xs text-fg-2 hover:bg-surface-2 flex items-center gap-2"
                                                            >
                                                                <Eye className="w-3.5 h-3.5 text-fg-subtle" /> View Details
                                                            </button>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setOpenMenu({ id: null, rect: null });
                                                                    setConfirmWithdraw({ isOpen: true, id: r.id });
                                                                }}
                                                                disabled={r.status !== 'PENDING' || cancelMutation.isPending}
                                                                className={`w-full text-left px-3.5 py-2 text-xs flex items-center gap-2 border-t border-line ${r.status === 'PENDING' ? 'text-rose-600 hover:bg-rose-50' : 'text-fg-subtle cursor-not-allowed opacity-50'
                                                                    }`}
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" /> Withdraw
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <Pagination
                    page={page}
                    totalPages={totalPages}
                    setPage={setPage}
                    limit={limit}
                    setLimit={setLimit}
                    limitOptions={[5, 10, 20, 50]}
                    totalItems={filteredRequests.length}
                />
            </div>

            {/* Right 1 Col: Recent Activity */}
            <div className="bg-surface rounded-md border border-line p-5 shadow-2xs flex flex-col">
                <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
                    <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-blue-600" />
                        <h3 className="text-[15px]  font-medium text-fg">Recent Activity</h3>
                    </div>
                </div>

                <div className="space-y-4 flex-1">
                    {recentActivities.length === 0 ? (
                        <p className="text-xs text-fg-subtle py-6 text-center">No recent activity</p>
                    ) : (
                        recentActivities.map((act, idx) => {
                            const IconComponent = act.icon;
                            return (
                                <div key={idx} className="flex items-start gap-3 p-1.5 rounded-lg hover:bg-surface-2/80 transition-colors">
                                    <div className={`w-8 h-8 rounded-full ${act.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                                        <IconComponent className={`w-4 h-4 ${act.iconColor}`} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold text-fg leading-snug">{act.title}</p>
                                        {act.subtext && <p className="text-[11px] text-fg-muted font-medium mt-0.5">{act.subtext}</p>}
                                        <p className="text-[10px] text-fg-subtle font-medium mt-1">{act.timeAgo}</p>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Withdraw Modal */}
            <ConfirmAlertModal
                isOpen={confirmWithdraw.isOpen}
                title="Withdraw Leave Request?"
                message="Are you sure you want to withdraw this leave request? This action cannot be undone."
                icon={
                    <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
                        <X className="w-8 h-8 text-red-600" />
                    </div>
                }
                confirmText="Withdraw"
                cancelText="Cancel"
                onConfirm={() => {
                    if (confirmWithdraw.id) {
                        cancelMutation.mutate(confirmWithdraw.id);
                    }
                }}
                onCancel={() => setConfirmWithdraw({ isOpen: false, id: null })}
                isLoading={cancelMutation.isPending}
                danger={true}
            />

            {/* Leave Details Modal */}
            <LeaveDetailsModal
                isOpen={viewDetails.isOpen}
                leave={viewDetails.leave}
                onClose={() => {
                    setViewDetails({ isOpen: false, leave: null });
                    setOpenMenu({ id: null, rect: null });
                }}
            />

            <MultiDayLeaveModal
                isOpen={multiDayModal.isOpen}
                leave={multiDayModal.leave}
                onClose={() => setMultiDayModal({ isOpen: false, leave: null })}
            />
        </div>
    );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function LeavesPage() {
    const { user } = useAuth();
    const [showApply, setShowApply] = useState(false);
    const { isLeaveApprover: isHR } = useEffectiveRole();

    const { data: myData } = useQuery({
        queryKey: ['my-leaves'],
        queryFn: () => api.get('/leaves/my').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    const balances: any[] = myData?.balances || [];
    const requests: any[] = myData?.requests || [];
    const policies: any[] = myData?.policies || [];
    const holidaysData: any[] = myData?.holidays || [];

    const activeBalances = balances.filter((b: any) => b.entitled > 0 || b.used > 0);

    // Merge balance info into policies for the apply modal
    const policiesWithBalance = (policies || [])
        .map((p: any) => {
            const bal = activeBalances.find((b: any) => b.leaveType === p.leaveType);
            if (!bal) return null;
            return { ...p, balance: bal.balance, used: bal.used };
        })
        .filter(Boolean);

    return (
        <div className="min-h-screen bg-surface-2/50">
            <Topbar title="My Leaves" />
            <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto">
                {/* Header Title & Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold text-fg tracking-tight">My Leaves</h1>
                        <p className="text-xs text-fg-muted font-medium mt-1">Track your leave balances, raise new requests and manage your time off.</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        {isHR && (
                            <>
                                <Link
                                    href="/leaves/policies"
                                    className="flex items-center gap-2 text-xs font-semibold text-fg-2 bg-surface border border-line hover:bg-surface-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg transition-colors"
                                >
                                    <ShieldCheck className="w-4 h-4 text-fg-muted" /> Leave Policies
                                </Link>
                                <Link
                                    href="/leaves/holidays"
                                    className="flex items-center gap-2 text-xs font-semibold text-fg-2 bg-surface border border-line hover:bg-surface-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg transition-colors"
                                >
                                    <Calendar className="w-4 h-4 text-fg-muted" /> Holidays
                                </Link>
                            </>
                        )}
                        {policiesWithBalance.length > 0 && (
                            <Button
                                label="Apply Leave"
                                icon={<Plus className="w-4 h-4" />}
                                onClick={() => setShowApply(true)}
                                className="!bg-brand-600 hover:!bg-brand-700 text-white font-medium text-xs px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-lg shadow-2xs"
                            />
                        )}
                    </div>
                </div>

                {/* KPI Stat Cards & Leave Balances */}
                <BalanceCards balances={balances} holidays={holidaysData} requests={requests} />

                {/* My Requests & Recent Activity Sidebar */}
                <MyRequests requests={requests} policies={policies || []} holidays={holidaysData} />
            </div>

            {showApply && (
                <ApplyModal
                    policies={policiesWithBalance.length ? policiesWithBalance : (policies || [])}
                    pendingLeaves={requests.filter(r => r.status === 'PENDING')}
                    onClose={() => setShowApply(false)}
                />
            )}
        </div>
    );
}
