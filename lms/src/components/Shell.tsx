'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, Loader2, LogOut } from 'lucide-react';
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
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
  }
  if (me.isError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
        <p className="font-semibold text-slate-800">{errMsg(me.error, 'You do not have access to WEFIK Learning')}</p>
        <button className="mt-4 text-sm text-brand-600 underline" onClick={logout}>Sign in with another account</button>
      </div>
    );
  }
  const m = me.data;
  const initials = `${m?.firstName?.[0] ?? ''}${m?.lastName?.[0] ?? ''}`.toUpperCase();
  const hrUrl = process.env.NEXT_PUBLIC_HR_URL;

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <span className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center"><GraduationCap className="w-4.5 h-4.5" /></span>
            <span>WEFIK Learning</span>
          </Link>
          <div className="flex-1" />
          {hrUrl && <a href={hrUrl} className="hidden sm:inline text-sm text-slate-500 hover:text-slate-800">HR portal</a>}
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-brand-50 text-brand-700 text-xs font-bold flex items-center justify-center">{initials}</span>
            <span className="hidden md:block text-sm">
              <span className="font-medium text-slate-800">{m?.firstName} {m?.lastName}</span>
              <span className="block text-[11px] text-slate-400 leading-none">{m?.designation?.name ?? m?.department?.name ?? ''}</span>
            </span>
          </div>
          <button onClick={logout} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500" aria-label="Sign out" title="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
