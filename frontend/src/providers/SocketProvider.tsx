'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

interface SocketContextProps {
  socket: Socket | null;
}

const SocketContext = createContext<SocketContextProps>({ socket: null });

export const useSocket = () => useContext(SocketContext);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    
    if (!token) return;

    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    
    // Connect to the backend
    const socketInstance = io(backendUrl, {
      auth: { token },
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      console.log('Connected to socket server');
    });

    socketInstance.on('newNotification', (notification: any) => {
      // Show toast
      toast.success(notification.title, {
        description: notification.message,
      });

      // Invalidate queries to refresh UI
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    socketInstance.on('forceLogout', (data: any) => {
      toast.error('Session Expired', {
        description: data?.reason || 'Your password was changed. Please sign in again.',
      });
      if (typeof window !== 'undefined') {
        localStorage.clear();
        window.location.href = '/login';
      }
    });

    socketInstance.on('disconnect', () => {
      console.log('Disconnected from socket server');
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
