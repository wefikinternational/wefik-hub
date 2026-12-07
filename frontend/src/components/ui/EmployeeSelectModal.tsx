'use client';

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X, Check } from 'lucide-react';
import api from '@/lib/api';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Pagination from '@/components/ui/Pagination';

interface EmployeeSelectModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    description?: string;
    selectedIds: string[];
    onSave: (ids: string[]) => void;
}

export default function EmployeeSelectModal({
    isOpen,
    onClose,
    title,
    description,
    selectedIds,
    onSave
}: EmployeeSelectModalProps) {
    const [search, setSearch] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [employmentType, setEmploymentType] = useState('');
    const [page, setPage] = useState(1);

    // Internal state for selected IDs
    const [localSelectedIds, setLocalSelectedIds] = useState<Set<string>>(new Set());

    // Reset local selection when modal opens
    useEffect(() => {
        if (isOpen) {
            setLocalSelectedIds(new Set(selectedIds));
        }
    }, [isOpen, selectedIds]);

    // Reset pagination when filters change
    useEffect(() => {
        setPage(1);
    }, [search, departmentId, employmentType]);

    // Fetch Departments for filter
    const { data: departmentsData } = useQuery({
        queryKey: ['departments'],
        queryFn: () => api.get('/departments').then(r => r.data.data),
        enabled: isOpen,
    });
    const departments = Array.isArray(departmentsData) ? departmentsData : [];

    // Fetch Employees
    const { data: employeesResponse, isFetching } = useQuery({
        queryKey: ['employees', page, search, departmentId, employmentType],
        queryFn: () => api.get('/employees', {
            params: {
                page,
                limit: 10,
                status: 'ACTIVE',
                search: search || undefined,
                departmentId: departmentId || undefined,
                employmentType: employmentType || undefined
            }
        }).then(r => r.data),
        enabled: isOpen,
    });

    const employees = employeesResponse?.data || [];
    const totalPages = employeesResponse?.meta?.totalPages || 1;

    const [isSelectingAll, setIsSelectingAll] = useState(false);

    if (!isOpen) return null;

    const handleToggleEmployee = (id: string) => {
        const next = new Set(localSelectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setLocalSelectedIds(next);
    };

    const handleSelectAll = async (checked: boolean) => {
        if (!checked) {
            setLocalSelectedIds(new Set());
            return;
        }

        setIsSelectingAll(true);
        try {
            const res = await api.get('/employees', {
                params: {
                    limit: 1000000,
                    status: 'ACTIVE',
                    search: search || undefined,
                    departmentId: departmentId || undefined,
                    employmentType: employmentType || undefined
                }
            });
            const allEmployees = res.data.data;
            const next = new Set(localSelectedIds);
            allEmployees.forEach((e: any) => next.add(e.id));
            setLocalSelectedIds(next);
        } catch (error) {
            console.error(error);
        } finally {
            setIsSelectingAll(false);
        }
    };

    const handleSave = () => {
        onSave(Array.from(localSelectedIds));
        onClose();
    };

    const handleClearAll = () => {
        setLocalSelectedIds(new Set());
    };

    return (
        <div className="fixed inset-0 z-[120] bg-white sm:bg-gray-900/50 overflow-y-auto animate-in fade-in duration-200">
            <div className="flex min-h-full sm:items-center sm:justify-center sm:p-4">
                <div className="bg-surface w-full min-h-[100dvh] sm:min-h-0 sm:h-auto sm:max-h-[90vh] sm:rounded-md sm:max-w-4xl flex flex-col sm:shadow-xl sm:overflow-hidden">

                    {/* Header */}
                    <div className="flex items-center justify-between px-6 py-4 border-b border-line shrink-0">
                        <div>
                            <h2 className="text-lg font-semibold text-fg">{title}</h2>
                            {description && <p className="text-sm text-fg-muted mt-1">{description}</p>}
                        </div>
                        <button onClick={onClose} className="text-fg-subtle hover:text-fg-2 transition-colors p-2 hover:bg-surface-3 rounded-full">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Filters */}
                    <div className="p-4 border-b border-line bg-surface-2/50 flex flex-col sm:flex-row flex-wrap gap-4 shrink-0 items-start sm:items-center justify-between">
                        <div className="flex flex-col sm:flex-row flex-wrap gap-4 flex-1 w-full sm:w-auto">
                            <div className="w-full sm:w-64 relative">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
                                <Input
                                    placeholder="Search employees..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                            <div className="w-full sm:w-48">
                                <Select
                                    value={departmentId}
                                    onChange={setDepartmentId}
                                    placeholder="All Departments"
                                    options={departments.map((d: any) => ({ value: d.id, label: d.name }))}
                                />
                            </div>
                            <div className="w-full sm:w-48">
                                <Select
                                    value={employmentType}
                                    onChange={setEmploymentType}
                                    placeholder="All Types"
                                    options={[
                                        { value: 'FULL_TIME', label: 'Full Time' },
                                        { value: 'PART_TIME', label: 'Part Time' },
                                        { value: 'CONTRACT', label: 'Contract' },
                                    ]}
                                />
                            </div>
                        </div>
                        <div className="text-sm font-medium text-brand-700 bg-brand-50 px-3 py-1.5 rounded-full border border-brand-100">
                            {localSelectedIds.size} Selected
                        </div>
                    </div>

                    {/* List Header (Select All) */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-6 py-3 border-b border-line bg-surface-2 shrink-0">
                        <label className="flex items-center gap-3 cursor-pointer">
                            <Input
                                type="checkbox"
                                checked={localSelectedIds.size > 0 && employeesResponse?.meta?.total > 0 && localSelectedIds.size >= employeesResponse?.meta?.total}
                                onChange={(e) => handleSelectAll(e.target.checked)}
                                disabled={isSelectingAll}
                                className="rounded text-brand-600 focus:ring-brand-600 border-line-strong w-4 h-4 disabled:opacity-50"
                            />
                            <span className="text-sm font-medium text-fg-2">
                                {isSelectingAll ? 'Selecting all...' : `Select all matching employees (${employeesResponse?.meta?.total || 0})`}
                            </span>
                        </label>
                        {localSelectedIds.size > 0 && (
                            <button onClick={handleClearAll} className="text-xs font-medium text-red-600 hover:text-red-700 hover:underline">
                                Clear all selections
                            </button>
                        )}
                    </div>

                    {/* Employee List */}
                    <div className="flex-1 overflow-visible sm:overflow-y-auto p-4 bg-surface-2 relative">
                        {isFetching && (
                            <div className="absolute inset-0 bg-surface/60 backdrop-blur-[1px] z-10 flex items-center justify-center">
                                <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
                            </div>
                        )}

                        {employees.length === 0 && !isFetching ? (
                            <div className="text-center py-12">
                                <p className="text-fg-muted text-sm">No employees found matching criteria.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {employees.map((emp: any) => {
                                    const isSelected = localSelectedIds.has(emp.id);
                                    return (
                                        <label
                                            key={emp.id}
                                            className={`flex items-center gap-4 p-3 rounded-lg border cursor-pointer transition-all ${isSelected ? 'bg-brand-50 border-brand-200' : 'bg-surface border-line'}`}
                                        >
                                            <div className="relative shrink-0">
                                                <Input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => handleToggleEmployee(emp.id)}
                                                    className="w-4 h-4 rounded border-line-strong text-brand-600 focus:ring-brand-600"
                                                />
                                            </div>
                                            <div className="flex items-center gap-3 min-w-0">
                                                {emp.profilePhoto ? (
                                                    <img src={emp.profilePhoto} alt="" className="w-10 h-10 rounded-full object-cover shrink-0 bg-surface-3" />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-semibold text-sm shrink-0">
                                                        {emp.firstName.charAt(0)}{emp.lastName.charAt(0)}
                                                    </div>
                                                )}
                                                <div className="min-w-0 truncate">
                                                    <p className={`text-sm font-semibold truncate ${isSelected ? 'text-brand-900' : 'text-fg'}`}>{emp.firstName} {emp.lastName}</p>
                                                    <p className="text-xs text-fg-muted truncate flex items-center gap-2 mt-0.5">
                                                        <span className="font-medium text-fg-2">{emp.employeeCode || 'No ID'}</span>
                                                        {emp.department?.name && (
                                                            <>
                                                                <span className="w-1 h-1 bg-line-strong rounded-full"></span>
                                                                <span className="truncate">{emp.department.name}</span>
                                                            </>
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Pagination */}
                    <div className="shrink-0 bg-surface">
                        <Pagination page={page} totalPages={totalPages} setPage={setPage} />
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 border-t border-line bg-surface flex flex-col-reverse sm:flex-row justify-end gap-3 shrink-0">
                        <button onClick={onClose} className="w-full sm:w-auto text-center px-5 py-2.5 text-sm font-medium text-fg-2 bg-surface border border-line-strong rounded-lg hover:bg-surface-2 transition-colors">
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            className="w-full sm:w-auto justify-center px-5 py-2.5 text-sm font-medium text-white bg-brand-600 border border-transparent rounded-lg hover:bg-brand-700 transition-colors flex items-center gap-2"
                        >
                            <Check className="w-4 h-4" />
                            Apply Selections
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
