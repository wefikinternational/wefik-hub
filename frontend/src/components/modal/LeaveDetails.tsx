import React, { useState } from 'react';
import { format } from 'date-fns';
import { Calendar, X, Clock, FileText, ExternalLink } from 'lucide-react';
import { getAvatarUrl, cn } from '@/lib/utils';
import api from '@/lib/api';
import { Button } from '../common/Button';

export function LeaveDetailsModal({ isOpen, leave, onClose, onApprove, onReject, onWithdraw }: { isOpen: boolean; leave: any; onClose: () => void; onApprove?: (id: string) => void; onReject?: (id: string) => void; onWithdraw?: (id: string) => void; }) {
    if (!isOpen || !leave) return null;

    const [downloading, setDownloading] = useState<string | null>(null);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'APPROVED': return 'text-emerald-500 bg-emerald-50 border-emerald-200';
            case 'REJECTED': return 'text-red-500 bg-red-50 border-red-200';
            case 'CANCELLED': return 'text-gray-500 bg-gray-50 border-gray-200';
            default: return 'text-amber-500 bg-amber-50 border-amber-200';
        }
    };

    const handleDownload = async (url: string, name: string) => {
        if (!url) {
            alert('File URL is missing');
            return;
        }

        // External https links open directly; only our own attachment route is fetched
        // with the session. Anything else (e.g. "//host/x") is refused.
        if (/^https?:\/\//i.test(url)) {
            window.open(url, '_blank', 'noopener,noreferrer');
            return;
        }
        if (!url.startsWith('/api/v1/leaves/download?key=')) {
            alert('This attachment link is not valid');
            return;
        }

        // Open a blank tab immediately for local API downloads to prevent popup blockers
        const newWindow = window.open('', '_blank');

        try {
            setDownloading(url);

            // api.ts has baseURL: '/api/v1', so remove leading '/api/v1' if present
            const endpoint = url.startsWith('/api/v1') ? url.replace('/api/v1', '') : url;

            const res = await api.get(endpoint, { responseType: 'blob' });
            // Render only PDFs and images inline; anything else downloads (a text/html blob
            // would run inside this app's origin).
            const served = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
            const contentType = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(served) ? served : 'application/octet-stream';
            const blob = new Blob([res.data], { type: contentType });
            const blobUrl = window.URL.createObjectURL(blob);

            if (newWindow) {
                newWindow.location.href = blobUrl;
            } else {
                window.open(blobUrl, '_blank');
            }
        } catch (e) {
            if (newWindow) newWindow.close();
            alert('Failed to view file');
        } finally {
            setDownloading(null);
        }
    };

    const statusLabel = leave.status.charAt(0).toUpperCase() + leave.status.slice(1).toLowerCase();
    const employeeName = leave.employee
        ? `${leave.employee.firstName} ${leave.employee.lastName}`
        : 'Leave Request';

    return (
        <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[120] p-4 animate-in fade-in duration-200">
            <div className="bg-white animate-scale-up rounded-md  max-w-xl w-full overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300">

                {/* Header */}
                <div className="px-6 py-4 flex items-center justify-between border-b border-gray-100 shrink-0">
                    <h2 className="text-xl font-medium text-gray-800 flex items-center gap-2">
                        Leave Details
                    </h2>
                    <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors text-gray-400 hover:text-gray-700">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="overflow-y-auto scrollbar-none flex-1 px-6 py-6 space-y-6">

                    {/* Employee & Status */}
                    <div className="flex items-start justify-between gap-4">
                        {leave.employee ? (
                            <div className="flex items-center gap-3">
                                <img
                                    src={leave.employee?.profilePhoto || getAvatarUrl(`${leave.employee?.firstName} ${leave.employee?.lastName}`)}
                                    alt={`${leave.employee?.firstName}`}
                                    className="w-10 h-10 rounded-full object-cover shadow-sm border border-gray-100"
                                />
                                <div>
                                    <p className="text-[15px] font-semibold text-gray-900 leading-tight">
                                        {leave.employee?.firstName} {leave.employee?.lastName}
                                    </p>
                                    <p className="text-[13px] text-gray-500 mt-0.5">{leave.employee?.department?.name || 'No Department'}</p>
                                </div>
                            </div>
                        ) : (
                            <div>
                                <p className="text-[13px] font-semibold text-gray-500 mb-0.5">Leave Type</p>
                                <p className="text-[15px] font-medium text-gray-900">{leave.leaveType}</p>
                            </div>
                        )}

                        <div className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12px] font-medium shrink-0", getStatusColor(leave.status))}>
                            {statusLabel}
                        </div>
                    </div>

                    {/* Leave Type for HR view */}
                    {leave.employee && (
                        <div className="flex items-center justify-between py-3 border-b border-gray-100">
                            <span className="text-[14px] text-gray-500">Leave Type</span>
                            <span className="text-[14px] font-medium text-gray-900">{leave.leaveType}</span>
                        </div>
                    )}

                    {/* Dates Grid */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50">
                            <p className="text-[12px] font-medium text-gray-500 mb-1">From</p>
                            <p className="text-[15px] font-semibold text-gray-900">{format(new Date(leave.fromDate), 'dd MMM yyyy')}</p>
                        </div>
                        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50">
                            <p className="text-[12px] font-medium text-gray-500 mb-1">To</p>
                            <p className="text-[15px] font-semibold text-gray-900">{format(new Date(leave.toDate), 'dd MMM yyyy')}</p>
                        </div>
                    </div>

                    {/* Duration */}
                    <div className="flex items-center justify-between py-4 border-b border-gray-100">
                        <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-gray-400" />
                            <span className="text-[14px] text-gray-500">Total Duration</span>
                        </div>
                        <div className="text-right flex items-center gap-2">
                            <span className="text-[15px] font-semibold text-gray-900">
                                {leave.days} {leave.days === 1 ? 'Day' : 'Days'}
                            </span>
                            {leave.isHalfDay && (
                                <span className="bg-amber-100 text-amber-700 text-[11px] font-medium px-2 py-0.5 rounded-full">
                                    Half Day
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Reason */}
                    <div className="space-y-2">
                        <p className="text-[13px] font-medium text-gray-500">Reason</p>
                        <p className="text-[14px] text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
                            {leave.reason || <span className="text-gray-400 italic">No reason provided</span>}
                        </p>
                    </div>

                    {/* Approved By / Rejected By */}
                    {(leave.approvedBy || leave.reviewerName || leave.approvedByUser) && (
                        <div className="flex items-center justify-between py-3 border-t border-b border-gray-100">
                            <span className="text-[14px] text-gray-500">
                                {leave.status === 'REJECTED' ? 'Rejected By' : leave.status === 'APPROVED' ? 'Approved By' : 'Reviewed By'}
                            </span>
                            <div className="text-right">
                                <p className="text-[14px] font-semibold text-gray-900">
                                    {leave.reviewerName || leave.approvedByUser?.name || leave.approvedBy}
                                </p>
                                {(leave.reviewerEmail || leave.approvedByUser?.email) && (
                                    <p className="text-[12px] text-gray-400">
                                        {leave.reviewerEmail || leave.approvedByUser?.email}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Rejection Note */}
                    {(leave.rejectNote || leave.rejectionNote || leave.reject_note) && (
                        <div className="space-y-2">
                            <p className="text-[13px] font-medium text-red-600">Rejection Note</p>
                            <p className="text-[14px] text-red-800 bg-red-50 p-3 rounded-lg border border-red-100">
                                {leave.rejectNote || leave.rejectionNote || leave.reject_note}
                            </p>
                        </div>
                    )}

                    {/* Attachments */}
                    {leave.files && leave.files.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[13px] font-medium text-gray-500">Attachments</p>
                            <div className="grid gap-2">
                                {leave.files.map((file: any, idx: number) => {
                                    const fileUrl = typeof file === 'string'
                                        ? file
                                        : (file?.url || file?.path || file?.link || file?.uri || file?.fileUrl || file?.location || file?.src || file?.href || '');
                                    const fileName = (typeof file === 'object' && file !== null && (file.name || file.fileName || file.originalname || file.title))
                                        ? (file.name || file.fileName || file.originalname || file.title)
                                        : `Attachment ${idx + 1}`;
                                    const fileSize = typeof file === 'object' && file !== null ? file.size : undefined;

                                    return (
                                        <button
                                            key={idx}
                                            onClick={() => handleDownload(fileUrl, fileName)}
                                            disabled={downloading === fileUrl}
                                            className="flex items-center text-left gap-3 p-3 bg-white border border-gray-200 rounded-lg hover:border-brand-300 hover:bg-brand-50 transition-colors group w-full disabled:opacity-50 disabled:cursor-wait overflow-hidden"
                                        >
                                            <FileText className="w-5 h-5 text-gray-400 group-hover:text-brand-500 shrink-0" />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[13px] font-medium text-gray-900 truncate">
                                                    {fileName}
                                                </p>
                                                <p className="text-[12px] text-gray-500">
                                                    {fileSize ? `${(fileSize / 1024).toFixed(1)} KB` : 'Click to view'}
                                                </p>
                                            </div>
                                            <ExternalLink className="w-4 h-4 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                </div>

                {/* Footer */}
                <div className="bg-gray-50/50 p-4 md:px-6 md:py-4 border-t border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
                    <p className="text-[11px] md:text-[12px] text-gray-400 order-2 md:order-1">
                        Submitted on {format(new Date(leave.createdAt), 'dd MMM yyyy, hh:mm a')}
                    </p>
                    <div className="flex flex-row items-center gap-2 md:gap-3 w-full md:w-auto order-1 md:order-2">
                        <Button
                            onClick={onClose}
                            className="flex-1 md:flex-none bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors py-2 md:py-2.5"
                            label='Cancel'
                        />
                        {onWithdraw && leave.status === 'APPROVED' && (
                            <button
                                onClick={() => {
                                    onClose();
                                    onWithdraw(leave.id);
                                }}
                                className="flex-1 md:flex-none px-4 md:px-5 py-2 md:py-2.5 text-sm font-medium bg-white border border-amber-200 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            >
                                Withdraw
                            </button>
                        )}
                        {onReject && (leave.status === 'PENDING' || leave.status === 'APPROVED') && (
                            <Button
                                onClick={() => {
                                    onClose();
                                    onReject(leave.id)
                                }}
                                label='Reject'
                                className='flex-1 md:flex-none bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors py-2 md:py-2.5'
                            />
                        )}
                        {onApprove && leave.status === 'PENDING' && (
                            <Button
                                onClick={() => {
                                    onClose();
                                    onApprove(leave.id);
                                }}
                                label='Approve'
                                className='flex-1 md:flex-none text-white py-2 md:py-2.5'
                            />
                        )}

                    </div>
                </div>

            </div>
        </div>
    );
}
