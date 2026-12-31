'use client';
import { useAuth } from '@/lib/auth';
import { useState, useEffect } from 'react';
import { Btn } from '@/components/ui/primitives';
import { useAlerts } from '@/lib/phone';
import api from '@/lib/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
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
        announcements: true,
        starts: true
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
        starts: String(dbPrefs?.starts ?? defaultPrefs.starts) === 'true',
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
        <div className="min-h-screen">
            <Topbar title="Account settings" subtitle="Your password, and the emails you get." />
            <div className="max-w-3xl px-4 pb-6 pt-3 sm:px-6">
                <div className="bg-surface rounded-2xl overflow-hidden mb-6 border border-line">
                    <div className="px-6 pt-6 flex items-center gap-3 sm:px-7">
                        <div>
                            <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Password</h2>
                            <p className="text-xs text-fg-muted">Signed in as {user?.email}</p>
                        </div>
                    </div>
                    <div className="px-6 py-4 sm:px-7 max-w-md">
                        <ChangePasswordForm onDone={() => toast.success('Password changed. Use your new password next time you sign in.')} />
                    </div>
                    {userData && !userData.employeeId && (
                        <div className="px-6 py-4 sm:px-7 border-t border-line max-w-md">
                            <ChangeEmailForm currentEmail={user?.email ?? userData.email} onDone={async () => {
                                await refreshUser();
                                queryClient.invalidateQueries({ queryKey: ['me'] });
                            }} />
                        </div>
                    )}
                </div>

                <AlertsCard />
                {['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? '') && <div className="mb-6 overflow-hidden rounded-2xl bg-surface"><PreferenceRow title="When people start and finish work" description="A short message each time somebody clocks in or out. Requests always come through." checked={preferences.starts} onChange={() => handleToggle('starts')} disabled={updatePrefs.isPending} /></div>}

                {user?.orgId && (
                <div className="bg-surface rounded-2xl overflow-hidden border border-line">
                    <div className="px-6 pt-6 flex items-center gap-3 sm:px-7">
                        <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Emails</h2>
                    </div>

                    <div className="divide-y divide-line">
                        <div className="px-6 py-4 sm:px-7 flex items-center justify-between gap-4 hover:bg-surface-2/50 transition-colors">
                            <div>
                                <p className="text-[16px] font-medium text-fg">Send them to</p>
                                <p className="text-[14px] text-fg-muted">Your work or your own email address.</p>
                            </div>
                            <div className="w-48">
                                <Select
                                    value={preferences.preferredEmail}
                                    onChange={(val) => updatePrefs.mutate({ ...preferences, preferredEmail: val })}
                                    disabled={updatePrefs.isPending}
                                    required
                                    options={[
                                        { value: 'WORK', label: 'Work email' },
                                        { value: 'PERSONAL', label: 'Personal email' },
                                        { value: 'BOTH', label: 'Both' }
                                    ]}
                                />
                            </div>
                        </div>
                        <PreferenceRow
                            title="Leave"
                            description="When a request is approved or declined."
                            checked={preferences.leaves}
                            onChange={() => handleToggle('leaves')}
                            disabled={updatePrefs.isPending}
                        />
                        <PreferenceRow
                            title="Payslips"
                            description="When a new payslip is ready."
                            checked={preferences.payslips}
                            onChange={() => handleToggle('payslips')}
                            disabled={updatePrefs.isPending}
                        />
                        <PreferenceRow
                            title="Expenses"
                            description="When a claim is approved or declined."
                            checked={preferences.expenses}
                            onChange={() => handleToggle('expenses')}
                            disabled={updatePrefs.isPending}
                        />
                        <PreferenceRow
                            title="Company news"
                            description="When there is an important notice."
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

function AlertsCard() {
    const a = useAlerts();
    const text: Record<string, string> = {
        on: 'This device shows HR’s answers, notices and reminders.', off: 'Get HR’s answers, notices and reminders on this device.',
        blocked: 'Alerts are blocked in the settings of your browser. Allow them for this site there first.',
        'needs-app': 'On an iPhone: tap Share, then “Add to Home Screen”, and open WEFIK from there. Then switch alerts on here.', impossible: 'This browser cannot show alerts. Try Chrome.', loading: '',
    };
    return (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-surface px-6 py-6 sm:px-7">
            <div className="min-w-0 flex-[1_1_260px]"><h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Alerts on this device</h2><p className="mt-0.5 text-[15px] text-fg-muted">{text[a.state]}</p></div>
            {a.state === 'off' && <Btn disabled={a.busy} onClick={a.turnOn}>Switch on</Btn>}
            {a.state === 'on' && <Btn variant="secondary" disabled={a.busy} onClick={a.turnOff}>Switch off</Btn>}
        </section>
    );
}

function PreferenceRow({ title, description, checked, onChange, disabled }: any) {
    return (
        <div className="px-6 py-4 sm:px-7 flex items-center justify-between gap-4 hover:bg-surface-2/50 transition-colors">
            <div>
                <p className="text-[16px] font-medium text-fg">{title}</p>
                <p className="text-[14px] text-fg-muted">{description}</p>
            </div>
            <button
                type="button"
                role="switch"
                aria-label={title}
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
                <h3 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">Sign-in email</h3>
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
                {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Change email
            </button>
        </form>
    );
}
