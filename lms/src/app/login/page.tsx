'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import AuthShell, { AuthField } from '@/components/AuthShell';
import axios from 'axios';
import { APP_HEADERS, errMsg, hasSession, saveSession, unwrap } from '@/lib/api';
import { btnPrimary, input } from '@/components/ui';

const TEMP_PASSWORD_MSG = 'You signed in with a temporary password. Set your own password in the HR portal first, then sign in here.';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (hasSession()) router.replace('/');
    else if (new URLSearchParams(window.location.search).get('reason') === 'password') setError(TEMP_PASSWORD_MSG);
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      // Same account as the HR portal (shared API).
      const res = await axios.post('/api/v1/auth/login', { email: email.trim(), password }, { headers: APP_HEADERS });
      const data: any = unwrap(res);
      if (data?.user?.mustChangePass) {
        // A temporary password is replaced in the HR portal; the API refuses everything else until then.
        axios.post('/api/v1/auth/logout', {}, { headers: { ...APP_HEADERS, Authorization: `Bearer ${data.accessToken}` } }).catch(() => {});
        setError(TEMP_PASSWORD_MSG);
        return;
      }
      saveSession(data);
      router.replace('/');
    } catch (err) {
      setError(errMsg(err, 'Sign-in failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Use the same email and password as the HR portal."
      footer={
        <p className="text-[15px] text-fg-muted">
          Forgot your password?{' '}
          {process.env.NEXT_PUBLIC_HR_URL ? (
            <a className="font-medium text-brand-600 underline underline-offset-2" href={`${process.env.NEXT_PUBLIC_HR_URL.replace(/\/$/, '')}/forgot-password`}>Get a reset link</a>
          ) : (
            'Reset it from the HR portal.'
          )}
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-5">
        <AuthField label="Work email">
          <input className={`${input} h-12`} type="email" autoComplete="username" placeholder="you@wefik.in" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </AuthField>
        <AuthField label="Password">
          <div className="relative">
            <input className={`${input} h-12 pr-11`} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="absolute inset-y-0 right-0 px-3.5 flex items-center text-fg-subtle hover:text-fg-2" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </AuthField>
        {error && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-[14px] text-red-700" role="alert">
            {error}
            {error === TEMP_PASSWORD_MSG && process.env.NEXT_PUBLIC_HR_URL && (
              <> <a className="font-medium text-brand-600 underline underline-offset-2" href={process.env.NEXT_PUBLIC_HR_URL}>Open the HR portal</a></>
            )}
          </p>
        )}
        <button className={`${btnPrimary} h-12 w-full !mt-7`} disabled={busy}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Sign in
        </button>
      </form>
    </AuthShell>
  );
}
