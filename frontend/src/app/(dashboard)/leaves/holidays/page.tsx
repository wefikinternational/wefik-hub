'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import { format } from 'date-fns';
import { ArrowLeft, Plus, Trash2, Calendar, Star, X, CheckCircle2, Sparkles, Tag, CalendarDays, Loader2 } from 'lucide-react';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { Button } from '@/components/common/Button';
import { toast } from 'sonner';

const PRESET_HOLIDAYS = [
    { name: "New Year's Day", month: 1, day: 1 },
    { name: "Republic Day", month: 1, day: 26 },
    { name: "Holi", month: 3, day: 14 },
    { name: "Good Friday", month: 4, day: 18 },
    { name: "Independence Day", month: 8, day: 15 },
    { name: "Gandhi Jayanti", month: 10, day: 2 },
    { name: "Dussehra", month: 10, day: 24 },
    { name: "Diwali", month: 11, day: 12 },
    { name: "Christmas Day", month: 12, day: 25 },
];

export default function HolidaysPage() {
    const { canManageLeaves, loading } = useEffectiveRole();
    const [year, setYear] = useState(new Date().getFullYear());
    const [form, setForm] = useState({ name: '', date: '', restricted: false });
    const [showAdd, setShowAdd] = useState(false);
    const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const qc = useQueryClient();

    const { data, isLoading } = useQuery({
        queryKey: ['holidays', year],
        queryFn: () => api.get(`/leaves/holidays?year=${year}`).then(r => r.data.data || r.data),
        enabled: !loading && !!canManageLeaves,
    });

    const addMutation = useMutation({
        mutationFn: (data: any) => api.post('/leaves/holidays', data),
        onSuccess: (_, variables) => {
            qc.invalidateQueries({ queryKey: ['holidays'] });
            toast.success(`Holiday "${variables.name}" added`);
            setForm({ name: '', date: '', restricted: false });
            setShowAdd(false);
        },
        onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to add holiday'),
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/leaves/holidays/${id}`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['holidays'] });
            toast.success('Holiday removed');
            setDeleteModal({ isOpen: false, id: null });
        },
        onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to delete holiday'),
    });

    if (!loading && !canManageLeaves) return (
        <div><Topbar title="Holidays" /><NoPermission action="manage holidays" /></div>
    );

    const holidays: any[] = data || [];

    const getExistingHolidayForPreset = (p: any) => {
        return holidays.find((h: any) => h.name?.toLowerCase().trim() === p.name.toLowerCase().trim());
    };

    const handleTogglePreset = (preset: any) => {
        const existing = getExistingHolidayForPreset(preset);
        if (existing) {
            deleteMutation.mutate(existing.id);
        } else {
            const dateStr = `${year}-${String(preset.month).padStart(2, '0')}-${String(preset.day).padStart(2, '0')}`;
            addMutation.mutate({
                name: preset.name,
                date: dateStr,
                restricted: false,
            });
        }
    };

    const monthGroups = holidays.reduce((acc: any, h: any) => {
        const m = new Date(h.date).getMonth();
        if (!acc[m]) acc[m] = [];
        acc[m].push(h);
        return acc;
    }, {});

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthAbbs = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const currentYear = new Date().getFullYear();
    const availableYears = Array.from({ length: 7 }, (_, i) => currentYear + 1 - i);

    const standardCount = holidays.filter((h: any) => !h.restricted).length;
    const restrictedCount = holidays.filter((h: any) => h.restricted).length;

    const getFormattedDatePreview = (dateStr: string) => {
        if (!dateStr) return null;
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return null;
            return format(d, 'EEEE, dd MMMM yyyy');
        } catch {
            return null;
        }
    };

    return (
        <div className="min-h-screen bg-gray-50/50 pb-12">
            <Topbar title="Holiday Calendar" subtitle={`Manage and schedule company holidays for ${year}`} />

            <div className="p-6 max-w-7xl mx-auto space-y-6">
                {/* Header Navigation & Year Filter */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
                    <Link href="/leaves" className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-brand-600 transition-colors">
                        <ArrowLeft className="w-4 h-4" /> Back to Leaves
                    </Link>
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                        <div className="w-36">
                            <Select
                                value={String(year)}
                                onChange={val => setYear(+val)}
                                options={availableYears.map(y => ({ value: String(y), label: `${y} Calendar` }))}
                            />
                        </div>
                        <Button
                            onClick={() => {
                                setForm({ name: '', date: `${year}-01-01`, restricted: false });
                                setShowAdd(true);
                            }}
                            icon={<Plus className="w-4 h-4" />}
                            label="Add Holiday"
                            className="bg-brand-600 hover:bg-brand-700 text-white font-medium shadow-xs"
                        />
                    </div>
                </div>

                {/* Summary Stat Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 shrink-0">
                            <CalendarDays className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Holidays</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-bold text-gray-900">{holidays.length}</span>
                                <span className="text-xs text-gray-500">in {year}</span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                            <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Standard Holidays</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-bold text-gray-900">{standardCount}</span>
                                <span className="text-xs text-gray-500">Mandatory</span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                            <Star className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Restricted Holidays</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-bold text-gray-900">{restrictedCount}</span>
                                <span className="text-xs text-gray-500">Optional</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Holiday List by Month */}
                    <div className="lg:col-span-2 space-y-5">
                        {isLoading ? (
                            [...Array(3)].map((_, i) => (
                                <div key={i} className="bg-white p-4 rounded-xl border border-gray-100 space-y-3 animate-pulse">
                                    <div className="h-4 bg-gray-100 rounded w-1/4" />
                                    <div className="h-12 bg-gray-50 rounded-lg" />
                                </div>
                            ))
                        ) : Object.keys(monthGroups).length === 0 ? (
                            <div className="bg-white rounded-2xl border border-gray-100 py-16 px-6 text-center shadow-xs">
                                <div className="w-16 h-16 rounded-2xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 mx-auto mb-4">
                                    <Calendar className="w-8 h-8" />
                                </div>
                                <h3 className="text-base font-bold text-gray-900">No holidays added for {year}</h3>
                                <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
                                    Click "Add Holiday" above or click common holidays on the right to populate your calendar.
                                </p>
                                <Button
                                    onClick={() => {
                                        setForm({ name: '', date: `${year}-01-01`, restricted: false });
                                        setShowAdd(true);
                                    }}
                                    icon={<Plus className="w-4 h-4" />}
                                    label="Add First Holiday"
                                    className="mt-5 bg-brand-600 hover:bg-brand-700 text-white font-medium"
                                />
                            </div>
                        ) : (
                            Object.entries(monthGroups).sort(([a], [b]) => +a - +b).map(([monthIdx, monthHols]: any) => (
                                <div key={monthIdx} className="bg-white rounded-xl border border-gray-100 shadow-xs overflow-hidden transition-all hover:border-gray-200">
                                    <div className="px-5 py-3 bg-gray-50/70 border-b border-gray-100 flex items-center justify-between">
                                        <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-2">
                                            <span>{monthNames[+monthIdx]}</span>
                                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-200/60 text-gray-600">
                                                {monthHols.length} {monthHols.length === 1 ? 'Holiday' : 'Holidays'}
                                            </span>
                                        </h3>
                                    </div>
                                    <div className="divide-y divide-gray-100">
                                        {monthHols.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime()).map((h: any) => (
                                            <div key={h.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50/50 transition-colors group">
                                                <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border ${
                                                    h.restricted 
                                                        ? 'bg-amber-50 border-amber-200 text-amber-800' 
                                                        : 'bg-brand-50 border-brand-200 text-brand-700'
                                                }`}>
                                                    <span className="text-xs font-semibold uppercase leading-none text-gray-500">
                                                        {monthAbbs[new Date(h.date).getMonth()]}
                                                    </span>
                                                    <span className="text-base font-extrabold leading-tight mt-0.5">
                                                        {format(new Date(h.date), 'dd')}
                                                    </span>
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-sm font-semibold text-gray-900 truncate">{h.name}</p>
                                                        {h.restricted ? (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100/70 text-amber-800 border border-amber-200">
                                                                <Star className="w-3 h-3 text-amber-600 fill-amber-500" /> Restricted
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                                                                <Tag className="w-3 h-3 text-indigo-500" /> Standard
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-500 mt-0.5">
                                                        {format(new Date(h.date), 'EEEE, dd MMMM yyyy')}
                                                    </p>
                                                </div>
                                                <button
                                                    onClick={() => setDeleteModal({ isOpen: true, id: h.id })}
                                                    title="Delete Holiday"
                                                    className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors opacity-80 group-hover:opacity-100 cursor-pointer"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Common Holidays Preset Panel */}
                    <div className="bg-white rounded-xl border border-gray-100 shadow-xs p-5 h-fit space-y-4">
                        <div className="border-b border-gray-100 pb-3">
                            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-amber-500 fill-amber-400" /> Common Holidays
                            </h3>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Click any holiday below to toggle it ON or OFF for {year}
                            </p>
                        </div>

                        <div className="space-y-2">
                            {PRESET_HOLIDAYS.map(p => {
                                const existing = getExistingHolidayForPreset(p);
                                const added = !!existing;
                                const isPending = (addMutation.isPending && addMutation.variables?.name === p.name) ||
                                                  (deleteMutation.isPending && deleteMutation.variables === existing?.id);

                                return (
                                    <div
                                        key={p.name}
                                        onClick={() => !isPending && handleTogglePreset(p)}
                                        className={`w-full flex items-center justify-between p-3 rounded-xl text-xs transition-all border cursor-pointer select-none group ${
                                            added
                                                ? 'bg-emerald-50/80 border-emerald-200/90 text-emerald-900 hover:bg-red-50 hover:border-red-200 hover:text-red-700'
                                                : 'bg-gray-50/60 hover:bg-brand-50/50 hover:border-brand-300 border-gray-100 text-gray-800'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5">
                                            {isPending ? (
                                                <Loader2 className="w-4 h-4 animate-spin text-gray-400 shrink-0" />
                                            ) : added ? (
                                                <>
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 group-hover:hidden" />
                                                    <X className="w-4 h-4 text-red-500 shrink-0 hidden group-hover:block" />
                                                </>
                                            ) : (
                                                <div className="w-2.5 h-2.5 rounded-full bg-gray-300 shrink-0 group-hover:bg-brand-500 transition-colors" />
                                            )}
                                            <div>
                                                <p className="font-semibold">{p.name}</p>
                                                <p className="text-[11px] text-gray-400 font-medium">
                                                    {String(p.day).padStart(2, '0')}/{String(p.month).padStart(2, '0')}/{year}
                                                </p>
                                            </div>
                                        </div>

                                        <div>
                                            {isPending ? (
                                                <span className="text-[10px] text-gray-400 font-medium">Updating...</span>
                                            ) : added ? (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded group-hover:bg-red-100 group-hover:text-red-700 transition-colors">
                                                    <span className="group-hover:hidden">Added</span>
                                                    <span className="hidden group-hover:inline">Remove</span>
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200 group-hover:bg-brand-600 group-hover:text-white transition-colors">
                                                    + Add
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>

            {/* Add Holiday Form Card Modal */}
            {showAdd && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-[120] p-4" onClick={() => !addMutation.isPending && setShowAdd(false)}>
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-gray-100 overflow-hidden animate-scale-up relative" onClick={e => e.stopPropagation()}>
                        {/* Modal Header */}
                        <div className="bg-gradient-to-r from-brand-600 to-indigo-700 p-5 text-white flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
                                    <Calendar className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold">Holiday Form Card</h3>
                                    <p className="text-xs text-white/80">Configure holiday details for {year}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => !addMutation.isPending && setShowAdd(false)}
                                className="p-1.5 hover:bg-white/10 rounded-lg text-white/80 hover:text-white transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body / Form */}
                        <div className="p-6 space-y-5">
                            {/* Preset quick selection chips */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                                    Quick Select Preset Holiday
                                </label>
                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                                    {PRESET_HOLIDAYS.map(p => {
                                        const existing = getExistingHolidayForPreset(p);
                                        const added = !!existing;
                                        const dateStr = `${year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
                                        const isSelected = form.name === p.name;
                                        return (
                                            <button
                                                key={p.name}
                                                type="button"
                                                onClick={() => setForm({ name: p.name, date: dateStr, restricted: false })}
                                                className={`text-xs px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-brand-600 text-white border-brand-600 font-semibold shadow-xs'
                                                        : added
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium'
                                                        : 'bg-gray-50 hover:bg-brand-50 text-gray-700 border-gray-200 hover:border-brand-300 font-medium'
                                                }`}
                                            >
                                                {p.name} {added && '✓'}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <hr className="border-gray-100" />

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                                    Holiday Name <span className="text-red-500">*</span>
                                </label>
                                <Input
                                    value={form.name}
                                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                    placeholder="e.g. Diwali / Republic Day / Annual Off"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                                    Holiday Date <span className="text-red-500">*</span>
                                </label>
                                <Input
                                    type="date"
                                    value={form.date}
                                    onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                                />
                                {form.date && getFormattedDatePreview(form.date) && (
                                    <p className="text-xs text-brand-600 font-medium mt-1.5 flex items-center gap-1">
                                        <CalendarDays className="w-3.5 h-3.5" />
                                        Falls on {getFormattedDatePreview(form.date)}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">
                                    Holiday Category
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div
                                        onClick={() => setForm(f => ({ ...f, restricted: false }))}
                                        className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                                            !form.restricted
                                                ? 'border-brand-600 bg-brand-50/50 shadow-xs'
                                                : 'border-gray-200 hover:border-gray-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-xs font-bold text-gray-900">Standard Holiday</span>
                                            <CheckCircle2 className={`w-4 h-4 ${!form.restricted ? 'text-brand-600' : 'text-gray-300'}`} />
                                        </div>
                                        <p className="text-[11px] text-gray-500 leading-tight">Company-wide official paid day off for all staff.</p>
                                    </div>

                                    <div
                                        onClick={() => setForm(f => ({ ...f, restricted: true }))}
                                        className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                                            form.restricted
                                                ? 'border-amber-500 bg-amber-50/50 shadow-xs'
                                                : 'border-gray-200 hover:border-gray-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-xs font-bold text-gray-900">Restricted Holiday</span>
                                            <Star className={`w-4 h-4 ${form.restricted ? 'text-amber-500 fill-amber-400' : 'text-gray-300'}`} />
                                        </div>
                                        <p className="text-[11px] text-gray-500 leading-tight">Optional / floating holiday subject to approval.</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="flex items-center gap-3 p-5 bg-gray-50 border-t border-gray-100">
                            <Button
                                onClick={() => setShowAdd(false)}
                                disabled={addMutation.isPending}
                                label="Cancel"
                                className="flex-1 !bg-white !text-gray-700 border border-gray-300 hover:!bg-gray-100 disabled:opacity-50 font-medium py-2.5"
                            />
                            <Button
                                onClick={() => addMutation.mutate(form)}
                                disabled={!form.name || !form.date || addMutation.isPending}
                                loading={addMutation.isPending}
                                label={addMutation.isPending ? 'Saving...' : 'Save Holiday'}
                                className="flex-1 text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 font-medium py-2.5 shadow-xs"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            <ConfirmAlertModal
                isOpen={deleteModal.isOpen}
                title="Delete Holiday"
                message="Are you sure you want to remove this holiday? This action cannot be undone."
                icon={<Trash2 className="w-8 h-8 text-red-500" />}
                confirmText="Delete"
                danger={true}
                isLoading={deleteMutation.isPending}
                onCancel={() => setDeleteModal({ isOpen: false, id: null })}
                onConfirm={() => deleteModal.id && deleteMutation.mutate(deleteModal.id)}
            />
        </div>
    );
}
