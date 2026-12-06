'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, ArrowLeft, Mail, CheckCircle2 } from 'lucide-react';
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
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-brand-900 to-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 justify-center mb-6">
          <div className="w-9 h-9 bg-brand-600 rounded-md flex items-center justify-center">
            <Users className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-lg leading-none">WefikHR</p>
            <p className="text-gray-400 text-xs">Enterprise HRMS</p>
          </div>
        </div>

        <div className="bg-white rounded shadow p-6">
          {!submitted ? (
            <>
              <h2 className="text-xl font-bold text-gray-700 mb-1 text-center">Reset password</h2>
              <p className="text-xs text-gray-500 text-center mb-6">
                Enter your work email address and we'll send you instructions to reset your password.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Work Email</label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="you@company.com"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Please enter your official work email address. Personal emails are not accepted.
                  </p>
                </div>

                <Button
                  disabled={loading}
                  loading={loading}
                  label={loading ? 'Sending link…' : 'Send Reset Link'}
                  type="submit"
                  className="text-white w-full mt-6 py-2.5"
                />
              </form>
            </>
          ) : (
            <div className="text-center py-2">
              <div className="w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-3 text-green-600">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-800 mb-1">Check your inbox</h3>
              <p className="text-xs text-gray-600 mb-4 leading-relaxed">
                Password reset instructions have been sent to <span className="font-semibold text-gray-900">{email}</span>. Please check your email and click the reset button to set your new password.
              </p>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-gray-100 flex justify-center">
            <button
              onClick={() => router.push('/login')}
              className="inline-flex items-center text-xs text-gray-500 hover:text-gray-700 font-medium transition-colors gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to sign in
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
