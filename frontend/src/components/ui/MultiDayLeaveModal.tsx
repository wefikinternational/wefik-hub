import React, { useState, useEffect } from 'react';
import { format, addDays, differenceInCalendarDays } from 'date-fns';
import { X, Check, X as XIcon, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MultiDayLeaveModalProps {
  isOpen: boolean;
  leave: any;
  onClose: () => void;
  isHR?: boolean;
  onSave?: (dayStatuses: Record<string, 'APPROVED' | 'REJECTED' | 'PENDING'>) => void;
  isSaving?: boolean;
}

export function MultiDayLeaveModal(props: MultiDayLeaveModalProps) {
  if (!props.isOpen || !props.leave) return null;
  return <MultiDayLeaveModalInner {...props} />;
}

function MultiDayLeaveModalInner({ isOpen, leave, onClose, isHR, onSave, isSaving }: MultiDayLeaveModalProps) {

  const employeeName = leave.employee
    ? `${leave.employee.firstName} ${leave.employee.lastName}`
    : 'Unknown Employee';

  // Calculate days list
  const startDate = new Date(leave.fromDate);
  const endDate = new Date(leave.toDate);
  const totalDays = differenceInCalendarDays(endDate, startDate) + 1;

  const dates = Array.from({ length: Math.max(0, totalDays) }).map((_, i) => addDays(startDate, i));

  // Determine Paid / Unpaid tag based on leaveType (this is an approximation for UI)
  const isUnpaid = leave.leaveType.toLowerCase().includes('unpaid') || leave.leaveType.toLowerCase() === 'lwp';

  // State to hold pending status changes
  const [statuses, setStatuses] = useState<Record<string, 'APPROVED' | 'REJECTED' | 'PENDING'>>({});

  useEffect(() => {
    if (isOpen && leave) {
      const initial: Record<string, any> = {};
      dates.forEach(d => {
        const dateStr = d.toISOString().split('T')[0];
        initial[dateStr] = leave.dayStatuses?.[dateStr] || leave.status || 'PENDING';
      });
      setStatuses(initial);
    }
  }, [isOpen, leave]);

  const handleStatusChange = (dateStr: string, status: 'APPROVED' | 'REJECTED') => {
    if (!isHR || leave.status !== 'PENDING') return;
    setStatuses(prev => ({ ...prev, [dateStr]: status }));
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'APPROVED': return 'text-emerald-500 bg-emerald-50 border-emerald-200';
      case 'REJECTED': return 'text-red-500 bg-red-50 border-red-200';
      case 'CANCELLED': return 'text-fg-muted bg-surface-2 border-line';
      default: return 'text-amber-500 bg-amber-50 border-amber-200';
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[120] p-4">
      <div className="bg-surface rounded-lg shadow-2xl max-w-4xl w-full overflow-hidden flex flex-col max-h-[85vh] border border-line shadow-xs">

        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-line shrink-0">
          <h2 className="text-xl font-medium text-fg">
            Total Leave ( {employeeName} )
          </h2>
          <button onClick={onClose} className="p-1.5 hover:bg-surface-3 rounded-lg transition-colors text-fg-subtle hover:text-fg-2">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Table */}
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-sm text-left">
            <thead className="bg-surface border-b border-line sticky top-0 z-10">
              <tr>
                <th className="px-6 py-4 text-[13px] font-semibold text-fg-subtle">Leave Date</th>
                <th className="px-6 py-4 text-[13px] font-semibold text-fg-subtle">Leave Type</th>
                <th className="px-6 py-4 text-[13px] font-semibold text-fg-subtle">Paid</th>
                <th className="px-6 py-4 text-[13px] font-semibold text-fg-subtle">Status</th>
                {isHR && leave.status === 'PENDING' ? (
                  <th className="px-6 py-4 text-[13px] font-semibold text-fg-subtle text-right">Action</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {dates.map((date, idx) => (
                <tr key={idx} className="hover:bg-surface-2/50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="text-[13px] text-fg-2">{format(date, 'EEE dd MMM yyyy')}</p>
                    <p className="text-fg-muted text-[13px] mt-0.5">({format(date, 'EEEE')})</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-600 text-white text-[11px] font-semibold">
                      {leave.leaveType}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold",
                      isUnpaid ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
                    )}>
                      {isUnpaid ? 'Unpaid' : 'Paid'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12px] font-medium", getStatusColor(statuses[date.toISOString().split('T')[0]] || 'PENDING'))}>
                      {(() => {
                        const st = statuses[date.toISOString().split('T')[0]] || 'PENDING';
                        return st.charAt(0) + st.slice(1).toLowerCase();
                      })()}
                    </div>
                  </td>
                  {isHR && leave.status === 'PENDING' ? (
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleStatusChange(date.toISOString().split('T')[0], 'APPROVED')}
                          className={cn("p-1.5 rounded-lg border transition-all",
                            statuses[date.toISOString().split('T')[0]] === 'APPROVED'
                              ? "bg-emerald-500 border-emerald-600 text-white shadow-inner"
                              : "bg-surface border-line text-fg-subtle hover:text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50"
                          )}
                          title="Approve Day"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleStatusChange(date.toISOString().split('T')[0], 'REJECTED')}
                          className={cn("p-1.5 rounded-lg border transition-all",
                            statuses[date.toISOString().split('T')[0]] === 'REJECTED'
                              ? "bg-red-500 border-red-600 text-white shadow-inner"
                              : "bg-surface border-line text-fg-subtle hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                          )}
                          title="Reject Day"
                        >
                          <XIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-line flex justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 cursor-pointer text-sm text-fg-2 hover:text-fg transition-colors"
          >
            Cancel
          </button>
          {isHR && leave.status === 'PENDING' ? (
            <button
              onClick={() => onSave?.(statuses)}
              disabled={isSaving}
              className="px-6 py-2 text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Status
            </button>
          ) : null}
        </div>

      </div>
    </div>
  );
}
