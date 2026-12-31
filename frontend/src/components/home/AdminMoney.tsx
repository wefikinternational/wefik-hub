'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Star, TrendingDown, TrendingUp } from 'lucide-react';
import { Panel, ShareBreakdown, StatCell, StatGrid } from '@/components/ui/primitives';
import api from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** For the owner: what pay costs, people by department, and work anniversaries. */
export default function AdminMoney() {
    const { data, isLoading } = useQuery({
        queryKey: ['dashboard-org-admin'],
        queryFn: () => api.get('/dashboard/org-admin').then(r => r.data.data || r.data),
    });
    const ov = data?.overview;
    const pay = data?.payroll;
    const momPositive = (pay?.momChange ?? 0) >= 0;
    return (
        <div className="space-y-5">
                        <Panel title="Pay this month" bodyClassName="p-0" action={<Link href="/payroll" className="text-[14px] font-medium text-brand-600 hover:underline">Payroll</Link>}>
                <div>
                    <StatGrid bare className="border-b border-line">
                        <StatCell label="Gross" value={INR(pay?.thisMonthGross)} />
                        <StatCell label="Net payout" value={INR(pay?.thisMonthNet)} accent />
                        <StatCell label="PF liability" value={INR(pay?.thisMonthPF)} />
                        <StatCell label="This year" value={INR(pay?.ytdNet)} />
                    </StatGrid>

                    {/* MoM change */}
                    {pay?.prevMonthNet > 0 && (
                        <div className={`m-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium ${momPositive ? 'bg-red-50 text-red-700 border border-red-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}>
                            {momPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                            <span>{Math.abs(pay.momChange)}% {momPositive ? 'increase' : 'decrease'} vs last month</span>
                            <span className="opacity-70 font-medium ml-1">({INR(pay.prevMonthNet)} last month)</span>
                        </div>
                    )}

                    {/* Payroll trend mini chart */}
                    {pay?.trend?.length > 0 && (
                        <div className="p-5 border-t border-line">
                            <div className="flex items-center justify-between mb-6">
                                <p className="text-[15px] font-semibold text-fg">Net pay by month</p>
                            </div>
                            <div className="flex items-end gap-2 sm:gap-4 mt-4" style={{ height: 240 }}>
                                {(() => {
                                    const max = Math.max(...pay.trend.map((x: any) => x.net), 1);
                                    return Array.from({ length: 12 }, (_, i) => i + 1).map((month, i) => {
                                        const t = pay.trend.find((x: any) => x.month === month) || { month, net: 0 };
                                        const pct = (t.net / max) * 100;
                                        const isZero = t.net === 0;
                                        return (
                                            <div key={i} className="flex-1 flex flex-col justify-end items-center gap-3 h-full">
                                                <div
                                                    className={`w-full max-w-[60px] rounded-t-lg transition-all relative group ${isZero ? 'bg-surface-3' : 'bg-brand-600 hover:bg-brand-500 shadow-sm cursor-pointer'}`}
                                                    style={{ height: `${Math.max(pct, 4)}%` }}
                                                >
                                                    {!isZero && (
                                                        <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-fg text-surface text-xs font-semibold py-1 px-2 rounded whitespace-nowrap pointer-events-none transition-opacity z-10 shadow-lg">
                                                            {INR(t.net)}
                                                        </div>
                                                    )}
                                                </div>
                                                <p className={`text-2xs sm:text-2xs font-semibold tracking-wider ${isZero ? 'text-fg-subtle' : 'text-fg-muted'}`}>
                                                    {MONTHS[month - 1].substring(0, 3)}
                                                </p>
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    )}
                    {isLoading && <div className="h-16 bg-surface-3 rounded animate-pulse mt-4" />}
                </div>
            </Panel>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Department breakdown */}
                <Panel title="People by department" action={<Link href="/settings/org-structure" className="text-[14px] font-medium text-brand-600 hover:underline">Departments</Link>}>
                    {isLoading ? <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="h-6 bg-surface-3 animate-pulse" />)}</div> :
                        (data?.employeesByDept || []).length === 0
                            ? <p className="text-sm text-fg-muted py-6 text-center">No departments yet</p>
                            : <ShareBreakdown unit="people" group={['department', 'departments']} total={ov?.activeEmployees || undefined}
                                items={(data?.employeesByDept || []).slice(0, 6).map((d: any) => ({ label: d.department, value: d.count }))} />}
                </Panel>
                {/* Work anniversaries */}
                <Panel title="Work anniversaries, next 30 days" bodyClassName="space-y-1">
                        {isLoading ? [...Array(3)].map((_, i) => <div key={i} className="h-10 bg-surface-3 rounded animate-pulse" />) :
                            (data?.upcomingAnniversaries || []).length === 0
                                ? <div className="h-full flex flex-col items-center justify-center py-10 text-center"><Star className="w-5 h-5 text-fg-subtle mb-3" /><p className="text-sm text-fg-muted">No anniversaries in the next 30 days</p></div>
                                : (data.upcomingAnniversaries).slice(0, 6).map((e: any) => (
                                    <div key={e.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-2 transition-colors">
                                        <img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName}`)} alt=""
                                            className="w-8 h-8 rounded-full object-cover shrink-0 shadow-sm" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-fg truncate">{e.firstName} {e.lastName}</p>
                                        </div>
                                        <span className="font-mono text-2xs text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full shrink-0">
                                            {e.years} yr{e.years !== 1 ? 's' : ''}
                                        </span>
                                    </div>
                                ))}
                </Panel>
            </div>
        </div>
    );
}
