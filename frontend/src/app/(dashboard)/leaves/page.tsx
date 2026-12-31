'use client';
import Textarea from '@/components/ui/Textarea';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import MyLeave from '@/components/leave/MyLeave';
import { Btn } from '@/components/ui/primitives';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { LeaveCustomFields } from '@/components/ui/CustomFieldsInlineLeave';
import Select from '@/components/ui/Select';
import { differenceInCalendarDays } from 'date-fns';
import { Plus, X, Save, AlertTriangle, Trash2, UploadCloud, FileText, Loader2 } from 'lucide-react';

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
            <div className="bg-surface rounded-3xl w-full max-w-lg flex flex-col max-h-[90vh] overflow-hidden border border-line">
                <div className="flex items-center justify-between p-6 border-b border-line shrink-0">
                    <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Apply for Leave</h2>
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
                                                <p className="text-2xs text-fg-muted">{(file.size / 1024).toFixed(1)} KB</p>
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
                                    <p className="text-2xs text-fg-subtle text-center mt-1.5">Supported formats: PDF, JPG, PNG (Max 5MB each)</p>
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

import Input from '@/components/ui/Input';
import Pagination from '@/components/ui/Pagination';

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function LeavesPage() {
    const { user } = useAuth();
    const [showApply, setShowApply] = useState(false);
    // Search and Home can open the form directly.
    useEffect(() => { if (new URLSearchParams(window.location.search).has('ask')) setShowApply(true); }, []);

    const { data: myData } = useQuery({
        queryKey: ['my-leaves'],
        queryFn: () => api.get('/leaves/my').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    // Requests for next year are kept in next year's list.
    const nextYear = new Date().getFullYear() + 1;
    const { data: later } = useQuery({ queryKey: ['my-leaves', nextYear], queryFn: () => api.get('/leaves/my', { params: { year: nextYear } }).then(r => r.data.data || r.data), enabled: !!user?.employeeId });

    const balances: any[] = myData?.balances || [];
    const requests: any[] = [...new Map([...(later?.requests || []), ...(myData?.requests || [])].map((r: any) => [r.id, r])).values()];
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
        <div>
            <Topbar title="My leave" actions={policiesWithBalance.length > 0 && <Btn size="lg" onClick={() => setShowApply(true)}><Plus className="h-[18px] w-[18px]" />Ask for leave</Btn>} />
            <div className="space-y-5 px-4 pb-6 pt-3 sm:px-6">
                {myData && <MyLeave balances={balances} requests={requests} holidays={holidaysData} />}
            </div>

            {showApply && policiesWithBalance.length > 0 && (
                <ApplyModal
                    policies={policiesWithBalance}
                    pendingLeaves={requests.filter(r => r.status === 'PENDING')}
                    onClose={() => setShowApply(false)}
                />
            )}
        </div>
    );
}
