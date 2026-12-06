'use client';
import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';
import { Shield, Key, Search, Loader2 } from 'lucide-react';
import UpgradeGate from '@/components/ui/UpgradeGate';
import { format } from 'date-fns';
import Select from '@/components/ui/Select';
import { toast } from 'sonner';

const SYSTEM_ROLE_COLORS: Record<string, string> = {
    SUPER_ADMIN: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    ORG_ADMIN: 'bg-violet-100 text-violet-700 border-violet-200',
    HR_MANAGER: 'bg-blue-100 text-blue-700 border-blue-200',
    REPORTING_MANAGER: 'bg-amber-100 text-amber-700 border-amber-200',
    EMPLOYEE: 'bg-gray-100 text-gray-600 border-gray-200',
};

function RoleSelector({ user, onAssign, isSaving, options }: { user: any; onAssign: (userId: string, role: string) => void; isSaving?: boolean; options: any[] }) {
    // Disable if user is an ADMIN system role
    const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ORG_ADMIN';
    return (
        <div className="flex items-center gap-2 w-full">
            <Select
                value={user.customRole?.id || ''}
                onChange={(val) => onAssign(user.id, val)}
                options={options}
                className="w-44 shrink-0"
                triggerClassName="px-3 py-2 text-xs rounded-md border transition-all bg-brand-50 border-brand-200 text-brand-700 "
                disabled={isSaving || isAdmin}
            />
            {isSaving && (
                <Loader2 className="w-4 h-4 text-brand-500 animate-spin shrink-0 mx-1" />
            )}
        </div>
    );
}

export default function UsersAccessPage() {
    const qc = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');

    const { data: usersData, isLoading, error: usersError } = useQuery({
        queryKey: ['rbac-users'],
        queryFn: () => api.get('/rbac/users').then(r => r.data.data || r.data),
        retry: false,
    });

    const { data: rolesData } = useQuery({
        queryKey: ['rbac-roles'],
        queryFn: () => api.get('/rbac/roles').then(r => r.data.data || r.data).catch(() => []),
        retry: false,
    });

    const customRoleOptions = useMemo(() => {
        const opts = (rolesData || []).map((r: any) => ({ value: r.id, label: r.name }));
        return [{ value: '', label: 'Employee (Default)' }, ...opts];
    }, [rolesData]);

    const isPlanError = (usersError as any)?.response?.status === 403;
    const planErrorMsg = (usersError as any)?.response?.data?.message;

    const assignMutation = useMutation({
        mutationFn: ({ userId, role }: { userId: string; role: string }) =>
            api.patch(`/rbac/users/${userId}/role`, { customRoleId: role || null }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['rbac-users'] });
            toast.success('Role updated successfully');
        },
        onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to update role'),
    });

    const users: any[] = usersData || [];

    const filteredUsers = useMemo(() => {
        if (!searchQuery.trim()) return users;
        const lowerQuery = searchQuery.toLowerCase();
        return users.filter(u =>
            u.name.toLowerCase().includes(lowerQuery) ||
            u.email.toLowerCase().includes(lowerQuery)
        );
    }, [users, searchQuery]);

    const grouped = filteredUsers.reduce((acc: any, u: any) => {
        let key = u.customRole?.name || 'Employee';
        if (u.role === 'ORG_ADMIN' || u.role === 'SUPER_ADMIN') {
            key = 'Org Admin';
        }
        if (!acc[key]) acc[key] = [];
        acc[key].push(u);
        return acc;
    }, {});

    const roleOrder = ['Org Admin', 'HR Manager', 'Reporting Manager', 'Employee'];
    const sortedGroups = Object.entries(grouped).sort(([roleA], [roleB]) => {
        const indexA = roleOrder.indexOf(roleA);
        const indexB = roleOrder.indexOf(roleB);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return roleA.localeCompare(roleB);
    });

    return (
        <div className="min-h-screen bg-gray-50/50 pb-10">
            <Topbar title="Users & Access" breadcrumb={['Settings']} />

            <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">

                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-gray-900 tracking-tight">Access Management</h1>
                        <p className="text-sm text-gray-500 mt-1">
                            Assign System Roles to users to define their core access permissions.
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                        <div className="relative w-full sm:w-64">
                            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search users..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-md text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 bg-white"
                            />
                        </div>
                    </div>
                </div>

                {isPlanError ? (
                    <div className="bg-white rounded-xl border border-gray-200 p-2">
                        <UpgradeGate message={planErrorMsg} feature="Users & Access (RBAC)" requiredPlan="ENTERPRISE" />
                    </div>
                ) : isLoading ? (
                    <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-gray-200 rounded-xl animate-pulse" />)}</div>
                ) : (
                    <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto lg:overflow-visible">
                        <div className="min-w-[950px]">
                            <div className="grid grid-cols-[40px_350px_150px_250px_1fr] gap-x-6 px-6 py-4 bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider rounded-t-xl">
                                <span>User</span>
                                <span></span>
                                <span>Role</span>
                                <span>Change Role</span>
                                <span className="text-right">Last Login</span>
                            </div>

                            {sortedGroups.map(([role, groupUsers]: any, idx) => (
                                <div key={role} className={`${idx > 0 ? 'border-t-4 border-gray-50' : ''}`}>
                                    <div className="px-6 py-3 bg-white border-b border-gray-100 flex items-center gap-2 sticky top-0 z-10 backdrop-blur-sm bg-white/90">
                                        <Key className="w-4 h-4 text-gray-400" />
                                        <span className="text-xs font-black text-gray-700 tracking-wide">
                                            {role.replace('_', ' ')}
                                        </span>
                                        <span className="bg-gray-100 text-gray-500 text-[10px] font-bold px-2 py-0.5 rounded-full ml-2">
                                            {groupUsers.length}
                                        </span>
                                    </div>

                                    <div className="divide-y divide-gray-50">
                                        {groupUsers.map((user: any) => (
                                            <div key={user.id} className="grid grid-cols-[40px_350px_150px_250px_1fr] gap-x-6 items-center px-6 py-4 hover:bg-brand-50/30 transition-colors group">
                                                <div className="relative">
                                                    <img src={user.profilePhoto || getAvatarUrl(user.name)} alt=""
                                                        className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow-sm" />
                                                </div>

                                                <div className="min-w-0 pr-4">
                                                    <p className="text-sm font-bold text-gray-900 truncate group-hover:text-brand-700 transition-colors">{user.name}</p>
                                                    <p className="text-xs text-gray-500 truncate mt-0.5">{user.email}</p>
                                                </div>

                                                <div className="flex items-center">
                                                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md border whitespace-nowrap ${SYSTEM_ROLE_COLORS[user.role] ?? 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                                                        {user.role.replace('_', ' ')}
                                                    </span>
                                                </div>

                                                <div className="flex items-center">
                                                    <RoleSelector user={user}
                                                        options={customRoleOptions}
                                                        isSaving={assignMutation.isPending && assignMutation.variables?.userId === user.id}
                                                        onAssign={(userId, role) => assignMutation.mutate({ userId, role })} />
                                                </div>

                                                <div className="text-right">
                                                    <span className="text-xs font-medium text-gray-500 whitespace-nowrap">
                                                        {user.lastLoginAt ? format(new Date(user.lastLoginAt), 'dd MMM yyyy') : 'Never'}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}

                            {users.length === 0 && (
                                <div className="py-16 text-center bg-gray-50/50">
                                    <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center mx-auto mb-4">
                                        <Shield className="w-8 h-8 text-gray-300" />
                                    </div>
                                    <h3 className="text-base font-bold text-gray-900 mb-1">No users found</h3>
                                    <p className="text-sm text-gray-500">There are no users in this organization yet.</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                <div className="bg-gradient-to-r from-brand-50 to-indigo-50 border border-brand-200/60 rounded-xl px-5 py-4 flex gap-4 items-start shadow-sm">
                    <div className="bg-brand-100 text-brand-600 p-2 rounded-lg shrink-0">
                        <Shield className="w-5 h-5" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-brand-900">How Roles Work</h4>
                        <p className="text-xs text-brand-700/80 mt-1 leading-relaxed">
                            <strong>Custom Roles</strong> provide granular access rules. You can create roles in the Roles & Permissions tab and assign them here. By default, users without a custom role act as an <strong>Employee</strong>. <br/>Note: <strong>ORG ADMIN</strong> and <strong>SUPER ADMIN</strong> users cannot be assigned custom roles to prevent accidental lockouts.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
