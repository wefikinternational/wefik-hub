'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { registerApp } from '@/lib/phone';
import { useState, useEffect } from 'react';

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(registerApp, []);

  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { 
      queries: { 
        staleTime: 30000, 
        retry: 1,
        refetchOnWindowFocus: false,
        throwOnError: false,
        },
      },
    }));

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>{children}</AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
