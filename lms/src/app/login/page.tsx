'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, GraduationCap, Loader2 } from 'lucide-react';
import axios from 'axios';
import { errMsg, hasSession, saveSession, unwrap } from '@/lib/api';
import { btnPrimary, card, input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (hasSession()) router.replace('/');
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      // Same account as the HR portal (shared API).
      const res = await axios.post('/api/v1/auth/login', { email: email.trim(), password });
      saveSession(unwrap(res));
      router.replace('/');
    } catch (err) {
      setError(errMsg(err, 'Sign-in failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-brand-50 to-white">
      <form onSubmit={submit} className={`${card} w-full max-w-sm p-7 shadow-sm`}>
        <div className="flex flex-col items-center text-center mb-6">
          <span className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center mb-3"><GraduationCap className="w-6 h-6" /></span>
          <h1 className="text-xl font-bold text-slate-900">WEFIK Learning</h1>
          <p className="text-sm text-slate-500 mt-1">Sign in with your HR portal account</p>
        </div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Work email</label>
        <input className={input} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <label className="block text-xs font-semibold text-slate-600 mb-1 mt-4">Password</label>
        <div className="relative">
          <input className={`${input} pr-10`} type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        <button className={`${btnPrimary} w-full mt-5`} disabled={busy}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Sign in
        </button>
        <p className="text-xs text-slate-400 text-center mt-4">Forgot your password? Reset it from the HR portal.</p>
      </form>
    </div>
  );
}
