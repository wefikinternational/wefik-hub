'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import Link from 'next/link';
import Topbar from '@/components/layout/Topbar';
import { SuperAdminOrgNotice } from '@/components/common/SuperAdminOrgNotice';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import { completeChecklistStep } from '@/lib/checklist';
import { Plus, Clock, Pencil, Trash2, X, Save, Users, CalendarDays } from 'lucide-react';
import Input from '@/components/ui/Input';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';

function ShiftModal({ shift, onClose }: any) {
    const qc = useQueryClient();
    const [form, setForm] = useState({
        name: shift?.name || '',
        startTime: shift?.startTime || '09:00',
        endTime: shift?.endTime || '18:00',
        graceMinutes: shift?.graceMinutes ?? 15,
        breakMinutes: shift?.breakMinutes ?? 30,
        minHours: shift?.minHours ?? 8,
        isNight: shift?.isNight ?? false,
    });
    const [error, setError] = useState('');
    const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

    const mutation = useMutation({
        mutationFn: (data: any) => shift?.id ? api.patch(`/shifts/${shift.id}`, data) : api.post('/shifts', data),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); onClose(); },
        onError: (e: any) => setError(e.response?.data?.message || 'Error saving shift'),
    });

    const handleSave = () => {
        const payload = {
            ...form,
            graceMinutes: form.graceMinutes === '' ? 0 : Number(form.graceMinutes),
            breakMinutes: form.breakMinutes === '' ? 0 : Number(form.breakMinutes),
            minHours: form.minHours === '' ? 8 : Number(form.minHours),
        };
        mutation.mutate(payload);
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-md w-full max-w-lg overflow-hidden flex flex-col transform transition-all">
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                    <h2 className="text-lg font-bold text-gray-900">{shift?.id ? 'Edit Shift' : 'Create New Shift'}</h2>
                    <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
                </div>

                <div className="p-6 space-y-5">
                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Shift Name <span className="text-red-500">*</span></label>
                        <Input value={form.name} onChange={e => set('name', e.target.value)}
                            placeholder="e.g. General Shift" className="w-full"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-5">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Start Time <span className="text-red-500">*</span></label>
                            <Input type="time" value={form.startTime} onChange={e => set('startTime', e.target.value)} className="w-full" />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">End Time <span className="text-red-500">*</span></label>
                            <Input type="time" value={form.endTime} onChange={e => set('endTime', e.target.value)} className="w-full" />
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-5">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Grace (min)</label>
                            <Input
                                type="number"
                                min={0}
                                max={form.isNight ? 480 : 240}
                                value={form.graceMinutes}
                                onFocus={e => e.target.select()}
                                onChange={e => {
                                    const val = e.target.value;
                                    set('graceMinutes', val === '' ? '' : parseInt(val, 10));
                                }}
                                className="w-full"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Break (min)</label>
                            <Input
                                type="number"
                                min={0}
                                max={120}
                                value={form.breakMinutes}
                                onFocus={e => e.target.select()}
                                onChange={e => {
                                    const val = e.target.value;
                                    set('breakMinutes', val === '' ? '' : parseInt(val, 10));
                                }}
                                className="w-full"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                                Min Hours <span className="text-gray-400 font-normal ml-0.5">(e.g. 8.5)</span>
                            </label>
                            <Input
                                type="number"
                                min={0.5}
                                max={24}
                                step={0.5}
                                value={form.minHours}
                                onFocus={e => e.target.select()}
                                onChange={e => {
                                    const val = e.target.value;
                                    set('minHours', val === '' ? '' : parseFloat(val));
                                }}
                                className="w-full"
                            />
                        </div>
                    </div>

                    <label className="flex items-center gap-3 p-4 mt-2 border border-gray-200 rounded-xl cursor-pointer hover:bg-gray-50 hover:border-gray-300 transition-all">
                        <Input type="checkbox" checked={form.isNight} onChange={e => set('isNight', e.target.checked)} className="w-4 h-4 text-brand-600 rounded border-gray-300 focus:ring-brand-500" />
                        <div>
                            <div className="text-sm font-bold text-gray-900">Night Shift</div>
                            <div className="text-xs text-gray-500 mt-0.5">Enable if this shift crosses midnight into the next day</div>
                        </div>
                    </label>

                    {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 px-4 py-3 rounded-lg flex items-center gap-2"><span>⚠️</span> {error}</p>}
                </div>

                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
                    <button onClick={onClose} className="px-5 py-2.5 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-200 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleSave} disabled={!form.name || mutation.isPending}
                        className="flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 disabled:opacity-60 text-white text-sm font-bold px-6 py-2.5 rounded-lg shadow-sm transition-all">
                        <Save className="w-4 h-4" />
                        {mutation.isPending ? 'Saving...' : 'Save Shift'}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function ShiftsPage() {
    const { canViewShifts, canManageShifts, loading } = useEffectiveRole();
    const { user } = useAuth();
    const qc = useQueryClient();
    const [modal, setModal] = useState<any>(null);
    const [deleteModal, setDeleteModal] = useState<{ id: string; name: string } | null>(null);
    const canEdit = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? '');

    const { data, isLoading } = useQuery({
        queryKey: ['shifts'],
        queryFn: () => api.get('/shifts').then(r => r.data.data || r.data),
        enabled: user?.role !== 'SUPER_ADMIN' && !loading && !!canViewShifts,
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/shifts/${id}`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['shifts'] });
            toast.success('Shift deleted successfully');
        },
        onError: (e: any) => toast.error(e.response?.data?.message || 'Cannot delete shift'),
    });

    if (!loading && !canViewShifts) return (
        <div><Topbar title="Shifts" /><NoPermission action="manage shifts" /></div>
    );

    if (user?.role === 'SUPER_ADMIN') {
        return <div><Topbar title="Shifts" /><SuperAdminOrgNotice page="Shifts" /></div>;
    }

    const shifts: any[] = data || [];

    const shiftColor = (s: any) => {
        if (s.isNight) return 'bg-indigo-50 border-indigo-200';
        const h = parseInt(s.startTime?.split(':')[0] || '9');
        if (h < 10) return 'bg-amber-50 border-amber-200';
        if (h < 14) return 'bg-emerald-50 border-emerald-200';
        return 'bg-blue-50 border-blue-200';
    };

    return (
        <div>
            <Topbar title="Shift Management" subtitle={`${shifts.length} shifts configured`} />
            <div className="p-6">
                <div className="flex items-center gap-3 justify-end mb-5">
                    {canManageShifts && (
                        <Link href="/shifts/roster"
                            className="flex items-center gap-2 border border-brand-600 text-brand-600 hover:bg-brand-50 text-sm font-medium px-4 py-2 rounded-lg transition-colors">
                            <CalendarDays className="w-4 h-4" /> Shift Roster
                        </Link>
                    )}
                    {canManageShifts && (
                        <button onClick={() => setModal({})}
                            className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
                            <Plus className="w-4 h-4" /> Add Shift
                        </button>
                    )}
                </div>

                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[...Array(4)].map((_, i) => <div key={i} className="h-40 bg-gray-100 rounded-xl animate-pulse" />)}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {shifts.map((s: any) => (
                            <div key={s.id} className={`rounded-2xl border p-5 ${shiftColor(s)}`}>
                                <div className="flex items-start justify-between">
                                    <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-sm">
                                        <Clock className="w-5 h-5 text-gray-600" />
                                    </div>
                                    {canManageShifts && (
                                        <div className="flex gap-1">
                                            <button onClick={() => setModal(s)} className="p-1.5 hover:bg-white/60 rounded-lg text-gray-500 transition-colors">
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => {
                                                if ((s._count?.shiftAssignments ?? 0) > 0) {
                                                    toast.error('Cannot delete shift as it is assigned to employees');
                                                    return;
                                                }
                                                setDeleteModal({ id: s.id, name: s.name });
                                            }}
                                                className="p-1.5 hover:bg-white/60 rounded-lg text-gray-500 hover:text-red-500 transition-colors">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                                <h3 className="font-semibold text-gray-900 mt-3 text-base">{s.name}</h3>
                                <p className="text-2xl font-bold text-gray-800 mt-1">{s.startTime} – {s.endTime}</p>
                                <div className="flex items-center gap-3 mt-3 text-xs text-gray-500">
                                    <span>{s.minHours}h min</span>
                                    <span>·</span>
                                    <span>{s.graceMinutes}m grace</span>
                                    <span>·</span>
                                    <span>{s.breakMinutes}m break</span>
                                    {s.isNight && <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-600 rounded-full">Night</span>}
                                </div>
                                <div className="flex items-center justify-between mt-3">
                                    <div className="flex items-center gap-1.5 text-xs text-gray-400">
                                        <Users className="w-3.5 h-3.5" />{s._count?.shiftAssignments ?? 0} assigned
                                    </div>
                                    {canEdit && (
                                        <Link href="/shifts/roster"
                                            className="text-xs text-brand-600 hover:underline font-medium">
                                            Assign →
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))}
                        {shifts.length === 0 && (
                            <div className="col-span-3 text-center py-16 text-gray-400">
                                <Clock className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                <p className="font-medium">No shifts configured</p>
                                <p className="text-xs mt-1">Create your first shift to get started</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
            {modal !== null && <ShiftModal shift={Object.keys(modal).length ? modal : null} onClose={() => setModal(null)} />}
            {deleteModal && (
                <ConfirmDialog
                    title="Delete Shift"
                    message={`Are you sure you want to delete "${deleteModal.name}"?`}
                    warning="This action cannot be undone."
                    confirmLabel="Delete"
                    confirmColor="bg-red-600 hover:bg-red-700"
                    onConfirm={() => {
                        deleteMutation.mutate(deleteModal.id);
                        setDeleteModal(null);
                    }}
                    onCancel={() => setDeleteModal(null)}
                    loading={deleteMutation.isPending}
                />
            )}
        </div>
    );
}
