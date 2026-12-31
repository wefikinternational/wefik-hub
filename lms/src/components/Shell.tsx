'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Award, BriefcaseBusiness, Loader2, LogOut, Moon, NotebookPen, Sun } from 'lucide-react';
import BottomBar from '@/components/BottomBar';
import { Brand } from '@/components/Brand';
import api, { clearSession, errMsg, hasSession, unwrap } from '@/lib/api';
import { cn } from '@/lib/format';
import { useTheme } from '@/lib/theme';

const NAV = [{ href: '/', label: 'My courses' }, { href: '/notes', label: 'My notes' }, { href: '/certificates', label: 'Certificates' }];

/** Signed-in frame: checks LMS access (active, not exited) via /learning/me. */
export default function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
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
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-fg-subtle" aria-label="Loading" /></div>;
  }
  if (me.isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <p className="text-[17px] font-medium text-fg">{errMsg(me.error, 'You do not have access to WEFIK Learning')}</p>
        <button className="mt-4 text-[15px] font-medium text-brand-600 underline" onClick={logout}>Sign in with another account</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-main focus:px-4 focus:py-2 focus:text-on-main">Go to the content</a>
      <header className="sticky top-0 z-30 bg-surface/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1220px] items-center gap-2 px-4 sm:px-6">
          <Link href="/" className="mr-6 rounded-lg"><Brand /></Link>
          <nav className="hidden gap-1 sm:flex" aria-label="Main">
            {NAV.map((n) => {
              const on = n.href === '/' ? !NAV.some((x) => x.href !== '/' && path.startsWith(x.href)) : path.startsWith(n.href);
              return <Link key={n.href} href={n.href} aria-current={on ? 'page' : undefined} className={cn('rounded-full px-4 py-2 text-[14px] font-medium transition-colors', on ? 'bg-pick text-on-pick' : 'text-fg-2 hover:bg-surface-3')}>{n.label}</Link>;
            })}
          </nav>
          <div className="flex-1" />
          <AccountMenu me={me.data} onLogout={logout} />
        </div>
      </header>
      <main id="content" className="mx-auto max-w-[1220px] px-4 pb-32 pt-6 animate-page-in sm:px-6 sm:pb-20 sm:pt-12">{children}</main>
      <BottomBar />
    </div>
  );
}

function AccountMenu({ me, onLogout }: { me: any; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { resolved, toggle } = useTheme();
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const initials = `${me?.firstName?.[0] ?? ''}${me?.lastName?.[0] ?? ''}`.toUpperCase();
  const hr = process.env.NEXT_PUBLIC_HR_URL;
  const item = 'flex h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] text-fg-2 transition-colors hover:bg-surface-3';
  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Your account" className="grid h-11 w-11 place-items-center rounded-full">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-main text-[13px] font-semibold text-on-main">{initials}</span>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-72 origin-top-right rounded-2xl bg-surface p-2 shadow-xl animate-scale-up">
          <div className="px-3 pb-3 pt-2">
            <p className="truncate text-[16px] font-semibold text-fg">{me?.firstName} {me?.lastName}</p>
            <p className="truncate text-[13px] text-fg-muted">{[me?.designation?.name ?? me?.department?.name, me?.employeeCode].filter(Boolean).join(', ')}</p>
          </div>
          <Link href="/notes" onClick={() => setOpen(false)} className={cn(item, 'sm:hidden')}><NotebookPen className="h-5 w-5 text-fg-subtle" />My notes</Link>
          <Link href="/certificates" onClick={() => setOpen(false)} className={cn(item, 'sm:hidden')}><Award className="h-5 w-5 text-fg-subtle" />Certificates</Link>
          {hr && <a href={hr} className={item}><BriefcaseBusiness className="h-5 w-5 text-fg-subtle" />HR portal</a>}
          <button onClick={toggle} className={item}>{resolved === 'dark' ? <Sun className="h-5 w-5 text-fg-subtle" /> : <Moon className="h-5 w-5 text-fg-subtle" />}{resolved === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <button onClick={onLogout} className={item}><LogOut className="h-5 w-5 text-fg-subtle" />Sign out</button>
        </div>
      )}
    </div>
  );
}
