'use client';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermissions';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import Topbar from '@/components/layout/Topbar';
import { SuperAdminOrgNotice } from '@/components/common/SuperAdminOrgNotice';
import api from '@/lib/api';
import EmployeeImport from '@/components/ui/EmployeeImport';
import AddEmployeeModal from '@/components/ui/AddEmployeeModal';
import Select from '@/components/ui/Select';
import { formatDate, getAvatarUrl, statusConfig, employmentTypeLabel, exportCsv } from '@/lib/utils';
import { Employee } from '@/types';
import {
    Search, Plus, Filter, X,
    MoreVertical, Eye, Pencil, UserMinus, UserCheck, UserPlus, Trash2, Key,
    Download, Upload
} from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import { toast } from 'sonner';
import Pagination from '@/components/ui/Pagination';

export default function EmployeesPage() {
    const { user } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const [showImport, setShowImport] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    // Search can open the form directly.
    useEffect(() => { if (new URLSearchParams(window.location.search).has('add')) setShowAddModal(true); }, []);
    const { hasPermission } = usePermissions();
    const { canManageEmployees, canEditEmployees, canDeleteEmployees } = useEffectiveRole();
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [designationId, setDesignationId] = useState('');
    const [employmentType, setEmploymentType] = useState('');
    const [hasLogin, setHasLogin] = useState('');
    const [leaveType, setLeaveType] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [limit, setLimit] = useState(10);

    useEffect(() => {
        const paramLeaveType = searchParams.get('leaveType');
        if (paramLeaveType) {
            setLeaveType(paramLeaveType);
        }
    }, [searchParams]);

    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [activeMenuEmployeeId, setActiveMenuEmployeeId] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ id?: string; ids?: string[] } | null>(null);
    const [suspendTarget, setSuspendTarget] = useState<{ id?: string; ids?: string[]; currentStatus?: string } | null>(null);

    const qc = useQueryClient();
    const [createAccountTarget, setCreateAccountTarget] = useState<any | null>(null);
    const [sendToPersonalEmail, setSendToPersonalEmail] = useState(false);

    const createAccountMutation = useMutation({
        mutationFn: ({ id, sendToPersonalEmail }: { id: string; sendToPersonalEmail: boolean }) => {
            const fd = new FormData();
            fd.append('createAccount', 'true');
            if (sendToPersonalEmail) fd.append('sendToPersonalEmail', 'true');
            return api.patch(`/employees/${id}`, fd);
        },
        onSuccess: () => {
            toast.success('Login account created and credentials sent.');
            qc.invalidateQueries({ queryKey: ['employees'] });
            setCreateAccountTarget(null);
            setSendToPersonalEmail(false);
        },
        onError: (e: any) => {
            toast.error(e.response?.data?.message || 'Failed to create login account');
        },
    });

    useEffect(() => {
        const handleOutsideClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (
                !target.closest('.filter-popover') &&
                !target.closest('.filter-button') &&
                !target.closest('[data-select-portal]')
            ) {
                setShowFilters(false);
            }
            if (!target.closest('.dropdown-menu')) {
                setActiveMenuEmployeeId(null);
            }
        };
        window.addEventListener('click', handleOutsideClick);
        return () => {
            window.removeEventListener('click', handleOutsideClick);
        };
    }, []);

    const { data: departmentsData } = useQuery({
        queryKey: ['departments'],
        queryFn: () => api.get('/departments').then(r => r.data.data || r.data),
        enabled: user?.role !== 'SUPER_ADMIN',
    });

    const { data: designationsData } = useQuery({
        queryKey: ['designations'],
        queryFn: () => api.get('/designations').then(r => r.data.data || r.data),
        enabled: user?.role !== 'SUPER_ADMIN',
    });

    const { data: leavePoliciesData } = useQuery({
        queryKey: ['leave-policies'],
        queryFn: () => api.get('/leaves/policies').then(r => r.data.data || r.data),
        enabled: user?.role !== 'SUPER_ADMIN',
    });

    const { data, isLoading, refetch } = useQuery({
        queryKey: ['employees', search, page, limit, status, departmentId, designationId, employmentType, hasLogin, leaveType],
        queryFn: () => api.get('/employees', {
            params: {
                search: search || undefined, page, limit,
                status: status || undefined,
                departmentId: departmentId || undefined,
                designationId: designationId || undefined,
                employmentType: employmentType || undefined,
                hasLogin: hasLogin || undefined,
                leaveType: leaveType || undefined,
            },
        }).then(r => r.data),
        enabled: user?.role !== 'SUPER_ADMIN',
        placeholderData: (prev: any) => prev,
    });

    const departments = departmentsData || [];
    const designations = designationsData || [];
    const leavePolicies = leavePoliciesData || [];

    if (user?.role === 'SUPER_ADMIN') return <div><Topbar title="Employees" /><SuperAdminOrgNotice page="Employees" /></div>;

    const employees: Employee[] = data?.data?.data || data?.data || [];
    const meta = data?.data?.meta || data?.meta;

    const isAllSelected = employees.length > 0 && employees.every(emp => selectedIds.includes(emp.id));

    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked) {
            setSelectedIds(employees.map(emp => emp.id));
        } else {
            setSelectedIds([]);
        }
    };

    const handleSelectOne = (empId: string, checked: boolean) => {
        if (checked) {
            setSelectedIds(prev => [...prev, empId]);
        } else {
            setSelectedIds(prev => prev.filter(id => id !== empId));
        }
    };

    const handleDeleteConfirm = async (empId: string) => {
        try {
            await api.delete(`/employees/${empId}`);
            refetch();
            setSelectedIds(prev => prev.filter(id => id !== empId));
            toast.success('Employee deleted successfully');
        } catch (err) {
            toast.error((err as any).response.data.message || 'Failed to delete employee');
        }
    };

    const handleBulkDeleteConfirm = async (ids: string[]) => {
        try {
            await Promise.all(ids.map(id => api.delete(`/employees/${id}`)));
            refetch();
            setSelectedIds([]);
            toast.success('Selected employees deleted successfully');
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to delete some employees');
        }
    };

    const handleSuspendConfirm = async (empId: string, currentStatus: string) => {
        const newStatus = currentStatus === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
        try {
            await api.patch(`/employees/${empId}/status`, { status: newStatus });
            refetch();
            toast.success(`Employee ${newStatus === 'ACTIVE' ? 'activated' : 'suspended'} successfully`);
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to update employee status');
        }
    };

    const handleBulkSuspendConfirm = async (ids: string[]) => {
        try {
            await Promise.all(ids.map(id => api.patch(`/employees/${id}/status`, { status: 'INACTIVE' })));
            refetch();
            setSelectedIds([]);
            toast.success('Selected employees suspended successfully');
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to suspend some employees');
        }
    };

    const handleRowClick = (empId: string, e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest('button') || target.closest('input') || target.closest('a') || target.closest('.dropdown-menu')) {
            return;
        }
        router.push(`/employees/${empId}`);
    };

    const handleMenuToggle = (empId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setActiveMenuEmployeeId(activeMenuEmployeeId === empId ? null : empId);
    };

    const handleExport = async () => {
        try {
            const toastId = toast.loading('Exporting employees...');
            const res = await api.get('/employees', {
                params: {
                    search: search || undefined,
                    status: status || undefined,
                    departmentId: departmentId || undefined,
                    designationId: designationId || undefined,
                    employmentType: employmentType || undefined,
                    hasLogin: hasLogin || undefined,
                    export: 'true'
                }
            });
            const allEmployees = res.data.data || res.data;

            exportCsv('employees_full_export.csv',
                [
                    'Employee Code', 'First Name', 'Last Name', 'Email', 'Personal Email', 'Mobile',
                    'Gender', 'DOB', 'Blood Group', 'Marital Status',
                    'Department', 'Designation', 'Manager', 'Joining Date', 'Probation End Date', 'Confirmation Date',
                    'Employment Type', 'Work Location', 'Status',
                    'Address', 'City', 'State', 'Pincode', 'Country',
                    'Emergency Contact Name', 'Emergency Contact Phone',
                    'Highest Education', 'Previous College', 'Previous Company', 'Years of Experience', 'Skills',
                    'Bank Name', 'Account Name', 'Account Number', 'IFSC', 'Branch',
                    'PAN', 'Aadhar', 'UAN'
                ],
                allEmployees.map((e: any) => [
                    e.employeeCode || '', e.firstName || '', e.lastName || '', e.email || '', e.personalEmail || '', e.mobile || '',
                    e.gender || '', e.dob ? formatDate(e.dob) : '', e.bloodGroup || '', e.maritalStatus || '',
                    e.department?.name || '', e.designation?.name || '',
                    e.reportsTo ? `${e.reportsTo.firstName} ${e.reportsTo.lastName}` : '',
                    e.joiningDate ? formatDate(e.joiningDate) : '', e.probationEnd ? formatDate(e.probationEnd) : '', e.confirmationDate ? formatDate(e.confirmationDate) : '',
                    e.employmentType ? employmentTypeLabel[e.employmentType] || e.employmentType : '', e.workLocation || '', statusConfig[e.status]?.label || e.status,
                    e.address || '', e.city || '', e.state || '', e.pincode || '', e.country || '',
                    e.emergencyName || '', e.emergencyPhone || '',
                    e.highestEducation || '', e.previousCollege || '', e.previousCompanyName || '', e.yearsOfExperience || '', e.skills || '',
                    e.bankName || '', e.bankAccountName || '', e.bankAccountNumber || '', e.bankIfsc || '', e.bankAccountBranch || '',
                    e.panNo || '', e.aadharNo || '', e.uanNo || ''
                ])
            );
            toast.success('Export completed successfully', { id: toastId });
        } catch (error) {
            console.error('Export failed:', error);
            toast.error('Failed to export employees');
        }
    };

    return (
        <div>
            <Topbar title="Employees" subtitle={meta ? `${meta.total} employees` : ''} />
            <div className="px-5 py-4">
                <div className="flex flex-col lg:flex-row justify-between gap-3 lg:gap-4 mb-6">
                    <div className="relative flex-1 w-full max-w-none lg:max-w-xs">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" />
                        <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
                            placeholder="Search employees…"
                            className="w-full pl-9 pr-3 py-2.5 text-sm bg-surface border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 text-fg transition-colors placeholder:text-fg-subtle" />
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 w-full lg:w-auto lg:ml-auto">
                        <div className="relative flex-1 sm:flex-none">
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowFilters(!showFilters); }}
                                className={`filter-button w-full flex items-center justify-center gap-1.5 text-sm font-medium border px-4 py-2.5 rounded-md transition-colors ${(status || departmentId || designationId || employmentType || hasLogin || leaveType)
                                    ? 'bg-brand-50 text-brand-700 border-brand-200'
                                    : 'text-fg-2 bg-surface border-line hover:text-fg hover:bg-surface-2'
                                    }`}
                            >
                                <Filter className="w-4 h-4" />
                                Filters
                                {(status || departmentId || designationId || employmentType || hasLogin || leaveType) ? (
                                    <span className="w-1.5 h-1.5 rounded-full bg-brand-500 ml-1"></span>
                                ) : null}
                            </button>

                            {showFilters && (
                                <div className="filter-popover absolute right-0 mt-2 w-72 bg-surface border border-line shadow-xl rounded-2xl p-4 z-30 origin-top-right">
                                    <div className="flex items-center justify-between mb-3 border-b border-line pb-2">
                                        <h3 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Filters</h3>
                                        <button onClick={() => { setStatus(''); setDepartmentId(''); setDesignationId(''); setEmploymentType(''); setHasLogin(''); setLeaveType(''); setPage(1); }} className="text-xs text-brand-600 hover:text-brand-700 font-medium">Clear All</button>
                                    </div>
                                    <div className="space-y-4 max-h-[360px] overflow-y-auto pr-1.5 pb-8 scrollbar-thin">
                                        <div>
                                            <label className="block text-xs font-medium text-fg-2 mb-1.5">Department</label>
                                            <Select
                                                value={departmentId}
                                                onChange={val => { setDepartmentId(val); setPage(1); }}
                                                placeholder="All Departments"
                                                options={departments.map((d: any) => ({ value: d.id, label: d.name }))}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-fg-2 mb-1.5">Designation</label>
                                            <Select
                                                value={designationId}
                                                onChange={val => { setDesignationId(val); setPage(1); }}
                                                placeholder="All Designations"
                                                options={designations.map((d: any) => ({ value: d.id, label: d.name }))}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-fg-2 mb-1.5">Employment Type</label>
                                            <Select
                                                value={employmentType}
                                                onChange={val => { setEmploymentType(val); setPage(1); }}
                                                placeholder="All Types"
                                                options={[
                                                    { value: 'FULL_TIME', label: 'Full Time' },
                                                    { value: 'PART_TIME', label: 'Part Time' },
                                                    { value: 'CONTRACT', label: 'Contract' },
                                                    { value: 'INTERN', label: 'Intern' }
                                                ]}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-fg-2 mb-1.5">Status</label>
                                            <Select
                                                value={status}
                                                onChange={val => { setStatus(val); setPage(1); }}
                                                placeholder="All Status"
                                                options={[
                                                    { value: 'ACTIVE', label: 'Active' },
                                                    { value: 'ON_NOTICE', label: 'On Notice' },
                                                    { value: 'INACTIVE', label: 'Inactive' }
                                                ]}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-fg-2 mb-1.5">Login Account</label>
                                            <Select
                                                value={hasLogin}
                                                onChange={val => { setHasLogin(val); setPage(1); }}
                                                placeholder="All Accounts"
                                                options={[
                                                    { value: 'true', label: 'Created' },
                                                    { value: 'false', label: 'Not Created' }
                                                ]}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-fg-2 mb-1.5">Leave Type</label>
                                            <Select
                                                value={leaveType}
                                                onChange={val => { setLeaveType(val); setPage(1); }}
                                                placeholder="All Leave Types"
                                                options={leavePolicies.map((p: any) => ({
                                                    value: p.leaveType || p.name || p.id,
                                                    label: p.leaveType || p.name
                                                }))}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                        {(hasPermission('employees:create')) && (
                            <button onClick={() => setShowImport(true)}
                                className="flex items-center justify-center gap-1.5 text-sm font-medium text-fg-2 bg-surface border border-line cursor-pointer px-4 py-2.5 rounded-2xl hover:bg-surface-3 transition-colors flex-1 sm:flex-none">
                                <Download className="w-4 h-4" /> Import
                            </button>
                        )}
                        <button onClick={handleExport}
                            className="flex items-center justify-center gap-1.5 text-sm font-medium text-fg-2 bg-surface border border-line cursor-pointer px-4 py-2.5 rounded-2xl hover:bg-surface-3 transition-colors flex-1 sm:flex-none">
                            <Upload className="w-4 h-4" /> Export
                        </button>
                    </div>

                    {(canManageEmployees) && (
                        <div className="flex flex-wrap sm:flex-nowrap gap-2 w-full lg:w-auto mt-1 lg:mt-0">
                            {selectedIds.length > 0 && hasPermission('employees:delete') && (
                                <Button
                                    label={`Delete (${selectedIds.length})`}
                                    icon={<Trash2 className="w-4 shrink-0" />}
                                    onClick={() => setDeleteTarget({ ids: selectedIds })}
                                    className="flex-1 lg:flex-none animate-fade-in w-full sm:w-auto bg-red-600 hover:bg-red-500 text-white text-sm font-semibold px-4 py-2 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                                />
                            )}
                            {hasPermission('employees:create') && (
                                <Button
                                    onClick={() => setShowAddModal(true)}
                                    label="Add employee"
                                    icon={<Plus className="w-4 shrink-0" />}
                                    className='w-full text-white lg:w-auto'
                                />
                            )}
                        </div>
                    )}
                </div>

                {/* Table */}
                <div className="min-h-[350px] overflow-x-auto rounded-2xl bg-surface">
                    <table className="w-full text-sm min-w-[800px] whitespace-nowrap">
                        <thead>
                            <tr className="border-b border-line">
                                {canDeleteEmployees && (
                                    <th className="px-5 py-4 w-10 text-left">
                                        <Input type="checkbox" checked={isAllSelected} onChange={handleSelectAll}
                                            className="rounded border-line-strong text-brand-600 focus:ring-brand-500 cursor-pointer" />
                                    </th>
                                )}
                                {['Employee', 'Department', 'Designation', 'Joined', 'Type', 'Status'].map(h => (
                                    <th key={h} className="text-left px-5 py-4 text-2xs font-semibold text-fg tracking-wide">{h}</th>
                                ))}
                                {meta?.customColumns?.map((col: any) => (
                                    <th key={col.key} className="text-left px-5 py-4 text-2xs font-semibold text-fg tracking-wide">{col.label}</th>
                                ))}
                                {(canEditEmployees || canDeleteEmployees) && (
                                    <th className="px-5 py-4 text-right text-2xs font-semibold text-fg tracking-wide w-20">Actions</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {isLoading ? [...Array(8)].map((_, i) => (
                                <tr key={i}><td colSpan={8 + (meta?.customColumns?.length || 0)} className="px-4 py-2.5"><div className="h-7 bg-surface-3 rounded animate-pulse" /></td></tr>
                            )) : employees.map((emp, index) => {
                                const isLastRow = employees.length > 2 && index >= employees.length - 2 && index > 1;
                                const isClickable = canEditEmployees || canDeleteEmployees;
                                return (
                                    <tr key={emp.id} onClick={(e) => isClickable ? handleRowClick(emp.id, e) : undefined} className={`hover:bg-surface-2 transition-colors ${isClickable ? 'cursor-pointer' : ''}`}>
                                        {canDeleteEmployees && (
                                            <td className="px-5 py-3" onClick={(e) => e.stopPropagation()}>
                                                <Input type="checkbox" checked={selectedIds.includes(emp.id)} onChange={e => handleSelectOne(emp.id, e.target.checked)}
                                                    className="rounded border-line-strong text-brand-600 focus:ring-brand-500 cursor-pointer" />
                                            </td>
                                        )}
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-2.5 group">
                                                <img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt=""
                                                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-line" />
                                                <div>
                                                    <p className="font-semibold text-fg text-sm group-hover:text-brand-600 transition-colors leading-tight">
                                                        {emp.firstName} {emp.lastName}
                                                    </p>
                                                    <p className="text-2xs text-fg-muted font-medium leading-tight mt-0.5">{emp.employeeCode} · {emp.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3 text-sm font-medium text-fg-2">{emp.department?.name || '—'}</td>
                                        <td className="px-5 py-3 text-sm font-medium text-fg-2">{emp.designation?.name || '—'}</td>
                                        <td className="px-5 py-3 text-sm text-fg-muted">{formatDate(emp.joiningDate)}</td>
                                        <td className="px-5 py-3 text-sm text-fg-muted">{employmentTypeLabel[emp.employmentType]}</td>
                                        <td className="px-5 py-3">
                                            <span className={`text-2xs font-semibold px-2 py-1 rounded-full ${statusConfig[emp.status]?.color}`}>
                                                {statusConfig[emp.status]?.label}
                                            </span>
                                        </td>
                                        {meta?.customColumns?.map((col: any) => {
                                            const val = (emp as any).customFields?.[col.key];
                                            let displayVal = val;
                                            if (typeof val === 'boolean') displayVal = val ? 'Yes' : 'No';
                                            else if (Array.isArray(val)) displayVal = val.join(', ');

                                            return (
                                                <td key={col.key} className="px-5 py-3 text-sm text-fg-muted">
                                                    {displayVal || '—'}
                                                </td>
                                            );
                                        })}
                                        {(canEditEmployees || canDeleteEmployees) && (
                                            <td className="px-5 py-3 text-right relative" onClick={(e) => e.stopPropagation()}>
                                                <button onClick={(e) => handleMenuToggle(emp.id, e)} aria-label={`Actions for ${emp.firstName} ${emp.lastName ?? ''}`}
                                                    className="p-1 rounded-full hover:bg-surface-3 text-fg-subtle hover:text-fg-2 transition-colors inline-flex items-center justify-center">
                                                    <MoreVertical className="w-4 h-4" />
                                                </button>

                                                {activeMenuEmployeeId === emp.id && (
                                                    <div className={`absolute right-4 ${isLastRow ? 'bottom-full mb-1' : 'top-full mt-1'} w-44 bg-surface rounded-md border border-line p-1.5 z-50 text-left dropdown-menu`}>
                                                        {hasPermission('employees:view') && (
                                                            <button onClick={(e) => { e.stopPropagation(); setActiveMenuEmployeeId(null); router.push(`/employees/${emp.id}`); }}
                                                                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-fg-2 hover:bg-surface-2 rounded-lg transition-colors font-medium cursor-pointer">
                                                                <Eye className="w-3.5 h-3.5 text-fg-subtle" /> View details
                                                            </button>
                                                        )}
                                                        {hasPermission('employees:edit') && (
                                                            <>
                                                                <button onClick={(e) => { e.stopPropagation(); setActiveMenuEmployeeId(null); router.push(`/employees/${emp.id}/edit`); }}
                                                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-fg-2 hover:bg-surface-2 rounded-lg transition-colors font-medium cursor-pointer">
                                                                    <Pencil className="w-3.5 h-3.5 text-fg-subtle" /> Edit profile
                                                                </button>
                                                                {(!emp.user && !emp.userId) && (
                                                                    <button onClick={(e) => { e.stopPropagation(); setActiveMenuEmployeeId(null); setCreateAccountTarget(emp); setSendToPersonalEmail(false); }}
                                                                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-fg-2 hover:bg-surface-2 rounded-md transition-colors font-medium cursor-pointer">
                                                                        <UserPlus className="w-3.5 h-3.5 text-fg-subtle shrink-0" /> Create login account
                                                                    </button>
                                                                )}
                                                                <button onClick={(e) => { e.stopPropagation(); setActiveMenuEmployeeId(null); setSuspendTarget({ id: emp.id, currentStatus: emp.status }); }}
                                                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-fg-2 hover:bg-surface-2 rounded-lg transition-colors font-medium cursor-pointer">
                                                                    {emp.status === 'INACTIVE' ? (
                                                                        <>
                                                                            <UserCheck className="w-3.5 h-3.5 text-fg-subtle" /> Activate
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <UserMinus className="w-3.5 h-3.5 text-fg-subtle" /> Suspend
                                                                        </>
                                                                    )}
                                                                </button>
                                                            </>
                                                        )}
                                                        {hasPermission('employees:delete') && (
                                                            <>
                                                                <div className="border-t border-line my-1" />
                                                                <button onClick={(e) => { e.stopPropagation(); setActiveMenuEmployeeId(null); setDeleteTarget({ id: emp.id }); }}
                                                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg transition-colors font-medium cursor-pointer">
                                                                    <Trash2 className="w-3.5 h-3.5 text-red-400" /> Delete
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                            {!isLoading && employees.length === 0 && (
                                <tr><td colSpan={8 + (meta?.customColumns?.length || 0)} className="px-4 py-10 text-center text-sm text-fg-subtle">No employees found</td></tr>
                            )}
                        </tbody>
                    </table>
                    {!isLoading && meta && (
                        <Pagination
                            page={page}
                            totalPages={meta.totalPages || 1}
                            setPage={setPage}
                            limit={limit}
                            setLimit={setLimit}
                            totalItems={meta.total || meta.totalCount || meta.count}
                        />
                    )}
                </div>
            </div>

            {showImport && <EmployeeImport onClose={() => { setShowImport(false); refetch(); }} />}
            <AddEmployeeModal isOpen={showAddModal} onClose={() => setShowAddModal(false)} />

            {deleteTarget && (
                <ConfirmDialog
                    title={deleteTarget.ids ? 'Delete Selected Employees?' : 'Delete Employee?'}
                    message={deleteTarget.ids
                        ? `Are you sure you want to delete the ${deleteTarget.ids.length} selected employee(s)?`
                        : 'Are you sure you want to delete this employee?'
                    }
                    warning="This action will remove all their details and cannot be undone."
                    confirmLabel="Delete"
                    confirmColor="bg-red-600 hover:bg-red-700"
                    type="danger"
                    onConfirm={async () => {
                        if (deleteTarget.id) {
                            await handleDeleteConfirm(deleteTarget.id);
                        } else if (deleteTarget.ids) {
                            await handleBulkDeleteConfirm(deleteTarget.ids);
                        }
                        setDeleteTarget(null);
                    }}
                    onCancel={() => setDeleteTarget(null)}
                />
            )}

            {suspendTarget && (
                <ConfirmDialog
                    title={
                        suspendTarget.ids
                            ? 'Suspend Selected Employees?'
                            : suspendTarget.currentStatus === 'INACTIVE'
                                ? 'Activate Employee?'
                                : 'Suspend Employee?'
                    }
                    message={
                        suspendTarget.ids
                            ? `Are you sure you want to suspend the ${suspendTarget.ids.length} selected employee(s)?`
                            : suspendTarget.currentStatus === 'INACTIVE'
                                ? 'Are you sure you want to activate this employee?'
                                : 'Are you sure you want to suspend this employee?'
                    }
                    warning={
                        suspendTarget.ids || suspendTarget.currentStatus !== 'INACTIVE'
                            ? 'Suspended employees cannot log in or perform any attendance operations.'
                            : undefined
                    }
                    confirmLabel={
                        suspendTarget.ids
                            ? 'Suspend'
                            : suspendTarget.currentStatus === 'INACTIVE'
                                ? 'Activate'
                                : 'Suspend'
                    }
                    confirmColor={
                        suspendTarget.ids || suspendTarget.currentStatus !== 'INACTIVE'
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-brand-600 hover:bg-brand-700'
                    }
                    type={
                        suspendTarget.ids || suspendTarget.currentStatus !== 'INACTIVE'
                            ? 'warning'
                            : 'info'
                    }
                    onConfirm={async () => {
                        if (suspendTarget.id && suspendTarget.currentStatus) {
                            await handleSuspendConfirm(suspendTarget.id, suspendTarget.currentStatus);
                        } else if (suspendTarget.ids) {
                            await handleBulkSuspendConfirm(suspendTarget.ids);
                        }
                        setSuspendTarget(null);
                    }}
                    onCancel={() => setSuspendTarget(null)}
                />
            )}

            {createAccountTarget && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4" onClick={() => setCreateAccountTarget(null)}>
                    <div className="bg-surface rounded-3xl w-full max-w-md p-6 animate-scale-up border border-line relative" onClick={e => e.stopPropagation()}>
                        <button
                            onClick={() => setCreateAccountTarget(null)}
                            className="absolute right-4 top-4 p-1 hover:bg-surface-2 rounded-lg text-fg-subtle hover:text-fg-2 transition-colors cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0 text-brand-600">
                                <Key className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-fg font-semibold text-base leading-snug">Create Login Account</h3>
                                <p className="text-fg-muted text-xs mt-0.5">
                                    {createAccountTarget.firstName} {createAccountTarget.lastName} {createAccountTarget.employeeCode ? `(${createAccountTarget.employeeCode})` : ''}
                                </p>
                            </div>
                        </div>

                        <div className="py-3 border-t border-b border-line space-y-3 my-4">
                            <p className="text-xs text-fg-2">
                                A secure random password will be generated and emailed with login instructions.
                            </p>

                            <div className="bg-surface-2 p-3 rounded-lg border border-line/60 space-y-2.5">
                                <label className="block text-xs font-semibold text-fg-2">Credentials will be sent to:</label>
                                <div className="flex items-center gap-2 text-xs text-fg font-medium">
                                    <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0" />
                                    Work Email: <span className="text-fg font-semibold">{createAccountTarget.email || 'N/A'}</span>
                                </div>

                                {createAccountTarget.personalEmail && (
                                    <div className="pt-2 border-t border-line/60">
                                        <label className="flex items-center gap-2 cursor-pointer text-xs text-fg-2">
                                            <input
                                                type="checkbox"
                                                checked={sendToPersonalEmail}
                                                onChange={e => setSendToPersonalEmail(e.target.checked)}
                                                className="rounded border-line-strong text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                                            />
                                            Also send credentials to personal email ({createAccountTarget.personalEmail})
                                        </label>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex gap-2.5 mt-6 w-full">
                            <button
                                onClick={() => setCreateAccountTarget(null)}
                                className="flex-1 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2 py-2 font-medium cursor-pointer"
                            >
                                Cancel
                            </button>
                            <Button
                                onClick={() => {
                                    createAccountMutation.mutate({
                                        id: createAccountTarget.id,
                                        sendToPersonalEmail
                                    });
                                }}
                                disabled={createAccountMutation.isPending}
                                label={createAccountMutation.isPending ? 'Creating...' : 'Create Account'}
                                icon={<Key className="w-4" />}
                                className="flex-1 text-white text-sm py-2"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
