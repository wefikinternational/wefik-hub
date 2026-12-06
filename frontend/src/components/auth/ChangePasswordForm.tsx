'use client';
import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import api from '@/lib/api';
import Input from '@/components/ui/Input';
import { passwordProblem, PASSWORD_HINT } from '@/lib/password';

/**
 * Current + new + confirm password form (POST /auth/change-password).
 * Used by the forced first-sign-in popup and by Account Settings.
 */
export default function ChangePasswordForm({
  currentLabel = 'Current Password',
  submitLabel = 'Change Password',
  onDone,
}: {
  currentLabel?: string;
  submitLabel?: string;
  onDone: () => void;
}) {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState({ current: false, next: false });
  const [error, setError] = useState('');
  const id = useId();

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword: form.current, newPassword: form.next }),
    onSuccess: () => {
      setForm({ current: '', next: '', confirm: '' });
      onDone();
    },
    onError: (e: any) => {
      const m = e.response?.data?.message;
      setError(Array.isArray(m) ? m[0] : m || 'Failed to change password');
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const problem = passwordProblem(form.next);
    if (problem) { setError(problem); return; }
    if (form.next !== form.confirm) { setError('Passwords do not match'); return; }
    if (form.next === form.current) { setError('The new password must be different from the current one'); return; }
    mutation.mutate();
  };

  const eye = (key: 'current' | 'next') => (
    <button type="button" tabIndex={-1} aria-label={show[key] ? 'Hide password' : 'Show password'}
      onClick={() => setShow(s => ({ ...s, [key]: !s[key] }))}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
      {show[key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor={`${id}-cur`} className="block text-xs font-semibold text-gray-600 mb-1.5">{currentLabel}</label>
        <div className="relative">
          <Input id={`${id}-cur`} type={show.current ? 'text' : 'password'} value={form.current} autoComplete="current-password"
            onChange={e => setForm(f => ({ ...f, current: e.target.value }))} className="pr-10" />
          {eye('current')}
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-new`} className="block text-xs font-semibold text-gray-600 mb-1.5">New Password</label>
        <div className="relative">
          <Input id={`${id}-new`} type={show.next ? 'text' : 'password'} value={form.next} autoComplete="new-password"
            onChange={e => setForm(f => ({ ...f, next: e.target.value }))} className="pr-10" />
          {eye('next')}
        </div>
        {form.next ? (
          <div className="flex gap-1 mt-1.5">
            {[form.next.length >= 8, /[a-z]/.test(form.next) && /[A-Z]/.test(form.next), /[0-9]/.test(form.next), /[^a-zA-Z0-9]/.test(form.next)].map((ok, i) => (
              <div key={i} className={`flex-1 h-1 rounded-full ${ok ? 'bg-emerald-400' : 'bg-gray-200'}`} />
            ))}
          </div>
        ) : null}
        <p className="text-[11px] text-gray-400 mt-1.5">{PASSWORD_HINT}</p>
      </div>
      <div>
        <label htmlFor={`${id}-conf`} className="block text-xs font-semibold text-gray-600 mb-1.5">Confirm New Password</label>
        <Input id={`${id}-conf`} type="password" value={form.confirm} autoComplete="new-password"
          onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
          className={`pr-10 ${form.confirm && form.confirm !== form.next ? 'border-red-400' : ''}`} />
      </div>
      {error && <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      <button type="submit"
        disabled={!form.current || !form.next || !form.confirm || mutation.isPending}
        className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl transition-colors">
        {mutation.isPending ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}
