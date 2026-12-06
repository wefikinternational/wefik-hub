'use client';
import { useState, useMemo } from 'react';
import { Plus, Trash2, X, Check, Info, Loader2, FileText, AlertTriangle, Calendar, User, Users, ChevronRight } from 'lucide-react';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from 'sonner';
import { ConfirmAlertModal } from '../modal/ConfirmAlert';
import { Button } from '../common/Button';
import AddNoticeModal from '../modal/AddNoticeModal';

export default function DashboardNotices({ notices, isManager, className = '' }: { notices: any[], isManager: boolean, className?: string }) {
    const qc = useQueryClient();
    const [isAdding, setIsAdding] = useState(false);
    const [selectedNotice, setSelectedNotice] = useState<any>(null);
    const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [localReadNotices, setLocalReadNotices] = useState<Set<string>>(new Set());

    const unreadCount = useMemo(() => notices.filter(n => !n.isRead && !localReadNotices.has(n.id)).length, [notices, localReadNotices]);

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            await api.delete(`/dashboard/announcements/${id}`);
        },
        onSuccess: () => {
            toast.success('Notice deleted');
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] });
            qc.invalidateQueries({ queryKey: ['employee-stats-dash'] });
            setDeleteModal({ isOpen: false, id: null });
        },
        onError: () => {
            toast.error('Failed to delete notice');
            setDeleteModal({ isOpen: false, id: null });
        }
    });

    const markAsReadMutation = useMutation({
        mutationFn: async (id: string) => {
            await api.post(`/dashboard/announcements/${id}/read`);
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] });
            qc.invalidateQueries({ queryKey: ['employee-stats-dash'] });
        },
        onError: (err: any) => {
            console.error('markAsRead error:', err);
            toast.error(err.response?.data?.message || 'Failed to mark notice as read. Please try again.');
        }
    });

    const handleNoticeClick = (n: any) => {
        setSelectedNotice(n);
        if (!n.isRead && !localReadNotices.has(n.id)) {
            setLocalReadNotices(prev => new Set(prev).add(n.id));
            markAsReadMutation.mutate(n.id);
        }
    };

    return (
        <>
            <div className={`bg-white max-h-[400px] flex flex-col overflow-hidden rounded-md ${className}`}>
                <div className="px-4 py-3 md:px-6 md:py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex flex-col sm:flex-row justify-between sm:items-center gap-3 sm:gap-0">
                    <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-violet-500 shrink-0" />
                        <h2 className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">All Notices</h2>
                        {unreadCount > 0 && (
                            <span className="ml-2 bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                {unreadCount} New
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-3 self-end sm:self-auto">
                        <span className="text-[10px] md:text-xs font-semibold text-gray-500">{notices.length} Notices</span>
                        {isManager && (
                            <Button
                                onClick={() => setIsAdding(true)}
                                icon={<Plus className="w-4 h-4" />}
                                label="Post Notice"
                                className="!bg-brand-600 text-white text-xs hover:!bg-brand-700 py-1 px-2.5 font-medium rounded-md shadow-2xs"
                            />
                        )}
                    </div>
                </div>

                <div className="p-3 md:p-4 overflow-y-auto space-y-2 flex-1 scrollbar-none">
                    {notices.length === 0 ? (
                        <div className="text-center py-8 text-gray-400">
                            <Info className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            <p className="text-sm font-medium">No notices posted yet</p>
                        </div>
                    ) : (
                        notices.map((n) => {
                            const isRead = n.isRead || localReadNotices.has(n.id);
                            return (
                                <div
                                    key={n.id}
                                    onClick={() => handleNoticeClick(n)}
                                    className={`group border rounded-lg p-3 md:p-4 transition-all duration-200 cursor-pointer relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${!isRead
                                        ? 'bg-gradient-to-r from-violet-50/50 to-white border-violet-200 shadow-2xs hover:border-violet-300'
                                        : 'bg-white border-gray-100 hover:border-gray-200 hover:bg-gray-50/50'
                                        }`}
                                >
                                    <div className="flex items-start gap-3 flex-1 min-w-0">
                                        <div className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0 border ${n.type === 'ALERT' ? 'bg-rose-50 border-rose-100 text-rose-600' :
                                            n.type === 'HOLIDAY' ? 'bg-amber-50 border-amber-100 text-amber-600' :
                                                n.type === 'POLICY' ? 'bg-blue-50 border-blue-100 text-blue-600' :
                                                    'bg-violet-50 border-violet-100 text-violet-600'
                                            }`}>
                                            <span className="text-[9px] font-bold uppercase leading-none opacity-75">
                                                {new Date(n.createdAt || n.date).toLocaleString('default', { month: 'short' })}
                                            </span>
                                            <span className="text-xs font-bold leading-none mt-0.5">
                                                {new Date(n.createdAt || n.date).getDate().toString().padStart(2, '0')}
                                            </span>
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${n.type === 'ALERT' ? 'bg-rose-100 text-rose-700' :
                                                    n.type === 'HOLIDAY' ? 'bg-amber-100 text-amber-700' :
                                                        n.type === 'POLICY' ? 'bg-blue-100 text-blue-700' :
                                                            'bg-violet-100 text-violet-700'
                                                    }`}>
                                                    {n.type || 'INFO'}
                                                </span>
                                                {!isRead && (
                                                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" title="Unread" />
                                                )}
                                                <span className="text-[10px] text-gray-400">
                                                    {new Date(n.createdAt || n.date).getFullYear()}
                                                </span>
                                            </div>
                                            <h3 className={`text-xs md:text-sm font-semibold truncate ${!isRead ? 'text-gray-900 font-bold' : 'text-gray-700'}`}>
                                                {n.title}
                                            </h3>
                                            {n.message && (
                                                <p className="text-[11px] md:text-xs text-gray-500 line-clamp-1 mt-0.5">
                                                    {n.message}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                                        {isManager && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setDeleteModal({ isOpen: true, id: n.id });
                                                }}
                                                className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors opacity-0 group-hover:opacity-100"
                                                title="Delete notice"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-600 group-hover:translate-x-0.5 transition-all" />
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Confirm Delete Modal */}
            <ConfirmAlertModal
                isOpen={deleteModal.isOpen}
                title="Delete Notice"
                message="Are you sure you want to delete this notice? This action cannot be undone."
                icon={<Trash2 className="w-8 h-8 text-rose-500" />}
                confirmText="Delete"
                danger={true}
                isLoading={deleteMutation.isPending}
                onConfirm={() => deleteModal.id && deleteMutation.mutate(deleteModal.id)}
                onCancel={() => setDeleteModal({ isOpen: false, id: null })}
            />

            {/* Notice Details Modal */}
            {selectedNotice && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4 animate-in fade-in duration-200" onClick={() => setSelectedNotice(null)}>
                    <div className="bg-white rounded-md animate-scale-up w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
                        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white">
                            <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${selectedNotice.type === 'ALERT' ? 'bg-rose-100 text-rose-700' :
                                    selectedNotice.type === 'HOLIDAY' ? 'bg-amber-100 text-amber-700' :
                                        selectedNotice.type === 'POLICY' ? 'bg-blue-100 text-blue-700' :
                                            'bg-violet-100 text-violet-700'
                                    }`}>
                                    {selectedNotice.type || 'INFO'}
                                </span>
                                <span className="text-xs text-gray-400">
                                    {new Date(selectedNotice.createdAt || selectedNotice.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                </span>
                            </div>
                            <button onClick={() => setSelectedNotice(null)} className="p-1 text-gray-400 hover:text-gray-600 rounded-lg transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto space-y-4">
                            <h2 className="text-lg font-bold text-gray-900 leading-snug">
                                {selectedNotice.title}
                            </h2>
                            {selectedNotice.message ? (
                                <div className="text-sm text-gray-600 whitespace-pre-wrap leading-relaxed bg-gray-50/50 p-4 rounded-lg border border-gray-100">
                                    {selectedNotice.message}
                                </div>
                            ) : (
                                <p className="text-sm text-gray-400 italic">No additional details provided.</p>
                            )}
                        </div>
                        <div className="px-6 py-3 bg-gray-50 border-t border-gray-100 flex justify-end">
                            <Button
                                onClick={() => setSelectedNotice(null)}
                                label="Close"
                                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-none shadow-none text-sm font-semibold px-5"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Use modular Add Notice Modal */}
            {isAdding && (
                <AddNoticeModal onClose={() => setIsAdding(false)} />
            )}
        </>
    );
}
