'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import { useAuth } from '@/lib/auth';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { MultiDayLeaveModal } from '@/components/ui/MultiDayLeaveModal';
import Select from '@/components/ui/Select';
import { format } from 'date-fns';
import { CheckCircle, XCircle, X, Calendar, MoreVertical, Eye, Trash2, Plus, FileSpreadsheet } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import LeaveStatsOverview from '@/components/ui/LeaveStatsOverview';
import { HRApplyLeaveModal } from '@/components/ui/HRApplyLeaveModal';
import { LeaveDetailsModal } from '@/components/modal/LeaveDetails';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { RejectLeave } from '@/components/modal/RejectLeave';
import { Button } from '@/components/common/Button';
import { ImportLeaveRequestsModal } from '@/components/modal/ImportLeaveRequestsModal';
import Pagination from '@/components/ui/Pagination';

const STATUS: Record<string, { label: string; color: string }> = {
    PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
    APPROVED: { label: 'Approved', color: 'bg-emerald-100 text-emerald-700' },
    REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
    CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-500' },
};

function HRApprovalQueue() {
    const qc = useQueryClient();
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [openMenu, setOpenMenu] = useState<{ id: string | null; rect: DOMRect | null }>({ id: null, rect: null });
    const [viewDetails, setViewDetails] = useState<{ isOpen: boolean; leave: any }>({ isOpen: false, leave: null });
    const [multiDayModal, setMultiDayModal] = useState<{ isOpen: boolean; leave: any }>({ isOpen: false, leave: null });
    const [confirmWithdraw, setConfirmWithdraw] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [rejectModal, setRejectModal] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [confirmApprove, setConfirmApprove] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });

    // Bulk selection state
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkApproveModal, setBulkApproveModal] = useState(false);
    const [bulkRejectModal, setBulkRejectModal] = useState(false);

    // Pagination state
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(10);

    const { canApproveLeaves } = useEffectiveRole();

    // Reset page and selections when filter or limit changes
    useEffect(() => {
        setPage(1);
        setSelectedIds([]);
    }, [statusFilter, limit]);

    // Reset selections on page change
    useEffect(() => {
        setSelectedIds([]);
    }, [page]);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = () => setOpenMenu({ id: null, rect: null });
        if (openMenu?.id) {
            document.addEventListener('click', handleClickOutside);
            return () => document.removeEventListener('click', handleClickOutside);
        }
    }, [openMenu?.id]);

    const { user } = useAuth();

    const { data, isLoading } = useQuery({
        queryKey: ['leave-requests', statusFilter, page, limit],
        queryFn: () => api.get('/leaves', {
            params: {
                status: (statusFilter && statusFilter !== 'ALL') ? statusFilter : undefined,
                page,
                limit,
            }
        }).then(r => r.data),
        placeholderData: (prev) => prev,
    });

    const invalidateDashboard = () => {
        qc.invalidateQueries({ queryKey: ['leave-requests'] });
        qc.invalidateQueries({ queryKey: ['my-leaves'] });
        qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
        qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] });
        qc.invalidateQueries({ queryKey: ['employee-stats-dash'] });
    };

    const approveMutation = useMutation({
        mutationFn: (id: string) => api.patch(`/leaves/${id}/approve`),
        onSuccess: () => {
            invalidateDashboard();
            setOpenMenu({ id: null, rect: null });
            setConfirmApprove({ isOpen: false, id: null });
            toast.success('Leave approved successfully');
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed'),
    });

    const rejectMutation = useMutation({
        mutationFn: ({ id, note }: { id: string; note?: string }) =>
            api.patch(`/leaves/${id}/reject`, { rejectNote: note }),
        onSuccess: () => {
            invalidateDashboard();
            setOpenMenu({ id: null, rect: null });
            setRejectModal({ isOpen: false, id: null });
            toast.success('Leave rejected successfully');
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed'),
    });

    const withdrawMutation = useMutation({
        mutationFn: (id: string) => api.patch(`/leaves/${id}/withdraw`),
        onSuccess: () => {
            invalidateDashboard();
            setOpenMenu({ id: null, rect: null });
            setConfirmWithdraw({ isOpen: false, id: null });
            toast.success('Leave withdrawn successfully');
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed to withdraw leave'),
    });

    const reviewPartialMutation = useMutation({
        mutationFn: ({ id, dayStatuses }: { id: string; dayStatuses: Record<string, string> }) =>
            api.patch(`/leaves/${id}/review-partial`, { dayStatuses }),
        onSuccess: () => {
            invalidateDashboard();
            setMultiDayModal({ isOpen: false, leave: null });
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed to save partial review'),
    });

    // Bulk mutations
    const bulkApproveMutation = useMutation({
        mutationFn: (ids: string[]) => Promise.all(ids.map(id => api.patch(`/leaves/${id}/approve`))),
        onSuccess: (_, ids) => {
            invalidateDashboard();
            setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
            setBulkApproveModal(false);
            toast.success(`${ids.length} leave request(s) approved successfully`);
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed to approve selected leave requests'),
    });

    const bulkRejectMutation = useMutation({
        mutationFn: ({ ids, note }: { ids: string[]; note?: string }) =>
            Promise.all(ids.map(id => api.patch(`/leaves/${id}/reject`, { rejectNote: note }))),
        onSuccess: (_, { ids }) => {
            invalidateDashboard();
            setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
            setBulkRejectModal(false);
            toast.success(`${ids.length} leave request(s) rejected successfully`);
        },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed to reject selected leave requests'),
    });

    const requests: any[] = data?.data || (Array.isArray(data) ? data : []);
    const meta = data?.meta;
    const totalCount = meta?.total ?? requests.length;
    const totalPages = meta?.totalPages ?? (Math.ceil(totalCount / limit) || 1);
    const pendingCount = statusFilter === 'PENDING' ? totalCount : requests.filter((r: any) => r.status === 'PENDING').length;

    // Selection helpers for Pending requests on current page
    const pendingRequestsOnPage = requests.filter((r: any) => r.status === 'PENDING');
    const pendingIdsOnPage = pendingRequestsOnPage.map((r: any) => r.id);
    const isAllPendingSelected = pendingIdsOnPage.length > 0 && pendingIdsOnPage.every((id: string) => selectedIds.includes(id));
    const isSomePendingSelected = pendingIdsOnPage.some((id: string) => selectedIds.includes(id)) && !isAllPendingSelected;

    const toggleSelectAllPending = () => {
        if (isAllPendingSelected) {
            setSelectedIds(prev => prev.filter(id => !pendingIdsOnPage.includes(id)));
        } else {
            setSelectedIds(prev => Array.from(new Set([...prev, ...pendingIdsOnPage])));
        }
    };

    const toggleSelectRow = (id: string) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
    };

    return (
        <div className="bg-white rounded-md overflow-hidden border border-gray-100">
            <div className={`flex flex-col lg:flex-row lg:items-center justify-between px-4 py-3.5 border-b border-gray-100 gap-3 transition-colors ${canApproveLeaves && selectedIds.length > 0 ? 'bg-brand-50/40' : 'bg-white'}`}>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-sm font-semibold text-gray-900 whitespace-nowrap">All Leave Requests</h2>
                    {pendingCount > 0 && (
                        <span className="text-xs bg-amber-100 text-amber-700 font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                            {pendingCount} pending
                        </span>
                    )}
                    {canApproveLeaves && selectedIds.length > 0 && (
                        <div className="flex items-center gap-2 ml-1 animate-in fade-in">
                            <span className="text-xs font-bold text-brand-900 bg-brand-100 px-2.5 py-1 rounded-full whitespace-nowrap">
                                {selectedIds.length} {selectedIds.length === 1 ? 'request' : 'requests'} selected
                            </span>
                            <button
                                type="button"
                                onClick={() => setSelectedIds([])}
                                className="text-xs font-semibold text-brand-600 hover:text-brand-800 underline cursor-pointer whitespace-nowrap"
                            >
                                Deselect all
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full lg:w-auto justify-end">
                    {canApproveLeaves && selectedIds.length > 0 && (
                        <div className="flex items-center gap-2 w-full sm:w-auto animate-in fade-in">
                            <button
                                type="button"
                                onClick={() => setBulkApproveModal(true)}
                                disabled={bulkApproveMutation.isPending || bulkRejectMutation.isPending}
                                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                                <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                                Approve Selected ({selectedIds.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setBulkRejectModal(true)}
                                disabled={bulkApproveMutation.isPending || bulkRejectMutation.isPending}
                                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                Reject Selected ({selectedIds.length})
                            </button>
                        </div>
                    )}
                    <div className="w-full sm:w-40 shrink-0">
                        <Select
                            value={statusFilter}
                            onChange={val => setStatusFilter(val)}
                            required
                            options={[
                                { value: 'ALL', label: 'All Statuses' },
                                { value: 'PENDING', label: 'Pending' },
                                { value: 'APPROVED', label: 'Approved' },
                                { value: 'REJECTED', label: 'Rejected' },
                                { value: 'CANCELLED', label: 'Cancelled' },
                            ]}
                        />
                    </div>
                </div>
            </div>

            <div className="overflow-x-auto min-h-[350px] pb-10 scrollbar-thin">
                <table className="w-full text-sm min-w-[900px]">
                    <thead>
                        <tr className="bg-[#f5f6fb] border-b border-gray-200">
                            {canApproveLeaves && (
                                <th className="px-4 py-4 w-10 text-center">
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                        checked={isAllPendingSelected}
                                        ref={el => {
                                            if (el) el.indeterminate = isSomePendingSelected;
                                        }}
                                        disabled={pendingIdsOnPage.length === 0}
                                        onChange={toggleSelectAllPending}
                                        title={pendingIdsOnPage.length === 0 ? "No pending leave requests on this page" : "Select all pending leave requests"}
                                    />
                                </th>
                            )}
                            <th className="text-left px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Employee</th>
                            <th className="text-left px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Leave Type</th>
                            <th className="text-left px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Dates Requested</th>
                            <th className="text-center px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Days</th>
                            <th className="text-left px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Reason</th>
                            <th className="text-left px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Submitted On</th>
                            <th className="text-left px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Status</th>
                            <th className="text-center px-5 py-4 text-[13px] font-bold text-gray-700 whitespace-nowrap">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {isLoading ? [...Array(5)].map((_, i) => (
                            <tr key={i}><td colSpan={canApproveLeaves ? 9 : 8} className="px-4 py-3"><div className="h-7 bg-gray-100 rounded animate-pulse" /></td></tr>
                        )) : requests.map((r: any, idx: number) => {
                            const isLastRows = idx >= requests.length - 2 && requests.length > 3;
                            const isPending = r.status === 'PENDING';
                            const isChecked = selectedIds.includes(r.id);

                            return (
                                <tr key={r.id} className={`hover:bg-gray-50/50 transition-colors group ${isChecked ? 'bg-brand-50/30' : ''}`}>
                                    {canApproveLeaves && (
                                        <td className="px-4 py-4 text-center">
                                            <input
                                                type="checkbox"
                                                className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                checked={isChecked && isPending}
                                                disabled={!isPending}
                                                onChange={() => isPending && toggleSelectRow(r.id)}
                                                title={isPending ? "Select request" : "Only pending requests can be selected"}
                                            />
                                        </td>
                                    )}
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-3">
                                            <img
                                                src={r.employee?.profilePhoto || getAvatarUrl(`${r.employee?.firstName} ${r.employee?.lastName}`)}
                                                alt={`${r.employee?.firstName}`}
                                                className="w-9 h-9 rounded-full object-cover border border-gray-100"
                                            />
                                            <div>
                                                <div className="font-semibold text-gray-900">{r.employee?.firstName} {r.employee?.lastName}</div>
                                                <div className="text-[12px] text-gray-500 mt-0.5">{r.employee?.department?.name || 'No Dept'}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-5 py-4 whitespace-nowrap">
                                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${r.leaveType?.toLowerCase().includes('casual') ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                                r.leaveType?.toLowerCase().includes('sick') ? 'bg-red-50 text-red-700 border-red-200' :
                                                    r.leaveType?.toLowerCase().includes('earned') ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                                        r.leaveType?.toLowerCase().includes('home') || r.leaveType?.toLowerCase().includes('wfh') ? 'bg-purple-50 text-purple-700 border-purple-200' :
                                                            r.leaveType?.toLowerCase().includes('unpaid') ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                                                'bg-indigo-50 text-indigo-700 border-indigo-200'
                                            }`}>
                                            {r.leaveType}
                                        </span>
                                    </td>
                                    <td className="px-5 py-4 text-gray-600 whitespace-nowrap text-xs">
                                        {format(new Date(r.fromDate), 'dd MMM yyyy')} {r.fromDate !== r.toDate && `– ${format(new Date(r.toDate), 'dd MMM yyyy')}`}
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded bg-gray-100 text-gray-700 font-semibold text-xs border border-gray-200">
                                            {r.days} {r.days === 1 ? 'day' : 'days'} {r.isHalfDay && <span className="ml-1 text-amber-600 bg-amber-50 px-1 rounded">Half</span>}
                                        </span>
                                    </td>
                                    <td className="px-5 py-4 text-gray-500 max-w-[200px] truncate" title={r.reason}>
                                        {r.reason || <span className="text-gray-400 italic">No reason provided</span>}
                                    </td>
                                    <td className="px-5 py-4 text-gray-500 whitespace-nowrap text-xs">
                                        {format(new Date(r.createdAt), 'dd MMM yyyy')}
                                    </td>
                                    <td className="px-5 py-4 whitespace-nowrap">
                                        {STATUS[r.status] ? (
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS[r.status].color}`}>
                                                {STATUS[r.status].label}
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold">
                                                {r.status.charAt(0).toUpperCase() + r.status.slice(1).toLowerCase()}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-5 py-4 text-center whitespace-nowrap">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setViewDetails({ isOpen: true, leave: r });
                                            }}
                                            className="px-3 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs rounded border border-brand-200/60 transition-colors shadow-2xs cursor-pointer"
                                        >
                                            View
                                        </button>
                                    </td>
                                </tr>
                            )
                        })}
                        {!isLoading && requests.length === 0 && (
                            <tr><td colSpan={canApproveLeaves ? 9 : 8} className="px-4 py-10 text-center text-gray-400 text-sm">No requests found</td></tr>
                        )}
                    </tbody>
                </table>

                {!isLoading && (
                    <Pagination
                        page={page}
                        totalPages={totalPages}
                        setPage={setPage}
                        limit={limit}
                        setLimit={setLimit}
                        totalItems={totalCount}
                    />
                )}
            </div>

            <ConfirmAlertModal
                isOpen={bulkApproveModal}
                title={`Approve ${selectedIds.length} Leave ${selectedIds.length === 1 ? 'Request' : 'Requests'}?`}
                message={`Are you sure you want to approve ${selectedIds.length} selected pending leave ${selectedIds.length === 1 ? 'request' : 'requests'}?`}
                icon={<CheckCircle className="w-8 h-8 text-emerald-500" />}
                confirmText="Approve All"
                danger={false}
                isLoading={bulkApproveMutation.isPending}
                onConfirm={() => bulkApproveMutation.mutate(selectedIds)}
                onCancel={() => setBulkApproveModal(false)}
            />

            <RejectLeave
                isOpen={bulkRejectModal}
                isPending={bulkRejectMutation.isPending}
                onClose={() => setBulkRejectModal(false)}
                onSubmit={(note) => bulkRejectMutation.mutate({ ids: selectedIds, note })}
            />

            <ConfirmAlertModal
                isOpen={confirmWithdraw.isOpen}
                title="Withdraw/Revoke Leave?"
                message="Are you sure you want to withdraw or revoke this leave request? This action cannot be undone."
                icon={
                    <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
                        <XCircle className="w-8 h-8 text-red-600" />
                    </div>
                }
                confirmText="Withdraw"
                cancelText="Cancel"
                onConfirm={() => {
                    if (confirmWithdraw.id) {
                        withdrawMutation.mutate(confirmWithdraw.id);
                        setConfirmWithdraw({ isOpen: false, id: null });
                    }
                }}
                onCancel={() => setConfirmWithdraw({ isOpen: false, id: null })}
                isLoading={withdrawMutation.isPending}
                danger={true}
            />

            <ConfirmAlertModal
                isOpen={confirmApprove.isOpen}
                title="Approve Leave"
                message="Are you sure you want to approve this leave request?"
                icon={<CheckCircle className="w-8 h-8 text-emerald-500" />}
                confirmText="Approve"
                danger={false}
                isLoading={approveMutation.isPending}
                onConfirm={() => {
                    if (confirmApprove.id) {
                        approveMutation.mutate(confirmApprove.id);
                    }
                }}
                onCancel={() => setConfirmApprove({ isOpen: false, id: null })}
            />

            <RejectLeave
                isOpen={rejectModal.isOpen}
                isPending={rejectMutation.isPending}
                onClose={() => setRejectModal({ isOpen: false, id: null })}
                onSubmit={(note) => {
                    if (rejectModal.id) {
                        rejectMutation.mutate({ id: rejectModal.id, note });
                    }
                }}
            />

            <LeaveDetailsModal
                isOpen={viewDetails.isOpen}
                leave={viewDetails.leave}
                onClose={() => {
                    setViewDetails({ isOpen: false, leave: null });
                    setOpenMenu({ id: null, rect: null });
                }}
                onApprove={canApproveLeaves ? ((id) => setConfirmApprove({ isOpen: true, id })) : undefined}
                onReject={canApproveLeaves ? ((id) => setRejectModal({ isOpen: true, id })) : undefined}
                onWithdraw={canApproveLeaves ? ((id) => setConfirmWithdraw({ isOpen: true, id })) : undefined}
            />

            <MultiDayLeaveModal
                isOpen={multiDayModal.isOpen}
                leave={multiDayModal.leave}
                onClose={() => setMultiDayModal({ isOpen: false, leave: null })}
                isHR={canApproveLeaves}
                onSave={(dayStatuses) => {
                    if (multiDayModal.leave?.id) {
                        reviewPartialMutation.mutate({ id: multiDayModal.leave.id, dayStatuses });
                    }
                }}
                isSaving={reviewPartialMutation.isPending}
            />
        </div>
    );
}

export default function AllLeaveRequestsPage() {
    const { isLeaveApprover: isHR, canApplyLeaveOnBehalf } = useEffectiveRole();
    const [showApplyModal, setShowApplyModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const qc = useQueryClient();

    if (!isHR) {
        return <div className="p-10 text-center text-gray-500">Access Denied</div>;
    }

    return (
        <div>
            <Topbar title="All Leave Requests" />
            <div className="p-4 sm:p-6 bg-gray-50/30 min-h-screen space-y-4 sm:space-y-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <h1 className="text-xl font-bold">All Requests</h1>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <Button
                            onClick={() => setShowImportModal(true)}
                            label="Import Requests"
                            icon={<FileSpreadsheet className="w-4 h-4" />}
                            className="bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 font-semibold"
                        />
                        {canApplyLeaveOnBehalf && (
                            <Button
                                onClick={() => setShowApplyModal(true)}
                                label="Apply Leave"
                                icon={<Plus className="w-4 h-4" />}
                                className="text-white"
                            />
                        )}
                    </div>
                </div>

                <LeaveStatsOverview />
                <HRApprovalQueue />

                <HRApplyLeaveModal
                    isOpen={showApplyModal}
                    onClose={() => setShowApplyModal(false)}
                />

                <ImportLeaveRequestsModal
                    isOpen={showImportModal}
                    onClose={() => setShowImportModal(false)}
                    onSuccess={() => {
                        qc.invalidateQueries({ queryKey: ['leave-requests'] });
                        qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
                        qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] });
                    }}
                />
            </div>
        </div>
    );
}
