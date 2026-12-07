'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Loader2, LogOut } from 'lucide-react';
import { BrandMark, BrandName, ThemeToggle } from '@/components/Brand';
import api, { clearSession, errMsg, hasSession, unwrap } from '@/lib/api';

/** Signed-in frame: checks LMS access (active, not exited) via /learning/me. */
export default function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!hasSession()) router.replace('/login');
    else setReady(true);
  }, [router]);

  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => unwrap(await api.get('/learning/me')),
    enabled: ready,
    retry: false,
  });

  const logout = async () => {
    await api.post('/auth/logout', { refreshToken: localStorage.getItem('lms.refreshToken') ?? undefined }).catch(() => {});
    clearSession();
    window.location.href = '/login';
  };

  if (!ready || me.isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>;
  }
  if (me.isError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
        <p className="font-semibold text-fg">{errMsg(me.error, 'You do not have access to WEFIK Learning')}</p>
        <button className="mt-4 text-sm text-brand-600 underline" onClick={logout}>Sign in with another account</button>
      </div>
    );
  }
  const m = me.data;
  const initials = `${m?.firstName?.[0] ?? ''}${m?.lastName?.[0] ?? ''}`.toUpperCase();
  const hrUrl = process.env.NEXT_PUBLIC_HR_URL;

  return (
    <div className="min-h-screen">
      <header className="bg-canvas/85 backdrop-blur-md border-b border-line sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 text-fg">
            <BrandMark />
            <BrandName />
          </Link>
          <div className="flex-1" />
          {hrUrl && (
            <a href={hrUrl} className="hidden sm:inline-flex items-center h-9 px-3.5 rounded-full border border-line text-[13px] text-fg-muted hover:text-fg hover:border-line-strong transition-colors">
              HR portal
            </a>
          )}
          <ThemeToggle />
          <div className="flex items-center gap-2 h-9 pl-1 pr-3 rounded-full border border-line bg-surface">
            <span className="w-7 h-7 rounded-full bg-brand-500 text-white text-[11px] font-semibold flex items-center justify-center">{initials}</span>
            <span className="hidden md:block leading-tight">
              <span className="block text-[13px] text-fg">{m?.firstName} {m?.lastName}</span>
              <span className="block font-mono text-[10px] uppercase tracking-[0.06em] text-fg-subtle">{m?.designation?.name ?? m?.department?.name ?? ''}</span>
            </span>
          </div>
          <button onClick={logout} className="w-9 h-9 flex items-center justify-center rounded-full border border-line text-fg-muted hover:text-red-600 hover:border-red-200 transition-colors" aria-label="Sign out" title="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 animate-page-in">{children}</main>
    </div>
  );
}
