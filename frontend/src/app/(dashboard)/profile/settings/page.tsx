'use client';
import { useAuth } from '@/lib/auth';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Mail, Loader2, KeyRound } from 'lucide-react';
import ChangePasswordForm from '@/components/auth/ChangePasswordForm';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import Select from '@/components/ui/Select';

export default function AccountSettingsPage() {
    const { user, refreshUser } = useAuth();
    const queryClient = useQueryClient();

    const { data: userData, isLoading } = useQuery({
        queryKey: ['me'],
        queryFn: () => api.get('/auth/me').then(res => res.data?.data || res.data)
    });

    const defaultPrefs = {
        leaves: true,
        payslips: true,
        expenses: true,
        announcements: true
    };

    // Safely parse JSON if stringified in DB
    let dbPrefs = userData?.emailPreferences;
    if (typeof dbPrefs === 'string') {
        try { dbPrefs = JSON.parse(dbPrefs); } catch (e) { dbPrefs = {}; }
    }

    // Merge defaults and force strict booleans
    const preferences = {
        leaves: String(dbPrefs?.leaves ?? defaultPrefs.leaves) === 'true',
        payslips: String(dbPrefs?.payslips ?? defaultPrefs.payslips) === 'true',
        expenses: String(dbPrefs?.expenses ?? defaultPrefs.expenses) === 'true',
        announcements: String(dbPrefs?.announcements ?? defaultPrefs.announcements) === 'true',
        preferredEmail: dbPrefs?.preferredEmail || 'WORK',
    };

    const updatePrefs = useMutation({
        mutationFn: (newPrefs: any) => api.put('/auth/me/preferences', newPrefs).then(res => res.data?.data || res.data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['me'] });
            toast.success('Preferences saved successfully');
        },
        onError: () => {
            toast.error('Failed to save preferences');
        }
    });

    const handleToggle = (key: string) => {
        const newPrefs = { ...preferences, [key]: !preferences[key] };
        updatePrefs.mutate(newPrefs);
    };

    if (isLoading) {
        return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 text-brand-600 animate-spin" /></div>;
    }

    return (
        <div className="min-h-screen bg-surface-2/50">
            <Topbar title="Account Settings" />
            <div className="p-6 max-w-5xl mx-auto animate-fade-in">
                <h1 className="text-2xl font-semibold text-fg mb-2">Account Settings</h1>
                <p className="text-fg-muted mb-8">Manage your password and notification preferences.</p>

                <div className="bg-surface rounded-md overflow-hidden mb-6 border border-line shadow-xs">
                    <div className="px-6 py-5 border-b border-line bg-surface-2 flex items-center gap-3">
                        <KeyRound className="w-5 h-5 text-fg-muted" />
                        <div>
                            <h2 className="text-[15px]  font-medium text-fg">Password</h2>
                            <p className="text-xs text-fg-muted">Signed in as {user?.email}</p>
                        </div>
                    </div>
                    <div className="px-6 py-5 max-w-md">
                        <ChangePasswordForm onDone={() => toast.success('Password changed. Use your new password next time you sign in.')} />
                    </div>
                    {userData && !userData.employeeId && (
                        <div className="px-6 py-5 border-t border-line max-w-md">
                            <ChangeEmailForm currentEmail={user?.email ?? userData.email} onDone={async () => {
                                await refreshUser();
                                queryClient.invalidateQueries({ queryKey: ['me'] });
                            }} />
                        </div>
                    )}
                </div>

                {user?.orgId && (
                <div className="bg-surface rounded-md overflow-hidden border border-line shadow-xs">
                    <div className="px-6 py-5 border-b border-line bg-surface-2 flex items-center gap-3">
                        <Mail className="w-5 h-5 text-fg-muted" />
                        <h2 className="text-[15px]  font-medium text-fg">Email Notifications</h2>
                    </div>

                    <div className="divide-y divide-line">
                        <div className="px-6 py-5 flex items-center justify-between gap-4 hover:bg-surface-2/50 transition-colors">
                            <div>
                                <p className="text-sm font-semibold text-fg">Preferred Email Address</p>
                                <p className="text-xs text-fg-muted mt-1">Choose where you want to receive these notifications.</p>
                            </div>
                            <div className="w-48">
                                <Select
                                    value={preferences.preferredEmail}
                                    onChange={(val) => updatePrefs.mutate({ ...preferences, preferredEmail: val })}
                                    disabled={updatePrefs.isPending}
                                    required
                                    options={[
                                        { value: 'WORK', label: 'Work Email' },
                                        { value: 'PERSONAL', label: 'Personal Email' },
                                        { value: 'BOTH', label: 'Both Emails' }
                                    ]}
                                />
                            </div>
                        </div>
                        <PreferenceRow
                            title="Leave Updates"
                            description="Receive an email when your leave request is approved or rejected."
                            checked={preferences.leaves}
                            onChange={() => handleToggle('leaves')}
                            disabled={updatePrefs.isPending}
                        />
                        <PreferenceRow
                            title="Payslips"
                            description="Receive an email when a new payslip is generated for you."
                            checked={preferences.payslips}
                            onChange={() => handleToggle('payslips')}
                            disabled={updatePrefs.isPending}
                        />
                        <PreferenceRow
                            title="Expense Updates"
                            description="Receive an email when your expense claim is approved or rejected."
                            checked={preferences.expenses}
                            onChange={() => handleToggle('expenses')}
                            disabled={updatePrefs.isPending}
                        />
                        <PreferenceRow
                            title="Company Announcements"
                            description="Receive an email for important company-wide announcements."
                            checked={preferences.announcements}
                            onChange={() => handleToggle('announcements')}
                            disabled={updatePrefs.isPending}
                        />
                    </div>
                </div>
                )}
            </div>
        </div>
    );
}

function PreferenceRow({ title, description, checked, onChange, disabled }: any) {
    return (
        <div className="px-6 py-5 flex items-center justify-between gap-4 hover:bg-surface-2/50 transition-colors">
            <div>
                <p className="text-sm font-semibold text-fg">{title}</p>
                <p className="text-xs text-fg-muted mt-1">{description}</p>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={onChange}
                disabled={disabled}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 ${checked ? 'bg-brand-600' : 'bg-surface-4'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
                <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-surface ring-0 transition duration-200 ease-in-out ${checked ? 'translate-x-5' : 'translate-x-0'}`}
                />
            </button>
        </div>
    );
}

/** Sign-in email change, for logins without an employee record (an employee's work email is managed by HR). */
function ChangeEmailForm({ currentEmail, onDone }: { currentEmail?: string; onDone: () => void | Promise<void> }) {
    const [newEmail, setNewEmail] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const save = useMutation({
        mutationFn: () => api.post('/auth/change-email', { newEmail: newEmail.trim(), currentPassword }).then((r) => r.data?.data || r.data),
        onSuccess: async (r: any) => {
            // Other sessions were signed out; this one continues with the new tokens.
            if (r?.accessToken) localStorage.setItem('accessToken', r.accessToken);
            setNewEmail(''); setCurrentPassword('');
            toast.success(`Sign-in email changed to ${r?.email}. Other devices have been signed out.`);
            await onDone();
        },
        onError: (e: any) => toast.error(e?.response?.data?.message || 'Could not change the email'),
    });
    return (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <div>
                <h3 className="text-[15px]  font-medium text-fg">Sign-in email</h3>
                <p className="text-xs text-fg-muted">Currently {currentEmail}. You will sign in with the new address from now on.</p>
            </div>
            <div>
                <label htmlFor="new-email" className="block text-xs font-medium text-fg-2 mb-1">New email</label>
                <input id="new-email" type="email" required autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-line rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            </div>
            <div>
                <label htmlFor="email-pass" className="block text-xs font-medium text-fg-2 mb-1">Current password</label>
                <input id="email-pass" type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-line rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            </div>
            <button type="submit" disabled={save.isPending || !newEmail.trim() || !currentPassword}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
                {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Change email
            </button>
        </form>
    );
}
