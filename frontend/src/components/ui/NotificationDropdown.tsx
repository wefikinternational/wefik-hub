'use client';

import { useState, useRef, useEffect } from 'react';
import { Bell, Check, X, Clock, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { useRouter } from 'next/navigation';
import { getAvatarUrl } from '@/lib/utils';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { announce } from '@/lib/announce';

interface Notification {
    id: string;
    title: string;
    message: string;
    type: string;
    link: string | null;
    avatar?: string;
    isRead: boolean;
    createdAt: string;
}

export default function NotificationDropdown() {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const router = useRouter();
    const queryClient = useQueryClient();

    const { data } = useQuery<{ data: Notification[]; unreadCount: number }>({
        queryKey: ['notifications'],
        queryFn: async () => {
            const res = await api.get('/notifications?limit=20');
            return res.data;
        },
        refetchInterval: 30000, // Refetch every 30 seconds
    });

    const notifications = data?.data || [];
    const unreadCount = data?.unreadCount || 0;
    const role = useAuth().user?.role;
    // Also when the live line is down: what is new in the list is shown once.
    useEffect(() => { for (const n of [...(data?.data ?? [])].reverse()) announce(n, role === 'ORG_ADMIN' || role === 'HR_MANAGER', link => router.push(link)); }, [data, role, router]);

    const markAsRead = useMutation({
        mutationFn: async (id: string) => api.put(`/notifications/${id}/read`),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    });

    const markAllAsRead = useMutation({
        mutationFn: async () => api.put('/notifications/read-all'),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    });

    const deleteNotification = useMutation({
        mutationFn: async (id: string) => api.delete(`/notifications/${id}`),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    });

    const clearAllNotifications = useMutation({
        mutationFn: async () => api.delete('/notifications/clear-all'),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    });

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleNotificationClick = (notification: Notification) => {
        if (!notification.isRead) {
            markAsRead.mutate(notification.id);
        }
        setIsOpen(false);
        if (notification.link) {
            router.push(notification.link);
        } else {
            router.push('/dashboard');
        }
    };

    const handleToggle = () => {
        if (window.innerWidth < 1024) {
            router.push('/notifications');
        } else {
            setIsOpen(!isOpen);
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={handleToggle}
                aria-label="Notifications" className="relative grid h-11 w-11 place-items-center rounded-full text-fg-2 transition-colors hover:bg-surface-3"
            >
                <Bell className="h-[21px] w-[21px]" strokeWidth={1.8} />
                {unreadCount > 0 && (
                    <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 text-2xs font-semibold text-white bg-brand-600 border-2 border-canvas flex items-center justify-center rounded-full leading-none">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-2 w-md max-w-[calc(100vw-24px)] rounded-2xl bg-surface shadow-xl max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto z-[120] animate-scale-up origin-top-right overflow-hidden flex flex-col max-h-[500px]">
                    <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-surface shrink-0">
                        <h3 className="font-semibold text-fg">New notifications</h3>
                        <div className="flex items-center gap-3 text-xs">
                            {unreadCount > 0 && (
                                <button
                                    onClick={() => markAllAsRead.mutate()}
                                    disabled={markAllAsRead.isPending}
                                    className="text-fg-muted hover:text-blue-600 transition-colors disabled:opacity-50"
                                >
                                    Mark all as read
                                </button>
                            )}
                            {notifications.length > 0 && (
                                <button
                                    onClick={() => {
                                        if (confirm('Are you sure you want to clear all notifications?')) {
                                            clearAllNotifications.mutate();
                                        }
                                    }}
                                    disabled={clearAllNotifications.isPending}
                                    className="text-fg-muted hover:text-red-600 transition-colors disabled:opacity-50"
                                >
                                    Clear all
                                </button>
                            )}
                            <button
                                onClick={() => {
                                    setIsOpen(false);
                                    router.push('/notifications');
                                }}
                                className="text-fg-muted hover:text-blue-600 transition-colors font-medium"
                            >
                                Show All
                            </button>
                        </div>
                    </div>

                    <div className="overflow-y-auto max-h-80 scrollbar-none flex-1">
                        {notifications.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-fg-muted">
                                No notifications yet.
                            </div>
                        ) : (
                            <div className="flex flex-col">
                                {notifications?.slice(0, 5).map((notif) => (
                                    <div
                                        key={notif.id}
                                        onClick={() => handleNotificationClick(notif)}
                                        className={`px-4 py-3 border-b border-line cursor-pointer transition-colors flex gap-3 ${notif.isRead ? 'bg-surface hover:bg-surface-2' : 'bg-blue-50/50 hover:bg-blue-50'}`}
                                    >
                                        {/* Render a default avatar for the notification. In a real app, this might be the sender's avatar. */}
                                        <div className="shrink-0 pt-1">
                                            {notif.avatar ? (
                                                <img
                                                    src={notif.avatar.startsWith('/') || notif.avatar.startsWith('http') ? notif.avatar : getAvatarUrl(notif.avatar)}
                                                    alt="Avatar"
                                                    className="w-10 h-10 rounded-full object-cover shadow-sm"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-500 to-brand-600 flex items-center justify-center text-white shadow-sm overflow-hidden">
                                                    <Bell className="w-4 h-4" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-sm ${notif.isRead ? 'text-fg-2' : 'text-fg font-medium'} truncate`}>
                                                {notif.title}
                                            </p>
                                            <p className="text-xs text-fg-muted line-clamp-1 mt-0.5">{notif.message}</p>
                                            <p className="text-2xs text-fg-subtle mt-1 tracking-wider font-medium">
                                                {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                                            </p>
                                        </div>
                                        <div className="shrink-0 flex items-center gap-1.5 pl-1">
                                            {!notif.isRead && (
                                                <div className="w-2 h-2 rounded-full bg-blue-600" />
                                            )}
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    deleteNotification.mutate(notif.id);
                                                }}
                                                className="p-1 text-fg-subtle hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                                                title="Delete notification"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="px-4 py-2 bg-surface-2 border-t border-line text-center shrink-0">
                        <button
                            onClick={() => {
                                setIsOpen(false);
                                router.push('/notifications');
                            }}
                            className="text-xs font-medium text-fg-muted hover:text-fg-2"
                        >
                            Show All
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
