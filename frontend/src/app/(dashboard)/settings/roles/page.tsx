'use client';
import Input from '@/components/ui/Input';
import UpgradeGate from '@/components/ui/UpgradeGate';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import {
    Plus, Pencil, Trash2, Save, X, Check, Shield,
    Users, Clock, Calendar, DollarSign, BarChart2, Settings, ChevronDown, ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';

const MODULE_ICONS: Record<string, any> = {
    employees: Users, attendance: Clock, leaves: Calendar,
    payroll: DollarSign, reports: BarChart2, settings: Settings,
};

const PRESET_LABELS: Record<string, string> = {
    HR_MANAGER: 'HR Manager', PAYROLL_EXECUTIVE: 'Payroll Executive',
    LEAVE_ADMIN: 'Leave Administrator', REPORTING_MANAGER: 'Reporting Manager', READ_ONLY: 'Read Only',
};

// ── Permission Toggle ─────────────────────────────────────────────────────────
function PermissionToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
        <label className="flex items-center gap-2 cursor-pointer group">
            <div onClick={() => onChange(!checked)}
                className={`w-8 h-4 rounded-full relative transition-colors shrink-0 ${checked ? 'bg-brand-500' : 'bg-gray-200'}`}>
                <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-xs text-gray-600 group-hover:text-gray-800">{label}</span>
        </label>
    );
}

// ── Role Modal ────────────────────────────────────────────────────────────────
function RoleModal({ role, modules, onClose }: { role?: any; modules: any[]; onClose: () => void }) {
    const qc = useQueryClient();
    const [name, setName] = useState(role?.name ?? '');
    const [desc, setDesc] = useState(role?.description ?? '');
    const [preset, setPreset] = useState('');
    const [permissions, setPermissions] = useState<Set<string>>(new Set(role?.permissions ?? []));
    const [expanded, setExpanded] = useState<string | null>(modules[0]?.key ?? null);
    const [error, setError] = useState('');

    const togglePermission = (key: string) => {
        setPermissions(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
    };

    const applyPreset = (p: string) => {
        setPreset(p);
        // Fetch preset permissions from API
        api.get('/rbac/permissions').then(r => {
            const data = r.data.data || r.data;
            // We'll just set a sensible default — presets applied on backend
        }).catch(() => { });
    };

    const mutation = useMutation({
        mutationFn: () => {
            const payload = { name, description: desc, permissions: [...permissions], preset: preset || undefined };
            return role?.id
                ? api.patch(`/rbac/roles/${role.id}`, payload)
                : api.post('/rbac/roles', payload);
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['rbac-roles'] });
            qc.invalidateQueries({ queryKey: ['my-role'] });
            qc.invalidateQueries({ queryKey: ['my-role-sidebar'] });
            onClose();
        },
        onError: (e: any) => setError(e.response?.data?.message || 'Save failed'),
    });

    const totalSelected = permissions.size;

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-md w-full max-w-2xl max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <h2 className="text-base font-bold text-gray-900">{role?.id ? 'Edit Role' : 'Create Custom Role'}</h2>
                    <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg"><X className="w-4 h-4" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {/* Name + Description */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Role Name *</label>
                            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Payroll Executive"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Description</label>
                            <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="What does this role do?"
                            />
                        </div>
                    </div>

                    {/* Preset starter */}
                    {!role?.id && (
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Start from preset <span className="text-gray-400 font-normal">(optional)</span></label>
                            <div className="flex flex-wrap gap-2">
                                {Object.entries(PRESET_LABELS).map(([k, v]) => (
                                    <button key={k} onClick={() => {
                                        setPreset(k);
                                        // Map preset key to known permissions
                                        const presetMap: Record<string, string[]> = {
                                            HR_MANAGER: ['employees:view', 'employees:create', 'employees:edit', 'departments:view', 'departments:manage', 'designations:view', 'designations:manage', 'shifts:view', 'shifts:manage', 'attendance:view', 'attendance:mark', 'attendance:regularize', 'attendance:reports', 'leaves:view', 'leaves:approve', 'leaves:manage', 'leaves:reports', 'payroll:view', 'payroll:run', 'payroll:mark_paid', 'payroll:settings', 'payroll:reports', 'reports:view', 'reports:export', 'settings:company', 'settings:users'],
                                            PAYROLL_EXECUTIVE: ['employees:view', 'attendance:view', 'attendance:reports', 'leaves:view', 'leaves:reports', 'payroll:view', 'payroll:run', 'payroll:mark_paid', 'payroll:reports', 'reports:view', 'reports:export'],
                                            LEAVE_ADMIN: ['employees:view', 'attendance:view', 'leaves:view', 'leaves:approve', 'leaves:manage', 'leaves:reports', 'reports:view'],
                                            REPORTING_MANAGER: ['employees:view_team', 'attendance:view_team', 'attendance:reports', 'leaves:view_team', 'leaves:approve', 'leaves:reports', 'reports:view'],
                                            READ_ONLY: ['employees:view', 'attendance:view', 'leaves:view', 'payroll:view', 'reports:view'],
                                        };
                                        setPermissions(new Set(presetMap[k] ?? []));
                                    }} className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${preset === k ? 'bg-brand-500 text-white border-brand-500' : 'border-gray-300 text-gray-600 hover:border-brand-300 hover:text-brand-600'
                                        }`}>{v}</button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Permission matrix */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-semibold text-gray-600">Permissions</label>
                            <span className="text-xs text-brand-600 font-medium">{totalSelected} selected</span>
                        </div>
                        <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100">
                            {modules.map((mod: any) => {
                                const Icon = MODULE_ICONS[mod.key] ?? Shield;
                                const modPerms = mod.permissions ?? [];
                                const checkedCount = modPerms.filter((p: any) => permissions.has(p.key)).length;
                                const allChecked = checkedCount === modPerms.length;
                                const isOpen = expanded === mod.key;

                                return (
                                    <div key={mod.key}>
                                        <button onClick={() => setExpanded(isOpen ? null : mod.key)}
                                            className="w-full flex items-center gap-3 px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left">
                                            <Icon className="w-4 h-4 text-gray-500 shrink-0" />
                                            <span className="text-sm font-semibold text-gray-700 flex-1">{mod.label}</span>
                                            <span className="text-xs text-gray-400">{checkedCount}/{modPerms.length}</span>
                                            {/* Select all for module */}
                                            <div onClick={e => {
                                                e.stopPropagation();
                                                const n = new Set(permissions);
                                                if (allChecked) modPerms.forEach((p: any) => n.delete(p.key));
                                                else modPerms.forEach((p: any) => n.add(p.key));
                                                setPermissions(n);
                                            }} className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${allChecked ? 'bg-brand-500 border-brand-500' : checkedCount > 0 ? 'border-brand-300 bg-brand-100' : 'border-gray-300'
                                                }`}>
                                                {allChecked && <Check className="w-2.5 h-2.5 text-white" />}
                                                {!allChecked && checkedCount > 0 && <div className="w-1.5 h-1.5 bg-brand-500 rounded-sm" />}
                                            </div>
                                            {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-gray-400" /> : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />}
                                        </button>
                                        {isOpen && (
                                            <div className="px-4 py-3 grid grid-cols-2 gap-2.5 bg-white">
                                                {modPerms.map((p: any) => (
                                                    <PermissionToggle key={p.key} label={p.label} checked={permissions.has(p.key)}
                                                        onChange={() => togglePermission(p.key)} />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
                </div>

                {/* Footer */}
                <div className="flex gap-3 px-5 py-4 border-t border-gray-100">
                    <button onClick={() => mutation.mutate()} disabled={!name.trim() || mutation.isPending}
                        className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-lg">
                        <Save className="w-4 h-4" />{mutation.isPending ? 'Saving…' : 'Save Role'}
                    </button>
                    <button onClick={onClose} className="px-5 py-2.5 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50">Cancel</button>
                </div>
            </div>
        </div>
    );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function RolesPage() {
    const qc = useQueryClient();
    const [modal, setModal] = useState<any>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<any>(null);

    const { data: rolesData, isLoading, error: rolesError } = useQuery({
        queryKey: ['rbac-roles'],
        queryFn: () => api.get('/rbac/roles').then(r => r.data.data || r.data),
        retry: false,
    });

    const isPlanError = (rolesError as any)?.response?.status === 403;
    const planErrorMsg = (rolesError as any)?.response?.data?.message;

    const { data: permData } = useQuery({
        queryKey: ['rbac-permissions'],
        queryFn: () => api.get('/rbac/permissions').then(r => r.data.data || r.data).catch(() => null),
        retry: false,
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/rbac/roles/${id}`),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['rbac-roles'] }); setDeleteConfirm(null); },
    });

    const seedMutation = useMutation({
        mutationFn: () => api.post('/rbac/seed-defaults'),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['rbac-roles'] })
            toast.success('Default roles seeded successfully');
        },
    });

    const roles: any[] = rolesData || [];
    const modules: any[] = permData?.modules || [];

    return (
        <div>
            <Topbar title="Roles & Permissions" breadcrumb={['Settings']} />
            <div className="px-5 py-4 space-y-4">

                {/* Header */}
                <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-500">Create custom roles with granular permissions. Assign them to users in <strong>Users & Access</strong>.</p>
                    {!isPlanError && (
                        <div className="flex gap-2">
                            <button onClick={() => seedMutation.mutate()} disabled={seedMutation.isPending}
                                className="text-xs font-medium text-gray-600 border border-gray-300 hover:bg-gray-50 px-3 py-2 rounded-lg">
                                {seedMutation.isPending ? 'Seeding…' : '+ Seed Defaults'}
                            </button>
                            <button onClick={() => setModal({})}
                                className="flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold px-4 py-2 rounded-lg">
                                <Plus className="w-3.5 h-3.5" /> New Role
                            </button>
                        </div>
                    )}
                </div>

                {/* Roles grid */}
                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[...Array(4)].map((_, i) => <div key={i} className="h-32 bg-gray-100 rounded-xl animate-pulse" />)}
                    </div>
                ) : isPlanError ? (
                    <div className="bg-white rounded-xl border border-gray-200">
                        <UpgradeGate message={planErrorMsg} feature="Roles & Permissions (RBAC)" requiredPlan="ENTERPRISE" />
                    </div>
                ) : roles.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
                        <Shield className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                        <p className="text-sm font-medium text-gray-500">No custom roles yet</p>
                        <p className="text-xs text-gray-400 mt-1">Click "Seed Defaults" to add pre-built roles, or create your own.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {roles.map((role: any) => (
                            <div key={role.id} className="bg-white rounded-md p-4 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <p className="text-sm font-bold text-gray-900 truncate">{role.name}</p>
                                            {role.isDefault && (
                                                <span className="text-[9px] font-semibold bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full uppercase">Default</span>
                                            )}
                                        </div>
                                        {role.description && <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{role.description}</p>}
                                    </div>
                                    <div className="flex gap-1 shrink-0">
                                        <button onClick={() => setModal(role)} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-brand-600">
                                            <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        {!role.isDefault && (
                                            <button onClick={() => setDeleteConfirm(role)} className="p-1.5 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Permission summary */}
                                <div className="flex flex-wrap gap-1">
                                    {Object.entries({
                                        employees: '👤', attendance: '🕐', leaves: '📅',
                                        payroll: '💰', reports: '📊', settings: '⚙️',
                                    }).map(([mod, icon]) => {
                                        const has = (role.permissions as string[]).some(p => p.startsWith(mod + ':'));
                                        return has ? (
                                            <span key={mod} title={mod} className="text-xs bg-brand-50 text-brand-700 px-1.5 py-0.5 rounded">{icon} {mod}</span>
                                        ) : null;
                                    })}
                                </div>

                                <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                                    <span className="text-xs text-gray-400">{(role.permissions as string[]).length} permissions</span>
                                    <span className="text-xs text-gray-500 font-medium">{role.userCount ?? 0} user{role.userCount !== 1 ? 's' : ''}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {modal !== null && <RoleModal role={modal.id ? modal : undefined} modules={modules} onClose={() => setModal(null)} />}

            {deleteConfirm && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6">
                        <Trash2 className="w-8 h-8 text-red-500 mb-3" />
                        <h3 className="font-bold text-gray-900">Delete "{deleteConfirm.name}"?</h3>
                        <p className="text-sm text-gray-500 mt-1 mb-4">Users assigned this role will revert to their system role.</p>
                        <div className="flex gap-3">
                            <button onClick={() => deleteMutation.mutate(deleteConfirm.id)} disabled={deleteMutation.isPending}
                                className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60">
                                {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
                            </button>
                            <button onClick={() => setDeleteConfirm(null)} className="flex-1 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50">Cancel</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
