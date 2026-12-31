'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { announce } from '@/lib/announce';
import { useQueryClient } from '@tanstack/react-query';
import { CLOCK_KEYS } from '@/components/clock/useClock';

interface SocketContextProps {
  socket: Socket | null;
}

const SocketContext = createContext<SocketContextProps>({ socket: null });

export const useSocket = () => useContext(SocketContext);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const queryClient = useQueryClient();
  const router = useRouter(), role = useAuth().user?.role;
  const tell = useRef<(n: any) => void>(() => {});
  tell.current = n => announce(n, role === 'ORG_ADMIN' || role === 'HR_MANAGER', link => router.push(link));

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    
    if (!token) return;

    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    
    // Connect to the backend. `auth` is a function so every (re)connect sends the
    // current token: after a refresh or a new sign-in, not the one from page load.
    let loggedOut = false;
    let retries = 0;
    const socketInstance = io(backendUrl, {
      auth: (cb) => cb({ token: localStorage.getItem('accessToken') }),
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      retries = 0;
      console.log('Connected to socket server');
    });

    socketInstance.on('newNotification', (notification: any) => {
      tell.current(notification);

      // Invalidate queries to refresh UI
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      // Somebody asked to start, or HR answered: show it at once.
      if (/^CLOCK/.test(notification.type)) CLOCK_KEYS.forEach(k => queryClient.invalidateQueries({ queryKey: [k] }));
      if (notification.type === 'QUESTION') queryClient.invalidateQueries({ queryKey: ['question'] });
      for (const k of ['hr-board', 'questions', 'overtime-requests', 'dashboard-hr-manager', 'notices', 'candidates-fresh', 'my-referrals']) queryClient.invalidateQueries({ queryKey: [k] });
    });

    socketInstance.on('forceLogout', (data: any) => {
      toast.error('Session Expired', {
        description: data?.reason || 'Your password was changed. Please sign in again.',
      });
      loggedOut = true;
      if (typeof window !== 'undefined') {
        localStorage.clear();
        window.location.href = '/login';
      }
    });

    socketInstance.on('disconnect', (reason) => {
      console.log('Disconnected from socket server');
      // The server closes the connection when the token expires; Socket.IO does not
      // retry those on its own, so reconnect with the (refreshed) token.
      if (reason === 'io server disconnect' && !loggedOut) {
        const delay = Math.min(5000 * 2 ** retries++, 5 * 60_000); // back off up to 5 min
        setTimeout(() => {
          if (!loggedOut && localStorage.getItem('accessToken')) socketInstance.connect();
        }, delay);
      }
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, [queryClient]);

  return (
    <SocketContext.Provider value={{ socket }}>
      {children}
    </SocketContext.Provider>
  );
}
