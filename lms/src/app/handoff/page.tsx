'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import { BrandMark } from '@/components/Brand';
import { btnPrimary } from '@/components/ui';
import { APP_HEADERS, clearSession, errMsg, saveSession, unwrap } from '@/lib/api';

/**
 * Landing page for "My Learning" in the HR portal. The single-use code arrives
 * in the URL fragment (#code=…), is removed from the address bar at once, and
 * is exchanged for an LMS token pair.
 */
export default function HandoffPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const code = new URLSearchParams(window.location.hash.slice(1)).get('code');
    window.history.replaceState(null, '', '/handoff');
    if (!code) {
      router.replace('/login');
      return;
    }
    clearSession();
    axios
      .post('/api/v1/auth/lms-exchange', { code }, { headers: APP_HEADERS })
      .then((res) => {
        saveSession(unwrap(res));
        router.replace('/');
      })
      .catch((e) => setError(errMsg(e, 'This link has expired')));
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
      <BrandMark className="h-10" />
      {error ? (
        <>
          <p className="mt-6 text-[22px] font-light tracking-[-0.015em] text-fg">{error}</p>
          <a href="/login" className={`${btnPrimary} mt-6`}>Sign in instead</a>
        </>
      ) : (
        <p className="mt-6 flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.06em] text-fg-muted"><Loader2 className="w-4 h-4 animate-spin text-brand-500" /> Signing you in…</p>
      )}
    </div>
  );
}
