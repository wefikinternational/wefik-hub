import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { CheckCircle2, Clock, Calendar as CalendarIcon, Gift, MoreHorizontal, Eye } from 'lucide-react';
import { LeaveDetailsModal } from '../modal/LeaveDetails';
import { ConfirmAlertModal } from '../modal/ConfirmAlert';
import { RejectLeave } from '../modal/RejectLeave';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/lib/auth';

function StatCard({ label, value, sub, icon: Icon, color }: any) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4 hover:shadow-md hover:border-gray-300 transition-all duration-300 group">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${color} shadow-md`}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide leading-none">{label}</p>
        <p className="text-xl font-bold text-gray-900 mt-1.5 leading-none">{value}</p>
        {sub && <p className="text-[11px] text-gray-400 mt-1.5">{sub}</p>}
      </div>
    </div>
  );
}

export default function EmployeeTimeOffTab({ employeeId }: { employeeId: string }) {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const { user } = useAuth();
  const [viewLeave, setViewLeave] = useState<any>(null);
  const [confirmApprove, setConfirmApprove] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
  const [rejectModal, setRejectModal] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/leaves/${id}/approve`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-leaves', employeeId] });
      qc.invalidateQueries({ queryKey: ['employee-balances', employeeId] });
      setConfirmApprove({ isOpen: false, id: null });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/leaves/${id}/reject`, { rejectionReason: reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-leaves', employeeId] });
      qc.invalidateQueries({ queryKey: ['employee-balances', employeeId] });
      setRejectModal({ isOpen: false, id: null });
    },
  });

  const { data: leavesData, isLoading: leavesLoading } = useQuery({
    queryKey: ['employee-leaves', employeeId],
    queryFn: () => api.get(`/leaves?employeeId=${employeeId}&limit=100`).then(r => r.data.data || r.data),
  });

  const { data: balances, isLoading: balancesLoading } = useQuery({
    queryKey: ['employee-balances', employeeId],
    queryFn: () => api.get(`/leaves/balances/${employeeId}`).then(r => r.data.data || r.data),
  });

  if (leavesLoading || balancesLoading) {
    return <div className="p-6 animate-pulse bg-white rounded-xl h-64" />;
  }
  // Calculate summaries
  const allocated = balances?.reduce((acc: number, b: any) => acc + (b.entitled || 0), 0) || 0;
  const available = balances?.reduce((acc: number, b: any) => acc + (b.balance || 0), 0) || 0;
  const used = balances?.reduce((acc: number, b: any) => acc + (b.used || 0), 0) || 0;
  const requests = leavesData?.data || leavesData || [];

  const pendingRequests = requests.filter((r: any) => r.status === 'PENDING').length;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED': return <span className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold bg-emerald-50 px-2 py-1 rounded-md w-max"><CheckCircle2 className="w-3.5 h-3.5" /> Approved</span>;
      case 'PENDING': return <span className="flex items-center gap-1.5 text-amber-700 text-xs font-semibold bg-amber-50 px-2 py-1 rounded-md w-max"><Clock className="w-3.5 h-3.5" /> Pending</span>;
      case 'REJECTED': return <span className="flex items-center gap-1.5 text-red-700 text-xs font-semibold bg-red-50 px-2 py-1 rounded-md w-max"><span className="w-1.5 h-1.5 rounded-full bg-red-500" /> Rejected</span>;
      case 'CANCELLED': return <span className="flex items-center gap-1.5 text-gray-700 text-xs font-semibold bg-gray-100 px-2 py-1 rounded-md w-max"><span className="w-1.5 h-1.5 rounded-full bg-gray-500" /> Cancelled</span>;
      default: return null;
    }
  };

  const TableHeader = () => (
    <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
      <tr>
        <th className="px-4 py-3 text-left whitespace-nowrap">Leave Type</th>
        <th className="px-4 py-3 text-left whitespace-nowrap">Duration</th>
        <th className="px-4 py-3 text-left whitespace-nowrap">Date From</th>
        <th className="px-4 py-3 text-left whitespace-nowrap">Date To</th>
        <th className="px-4 py-3 text-left whitespace-nowrap">Notes</th>
        <th className="px-4 py-3 text-left whitespace-nowrap">Added On</th>
        <th className="px-4 py-3 text-center whitespace-nowrap">Action</th>
      </tr>
    </thead>
  );

  const pendingLeaves = requests.filter((r: any) => r.status === 'PENDING');
  const pastLeaves = requests.filter((r: any) => r.status !== 'PENDING');

  return (
    <div className="space-y-8 animate-fade-in">
      {/* <h2 className="text-lg font-bold text-gray-900">About {employeeName || 'employee'} time off</h2> */}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Available"
          value={`${available.toString().padStart(2, '0')} days`}
          sub="To book time off"
          icon={CheckCircle2}
          color="bg-emerald-500"
        />
        <StatCard
          label="Pending"
          value={`${pendingRequests} reqs`}
          sub="Awaiting admin approval"
          icon={Clock}
          color="bg-amber-500"
        />
        <StatCard
          label="Allocated"
          value={`${allocated} days`}
          sub="Total annual allowance"
          icon={CalendarIcon}
          color="bg-brand-500"
        />
        <StatCard
          label="Used"
          value={`${used} days`}
          sub="Leaves taken this year"
          icon={CalendarIcon}
          color="bg-violet-500"
        />
      </div>

      {/* Leave Balances by Type */}
      {Array.isArray(balances) && balances.length > 0 && (
        <div>
          <h2 className="text-base font-bold text-gray-900 mb-3">Leave Balances by Type</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {balances.map((b: any) => {
              const entitled = b.entitled || 0;
              const usedDays = b.used || 0;
              const balanceDays = b.balance || 0;
              const usedPercent = entitled > 0 ? Math.min(100, Math.round((usedDays / entitled) * 100)) : 0;
              const leaveTypeName = b.leaveType || b.policy?.leaveType || 'Leave';

              return (
                <div key={b.id || leaveTypeName} className="bg-white rounded-xl border border-gray-200 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-gray-900 text-sm truncate">{leaveTypeName}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${balanceDays > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                      {balanceDays} left
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1 my-2">
                    <span className="text-2xl font-extrabold text-gray-900">{balanceDays}</span>
                    <span className="text-xs text-gray-400 font-medium">/ {entitled} days</span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden mb-2">
                    <div
                      className={`h-full rounded-full ${usedPercent > 80 ? 'bg-amber-500' : 'bg-brand-600'}`}
                      style={{ width: `${usedPercent}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-gray-400 font-medium">
                    <span>Used: {usedDays} d</span>
                    <span>Entitled: {entitled} d</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Requested time off */}
      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-4">Requested time off</h2>
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <TableHeader />
              <tbody className="divide-y divide-gray-100">
                {pendingLeaves.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No pending requests</td></tr>
                ) : (
                  pendingLeaves.map((r: any) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">{r.leaveType?.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r.days} day{r.days > 1 ? 's' : ''}{r.isHalfDay ? ', 4 hours' : ''}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.fromDate)}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.toDate)}</td>
                      <td className="px-4 py-3 text-gray-500 max-w-[200px] truncate">{r.reason || '-'}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                      <td className="px-4 py-3 text-center relative whitespace-nowrap">
                        <button
                          onClick={() => setOpenMenuId(openMenuId === r.id ? null : r.id)}
                          className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100"
                        >
                          <MoreHorizontal className="w-5 h-5 mx-auto" />
                        </button>
                        {openMenuId === r.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setOpenMenuId(null)} />
                            <div className="absolute right-8 top-10 mt-1 w-32 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20">
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setViewLeave(r);
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                              >
                                <Eye className="w-4 h-4 text-gray-400" /> View
                              </button>
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-gray-50/50 border-t border-gray-100 text-xs text-gray-500">
            {pendingLeaves.length} records
          </div>
        </div>
      </div>

      {/* Time off summary */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-900">Time off summary</h2>
          <button className="flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
            Filter
          </button>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Leave Type</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Duration</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Date From</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Date To</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Notes</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Added On</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pastLeaves.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No past requests</td></tr>
                ) : (
                  pastLeaves.map((r: any) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap">{getStatusBadge(r.status)}</td>
                      <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">{r.leaveType?.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r.days} day{r.days > 1 ? 's' : ''}{r.isHalfDay ? ', 4 hours' : ''}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.fromDate)}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.toDate)}</td>
                      <td className="px-4 py-3 text-gray-500 max-w-[200px] truncate">{r.reason || '-'}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                      <td className="px-4 py-3 text-center relative whitespace-nowrap">
                        <button
                          onClick={() => setOpenMenuId(openMenuId === r.id ? null : r.id)}
                          className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100"
                        >
                          <MoreHorizontal className="w-5 h-5 mx-auto" />
                        </button>
                        {openMenuId === r.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setOpenMenuId(null)} />
                            <div className="absolute right-8 top-10 mt-1 w-32 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20">
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setViewLeave(r);
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                              >
                                <Eye className="w-4 h-4 text-gray-400" /> View
                              </button>
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-gray-50/50 border-t border-gray-100 text-xs text-gray-500">
            {pastLeaves.length} records
          </div>
        </div>
      </div>

      {/* Modals */}
      <LeaveDetailsModal
        isOpen={!!viewLeave}
        leave={viewLeave}
        onClose={() => setViewLeave(null)}
        onApprove={hasPermission('leaves:approve') && user?.employeeId !== employeeId ? (id) => setConfirmApprove({ isOpen: true, id }) : undefined}
        onReject={hasPermission('leaves:approve') && user?.employeeId !== employeeId ? (id) => setRejectModal({ isOpen: true, id }) : undefined}
      />

      <ConfirmAlertModal
        isOpen={confirmApprove.isOpen}
        title="Approve Leave"
        message="Are you sure you want to approve this leave request?"
        icon={<CheckCircle2 className="w-6 h-6 text-emerald-600" />}
        confirmText="Approve Leave"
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
        onSubmit={(reason) => {
          if (rejectModal.id) {
            rejectMutation.mutate({ id: rejectModal.id, reason });
          }
        }}
        onClose={() => setRejectModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
