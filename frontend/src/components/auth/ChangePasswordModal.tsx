'use client';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { Lock, CheckCircle } from 'lucide-react';
import ChangePasswordForm from './ChangePasswordForm';

/**
 * Forced password change after a temporary password (user.mustChangePass).
 * Mounted in the dashboard layout; covers the whole app until the password is changed.
 */
export default function ChangePasswordModal() {
  const { user, refreshUser, logout } = useAuth();
  const [done, setDone] = useState(false);
  const qc = useQueryClient();

  if (!user?.mustChangePass) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[200] p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="force-pw-title" className="bg-surface rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-line shadow-xs">
        <div className="bg-gradient-to-r from-brand-600 to-brand-700 px-6 py-5">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center mb-3">
            <Lock className="w-5 h-5 text-white" />
          </div>
          <h2 id="force-pw-title" className="text-white font-semibold text-lg">Change Your Password</h2>
          <p className="text-brand-200 text-xs mt-1">You signed in with a temporary password. Set your own password to continue.</p>
        </div>
        <div className="px-6 py-5">
          {done ? (
            <div className="text-center py-4">
              <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <p className="font-semibold text-fg">Password changed!</p>
              <p className="text-sm text-fg-muted mt-1">Use your new password from now on.</p>
            </div>
          ) : (
            <>
              <ChangePasswordForm
                currentLabel="Temporary Password"
                submitLabel="Set New Password"
                onDone={() => {
                  setDone(true);
                  // The API refused every other call until now: reload what the page asked for.
                  setTimeout(async () => { await refreshUser?.(); qc.invalidateQueries(); }, 1200);
                }}
              />
              <button type="button" onClick={() => logout()}
                className="w-full text-center text-xs text-fg-muted hover:text-fg-2 mt-3">
                Sign out instead
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
