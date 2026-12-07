'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Clock, Trash2 } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { useRouter } from 'next/navigation';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { toast } from 'sonner';
import { getAvatarUrl } from '@/lib/utils';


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

export default function NotificationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [expandedNotifs, setExpandedNotifs] = useState<Set<string>>(new Set());

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedNotifs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const { data, isLoading } = useQuery<{ data: Notification[]; meta: { total: number } }>({
    queryKey: ['notifications', 'page'],
    queryFn: async () => {
      const res = await api.get('/notifications?limit=100'); // Fetching a good amount for the page
      return res.data;
    },
  });

  const notifications = data?.data || [];

  const markAsRead = useMutation({
    mutationFn: async (id: string) => api.put(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const deleteNotification = useMutation({
    mutationFn: async (id: string) => api.delete(`/notifications/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Notification deleted');
    },
  });

  const markAllAsRead = useMutation({
    mutationFn: async () => api.put('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
    },
  });

  const clearAllNotifications = useMutation({
    mutationFn: async () => api.delete('/notifications/clear-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications cleared');
    },
  });

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsRead.mutate(notification.id);
    }
    if (notification.link) {
      router.push(notification.link);
    } else {
      router.push('/dashboard');
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-surface-2">
      <Topbar title="Notifications" />

      <main className="flex-1 p-0 sm:p-6 md:p-8 w-full">
        <div className="bg-surface rounded-md overflow-hidden border border-line shadow-xs">
          {notifications.length > 0 && (
            <div className="border-b border-line flex justify-between items-center px-4 sm:px-6 lg:px-8 py-3 bg-surface-2/50">
              <span className="text-sm font-medium text-fg-2">Recent Notifications</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => markAllAsRead.mutate()}
                  disabled={markAllAsRead.isPending}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-blue-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  {markAllAsRead.isPending ? 'Marking...' : 'Mark all as read'}
                </button>
                <button 
                  onClick={() => {
                    if (confirm('Are you sure you want to clear all notifications?')) {
                      clearAllNotifications.mutate();
                    }
                  }}
                  disabled={clearAllNotifications.isPending}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {clearAllNotifications.isPending ? 'Clearing...' : 'Clear All'}
                </button>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="p-8 text-center text-fg-muted font-medium">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="px-6 py-12 md:py-16 text-center flex flex-col items-center">
              <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mb-4">
                <Bell className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-semibold text-fg mb-1">All caught up!</h3>
              <p className="text-fg-muted">You don't have any notifications right now.</p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  className={`px-4 sm:px-6 lg:px-8 py-4 flex gap-3 sm:gap-4 cursor-pointer transition-colors ${notif.isRead ? 'bg-surface hover:bg-surface-2' : 'bg-brand-50/40 hover:bg-brand-50/70'}`}
                >
                  <div className="shrink-0 pt-1">
                    {notif.avatar ? (
                      <img
                        src={notif.avatar.startsWith('/') || notif.avatar.startsWith('http') ? notif.avatar : getAvatarUrl(notif.avatar)}
                        alt="Avatar"
                        className="w-10 h-10 rounded-md object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-md bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center text-white shadow-sm overflow-hidden">
                        <Bell className="w-4 h-4" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start">
                      <p className={`text-xs font-semibold ${notif.isRead ? 'text-fg-2' : 'text-fg'}`}>
                        {notif.title}
                      </p>
                      <div className="flex items-center text-xs text-fg-subtle whitespace-nowrap shrink-0 pt-0.5">
                        <Clock className="w-3.5 h-3.5 mr-1" />

                        {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                      </div>
                    </div>
                    <div className="mt-1">
                      <p className={`text-[11px] ${notif.isRead ? 'text-fg-muted' : 'text-fg-2'} ${!expandedNotifs.has(notif.id) && notif.message.length > 150 ? 'line-clamp-2' : ''}`}>
                        {notif.message}
                      </p>
                      {notif.message.length > 150 && (
                        <button
                          onClick={(e) => toggleExpand(notif.id, e)}
                          className="text-[10px] text-blue-600 hover:text-blue-800 font-medium mt-0.5"
                        >
                          {expandedNotifs.has(notif.id) ? 'View less' : 'View all'}
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-fg-subtle mt-1">
                      {format(new Date(notif.createdAt), 'MMM d, yyyy h:mm a')}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-center gap-2 pl-2">
                    {!notif.isRead && (
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-600 shadow-sm" />
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification.mutate(notif.id);
                      }}
                      className="p-1.5 text-fg-subtle hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                      title="Delete notification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
