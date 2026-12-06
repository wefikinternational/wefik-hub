'use client';
import { passwordProblem } from '@/lib/password';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { Lock, Eye, EyeOff, CheckCircle } from 'lucide-react';
import Input from '@/components/ui/Input';

export default function ChangePasswordModal() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState({ current: false, next: false });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/change-password', {
      currentPassword: form.current,
      newPassword:     form.next,
    }),
    onSuccess: () => {
      setDone(true);
      setTimeout(() => refreshUser?.(), 1500);
    },
    onError: (e: any) => setError(e.response?.data?.message || 'Failed to change password'),
  });

  const handleSubmit = () => {
    setError('');
    const problem = passwordProblem(form.next);
    if (problem) { setError(problem); return; }
    if (form.next !== form.confirm) { setError('Passwords do not match'); return; }
    mutation.mutate();
  };

  if (!user?.mustChangePass) return null;

  const ic = " pr-10";

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="bg-gradient-to-r from-brand-600 to-brand-700 px-6 py-5">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center mb-3">
            <Lock className="w-5 h-5 text-white" />
          </div>
          <h2 className="text-white font-bold text-lg">Change Your Password</h2>
          <p className="text-brand-200 text-xs mt-1">You must set a new password before continuing</p>
        </div>
        <div className="px-6 py-5">
          {done ? (
            <div className="text-center py-4">
              <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <p className="font-semibold text-gray-800">Password changed!</p>
              <p className="text-sm text-gray-500 mt-1">Redirecting you now…</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Current (Temporary) Password</label>
                <div className="relative">
                  <Input type={show.current ? 'text' : 'password'} value={form.current}
                    onChange={e => setForm(f => ({ ...f, current: e.target.value }))}
                    placeholder="Enter temporary password" className={ic} />
                  <button onClick={() => setShow(s => ({ ...s, current: !s.current }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {show.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">New Password</label>
                <div className="relative">
                  <Input type={show.next ? 'text' : 'password'} value={form.next}
                    onChange={e => setForm(f => ({ ...f, next: e.target.value }))}
                    placeholder="Min 8 characters" className={ic} />
                  <button onClick={() => setShow(s => ({ ...s, next: !s.next }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {show.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {form.next && (
                  <div className="flex gap-1 mt-1.5">
                    {[form.next.length >= 8, /[a-z]/.test(form.next) && /[A-Z]/.test(form.next), /[0-9]/.test(form.next), /[^a-zA-Z0-9]/.test(form.next)].map((ok, i) => (
                      <div key={i} className={`flex-1 h-1 rounded-full ${ok ? 'bg-emerald-400' : 'bg-gray-200'}`} />
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Confirm New Password</label>
                <Input type="password" value={form.confirm}
                  onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
                  placeholder="Repeat new password"
                  className={`${ic} ${form.confirm && form.confirm !== form.next ? 'border-red-400' : ''}`} />
              </div>
              {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
              <button onClick={handleSubmit}
                disabled={!form.current || !form.next || !form.confirm || mutation.isPending}
                className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl transition-colors mt-2">
                {mutation.isPending ? 'Changing…' : 'Set New Password'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
