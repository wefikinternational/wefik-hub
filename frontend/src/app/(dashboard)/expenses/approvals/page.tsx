'use client';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { openApiFile } from '@/lib/open-file';
import { Check, X as XIcon, Clock, Receipt, Filter, Plus, Settings2, Eye, ClipboardList, Wallet, UserCheck, Banknote, ArrowUp, Trash2, AlertTriangle, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/common/Button';
import { format } from 'date-fns';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import Pagination from '@/components/ui/Pagination';

export default function ExpenseApprovalsPage() {
    const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
    const compactINR = (n: number) => {
        if (!n) return '₹0';
        return '₹' + Intl.NumberFormat('en-IN', { notation: "compact", maximumFractionDigits: 1 }).format(n);
    };
    const { isHR, systemRole, loading } = useEffectiveRole();
    const isManager = systemRole === 'ORG_ADMIN' || systemRole === 'HR_MANAGER' || systemRole === 'REPORTING_MANAGER' || isHR;
    const qc = useQueryClient();

    const [statusFilter, setStatusFilter] = useState('PENDING');
    const [page, setPage] = useState(1);
    const [isManageCatsOpen, setIsManageCatsOpen] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [viewingExpense, setViewingExpense] = useState<any>(null);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

    const { data: expenses = [], isLoading } = useQuery({
        queryKey: ['all-expenses'],
        queryFn: () => api.get('/expenses/all').then(r => r.data?.data || r.data),
        enabled: !loading && isManager
    });

    const { data: categories = [], isLoading: catsLoading } = useQuery({
        queryKey: ['expense-categories'],
        queryFn: () => api.get('/expenses/categories').then(r => r.data?.data || r.data),
        enabled: isManageCatsOpen
    });

    const createCatMutation = useMutation({
        mutationFn: (name: string) => api.post('/expenses/categories', { name }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['expense-categories'] });
            setNewCatName('');
            toast.success('Category added');
        },
        onError: (e: any) => {
            toast.error(e.response?.data?.message || 'Failed to add category');
        }
    });

    const deleteCatMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/expenses/categories/${id}`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['expense-categories'] });
            setDeleteConfirmId(null);
            toast.success('Category deleted');
        },
        onError: (e: any) => {
            setDeleteConfirmId(null);
            toast.error(e.response?.data?.message || 'Failed to delete category');
        }
    });

    const handleAddCategory = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCatName.trim()) return;
        createCatMutation.mutate(newCatName);
    };

    const handleDeleteCategory = (id: string) => {
        setDeleteConfirmId(id);
    };

    const actionMutation = useMutation({
        mutationFn: ({ id, status, reason }: { id: string, status: string, reason?: string }) =>
            api.patch(`/expenses/${id}/status`, { status, rejectionReason: reason }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['all-expenses'] });
            toast.success('Expense status updated');
        },
        onError: (e: any) => {
            toast.error(e.response?.data?.message || 'Failed to update status');
        }
    });

    const handleAction = (id: string, status: 'APPROVED' | 'REJECTED') => {
        let reason = undefined;
        if (status === 'REJECTED') {
            const r = prompt('Reason for rejection:');
            if (r === null) return; // cancelled
            reason = r;
        }
        actionMutation.mutate({ id, status, reason });
    };

    if (!loading && !isManager) return <div><Topbar title="Expense Approvals" /><NoPermission action="manage expenses" /></div>;

    const filteredExpenses = expenses.filter((e: any) => statusFilter === 'ALL' || e.status === statusFilter);
    const [limit, setLimit] = useState(10);
    const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / limit));
    const paginatedExpenses = filteredExpenses.slice((page - 1) * limit, page * limit);

    // Compute stats
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const pendingCount = expenses.filter((e: any) => e.status === 'PENDING').length;
    const newPendingToday = expenses.filter((e: any) => e.status === 'PENDING' && new Date(e.createdAt) >= startOfToday).length;

    const approvedAmount = expenses.filter((e: any) => e.status === 'APPROVED' || e.status === 'REIMBURSED').reduce((sum: number, e: any) => sum + Number(e.amount), 0);

    const approvedThisMonth = expenses.filter((e: any) => (e.status === 'APPROVED' || e.status === 'REIMBURSED') && new Date(e.createdAt).getMonth() === now.getMonth() && new Date(e.createdAt).getFullYear() === now.getFullYear()).reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const approvedLastMonth = expenses.filter((e: any) => (e.status === 'APPROVED' || e.status === 'REIMBURSED') && new Date(e.createdAt).getMonth() === lastMonthDate.getMonth() && new Date(e.createdAt).getFullYear() === lastMonthDate.getFullYear()).reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const approvedGrowth = approvedLastMonth > 0 ? Math.round(((approvedThisMonth - approvedLastMonth) / approvedLastMonth) * 100) : (approvedThisMonth > 0 ? 100 : 0);

    const reimbursedAmount = expenses.filter((e: any) => e.status === 'REIMBURSED').reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const reimbursedPercent = approvedAmount > 0 ? Math.round((reimbursedAmount / approvedAmount) * 100) : 0;

    const pendingAmount = expenses.filter((e: any) => e.status === 'PENDING').reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    return (
        <div>
            <Topbar title="Expense Approvals" breadcrumb={['Expenses', 'Approvals']} />
            <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">

                <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4">
                    <div>
                        <h1 className="text-xl font-semibold text-fg tracking-tight">Expense Approvals</h1>
                        <p className="text-sm text-fg-muted mt-1">Review and process employee expense claims.</p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4 sm:items-end w-full md:w-auto">
                        <div className="w-full sm:w-48">
                            <label className="block text-xs font-medium text-fg-muted mb-1 flex items-center gap-1"><Filter className="w-3 h-3" /> Filter Status</label>
                            <Select
                                required
                                options={[
                                    { value: 'ALL', label: 'All Expenses' },
                                    { value: 'PENDING', label: 'Pending' },
                                    { value: 'APPROVED', label: 'Approved' },
                                    { value: 'REIMBURSED', label: 'Reimbursed' },
                                    { value: 'REJECTED', label: 'Rejected' }
                                ]}
                                value={statusFilter}
                                onChange={(val) => { setStatusFilter(val); setPage(1); }}
                            />
                        </div>
                        <Button
                            label="Manage Categories"
                            icon={<Settings2 className="w-4 h-4" />}
                            onClick={() => setIsManageCatsOpen(true)}
                            className="bg-surface border border-line text-fg-2 hover:bg-surface-2 !h-[42px] w-full sm:w-auto"
                        />
                    </div>
                </div>

                {/* Stats Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-surface rounded-md p-5 flex items-center gap-4 border border-line shadow-xs">
                        <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <ClipboardList className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs text-fg-muted font-medium">Pending Approvals</p>
                            <h3 className="text-xl font-semibold text-fg mt-1">{pendingCount}</h3>
                            <p className={`text-[10px] font-medium mt-1 flex items-center gap-1 ${newPendingToday > 0 ? 'text-amber-600' : 'text-fg-subtle'}`}>
                                {newPendingToday > 0 ? <ArrowUp className="w-3 h-3" /> : null} {newPendingToday > 0 ? `${newPendingToday} new today` : 'No new requests'}
                            </p>
                        </div>
                    </div>
                    <div className="bg-surface rounded-md p-5 flex items-center gap-4 border border-line shadow-xs">
                        <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <Wallet className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs text-fg-muted font-medium">Approved Amount</p>
                            <h3 className="text-xl font-semibold text-fg mt-1">{compactINR(approvedAmount)}</h3>
                            <p className={`text-[10px] font-medium mt-1 flex items-center gap-1 ${approvedGrowth >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                <ArrowUp className={`w-3 h-3 ${approvedGrowth < 0 ? 'rotate-180' : ''}`} /> {Math.abs(approvedGrowth)}% vs last month
                            </p>
                        </div>
                    </div>
                    <div className="bg-surface rounded-md p-5 flex gap-4 w-full border border-line shadow-xs">
                        <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <UserCheck className="w-5 h-5" />
                        </div>
                        <div className="flex-1 pt-1">
                            <p className="text-xs text-fg-muted font-medium">Reimbursed Amount</p>
                            <h3 className="text-xl font-semibold text-fg mt-0.5">{compactINR(reimbursedAmount)}</h3>
                            <div className="mt-2.5 w-full flex items-center gap-2">
                                <span className="text-[10px] text-blue-600 font-medium whitespace-nowrap">{reimbursedPercent}% of approved</span>
                                <div className="h-1.5 flex-1 bg-blue-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${reimbursedPercent}%` }}></div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="bg-surface rounded-md p-5 flex gap-4 w-full border border-line shadow-xs">
                        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                            <Clock className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs text-fg-muted font-medium">Pending Amount</p>
                            <h3 className="text-xl font-semibold text-fg mt-1">{compactINR(pendingAmount)}</h3>
                            <p className="text-[10px] text-fg-subtle font-medium mt-1">Awaiting approval</p>
                        </div>
                    </div>
                </div>

                {isLoading ? (
                    <div className="flex justify-center p-10"><span className="loader"></span></div>
                ) : filteredExpenses.length === 0 ? (
                    <div className="bg-surface rounded p-10 text-center border border-line">
                        <Receipt className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
                        <h3 className="text-fg font-medium">No expenses found</h3>
                        <p className="text-fg-muted text-sm mt-1">There are no {statusFilter.toLowerCase()} expense claims right now.</p>
                    </div>
                ) : (
                    <div className="bg-surface rounded-md overflow-hidden overflow-x-auto shadow-sm border border-line shadow-xs">
                        <table className="min-w-full divide-y divide-line">
                            <thead className="bg-surface-2">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Employee</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Date</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Category & Details</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Amount</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Status</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-fg-muted uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-surface divide-y divide-line">
                                {paginatedExpenses.map((exp: any) => (
                                    <tr key={exp.id}>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-semibold text-sm shrink-0 overflow-hidden">
                                                    {exp.employee?.profilePhoto ? (
                                                        <img src={exp.employee.profilePhoto} alt={exp.employee.firstName} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <>{exp.employee?.firstName?.[0]}{exp.employee?.lastName?.[0]}</>
                                                    )}
                                                </div>
                                                <div>
                                                    <div className="text-sm font-medium text-fg">{exp.employee?.firstName} {exp.employee?.lastName}</div>
                                                    <div className="text-xs text-fg-muted">{exp.department?.name || exp.employee?.department?.name || 'N/A'}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-fg">
                                            {format(new Date(exp.date), 'dd MMM yyyy')}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-fg max-w-xs">
                                            <span className="font-medium">{exp.category?.name}</span>
                                            {exp.description && <p className="text-fg-muted text-xs mt-0.5 truncate">{exp.description}</p>}
                                            {exp.receiptUrl && <button type="button" onClick={() => openApiFile(exp.receiptUrl).catch(() => toast.error('Could not open receipt'))} className="text-brand-600 hover:underline text-xs mt-1 block">View Receipt</button>}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-fg">
                                            {INR(exp.amount)}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {exp.status === 'PENDING' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800"><Clock className="w-3 h-3" /> Pending</span>}
                                            {exp.status === 'APPROVED' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800"><Check className="w-3 h-3" /> Approved</span>}
                                            {exp.status === 'REIMBURSED' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800"><Check className="w-3 h-3" /> Reimbursed</span>}
                                            {exp.status === 'REJECTED' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800"><XIcon className="w-3 h-3" /> Rejected</span>}
                                            {exp.payrollMonth && <span className="block mt-1 text-xs text-fg-subtle">Processed {format(new Date(exp.payrollYear, exp.payrollMonth - 1), 'MMM yyyy')}</span>}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                            <button
                                                onClick={() => setViewingExpense(exp)}
                                                className="text-fg-subtle hover:text-brand-600 p-1"
                                                title="View Details"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            setPage={setPage}
                            limit={limit}
                            setLimit={setLimit}
                            totalItems={filteredExpenses.length}
                        />
                    </div>
                )}

                {/* Manage Categories Modal */}
                {isManageCatsOpen && (
                    <div className="relative z-50">
                        <div className="fixed inset-0 bg-black/30" aria-hidden="true" onClick={() => setIsManageCatsOpen(false)} />
                        <div className="fixed inset-0 flex items-center justify-center p-4">
                            <div className="mx-auto w-full max-w-md rounded bg-surface shadow-xl relative z-10 flex flex-col max-h-[80vh]">
                                <div className="flex justify-between items-center p-6 border-b border-line shrink-0">
                                    <h2 className="text-lg font-semibold text-fg">Expense Categories</h2>
                                    <button type="button" onClick={() => setIsManageCatsOpen(false)} className="text-fg-subtle hover:text-fg-muted"><XIcon className="w-5 h-5" /></button>
                                </div>

                                <div className="p-6 overflow-y-auto flex-1 bg-surface-2/50">
                                    <form onSubmit={handleAddCategory} className="flex gap-2 mb-6">
                                        <Input
                                            value={newCatName}
                                            onChange={(e) => setNewCatName(e.target.value)}
                                            placeholder="New category name..."
                                            className="flex-1 bg-surface"
                                        />
                                        <Button
                                            label="Add"
                                            type="submit"
                                            icon={<Plus className="w-4 h-4" />}
                                            disabled={!newCatName.trim() || createCatMutation.isPending}
                                            loading={createCatMutation.isPending}
                                            className="bg-brand-600 hover:bg-brand-700 text-white shrink-0"
                                        />
                                    </form>

                                    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                                        <h3 className="text-xs font-semibold text-fg-muted uppercase tracking-wider mb-3">Existing Categories</h3>
                                        {catsLoading ? (
                                            <div className="flex justify-center py-4"><span className="loader"></span></div>
                                        ) : categories.length === 0 ? (
                                            <p className="text-sm text-fg-muted text-center py-4">No categories created yet.</p>
                                        ) : (
                                            categories.map((cat: any) => (
                                                <div key={cat.id} className="flex items-center justify-between p-3 bg-surface border border-line rounded-md group">
                                                    <span className="text-sm font-medium text-fg">{cat.name}</span>
                                                    <button
                                                        onClick={() => handleDeleteCategory(cat.id)}
                                                        className="text-fg-subtle hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                                        title="Delete Category"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* View Expense Modal */}
                {viewingExpense && (
                    <div className="relative z-50">
                        <div className="fixed inset-0 z-50 bg-black/30" aria-hidden="true" onClick={() => setViewingExpense(null)} />
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                            <div className="mx-auto w-full max-w-lg rounded bg-surface shadow-xl relative z-10 flex flex-col max-h-[90vh]">
                                <div className="flex justify-between items-center p-4 sm:p-6 border-b border-line shrink-0">
                                    <h2 className="text-lg font-semibold text-fg">Expense Details</h2>
                                    <button type="button" onClick={() => setViewingExpense(null)} className="text-fg-subtle hover:text-fg-muted"><XIcon className="w-5 h-5" /></button>
                                </div>
                                <div className="p-4 sm:p-6 overflow-y-auto">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-4 sm:gap-x-6 text-sm">
                                        <div>
                                            <p className="text-xs text-fg-muted font-medium mb-1">Employee</p>
                                            <h3 className="text-lg font-semibold text-fg">{viewingExpense.employee?.firstName} {viewingExpense.employee?.lastName}</h3>
                                            <p className="text-sm text-fg-muted">
                                                {viewingExpense.department?.name || viewingExpense.employee?.department?.name || 'Department N/A'}
                                                {(viewingExpense.department?.costCenter) && ` • ${viewingExpense.department.costCenter}`}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-fg-muted font-medium mb-1">Amount</p>
                                            <p className="font-semibold text-brand-600 text-lg">{INR(viewingExpense.amount)}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-fg-muted font-medium mb-1">Date</p>
                                            <p className="text-fg">{format(new Date(viewingExpense.date), 'dd MMM yyyy')}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-fg-muted font-medium mb-1">Category</p>
                                            <p className="text-fg">{viewingExpense.category?.name}</p>
                                        </div>
                                        <div className="col-span-2">
                                            <p className="text-xs text-fg-muted font-medium mb-1">Description</p>
                                            <p className="text-fg-2 bg-surface-2 p-3 rounded border border-line min-h-[60px]">
                                                {viewingExpense.description || 'No description provided.'}
                                            </p>
                                        </div>
                                        <div className="col-span-2">
                                            <p className="text-xs text-fg-muted font-medium mb-1">Status</p>
                                            <div>
                                                {viewingExpense.status === 'PENDING' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">Pending</span>}
                                                {viewingExpense.status === 'APPROVED' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">Approved</span>}
                                                {viewingExpense.status === 'REIMBURSED' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">Reimbursed</span>}
                                                {viewingExpense.status === 'REJECTED' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">Rejected</span>}
                                            </div>
                                            {viewingExpense.rejectionReason && (
                                                <p className="text-xs text-rose-600 mt-2"><span className="font-semibold">Reason:</span> {viewingExpense.rejectionReason}</p>
                                            )}
                                        </div>
                                        {viewingExpense.receiptUrl && (
                                            <div className="col-span-2 mt-4 space-y-2">
                                                <p className="text-xs text-fg-muted font-medium mb-1">Attached Receipt</p>
                                                <button type="button" onClick={() => openApiFile(viewingExpense.receiptUrl).catch(() => toast.error('Could not open receipt'))} className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
                                                    <FileText className="w-4 h-4" /> attachment
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="p-4 border-t border-line flex justify-end gap-3 bg-surface-2 shrink-0 rounded-b">
                                    <Button
                                        label="Cancel"
                                        onClick={() => setViewingExpense(null)}
                                        className="!bg-surface !text-fg-2 border border-line-strong hover:!bg-surface-3 px-4"
                                    />
                                    {viewingExpense.status === 'PENDING' && (
                                        <>
                                            <Button
                                                label="Reject"
                                                onClick={() => { handleAction(viewingExpense.id, 'REJECTED'); setViewingExpense(null); }}
                                                className="!bg-surface !text-rose-600 border border-rose-200 hover:!bg-rose-50 px-4"
                                            />
                                            <Button
                                                label="Approve"
                                                onClick={() => { handleAction(viewingExpense.id, 'APPROVED'); setViewingExpense(null); }}
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4"
                                            />
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <ConfirmAlertModal
                    isOpen={!!deleteConfirmId}
                    title="Delete Category"
                    message="Are you sure you want to delete this category? This action cannot be undone."
                    confirmText="Delete"
                    icon={<div className="p-3 bg-red-100 text-red-600 rounded-full"><AlertTriangle className="w-8 h-8" /></div>}
                    danger={true}
                    onConfirm={() => deleteConfirmId && deleteCatMutation.mutate(deleteConfirmId)}
                    onCancel={() => setDeleteConfirmId(null)}
                    isLoading={deleteCatMutation.isPending}
                />

            </div>
        </div>
    );
}
