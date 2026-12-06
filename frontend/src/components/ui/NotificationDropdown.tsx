'use client';

import { useState, useRef, useEffect } from 'react';
import { Bell, Check, X, Clock, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { useRouter } from 'next/navigation';
import { getAvatarUrl } from '@/lib/utils';
import api from '@/lib/api';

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
                className="relative p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
            >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                    <span className="absolute top-0 right-0 min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-red-500 border-2 border-white flex items-center justify-center rounded-full leading-none">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-2 w-md bg-white rounded-md border border-gray-100 z-[120] animate-in fade-in zoom-in-95 origin-top-right overflow-hidden flex flex-col max-h-[500px]">
                    <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
                        <h3 className="font-bold text-gray-900">New notifications</h3>
                        <div className="flex items-center gap-3 text-xs">
                            {unreadCount > 0 && (
                                <button
                                    onClick={() => markAllAsRead.mutate()}
                                    disabled={markAllAsRead.isPending}
                                    className="text-gray-500 hover:text-blue-600 transition-colors disabled:opacity-50"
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
                                    className="text-gray-500 hover:text-red-600 transition-colors disabled:opacity-50"
                                >
                                    Clear all
                                </button>
                            )}
                            <button
                                onClick={() => {
                                    setIsOpen(false);
                                    router.push('/notifications');
                                }}
                                className="text-gray-500 hover:text-blue-600 transition-colors font-medium"
                            >
                                Show All
                            </button>
                        </div>
                    </div>

                    <div className="overflow-y-auto max-h-80 scrollbar-none flex-1">
                        {notifications.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-gray-500">
                                No notifications yet.
                            </div>
                        ) : (
                            <div className="flex flex-col">
                                {notifications?.slice(0, 5).map((notif) => (
                                    <div
                                        key={notif.id}
                                        onClick={() => handleNotificationClick(notif)}
                                        className={`px-4 py-3 border-b border-gray-50 cursor-pointer transition-colors flex gap-3 ${notif.isRead ? 'bg-white hover:bg-gray-50' : 'bg-blue-50/50 hover:bg-blue-50'}`}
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
                                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center text-white shadow-sm overflow-hidden">
                                                    <Bell className="w-4 h-4" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-sm ${notif.isRead ? 'text-gray-600' : 'text-gray-900 font-medium'} truncate`}>
                                                {notif.title}
                                            </p>
                                            <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{notif.message}</p>
                                            <p className="text-[10px] text-gray-400 mt-1 uppercase tracking-wider font-medium">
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
                                                className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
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
                    <div className="px-4 py-2 bg-gray-50 border-t border-gray-100 text-center shrink-0">
                        <button
                            onClick={() => {
                                setIsOpen(false);
                                router.push('/notifications');
                            }}
                            className="text-xs font-medium text-gray-500 hover:text-gray-700"
                        >
                            Show All
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
