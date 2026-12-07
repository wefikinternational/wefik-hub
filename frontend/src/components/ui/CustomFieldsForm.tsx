'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { Save } from 'lucide-react';
import UpgradeGate from './UpgradeGate';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { toast } from 'sonner';

interface Props {
    resource: 'Employee' | 'Department' | 'LeaveRequest';
    entityId: string;
    readOnly?: boolean;
    // For employee
    // For employee
    initialValues?: Record<string, any>;
    onSave?: (values: Record<string, any>) => void;
    className?: string;
    hideSaveButton?: boolean;
}

export interface CustomFieldsFormRef {
    save: () => Promise<void>;
    validate: () => string | null;
}

function FieldInput({ field, value, onChange }: { field: any; value: any; onChange: (v: any) => void }) {
    const ic = "w-full px-3 py-2.5 bg-surface border border-line rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-fg-subtle text-fg";

    switch (field.fieldType) {
        case 'text':
            return <Input type="text" value={value ?? ''} onChange={e => onChange(e.target.value)}
                placeholder={field.placeholder} className={ic} />;
        case 'number':
            return <Input type="number" value={value ?? ''} onChange={e => onChange(e.target.value ? Number(e.target.value) : null)}
                placeholder={field.placeholder} className={ic} />;
        case 'date':
            return <Input type="date" value={value ?? ''} onChange={e => onChange(e.target.value || null)} className={ic} />;
        case 'url':
            return <Input type="url" value={value ?? ''} onChange={e => onChange(e.target.value)}
                placeholder={field.placeholder || 'https://'} className={ic} />;
        case 'boolean':
            return (
                <div className="flex items-center gap-3">
                    <div onClick={() => onChange(!value)}
                        className={`w-10 h-5 rounded-full relative transition-colors cursor-pointer shrink-0 ${value ? 'bg-brand-500' : 'bg-line-strong'}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-surface shadow transition-transform ${value ? 'translate-x-5' : 'translate-x-0.5'}`} />
                    </div>
                    <span className="text-sm text-fg-2">{value ? 'Yes' : 'No'}</span>
                </div>
            );
        case 'dropdown':
            return (
                <Select
                    value={value ?? ''}
                    onChange={(val) => onChange(val || null)}
                    placeholder={field.placeholder || 'Select…'}
                    options={(field.options as string[] ?? []).map((o: string) => ({ value: o, label: o }))}
                />
            );
        case 'multiselect': {
            const selected: string[] = Array.isArray(value) ? value : [];
            return (
                <div className="flex flex-wrap gap-1.5">
                    {(field.options as string[] ?? []).map((o: string) => (
                        <button key={o} type="button"
                            onClick={() => {
                                const next = selected.includes(o) ? selected.filter(s => s !== o) : [...selected, o];
                                onChange(next.length ? next : null);
                            }}
                            className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${selected.includes(o) ? 'bg-brand-500 text-white border-brand-500' : 'border-line-strong text-fg-2 hover:border-brand-300'
                                }`}>
                            {o}
                        </button>
                    ))}
                </div>
            );
        }
        default:
            return <Input type="text" value={value ?? ''} onChange={e => onChange(e.target.value)} className={ic} />;
    }
}

const CustomFieldsForm = forwardRef<CustomFieldsFormRef, Props>(({ resource, entityId, readOnly, initialValues, onSave, className, hideSaveButton }, ref) => {
    const qc = useQueryClient();
    const [values, setValues] = useState<Record<string, any>>(initialValues ?? {});
    const [saved, setSaved] = useState(false);

    const { data: planInfo } = useQuery({
        queryKey: ['org-plan'],
        queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
        staleTime: 5 * 60 * 1000,
        retry: false,
    });

    const plan = planInfo?.plan ?? 'STARTER';
    const isPlanGated = ['STARTER'].includes(plan);

    const { data: fields, isLoading } = useQuery({
        queryKey: ['custom-fields', resource],
        queryFn: () => api.get('/custom-fields', { params: { resource } }).then(r => r.data.data || r.data),
        retry: false,
        throwOnError: false,
    });

    const { data: fieldValues, isLoading: isFieldValuesLoading } = useQuery({
        queryKey: ['custom-field-values', entityId],
        queryFn: () => api.get(`/custom-fields/employee/${entityId}/values`).then(r => r.data.data || r.data),
        enabled: resource === 'Employee' && !!entityId && !initialValues,
        retry: false,
        throwOnError: false,
    });

    useEffect(() => {
        if (fieldValues) {
            const vals: Record<string, any> = {};
            fieldValues.forEach((f: any) => { if (f.value !== null) vals[f.fieldKey] = f.value; });
            setValues(vals);
        }
    }, [fieldValues]);

    const saveMutation = useMutation({
        mutationFn: () => api.patch(`/custom-fields/employee/${entityId}/values`, values),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['custom-field-values', entityId] });
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
            onSave?.(values);
        },
        onError: (err: any) => {
            const msg = err.response?.data?.message || 'Failed to save custom fields';
            toast.error(Array.isArray(msg) ? msg[0] : msg);
        }
    });

    useImperativeHandle(ref, () => ({
        save: async () => {
            if (Object.keys(values).length > 0) {
                await saveMutation.mutateAsync();
            }
        },
        validate: () => {
            if (!fields) return null;
            for (const field of fields) {
                const val = values[field.fieldKey];
                if (field.isRequired) {
                    if (val === undefined || val === null || val === '') {
                        return `${field.label} is required`;
                    }
                    if (Array.isArray(val) && val.length === 0) {
                        return `${field.label} is required`;
                    }
                }
                if (field.fieldType === 'url' && val && typeof val === 'string') {
                    const urlRegex = /^(https?:\/\/)?([\w\-]+(\.[\w\-]+)+)([\w.,@?^=%&:\/~+#-]*[\w@?^=%&\/~+#-])?$/;
                    if (!urlRegex.test(val)) {
                        return `${field.label} must be a valid URL`;
                    }
                }
            }
            return null;
        }
    }), [values, saveMutation, fields]);

    if (isLoading || isFieldValuesLoading) return <div className={`h-20 bg-surface-3 rounded-xl animate-pulse ${className || ''}`} />;
    if (fields && fields.length === 0) {
        return (
            <div className={`flex flex-col items-center justify-center p-8 text-center bg-surface rounded-2xl ${className || ''} border border-line shadow-xs`}>
                <p className="text-sm font-medium text-fg-muted">No custom fields have been configured yet.</p>
                {!readOnly && <p className="text-xs text-fg-subtle mt-1">Go to Settings &gt; Custom Fields to add them.</p>}
            </div>
        );
    }

    return (
        <div className={className}>
            {
                isPlanGated ? <div className="bg-surface rounded-2xl border border-line shadow-xs">
                    <UpgradeGate feature="Custom Fields" requiredPlan="GROWTH" />
                </div> : <div className="space-y-4">
                    <p className="text-xs font-semibold text-fg-muted uppercase tracking-wide">Custom Fields</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {fields?.map((field: any) => (
                            <div key={field.id}>
                                <label className="block text-xs font-semibold text-fg-2 mb-1.5">
                                    {field.label}
                                    {field.isRequired && <span className="text-red-500 ml-0.5">*</span>}
                                </label>
                                {readOnly ? (
                                    <p className="text-sm text-fg-2 py-1">
                                        {Array.isArray(values[field.fieldKey])
                                            ? (values[field.fieldKey] as string[]).join(', ')
                                            : values[field.fieldKey] !== undefined && values[field.fieldKey] !== null
                                                ? String(values[field.fieldKey])
                                                : <span className="text-fg-subtle">—</span>}
                                    </p>
                                ) : (
                                    <FieldInput field={field} value={values[field.fieldKey]}
                                        onChange={v => setValues(prev => ({ ...prev, [field.fieldKey]: v }))} />
                                )}
                            </div>
                        ))}
                    </div>

                    {!readOnly && resource === 'Employee' && entityId && !hideSaveButton && (
                        <button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}
                            className="flex items-center gap-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white px-4 py-2 rounded-md transition-colors">
                            <Save className="w-3.5 h-3.5" />
                            {saveMutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Custom Fields'}
                        </button>
                    )}
                </div>
            }
        </div>
    );
});

export default CustomFieldsForm;
