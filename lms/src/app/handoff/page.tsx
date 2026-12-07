'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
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
      {error ? (
        <>
          <p className="font-semibold text-slate-800">{error}</p>
          <a href="/login" className="mt-4 text-sm text-brand-600 underline">Sign in instead</a>
        </>
      ) : (
        <p className="flex items-center gap-2 text-slate-600"><Loader2 className="w-4 h-4 animate-spin" /> Signing you in…</p>
      )}
    </div>
  );
}
