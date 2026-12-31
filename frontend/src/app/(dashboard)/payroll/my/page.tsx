'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Loader2 } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import { PayslipDetailModal } from '@/components/payroll/PayslipDetailModal';
import { Skeleton, StatCell, StatGrid } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

const inr = (n: any) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The person's payslips by year. Touch one to read or download it. */
export default function MyPayslipsPage() {
    const { user } = useAuth();
    const [year, setYear] = useState<number | null>(null);
    const [open, setOpen] = useState<{ month: number; year: number } | null>(null);
    const list = useQuery<any[]>({ queryKey: ['my-payslips-list'], queryFn: () => api.get('/payroll/my/payslips').then(r => r.data.data || r.data), enabled: !!user?.employeeId });
    const slip = useQuery({ queryKey: ['payslip-detail', open?.month, open?.year], queryFn: () => api.get(`/payroll/payslip/${user?.employeeId}/${open?.year}/${open?.month}`).then(r => r.data.data || r.data), enabled: !!open && !!user?.employeeId });

    const all = [...(Array.isArray(list.data) ? list.data : [])].sort((a, b) => b.year - a.year || b.month - a.month);
    const years = [...new Set(all.map(s => s.year as number))];
    const shown = year ?? years[0];
    const slips = all.filter(s => s.year === shown);
    const last = all[0];
    const sum = (k: string) => slips.reduce((a, s) => a + Number(s[k] || 0), 0);

    return (
        <div>
            <Topbar title="My payslips" />
            <div className="space-y-5 px-4 pb-6 pt-3 sm:px-6">
                {list.isLoading ? <Skeleton className="h-72 rounded-3xl" /> : !last ? (
                    <div className="rounded-3xl bg-surface px-6 py-16 text-center"><p className="text-[19px] font-semibold text-fg">No payslips yet</p><p className="mx-auto mt-1 max-w-[36ch] text-[16px] text-fg-muted">Your first one shows up here after HR has run the payroll.</p></div>
                ) : <>
                    <button type="button" onClick={() => setOpen({ month: last.month, year: last.year })} className="flex w-full items-center gap-4 rounded-3xl bg-focus p-6 text-left sm:p-8">
                        <span className="min-w-0 flex-1"><span className="block text-[15px] text-fg-2">{MONTHS[last.month - 1]} {last.year}{last.status === 'PAID' ? ', paid' : ''}</span>
                            <span className="mt-1 block text-[44px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[56px]">{inr(last.netPay)}</span>
                            <span className="mt-2.5 block text-[15px] text-fg-muted">{inr(last.grossEarnings)} earned, {inr(last.totalDeductions)} taken off</span></span>
                        <ChevronRight className="h-6 w-6 shrink-0 text-fg-muted" aria-hidden />
                    </button>
                    <div>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
                            <h2 className="text-[21px] font-semibold tracking-[-0.015em] text-fg">{shown}</h2>
                            {years.length > 1 && <div className="flex gap-1 overflow-x-auto" role="group" aria-label="Year">{years.map(y => <button key={y} type="button" aria-pressed={y === shown} onClick={() => setYear(y)} className={cn('h-10 rounded-full px-4 text-[14px] font-medium', y === shown ? 'bg-pick text-on-pick' : 'text-fg-2 hover:bg-surface-3')}>{y}</button>)}</div>}
                        </div>
                        <StatGrid><StatCell label="Received" value={inr(sum('netPay'))} accent /><StatCell label="Earned" value={inr(sum('grossEarnings'))} /><StatCell label="Taken off" value={inr(sum('totalDeductions'))} /><StatCell label="Payslips" value={slips.length} /></StatGrid>
                        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-surface">
                            {slips.map(s => (
                                <li key={s.id ?? `${s.year}-${s.month}`}><button type="button" onClick={() => setOpen({ month: s.month, year: s.year })} className="flex min-h-[72px] w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-surface-2 sm:px-6">
                                    <span className="min-w-0 flex-1"><span className="block text-[17px] font-medium text-fg">{MONTHS[s.month - 1]}</span><span className="block text-[14px] text-fg-muted">{s.workingDays ? `${s.presentDays ?? 0} of ${s.workingDays} days` : `${inr(s.grossEarnings)} earned`}{s.status === 'PAID' ? '' : ', not paid yet'}</span></span>
                                    <span className="text-[17px] font-semibold tabular-nums text-fg">{inr(s.netPay)}</span>
                                    {slip.isFetching && open?.month === s.month && open?.year === s.year ? <Loader2 className="h-5 w-5 animate-spin text-fg-subtle" aria-label="Loading" /> : <ChevronRight className="h-5 w-5 text-fg-subtle" aria-hidden />}
                                </button></li>
                            ))}
                        </ul>
                    </div>
                </>}
            </div>
            {open && slip.data && !slip.isFetching && <PayslipDetailModal record={slip.data} onClose={() => setOpen(null)} />}
        </div>
    );
}
