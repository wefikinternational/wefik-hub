'use client';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { FileText, TrendingUp, TrendingDown, Minus, DollarSign, Calendar, Download, ShieldCheck, FileDown, Lock, CreditCard, MessageSquare, ChevronRight, Wallet, BarChart2, Filter } from 'lucide-react';
import { format, endOfMonth, differenceInDays } from 'date-fns';
import { PayslipDetailModal } from '@/components/payroll/PayslipDetailModal';
import { PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area } from 'recharts';
import Select from '@/components/ui/Select';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_S = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function MyPayslipsPage() {
    const { user } = useAuth();
    const [selected, setSelected] = useState<any>(null);
    const [pendingFetch, setPendingFetch] = useState<{ month: number; year: number } | null>(null);
    const [filterYear, setFilterYear] = useState<string>(() => new Date().getFullYear().toString());
    const [filterMonth, setFilterMonth] = useState<string>('all');

    const { data: payslips, isLoading } = useQuery({
        queryKey: ['my-payslips-list'],
        queryFn: () => api.get('/payroll/my/payslips').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    const { data: detailData, isFetching: fetchingDetail } = useQuery({
        queryKey: ['payslip-detail', pendingFetch?.month, pendingFetch?.year],
        queryFn: () => api.get(`/payroll/payslip/${user?.employeeId}/${pendingFetch?.year}/${pendingFetch?.month}`)
            .then(r => r.data.data || r.data),
        enabled: !!pendingFetch && !!user?.employeeId,
    });

    useEffect(() => {
        if (detailData && pendingFetch) {
            setSelected(detailData);
            setPendingFetch(null);
        }
    }, [detailData]);

    const openPayslip = (r: any) => {
        setPendingFetch({ month: r.month, year: r.year });
    };

    const allSlips: any[] = payslips || [];
    const slips = allSlips;
    const ytdYear = new Date().getFullYear();
    const lastSlip = slips[0];
    const prevSlip = slips[1];

    // MoM Net Pay Growth
    let momGrowth = 0;
    if (lastSlip && prevSlip && prevSlip.netPay > 0) {
        momGrowth = ((lastSlip.netPay - prevSlip.netPay) / prevSlip.netPay) * 100;
    }

    // YTD Earnings and Growth
    const ytd = slips.filter(r => r.year === ytdYear).reduce((s, r) => s + (r.grossEarnings || r.netPay || 0), 0);
    const lastYearYtd = slips.filter(r => r.year === ytdYear - 1).reduce((s, r) => s + (r.grossEarnings || r.netPay || 0), 0);

    let yoyGrowth = 0;
    if (lastYearYtd > 0) {
        yoyGrowth = ((ytd - lastYearYtd) / lastYearYtd) * 100;
    }
    const hasLastYearData = lastYearYtd > 0;

    const ytdDeductions = slips.filter(r => r.year === ytdYear).reduce((s, r) => s + (r.totalDeductions || 0), 0);
    const sparklineData = [{ v: 10 }, { v: 12 }, { v: 8 }, { v: 16 }, { v: 11 }, { v: 19 }, { v: 15 }, { v: 22 }, { v: 20 }, { v: 26 }];

    const currentYear = new Date().getFullYear();
    const generatedYears = Array.from({ length: 6 }, (_, i) => currentYear - i);
    const availableYears = Array.from(new Set([...generatedYears, ...allSlips.map((s: any) => s.year)])).sort((a: any, b: any) => b - a);

    const filteredSlips = allSlips.filter(r => {
        if (filterYear !== 'all' && r.year.toString() !== filterYear) return false;
        if (filterMonth !== 'all' && r.month.toString() !== filterMonth) return false;
        return true;
    });

    const displaySlip = filteredSlips[0] || lastSlip;

    const nextPayoutDate = endOfMonth(new Date());
    const daysLeft = differenceInDays(nextPayoutDate, new Date());

    const chartData = [
        { name: 'Net Pay', value: displaySlip?.netPay || 1, color: 'var(--color-brand-500)' },
        { name: 'Deductions', value: displaySlip?.totalDeductions || 0, color: '#f97316' },
        { name: 'Taxes', value: displaySlip?.tax || 0, color: '#f43f5e' },
    ];

    return <div>
        <Topbar title="My Payslips" breadcrumb={['Finance']} />
        <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-4 sm:space-y-6 bg-surface-2/50 min-h-[calc(100vh-64px)]">

            {/* Top Stats Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {/* Card 1 */}
                <div className="bg-surface rounded-md p-4 relative overflow-hidden flex items-center border border-line shadow-xs">
                    <div className="flex items-center gap-4 relative z-10 w-full">
                        <div className="w-10 h-10 rounded-xl bg-brand-500 text-white flex items-center justify-center shrink-0">
                            <Wallet className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <p className="text-xs font-semibold text-fg-muted mb-0.5">Last Month Net Pay</p>
                            <p className="text-xl font-semibold text-fg">{lastSlip ? INR(lastSlip.netPay) : '—'}</p>
                            {slips.length > 1 ? (
                                <p className={`text-[10px] font-semibold flex items-center gap-1 mt-0.5 ${momGrowth > 0 ? 'text-emerald-500' : momGrowth < 0 ? 'text-rose-500' : 'text-fg-subtle'}`}>
                                    {momGrowth > 0 ? <TrendingUp className="w-3 h-3" /> : momGrowth < 0 ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                                    {momGrowth > 0 ? '+' : ''}{momGrowth.toFixed(1)}% <span className="text-fg-subtle font-medium">vs last month</span>
                                </p>
                            ) : (
                                <p className="text-[10px] font-medium text-fg-subtle mt-0.5">No previous data</p>
                            )}
                        </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-12">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={sparklineData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorIndigo" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="var(--color-brand-500)" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="var(--color-brand-500)" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <Area type="monotone" dataKey="v" stroke="var(--color-brand-500)" strokeWidth={1.5} fillOpacity={1} fill="url(#colorIndigo)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Card 2 */}
                <div className="bg-surface rounded-md p-4 relative overflow-hidden flex items-center border border-line shadow-xs">
                    <div className="flex items-center gap-4 relative z-10 w-full">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                            <BarChart2 className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <p className="text-xs font-semibold text-fg-muted mb-0.5">YTD {ytdYear} Earnings</p>
                            <p className="text-xl font-semibold text-fg">{INR(ytd)}</p>

                        </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-12">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={sparklineData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorEmerald" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <Area type="monotone" dataKey="v" stroke="#10b981" strokeWidth={1.5} fillOpacity={1} fill="url(#colorEmerald)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Card 3 */}
                <div className="bg-surface rounded-md p-4 relative overflow-hidden flex items-center border border-line shadow-xs">
                    <div className="flex items-center gap-4 relative z-10 w-full">
                        <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                            <FileText className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <p className="text-xs font-semibold text-fg-muted mb-0.5">Total Payslips</p>
                            <p className="text-xl font-semibold text-fg">{slips.length}</p>
                            <p className="text-[10px] font-medium text-fg-subtle mt-0.5">This Year</p>
                        </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-12">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={sparklineData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorAmber" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <Area type="monotone" dataKey="v" stroke="#f59e0b" strokeWidth={1.5} fillOpacity={1} fill="url(#colorAmber)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Card 4 */}
                <div className="bg-surface rounded-md p-4 relative overflow-hidden flex items-center border border-line shadow-xs">
                    <div className="flex items-center gap-4 relative z-10 w-full">
                        <div className="w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center shrink-0">
                            <FileDown className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <p className="text-xs font-semibold text-fg-muted mb-0.5">YTD Deductions</p>
                            <p className="text-xl font-semibold text-fg">{INR(ytdDeductions)}</p>
                            <p className="text-[10px] font-medium text-fg-subtle mt-0.5">This Year</p>
                        </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-12">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={sparklineData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorBlue" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <Area type="monotone" dataKey="v" stroke="#3b82f6" strokeWidth={1.5} fillOpacity={1} fill="url(#colorBlue)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* Left Column */}
                <div className="lg:col-span-8 flex flex-col gap-4 sm:gap-6">

                    {/* Recent Payslips */}
                    <div className="bg-surface rounded-md p-4 sm:p-6 border border-line shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
                            <h2 className="text-lg font-semibold text-fg flex items-center gap-2">
                                My Payslips
                            </h2>
                            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
                                <div className="flex items-center gap-1.5 text-fg-muted w-full sm:w-auto mb-1 sm:mb-0 hidden sm:flex">
                                    <Filter className="w-4 h-4" />
                                    <span className="text-xs font-semibold">Filter:</span>
                                </div>
                                <Select
                                    value={filterMonth === 'all' ? '' : filterMonth}
                                    onChange={(val) => setFilterMonth(val || 'all')}
                                    options={MONTHS.map((m, i) => ({ value: (i + 1).toString(), label: m }))}
                                    placeholder="All Months"
                                    className="flex-1 sm:flex-none sm:!w-[130px]"
                                    triggerClassName="text-xs font-semibold text-fg-2 bg-surface border border-line outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-500 rounded-lg px-3 py-2 cursor-pointer hover:border-line-strong transition-colors w-full"
                                />
                                <Select
                                    value={filterYear === 'all' ? '' : filterYear}
                                    onChange={(val) => setFilterYear(val || 'all')}
                                    options={availableYears.map(y => ({ value: y.toString(), label: y.toString() }))}
                                    placeholder="All Years"
                                    className="flex-1 sm:flex-none sm:!w-[110px]"
                                    triggerClassName="text-xs font-semibold text-fg-2 bg-surface border border-line outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-500 rounded-lg px-3 py-2 cursor-pointer hover:border-line-strong transition-colors w-full"
                                />
                            </div>
                        </div>

                        {isLoading ? (
                            <div className="space-y-4">
                                {[...Array(3)].map((_, i) => <div key={i} className="h-20 bg-surface-2 rounded-xl animate-pulse" />)}
                            </div>
                        ) : filteredSlips.length === 0 ? (
                            <div className="py-12 text-center">
                                <FileText className="w-12 h-12 mx-auto mb-3 text-gray-200" />
                                <p className="text-sm font-medium text-fg-muted">No payslips found</p>
                            </div>
                        ) : (
                            <div className="space-y-3 relative max-h-[450px] overflow-y-auto pr-1 sm:pr-2 custom-scrollbar">
                                <div className='hidden sm:block absolute w-[2px] h-full bg-surface-4 left-[3px] z-0'>
                                </div>
                                {filteredSlips.map((r: any, idx: number) => (
                                    <div key={r.id} className="relative sm:pl-8 z-10">
                                        <div className="hidden sm:block absolute left-[1.5px] top-1/2 z-20">
                                            <div className="w-[6px] h-[6px] rounded-full bg-brand-600 ring-[3px] ring-brand-50" />
                                        </div>

                                        <div
                                            onClick={() => openPayslip(r)}
                                            className="bg-surface border border-line hover:bg-surface-2/50 p-3 sm:p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 cursor-pointer transition-all group"
                                        >
                                            <div className="flex items-center gap-3 sm:gap-4">
                                                <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 bg-brand-50/70 rounded-2xl flex flex-col items-center justify-center text-brand-600 transition-colors">
                                                    <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider">{MONTHS_S[r.month - 1]}</span>
                                                    <span className="text-xs sm:text-sm font-semibold">{r.year}</span>
                                                </div>
                                                <div>
                                                    <p className="text-sm font-semibold text-fg mb-0.5 sm:mb-1">{MONTHS[r.month - 1]} {r.year}</p>
                                                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-fg-muted">
                                                        <span>{r.presentDays || 0}/{r.workingDays || 0} days</span>
                                                        <span className="text-fg-subtle">•</span>
                                                        <span>Gross: {INR(r.grossEarnings)}</span>
                                                        <span className="text-fg-subtle">•</span>
                                                        <span>Deduction: {INR(r.totalDeductions)}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between md:justify-end gap-4 mt-3 md:mt-0 pt-3 md:pt-0 border-t border-line md:border-0">
                                                <div className="text-left md:text-right flex flex-row md:flex-col items-center md:items-end gap-2 md:gap-1">
                                                    <p className="text-base font-semibold text-fg">{INR(r.netPay)}</p>
                                                    <span className={`text-[9px] font-semibold ${r.status === 'PAID' ? 'text-emerald-600 bg-emerald-50' : 'text-yellow-600 bg-yellow-100'} px-2 py-0.5 rounded-full uppercase tracking-wider`}>{r.status}</span>
                                                </div>
                                                <button className="w-9 h-9 shrink-0 rounded-xl border border-line flex items-center justify-center text-fg-subtle group-hover:text-brand-600 group-hover:border-brand-200 transition-colors">
                                                    <Download className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>

                                    </div>
                                ))}

                            </div>
                        )}
                    </div>

                </div>

                {/* Right Column */}
                <div className="lg:col-span-4 flex flex-col gap-6">

                    {/* Salary Overview */}
                    <div className="bg-surface rounded-md p-6 border border-line shadow-xs">
                        <h2 className="text-[15px]  font-medium text-fg mb-6">Salary Overview</h2>

                        <div className="flex flex-col xl:flex-row items-center justify-between gap-4">
                            <div className="w-[150px] shrink-0 h-[85px] relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={chartData}
                                            cx="50%"
                                            cy="100%"
                                            startAngle={180}
                                            endAngle={0}
                                            innerRadius={55}
                                            outerRadius={75}
                                            paddingAngle={0}
                                            dataKey="value"
                                            stroke="var(--surface)"
                                            strokeWidth={4}
                                        >
                                            {chartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute left-0 right-0 bottom-0 flex flex-col items-center justify-end">
                                    <p className="text-[9px] font-semibold text-fg-subtle/80 uppercase tracking-wider mb-0.5">Net Pay</p>
                                    <p className="text-lg font-semibold text-fg leading-none">{displaySlip ? INR(displaySlip.netPay) : '—'}</p>
                                    {displaySlip && <p className="text-[9px] font-medium text-fg-muted mt-1">{MONTHS[displaySlip.month - 1]} {displaySlip.year}</p>}
                                </div>
                            </div>

                            <div className="w-full flex-1 space-y-4">
                                <div className="flex items-center text-sm">
                                    <div className="flex items-center gap-2 w-24">
                                        <div className="w-2.5 h-2.5 rounded-full bg-brand-500 shrink-0"></div>
                                        <span className="font-medium text-fg-2 truncate">Net Pay</span>
                                    </div>
                                    <div className="flex-1 flex justify-end items-center gap-2">
                                        <span className="font-semibold text-fg text-sm whitespace-nowrap">{displaySlip ? INR(displaySlip.netPay) : '—'}</span>
                                        <span className="text-[11px] font-medium text-fg-subtle w-10 text-right shrink-0">{displaySlip && displaySlip.grossEarnings ? ((displaySlip.netPay / displaySlip.grossEarnings) * 100).toFixed(1) : '0.0'}%</span>
                                    </div>
                                </div>
                                <div className="flex items-center text-sm">
                                    <div className="flex items-center gap-2 w-24">
                                        <div className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0"></div>
                                        <span className="font-medium text-fg-2 truncate">Deductions</span>
                                    </div>
                                    <div className="flex-1 flex justify-end items-center gap-2">
                                        <span className="font-semibold text-fg text-sm whitespace-nowrap">{displaySlip ? INR(displaySlip.totalDeductions) : '—'}</span>
                                        <span className="text-[11px] font-medium text-fg-subtle w-10 text-right shrink-0">{displaySlip && displaySlip.grossEarnings ? ((displaySlip.totalDeductions / displaySlip.grossEarnings) * 100).toFixed(1) : '0.0'}%</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>


                    {/* Upcoming Payout */}
                    <div className="bg-surface rounded-md p-4 flex items-center gap-4 border border-line shadow-xs">
                        <div className="w-12 h-12 bg-brand-50 rounded-xl flex items-center justify-center text-brand-600 shrink-0">
                            <Calendar className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider mb-0.5">Upcoming Payout</p>
                            <p className="text-xs text-fg-2 font-medium">Next salary credit in <span className="font-semibold text-fg text-sm ml-0.5">{daysLeft} Days</span></p>
                            <p className="text-[10px] text-fg-subtle font-medium mt-1">On {format(nextPayoutDate, 'dd MMM yyyy')}</p>
                        </div>

                    </div>

                </div>
            </div>
        </div>

        {selected && <PayslipDetailModal record={selected} onClose={() => setSelected(null)} />}
    </div >

}
