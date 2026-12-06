'use client';
import { useAuth } from '@/lib/auth';
import { AlertCircle, Clock, Mail, RefreshCw } from 'lucide-react';

export default function AccountLockedPage() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center">
        {/* Icon */}
        <div className="w-20 h-20 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <AlertCircle className="w-10 h-10 text-red-500" />
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-2">Account Locked</h1>
        <p className="text-gray-500 mb-8">
          Your WefikHR subscription has expired or your account has been suspended.
          Please renew your plan to regain full access.
        </p>

        {/* What you can still do */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6 text-left">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
            What you can still do
          </p>
          <div className="space-y-2.5">
            {[
              'View existing employee records',
              'View attendance history',
              'View payslips and payroll records',
              'Download reports',
            ].map(item => (
              <div key={item} className="flex items-center gap-2 text-sm text-gray-600">
                <div className="w-4 h-4 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                </div>
                {item}
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 space-y-2.5">
            {[
              'Add or edit employees',
              'Run payroll',
              'Approve leaves',
              'Make any changes',
            ].map(item => (
              <div key={item} className="flex items-center gap-2 text-sm text-gray-400">
                <div className="w-4 h-4 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-400" />
                </div>
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3">
          <a href="mailto:support@wefik.in"
            className="flex items-center justify-center gap-2 w-full bg-brand-600 hover:bg-brand-700 text-white font-semibold py-3 rounded-xl transition-colors">
            <Mail className="w-4 h-4" />
            Contact Support to Renew
          </a>

          <button
            onClick={() => window.location.reload()}
            className="flex items-center justify-center gap-2 w-full border border-gray-300 text-gray-700 hover:bg-gray-50 font-medium py-3 rounded-xl transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Check Again
          </button>

          <button onClick={logout}
            className="text-sm text-gray-400 hover:text-gray-600 transition-colors">
            Sign out ({user?.email})
          </button>
        </div>

        <p className="text-xs text-gray-400 mt-8">
          WefikHR · Enterprise HRMS · <a href="mailto:support@wefik.in" className="hover:underline">support@wefik.in</a>
        </p>
      </div>
    </div>
  );
}
