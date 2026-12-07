'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, ArrowLeft, Mail, CheckCircle2 } from 'lucide-react';
import AuthShell, { AuthField } from '@/components/auth/AuthShell';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setLoading(true);
    try {
      await authApi.forgotPassword(email);
      setSubmitted(true);
    } catch {
      // Global API interceptor (api.ts) automatically displays error toast
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Password reset"
      title={submitted ? 'Check your inbox' : 'Forgot your password?'}
      subtitle={submitted ? undefined : "Enter your work email and we'll send you a link to set a new one."}
      footer={
        <button
          onClick={() => router.push('/login')}
          className="inline-flex items-center text-[13px] text-fg-muted hover:text-fg transition-colors gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </button>
      }
    >
      {!submitted ? (
        <form onSubmit={handleSubmit} className="space-y-5">
          <AuthField label="Work email" hint="Use your official work email. Personal emails are not accepted.">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="h-11"
              placeholder="you@company.com"
            />
          </AuthField>
          <Button
            disabled={loading}
            loading={loading}
            label={loading ? 'Sending link…' : 'Send reset link'}
            type="submit"
            size="lg"
            className="w-full !mt-7"
          />
        </form>
      ) : (
        <div className="flex gap-4 items-start border border-line bg-surface p-5">
          <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center shrink-0 text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <p className="text-sm text-fg-2 leading-relaxed">
            Password reset instructions have been sent to <span className="font-medium text-fg">{email}</span>. Open the email and use the button in it to set your new password.
          </p>
        </div>
      )}
    </AuthShell>
  );
}
