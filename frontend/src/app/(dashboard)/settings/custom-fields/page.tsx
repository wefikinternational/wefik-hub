'use client';
import Textarea from '@/components/ui/Textarea';
import Input from '@/components/ui/Input';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import UpgradeGate from '@/components/ui/UpgradeGate';
import {
    Plus, Pencil, Trash2, Save, X, GripVertical,
    Users, Calendar, FileText
} from 'lucide-react';

const RESOURCES = [
    { key: 'Employee', label: 'Employee', icon: Users, desc: 'Extra fields on employee profile' },
    { key: 'Department', label: 'Department', icon: FileText, desc: 'Extra fields on departments' },
    { key: 'LeaveRequest', label: 'Leave Request', icon: Calendar, desc: 'Extra fields when applying leave' },
];

const FIELD_TYPES = [
    { key: 'text', label: 'Text', desc: 'Single line text' },
    { key: 'number', label: 'Number', desc: 'Numeric value' },
    { key: 'date', label: 'Date', desc: 'Date picker' },
    { key: 'dropdown', label: 'Dropdown', desc: 'Single choice from list' },
    { key: 'multiselect', label: 'Multi-select', desc: 'Multiple choices from list' },
    { key: 'boolean', label: 'Yes / No', desc: 'Toggle / checkbox' },
    { key: 'url', label: 'URL / Link', desc: 'Web address' },
];

const TYPE_BADGE: Record<string, string> = {
    text: 'bg-blue-100 text-blue-700', number: 'bg-amber-100 text-amber-700',
    date: 'bg-green-100 text-green-700', dropdown: 'bg-violet-100 text-violet-700',
    multiselect: 'bg-pink-100 text-pink-700', boolean: 'bg-surface-3 text-fg-2',
    url: 'bg-cyan-100 text-cyan-700',
};

// ── Field Form Modal ──────────────────────────────────────────────────────────
function FieldModal({ field, resource, onClose }: { field?: any; resource: string; onClose: () => void }) {
    const qc = useQueryClient();
    const [form, setForm] = useState({
        label: field?.label ?? '',
        fieldType: field?.fieldType ?? 'text',
        placeholder: field?.placeholder ?? '',
        isRequired: field?.isRequired ?? false,
        showInList: field?.showInList ?? false,
        showInExport: field?.showInExport ?? true,
        options: (field?.options as string[])?.join('\n') ?? '',
    });
    const [error, setError] = useState('');
    const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
    const needsOptions = ['dropdown', 'multiselect'].includes(form.fieldType);
    const ic = " bg-surface";

    const mutation = useMutation({
        mutationFn: () => {
            const payload = {
                ...form,
                resource,
                options: needsOptions ? form.options.split('\n').map(s => s.trim()).filter(Boolean) : undefined,
            };
            return field?.id
                ? api.patch(`/custom-fields/${field.id}`, payload)
                : api.post('/custom-fields', payload);
        },
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['custom-fields'] }); onClose(); },
        onError: (e: any) => setError(e.response?.data?.message || 'Save failed'),
    });

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-surface rounded-xl shadow-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto border border-line shadow-xs">
                <div className="flex items-center justify-between mb-5">
                    <h2 className="text-[15px]  font-medium text-fg">{field?.id ? 'Edit Field' : 'New Custom Field'}</h2>
                    <button onClick={onClose} className="p-1 hover:bg-surface-3 rounded-lg"><X className="w-4 h-4" /></button>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-fg-2 mb-1.5">Field Label *</label>
                        <Input value={form.label} onChange={e => set('label', e.target.value)}
                            placeholder="e.g. Blood Group, Project Code, LinkedIn URL"
                            className={ic} />
                        {form.label && (
                            <p className="text-[10px] text-fg-subtle mt-1">
                                Stored as key: <code className="bg-surface-3 px-1 rounded">cf_{form.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}</code>
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-fg-2 mb-1.5">Field Type *</label>
                        <div className="grid grid-cols-2 gap-2">
                            {FIELD_TYPES.map(t => (
                                <label key={t.key} className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-all ${form.fieldType === t.key ? 'border-brand-500 bg-brand-50' : 'border-line hover:border-line-strong'
                                    }`}>
                                    <Input type="radio" name="fieldType" value={t.key} checked={form.fieldType === t.key}
                                        onChange={() => set('fieldType', t.key)} className="mt-0.5 accent-brand-600 shrink-0" />
                                    <div>
                                        <p className={`text-xs font-semibold ${form.fieldType === t.key ? 'text-brand-700' : 'text-fg-2'}`}>{t.label}</p>
                                        <p className="text-[10px] text-fg-subtle">{t.desc}</p>
                                    </div>
                                </label>
                            ))}
                        </div>
                    </div>

                    {needsOptions && (
                        <div>
                            <label className="block text-xs font-semibold text-fg-2 mb-1.5">
                                Options <span className="text-fg-subtle font-normal">(one per line)</span>
                            </label>
                            <Textarea value={form.options} onChange={e => set('options', e.target.value)}
                                rows={5} placeholder={"Option 1\nOption 2\nOption 3"}
                                className="resize-none font-mono" />
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold text-fg-2 mb-1.5">
                            Placeholder <span className="text-fg-subtle font-normal">(hint text)</span>
                        </label>
                        <Input value={form.placeholder} onChange={e => set('placeholder', e.target.value)}
                            placeholder="e.g. Enter blood group (A+, B+, O+...)"
                            className={ic} />
                    </div>

                    <div className="space-y-2.5 border border-line rounded-xl p-3 bg-surface-2">
                        <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">Options</p>
                        {[
                            { key: 'isRequired', label: 'Required', desc: 'Must be filled before saving' },
                            { key: 'showInList', label: 'Show in list view', desc: 'Show as a column in employee list' },
                            { key: 'showInExport', label: 'Include in export', desc: 'Include in CSV exports' },
                        ].map(opt => (
                            <label key={opt.key} className="flex items-center gap-3 cursor-pointer">
                                <div onClick={() => set(opt.key, !(form as any)[opt.key])}
                                    className={`w-8 h-4 rounded-full relative transition-colors shrink-0 ${(form as any)[opt.key] ? 'bg-brand-500' : 'bg-line-strong'}`}>
                                    <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-surface shadow transition-transform ${(form as any)[opt.key] ? 'translate-x-4' : 'translate-x-0.5'}`} />
                                </div>
                                <div>
                                    <p className="text-xs font-medium text-fg-2">{opt.label}</p>
                                    <p className="text-[10px] text-fg-subtle">{opt.desc}</p>
                                </div>
                            </label>
                        ))}
                    </div>

                    {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
                </div>

                <div className="flex gap-3 mt-5">
                    <button onClick={() => mutation.mutate()} disabled={!form.label.trim() || mutation.isPending}
                        className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-lg">
                        <Save className="w-4 h-4" />{mutation.isPending ? 'Saving…' : 'Save Field'}
                    </button>
                    <button onClick={onClose} className="px-5 py-2.5 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2">Cancel</button>
                </div>
            </div>
        </div>
    );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function CustomFieldsPage() {
    const { user } = useAuth();
    if (user?.role !== 'ORG_ADMIN') return (
        <div>
            <Topbar title="Custom Fields" breadcrumb={['Settings']} />
            <div className="flex flex-col items-center justify-center py-24 text-center">
                <p className="text-sm font-semibold text-fg">Access Denied</p>
                <p className="text-xs text-fg-muted mt-1">Only Org Admins can manage custom fields.</p>
            </div>
        </div>
    );
    const qc = useQueryClient();
    const [activeResource, setActiveResource] = useState('Employee');
    const [modal, setModal] = useState<any>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<any>(null);

    const { data: planInfo } = useQuery({
        queryKey: ['org-plan'],
        queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
        staleTime: 5 * 60 * 1000,
        retry: false,
    });

    const plan = planInfo?.plan ?? 'STARTER';
    const isPlanGated = ['STARTER'].includes(plan);
    const { data, isLoading } = useQuery({
        queryKey: ['custom-fields', activeResource],
        retry: false,
        enabled: !isPlanGated,
        queryFn: () => api.get('/custom-fields', { params: { resource: activeResource } })
            .then(r => r.data.data || r.data),
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/custom-fields/${id}`),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['custom-fields'] }); setDeleteConfirm(null); },
    });

    const toggleMutation = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            api.patch(`/custom-fields/${id}`, { isActive }),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['custom-fields'] }),
    });

    const fields: any[] = data || [];

    return (
        <div>
            <Topbar title="Custom Fields" breadcrumb={['Settings']} />
            <div className="px-5 py-4 space-y-4">

                <div className="flex items-start justify-between gap-4">
                    <p className="text-sm text-fg-muted max-w-lg">
                        Add custom fields to collect extra information beyond built-in fields.
                        Fields appear in the respective forms and profiles.
                    </p>
                    {!isPlanGated && (
                        <button onClick={() => setModal({})}
                            className="flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold px-4 py-2 rounded-lg shrink-0">
                            <Plus className="w-3.5 h-3.5" /> New Field
                        </button>
                    )}
                </div>

                {/* Resource tabs */}
                <div className="flex gap-1 p-1 bg-surface-3 rounded-xl w-fit">
                    {RESOURCES.map(r => (
                        <button key={r.key} onClick={() => setActiveResource(r.key)}
                            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeResource === r.key ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg-2'
                                }`}>
                            <r.icon className="w-3.5 h-3.5" />
                            {r.label}
                        </button>
                    ))}
                </div>

                {/* Resource description */}
                <p className="text-xs text-fg-subtle">
                    {RESOURCES.find(r => r.key === activeResource)?.desc}
                </p>

                {isPlanGated ? (
                    <div className="bg-surface rounded-xl border border-line">
                        <UpgradeGate feature="Custom Fields" requiredPlan="GROWTH" />
                    </div>
                ) : isLoading ? (
                    <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-surface-3 rounded-xl animate-pulse" />)}</div>
                ) : fields.length === 0 ? (
                    <div className="text-center py-16 bg-surface rounded-xl border border-dashed border-line-strong">
                        <Plus className="w-10 h-10 text-gray-200 mx-auto mb-3" />
                        <p className="text-sm font-medium text-fg-muted">No custom fields yet</p>
                        <p className="text-xs text-fg-subtle mt-1">Click "New Field" to add one to {activeResource}</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {fields.map((field: any) => (
                            <div key={field.id} className={`bg-surface rounded-xl border px-4 py-3.5 flex items-center gap-3 transition-all ${field.isActive ? 'border-line' : 'border-line opacity-60'
                                }`}>
                                <GripVertical className="w-4 h-4 text-fg-subtle shrink-0 cursor-grab" />

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-sm font-semibold text-fg">{field.label}</p>
                                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${TYPE_BADGE[field.fieldType] ?? 'bg-surface-3 text-fg-2'}`}>
                                            {FIELD_TYPES.find(t => t.key === field.fieldType)?.label ?? field.fieldType}
                                        </span>
                                        {field.isRequired && <span className="text-[10px] bg-red-100 text-red-600 font-semibold px-1.5 py-0.5 rounded-full">Required</span>}
                                        {field.showInList && <span className="text-[10px] bg-blue-100 text-blue-600 font-semibold px-1.5 py-0.5 rounded-full">In list</span>}
                                        {!field.isActive && <span className="text-[10px] bg-surface-3 text-fg-subtle font-semibold px-1.5 py-0.5 rounded-full">Inactive</span>}
                                    </div>
                                    <div className="flex items-center gap-3 mt-0.5">
                                        <p className="text-xs text-fg-subtle font-mono">key: {field.fieldKey}</p>
                                        {field.placeholder && <p className="text-xs text-fg-subtle truncate">hint: {field.placeholder}</p>}
                                        {field.options && (
                                            <p className="text-xs text-fg-subtle">
                                                {(field.options as string[]).length} option{(field.options as string[]).length !== 1 ? 's' : ''}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button onClick={() => toggleMutation.mutate({ id: field.id, isActive: !field.isActive })}
                                        className={`text-[10px] font-medium px-2.5 py-1.5 rounded-lg border transition-colors ${field.isActive
                                            ? 'border-line text-fg-muted hover:bg-surface-2'
                                            : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                            }`}>
                                        {field.isActive ? 'Disable' : 'Enable'}
                                    </button>
                                    <button onClick={() => setModal(field)}
                                        className="p-1.5 hover:bg-surface-3 rounded-lg text-fg-subtle hover:text-brand-600">
                                        <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button onClick={() => setDeleteConfirm(field)}
                                        className="p-1.5 hover:bg-red-50 rounded-lg text-fg-subtle hover:text-red-500">
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {modal !== null && (
                <FieldModal
                    field={modal.id ? modal : undefined}
                    resource={activeResource}
                    onClose={() => setModal(null)}
                />
            )}

            {deleteConfirm && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-surface rounded-xl shadow-xl w-full max-w-sm p-6 border border-line shadow-xs">
                        <Trash2 className="w-8 h-8 text-red-500 mb-3" />
                        <h3 className="font-semibold text-fg">Delete "{deleteConfirm.label}"?</h3>
                        <p className="text-sm text-fg-muted mt-1 mb-4">
                            All values saved for this field will be lost. This cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => deleteMutation.mutate(deleteConfirm.id)} disabled={deleteMutation.isPending}
                                className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60">
                                {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
                            </button>
                            <button onClick={() => setDeleteConfirm(null)}
                                className="flex-1 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2">Cancel</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
