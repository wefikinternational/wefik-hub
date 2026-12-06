'use client';
import { useEffect, useState } from 'react';
import { Copy, Download, KeyRound, X } from 'lucide-react';
import { toast } from 'sonner';

/**
 * One-time display of temporary login passwords (new employee, password reset, import).
 * The server returns them once; they are never stored in the browser and cannot be fetched again.
 * Call showCredentials(...) from anywhere; <CredentialsHost /> (mounted in the dashboard layout)
 * renders the dialog, so it survives modals closing and page navigation.
 */
export type Credential = { name?: string; email: string; tempPassword: string };

type Payload = { list: Credential[]; emailed?: boolean; title?: string };
let listener: ((p: Payload) => void) | null = null;

export function showCredentials(list: Credential[], opts: { emailed?: boolean; title?: string } = {}) {
    const clean = (list || []).filter((c) => c?.email && c?.tempPassword);
    if (clean.length && listener) listener({ list: clean, ...opts });
}

/** Pulls { tempPassword, email/loginEmail, firstName/lastName } out of an API response, if present. */
export function showCredentialsFromResponse(res: any, fallback: { name?: string; email?: string } = {}, title?: string) {
    const d = res?.data?.data ?? res?.data ?? res;
    if (!d?.tempPassword) return;
    const name = [d.firstName, d.lastName].filter(Boolean).join(' ') || fallback.name;
    showCredentials(
        [{ name, email: d.loginEmail || d.email || fallback.email || '', tempPassword: d.tempPassword }],
        { emailed: !!d.credentialsEmailed, title },
    );
}

const csvCell = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export default function CredentialsHost() {
    const [payload, setPayload] = useState<Payload | null>(null);

    useEffect(() => {
        listener = (p) => setPayload(p);
        return () => { listener = null; };
    }, []);

    if (!payload) return null;
    const { list, emailed } = payload;
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';

    const copy = async (text: string, what = 'Copied') => {
        try { await navigator.clipboard.writeText(text); toast.success(what); }
        catch { toast.error('Copy failed — select the text and copy it by hand'); }
    };
    const asText = (c: Credential) => `${c.name ? c.name + '\n' : ''}Login: ${loginUrl}\nEmail: ${c.email}\nTemporary password: ${c.tempPassword}\n(You will be asked to set a new password at first sign-in.)`;

    const downloadCsv = () => {
        const rows = [['Name', 'Email', 'Temporary password', 'Login URL'], ...list.map((c) => [c.name || '', c.email, c.tempPassword, loginUrl])];
        const blob = new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `login-credentials-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const close = () => {
        if (!window.confirm('Close? These temporary passwords will not be shown again. (You can reset a password later if needed.)')) return;
        setPayload(null);
    };

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[130] p-4">
            <div className="bg-white rounded-md w-full max-w-2xl border border-slate-100 relative max-h-[90vh] flex flex-col">
                <div className="flex items-start gap-3 p-5 border-b border-slate-100">
                    <div className="p-2 rounded-md bg-amber-50 text-amber-600"><KeyRound className="w-5 h-5" /></div>
                    <div className="flex-1">
                        <h3 className="text-base font-semibold text-slate-900">{payload.title || (list.length > 1 ? 'Login details for new accounts' : 'Temporary password')}</h3>
                        <p className="text-xs text-slate-500 mt-1">
                            Shown only once. Give it to the employee privately; they must set their own password at first sign-in.
                            {emailed ? ' A copy was also emailed.' : ''}
                        </p>
                    </div>
                    <button onClick={close} className="p-1 hover:bg-slate-50 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
                </div>

                <div className="overflow-auto p-5">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-xs text-slate-500">
                                {list.some((c) => c.name) && <th className="pb-2 pr-3 font-medium">Name</th>}
                                <th className="pb-2 pr-3 font-medium">Email</th>
                                <th className="pb-2 pr-3 font-medium">Temporary password</th>
                                <th className="pb-2" />
                            </tr>
                        </thead>
                        <tbody>
                            {list.map((c, i) => (
                                <tr key={i} className="border-t border-slate-100">
                                    {list.some((x) => x.name) && <td className="py-2 pr-3 text-slate-700">{c.name}</td>}
                                    <td className="py-2 pr-3 text-slate-700 break-all">{c.email}</td>
                                    <td className="py-2 pr-3"><code className="px-2 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-slate-900 select-all">{c.tempPassword}</code></td>
                                    <td className="py-2 text-right whitespace-nowrap">
                                        <button onClick={() => copy(c.tempPassword, 'Password copied')} className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline cursor-pointer mr-3"><Copy className="w-3.5 h-3.5" />Password</button>
                                        <button onClick={() => copy(asText(c), 'Login details copied')} className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline cursor-pointer"><Copy className="w-3.5 h-3.5" />All details</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="text-xs text-slate-500 mt-3">Sign-in page: <span className="font-mono">{loginUrl}</span></p>
                </div>

                <div className="flex justify-end gap-2 p-4 border-t border-slate-100">
                    {list.length > 1 && (
                        <button onClick={downloadCsv} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-md border border-slate-200 hover:bg-slate-50 cursor-pointer"><Download className="w-4 h-4" />Download CSV</button>
                    )}
                    <button onClick={close} className="px-4 py-2 text-sm rounded-md bg-brand-600 hover:bg-brand-700 text-white cursor-pointer">I have saved them — close</button>
                </div>
            </div>
        </div>
    );
}
