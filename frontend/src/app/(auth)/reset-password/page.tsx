'use client';
import { passwordProblem, PASSWORD_HINT } from '@/lib/password';
import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Users, Eye, EyeOff, CheckCircle2, ArrowRight } from 'lucide-react';
import Input from '@/components/ui/Input';
import AuthShell from '@/components/auth/AuthShell';
import { Button } from '@/components/common/Button';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const router = useRouter();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!token) {
      toast.error('Invalid or missing reset token. Please request a new password reset link.');
      return;
    }

    const problem = passwordProblem(password);
    if (problem) {
      toast.error(problem);
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setSuccess(true);
      toast.success('Password reset successfully!');
    } catch {
      // Global API interceptor (api.ts) automatically displays error toast
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {!success ? (
        <>

          {!token && (
            <div className="p-3.5 mb-5 bg-amber-50 border border-amber-200 text-[13px] text-amber-800">
              No reset token found in URL. Please use the link provided in your email.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-[13px] font-medium text-fg-2 mb-1.5">New password</label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-11 pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 px-3.5 flex items-center text-fg-subtle hover:text-fg-2 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-fg-2 mb-1.5">Confirm new password</label>
              <div className="relative">
                <Input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="h-11 pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 px-3.5 flex items-center text-fg-subtle hover:text-fg-2 transition-colors"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              disabled={loading || !token}
              loading={loading}
              label={loading ? 'Resetting password…' : 'Reset password'}
              type="submit"
              size="lg"
              className="w-full !mt-7"
            />
          </form>
        </>
      ) : (
        <div>
          <div className="flex gap-4 items-start border border-line bg-surface p-5 mb-6">
            <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center shrink-0 text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[15px] text-fg">Password changed</p>
              <p className="text-[13px] text-fg-muted mt-1">
                Your password has been successfully reset. You can now sign in with your new password.
              </p>
            </div>
          </div>

          <Button
            onClick={() => router.push('/login')}
            label="Sign in now"
            icon={<ArrowRight className="w-4 h-4" />}
            size="lg"
            className="w-full flex-row-reverse"
          />
        </div>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell eyebrow="Password reset" title="Set a new password" subtitle={PASSWORD_HINT}>
      <Suspense fallback={<p className="text-[13px] text-fg-muted">Loading…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
