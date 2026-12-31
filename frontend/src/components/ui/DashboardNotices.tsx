'use client';
import { useState, useMemo } from 'react';
import { Trash2, X } from 'lucide-react';
import { format } from 'date-fns';
import { Btn, Panel } from '@/components/ui/primitives';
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
            <Panel className={className} title={<>Notices{unreadCount > 0 && <span className="ml-2 inline-flex h-6 items-center rounded-full bg-pick px-2.5 align-middle text-[13px] font-medium text-on-pick">{unreadCount} new</span>}</>}
                action={isManager && <Btn size="sm" variant="secondary" onClick={() => setIsAdding(true)}>Post a notice</Btn>}>
                {notices.length === 0 ? <p className="text-[15px] text-fg-muted">No notices yet.</p> : (
                    <ul className="-mx-3 max-h-96 overflow-y-auto">
                        {notices.map((n) => {
                            const isRead = n.isRead || localReadNotices.has(n.id);
                            return (
                                <li key={n.id} className="group flex items-center rounded-xl transition-colors hover:bg-surface-2">
                                    <button onClick={() => handleNoticeClick(n)} className="flex min-w-0 flex-1 items-start gap-3 px-3 py-2.5 text-left">
                                        <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${isRead ? 'bg-transparent' : 'bg-brand-500'}`} aria-label={isRead ? undefined : 'New'} />
                                        <span className="min-w-0 flex-1">
                                            <span className={`block truncate text-[15px] text-fg ${isRead ? 'font-medium' : 'font-semibold'}`}>{n.title}</span>
                                            {n.message && <span className="line-clamp-1 text-[14px] text-fg-muted">{n.message}</span>}
                                        </span>
                                        <span className="shrink-0 text-[14px] text-fg-muted">{format(new Date(n.createdAt || n.date), 'd MMM')}</span>
                                    </button>
                                    {isManager && (
                                        <button onClick={() => setDeleteModal({ isOpen: true, id: n.id })} aria-label={`Delete notice: ${n.title}`} title="Delete"
                                            className="mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg-subtle transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"><Trash2 className="h-[18px] w-[18px]" /></button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Panel>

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
                    <div className="bg-surface rounded-3xl animate-scale-up w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200 border border-line" onClick={e => e.stopPropagation()}>
                        <div className="px-6 py-4 border-b border-line flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full tracking-wider ${selectedNotice.type === 'ALERT' ? 'bg-rose-100 text-rose-700' :
                                    selectedNotice.type === 'HOLIDAY' ? 'bg-amber-100 text-amber-700' :
                                        selectedNotice.type === 'POLICY' ? 'bg-blue-100 text-blue-700' :
                                            'bg-violet-100 text-violet-700'
                                    }`}>
                                    {selectedNotice.type || 'INFO'}
                                </span>
                                <span className="text-xs text-fg-subtle">
                                    {new Date(selectedNotice.createdAt || selectedNotice.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                </span>
                            </div>
                            <button onClick={() => setSelectedNotice(null)} className="p-1 text-fg-subtle hover:text-fg-2 rounded-lg transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto space-y-4">
                            <h2 className="text-lg font-semibold text-fg leading-snug">
                                {selectedNotice.title}
                            </h2>
                            {selectedNotice.message ? (
                                <div className="text-sm text-fg-2 whitespace-pre-wrap leading-relaxed bg-surface-2/50 p-4 rounded-lg border border-line">
                                    {selectedNotice.message}
                                </div>
                            ) : (
                                <p className="text-sm text-fg-subtle italic">No additional details provided.</p>
                            )}
                        </div>
                        <div className="px-6 py-3 bg-surface-2 border-t border-line flex justify-end">
                            <Button
                                onClick={() => setSelectedNotice(null)}
                                label="Close"
                                variant="secondary"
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
