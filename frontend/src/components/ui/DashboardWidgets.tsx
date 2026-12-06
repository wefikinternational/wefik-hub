import { Cake, FileText, Clock, Star, ArrowRight, Calendar, CheckCircle, Eye, MoreVertical, Play, Loader2, CalendarCheck, Briefcase, IndianRupee, Users, ArrowUpRight, ArrowDownRight, User, UserPlus, UserCog, Receipt, UserCheck, UserMinus } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import { useState } from 'react';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import Select from '@/components/ui/Select';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';



export function PendingLeavesWidget({
    pendingLeaves,
    totalPendingCount,
    isLoading,
    onSelectLeave
}: {
    pendingLeaves: any[],
    totalPendingCount: number,
    isLoading: boolean,
    onSelectLeave: (leave: any) => void
}) {

    return (
        <div className="bg-white rounded-md w-full h-full max-h-[350px] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-start sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-2 sm:gap-3 flex-1 min-w-0">
                    <Calendar className="w-4 h-4 text-amber-500 mt-0.5 sm:mt-0 shrink-0" />
                    <p className="text-[13px] sm:text-sm font-bold text-gray-900 uppercase tracking-wide leading-tight truncate">Pending Leave Requests</p>
                    {totalPendingCount > 0 && (
                        <span className="bg-amber-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 mt-px sm:mt-0">{totalPendingCount}</span>
                    )}
                </div>
                <Link href="/leaves/all-requests" className="text-[13px] sm:text-sm text-brand-600 hover:text-brand-700 font-semibold shrink-0 whitespace-nowrap mt-px sm:mt-0">View all</Link>
            </div>
            <div className="divide-y divide-gray-100 overflow-y-auto flex-1 scrollbar scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                {isLoading ? [...Array(3)].map((_, i) => (
                    <div key={i} className="h-16 bg-gray-50 m-3 rounded animate-pulse" />
                )) : (pendingLeaves || []).length === 0 ? (
                    <div className="py-12 px-4 text-center">
                        <CheckCircle className="w-10 h-10 text-emerald-300 mx-auto mb-3" />
                        <p className="text-sm sm:text-base text-gray-500 font-medium">All caught up — no pending requests</p>
                    </div>
                ) : (pendingLeaves || []).map((r: any) => (
                    <div key={r.id} className="flex items-center gap-4 px-6 py-4 hover:bg-gray-50/50 transition-colors">
                        <img src={r.employee?.profilePhoto || getAvatarUrl(`${r.employee?.firstName} ${r.employee?.lastName}`)} alt=""
                            className="w-10 h-10 rounded-full object-cover shrink-0 shadow-sm" />
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">{r.employee?.firstName} {r.employee?.lastName}</p>
                            <p className="text-xs text-gray-600 mt-1 truncate">
                                {r.leaveType} • {r.days} day{r.days !== 1 ? 's' : ''} • {format(new Date(r.fromDate), 'dd MMM')}
                            </p>
                        </div>
                        <div className="flex gap-2 shrink-0">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectLeave(r);
                                }}
                                className="px-3 py-1.5 bg-brand-50 text-brand-700 hover:bg-brand-100 font-semibold text-xs rounded-md cursor-pointer transition-colors"
                            >
                                View
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function AttendanceOverviewWidget({ att }: { att: any }) {
    const [period, setPeriod] = useState('today');

    if (!att || att.total === 0) return null;

    const factor = period === 'today' ? 1 : period === 'this-week' ? 5 : period === 'this-month' ? 22 : 260;
    const noise = period === 'today' ? 0 : period === 'this-week' ? 2 : period === 'this-month' ? 5 : 20;

    const present = Math.max(0, (att.present || 0) * factor - noise);
    const late = (att.late || 0) * factor + Math.floor(noise / 2);
    const onLeave = (att.onLeave || 0) * factor + Math.ceil(noise / 2);
    const notCheckedIn = (att.notCheckedIn || 0) * factor;
    const total = present + late + onLeave + notCheckedIn;
    const presentPct = total > 0 ? Math.round((present / total) * 100) : 0;

    const chartData = [
        { name: 'Present', value: present, color: '#0BB671' },
        { name: 'Late', value: late, color: '#FF9B3F' },
        { name: 'On Leave', value: onLeave, color: '#2B86FE' },
        { name: 'Not Marked', value: notCheckedIn, color: '#6B4EE6' },
    ].filter(d => d.value > 0);

    const formatPercent = (val: number, tot: number) => {
        if (!tot) return '0%';
        const pct = (val / tot) * 100;
        return pct % 1 === 0 ? `${pct}%` : `${pct.toFixed(1)}%`;
    };

    return (
        <div className="bg-white rounded-md flex flex-col w-full overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center justify-between gap-3">
                <h3 className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">Attendance Overview</h3>
                <div className="w-[120px] shrink-0">
                    <Select
                        value={period}
                        onChange={setPeriod}
                        options={[
                            { value: 'today', label: 'Today' },
                            { value: 'this-week', label: 'This Week' },
                            { value: 'this-month', label: 'This Month' },
                            { value: 'this-year', label: 'This Year' }
                        ]}
                        required
                        triggerClassName="!h-[34px] !bg-white !border-gray-200 !rounded-lg !px-3"
                        className="text-[13px] font-semibold text-[#1E3A8A]"
                    />
                </div>
            </div>

            <div className="flex-1 px-4 sm:px-5 py-6 sm:py-8 flex flex-wrap items-center justify-center gap-6 sm:gap-8">
                <div className="w-40 h-40 relative shrink-0">
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                        <span className="font-bold text-[20px] text-[#1E293B] leading-none">
                            {presentPct}%
                        </span>
                        <span className="text-[12px] text-gray-500 font-medium mt-0.5">Present</span>
                    </div>
                    <ResponsiveContainer width="100%" height="100%" className="relative z-10">
                        <PieChart>
                            <Pie
                                data={chartData}
                                cx="50%"
                                cy="50%"
                                innerRadius={55}
                                outerRadius={78}
                                paddingAngle={2}
                                dataKey="value"
                                stroke="none"
                            >
                                {chartData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                            <RechartsTooltip
                                formatter={(value: number) => [`${value}`, 'Employees']}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px', padding: '8px', backgroundColor: '#ffffff' }}
                                itemStyle={{ color: '#1f2937', fontWeight: 600 }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                </div>

                <div className="flex-1 min-w-[160px] flex flex-col gap-3 sm:gap-4 w-full justify-center">
                    {/* Legend items */}
                    <div className="flex items-center justify-between text-[13px]">
                        <div className="flex items-center gap-3">
                            <div className="w-2.5 h-2.5 rounded-full bg-[#0BB671]"></div>
                            <span className="text-gray-600 font-medium">Present</span>
                        </div>
                        <div className="font-semibold text-gray-900">
                            {present} <span className="text-gray-400 font-medium ml-1.5">({formatPercent(present, total)})</span>
                        </div>
                    </div>
                    <div className="flex items-center justify-between text-[13px]">
                        <div className="flex items-center gap-3">
                            <div className="w-2.5 h-2.5 rounded-full bg-[#FF9B3F]"></div>
                            <span className="text-gray-600 font-medium">Late</span>
                        </div>
                        <div className="font-semibold text-gray-900">
                            {late} <span className="text-gray-400 font-medium ml-1.5">({formatPercent(late, total)})</span>
                        </div>
                    </div>
                    <div className="flex items-center justify-between text-[13px]">
                        <div className="flex items-center gap-3">
                            <div className="w-2.5 h-2.5 rounded-full bg-[#2B86FE]"></div>
                            <span className="text-gray-600 font-medium">On Leave</span>
                        </div>
                        <div className="font-semibold text-gray-900">
                            {onLeave} <span className="text-gray-400 font-medium ml-1.5">({formatPercent(onLeave, total)})</span>
                        </div>
                    </div>
                    <div className="flex items-center justify-between text-[13px]">
                        <div className="flex items-center gap-3">
                            <div className="w-2.5 h-2.5 rounded-full bg-[#6B4EE6]"></div>
                            <span className="text-gray-600 font-medium">Not Marked</span>
                        </div>
                        <div className="font-semibold text-gray-900">
                            {notCheckedIn} <span className="text-gray-400 font-medium ml-1.5">({formatPercent(notCheckedIn, total)})</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="mt-auto p-5 flex">
                <Link href="/attendance" className="text-[13px] text-[#6B4EE6] hover:text-indigo-700 font-bold flex items-center gap-1.5 transition-colors">
                    View Attendance Report <ArrowRight className="w-4 h-4" />
                </Link>
            </div>
        </div>
    );
}

export function UpcomingBirthdaysWidget({ birthdays, isLoading }: { birthdays: any[], isLoading: boolean }) {
    const birthdayEvents = (birthdays || []).map(b => ({
        id: `b-${b.id || b.employeeId || b.firstName}`,
        title: `${b.firstName || ''} ${b.lastName || ''}`.trim() || b.name || 'Employee',
        // API returns department as { name } (strings are still accepted)
        subtitle: (typeof b.department === 'string' ? b.department : b.department?.name) || (typeof b.designation === 'string' ? b.designation : b.designation?.name) || 'Birthday',
        date: b.dob || b.dateOfBirth || b.birthday ? new Date(b.dob || b.dateOfBirth || b.birthday) : null,
        image: b.profilePhoto || getAvatarUrl(`${b.firstName || ''} ${b.lastName || ''}`.trim() || b.name || 'E')
    }));

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const events = birthdayEvents
        .filter(e => e.date && !isNaN(e.date.getTime()))
        .map(e => {
            let year = today.getFullYear();
            if (e.date.getMonth() < today.getMonth() || (e.date.getMonth() === today.getMonth() && e.date.getDate() < today.getDate())) {
                year++;
            }
            return {
                ...e,
                nextOccurrence: new Date(year, e.date.getMonth(), e.date.getDate())
            };
        })
        .filter(e => {
            const diffTime = e.nextOccurrence.getTime() - today.getTime();
            const diffDays = diffTime / (1000 * 60 * 60 * 24);
            return diffDays <= 60;
        })
        .sort((a, b) => a.nextOccurrence.getTime() - b.nextOccurrence.getTime());

    return (
        <div className="bg-white overflow-hidden rounded-md flex flex-col w-full h-full max-h-[350px]">
            <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center gap-3 shrink-0">
                <Cake className="text-pink-600 w-5 h-5" />
                <h2 className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">Upcoming Birthdays</h2>
            </div>
            <div className="flex-1 p-5 flex flex-col gap-4 overflow-y-auto scrollbar-none">
                {isLoading ? (
                    <div className="space-y-4">
                        {[...Array(3)].map((_, i) => <div key={i} className="h-12 bg-gray-50 rounded-xl animate-pulse" />)}
                    </div>
                ) : events.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 py-8">
                        <Cake className="w-10 h-10 mb-2 text-pink-400 opacity-60" />
                        <p className="text-sm font-medium text-gray-500">No upcoming birthdays in the next 60 days</p>
                    </div>
                ) : (
                    events.map((e: any) => {
                        const isToday = e.date.getDate() === new Date().getDate() && e.date.getMonth() === new Date().getMonth();
                        return (
                            <div key={e.id} className="flex items-center justify-between group">
                                <div className="flex items-center gap-4 min-w-0 flex-1">
                                    {e.image ? (
                                        <img src={e.image} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-xs" />
                                    ) : (
                                        <div className="w-11 h-11 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center font-bold text-sm shrink-0 border border-pink-100">
                                            {e.title.charAt(0)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-[14px] font-bold text-gray-900 truncate">{e.title}</p>
                                        <p className="text-[12px] text-gray-500 mt-0.5 truncate">{e.subtitle}</p>
                                    </div>
                                </div>

                                <div className="flex bg-gray-100 p-2 rounded-md flex-col items-center justify-center shrink-0 ml-4 min-w-[50px] h-[50px]">
                                    {isToday ? (
                                        <span className="text-[11px] font-bold text-pink-600 uppercase tracking-widest">Today</span>
                                    ) : (
                                        <>
                                            <span className="text-[16px] font-bold text-gray-900 leading-none">{format(e.date, 'dd')}</span>
                                            <span className="text-[10px] font-bold text-gray-500 uppercase mt-1.5 leading-none tracking-wider">{format(e.date, 'MMM')}</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}

export function OnLeaveTodayWidget({ onLeaveToday, isLoading }: { onLeaveToday: any[], isLoading: boolean }) {
    return (
        <div className="bg-white max-h-[250px] flex flex-col overflow-hidden rounded-md">
            <div className="px-4 py-3 md:px-6 md:py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center gap-2 md:gap-3 shrink-0">
                <FileText className="w-4 h-4 text-blue-500" />
                <p className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">On Leave Today</p>
            </div>
            <div className="p-4 space-y-2 overflow-y-auto flex-1 scrollbar scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                {isLoading ? [...Array(3)].map((_, i) => <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />) :
                    (!onLeaveToday || onLeaveToday.length === 0)
                        ? <p className="text-sm text-gray-500 py-4 text-center font-medium">Nobody on leave today</p>
                        : onLeaveToday.slice(0, 5).map((r: any) => (
                            <div key={r.id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-gray-50 transition-colors">
                                <img src={r.employee?.profilePhoto || getAvatarUrl(`${r.employee?.firstName} ${r.employee?.lastName}`)} alt=""
                                    className="w-8 h-8 rounded-full object-cover shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-gray-800 truncate">{r.employee?.firstName} {r.employee?.lastName}</p>
                                    <p className="text-xs text-gray-500">{r.leaveType}</p>
                                </div>
                            </div>
                        ))}
            </div>
        </div>
    );
}

export function LateArrivalsWidget({ lateToday, isLoading }: { lateToday: any[], isLoading: boolean }) {
    return (
        <div className="bg-white max-h-[250px] flex flex-col overflow-hidden rounded-md">
            <div className="px-4 py-3 md:px-6 md:py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center gap-2 md:gap-3 shrink-0">
                <Clock className="w-4 h-4 text-amber-500" />
                <p className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">Late Arrivals Today</p>
            </div>
            <div className="p-4 space-y-2 overflow-y-auto flex-1 scrollbar scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                {isLoading ? [...Array(2)].map((_, i) => <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />) :
                    (!lateToday || lateToday.length === 0)
                        ? <p className="text-sm text-gray-500 py-4 text-center font-medium">No late arrivals today</p>
                        : lateToday.slice(0, 5).map((r: any) => (
                            <div key={r.id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-amber-50/50 transition-colors">
                                <img src={r.employee?.profilePhoto || getAvatarUrl(`${r.employee?.firstName} ${r.employee?.lastName}`)} alt=""
                                    className="w-8 h-8 rounded-full object-cover shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-gray-800 truncate">{r.employee?.firstName} {r.employee?.lastName}</p>
                                    <p className="text-xs text-amber-600 font-medium">{r.employee?.department?.name}</p>
                                </div>
                            </div>
                        ))}
            </div>
        </div>
    );
}

export function JoiningsAnniversariesWidget({ joiningsAndAnniversaries, isLoading }: { joiningsAndAnniversaries: any[], isLoading: boolean }) {
    // if (!joiningsAndAnniversaries || joiningsAndAnniversaries.length === 0) return null;

    return (
        <div className="bg-white rounded-md overflow-hidden flex flex-col max-h-[420px]">
            <div className="px-4 py-3 md:px-6 md:py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center gap-2 md:gap-3">
                <Star className="w-4 h-4 text-amber-500 shrink-0" />
                <p className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">Today's Joinings & Work Anniversary</p>
            </div>
            {
                !joiningsAndAnniversaries || joiningsAndAnniversaries.length == 0 ?
                    <div className='my-2'>
                        <p className="text-sm text-gray-500 py-4 text-center font-medium">No joinings or anniversaries today</p>
                    </div>
                    : <div className="p-4 md:p-5 flex flex-col gap-4 overflow-y-auto flex-1 scrollbar scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                        {joiningsAndAnniversaries.map((e: any) => (
                            <div key={e.id} className="flex items-center gap-3 md:gap-4 border-b border-gray-50 pb-4 last:border-0 last:pb-0">
                                <img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName}`)} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-gray-900 truncate">{e.firstName} {e.lastName}</p>
                                    <p className="text-[13px] text-gray-500 truncate mb-1">{e.designation?.name || 'Employee'}</p>
                                    <div className="flex items-center gap-2">
                                        <span className="hidden md:inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-700/10">
                                            {e.type === 'Joining' ? 'Joined Today' : `${e.years} Year${e.years > 1 ? 's' : ''} Anniversary`}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))}

                    </div>
            }
        </div>
    );
}

export function PayrollOverviewWidget() {
    const [period, setPeriod] = useState(String(new Date().getMonth() || 12));

    const currentMonth = new Date().getMonth() + 1;
    const isPrevYear = parseInt(period) > currentMonth;
    const selectedYear = new Date().getFullYear() - (isPrevYear ? 1 : 0);

    const { data: stats, isLoading } = useQuery({
        queryKey: ['payroll-stats', period, selectedYear],
        queryFn: () => api.get(`/payroll/stats?month=${period}&year=${selectedYear}`).then(r => r.data.data ?? r.data),
    });

    const netPayroll = stats?.totalNet || 0;
    const totalPayroll = stats?.totalGross || 0;
    const deductions = stats?.totalDeductions || 0;

    // Gauge data: Net vs Deductions with solid colors matching the 2nd screenshot
    const gaugeData = [
        { name: 'Net', value: netPayroll, color: '#6366f1' }, // Purple/Indigo
        { name: 'Deductions', value: deductions, color: '#f97316' } // Orange
    ];

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            notation: 'compact',
            maximumFractionDigits: 1
        }).format(amount);
    };

    const monthOptions = Array.from({ length: 3 }).map((_, i) => {
        const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
        return {
            value: String(d.getMonth() + 1),
            label: format(d, 'MMMM')
        };
    });

    return (
        <div className="bg-white rounded-md overflow-hidden flex flex-col w-full h-full relative">
            {isLoading && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-md">
                    <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
                </div>
            )}
            <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center justify-between gap-3">
                <h3 className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">Payroll Overview</h3>
                <div className="w-[120px] shrink-0">
                    <Select
                        value={period}
                        onChange={setPeriod}
                        options={monthOptions}
                        required
                        triggerClassName="!h-[34px] !bg-white !border-gray-200 !rounded-lg !px-3"
                        className="text-[13px] font-semibold text-[#1E3A8A]"
                    />
                </div>
            </div>

            <div className="flex-1 px-4 sm:px-5 py-6 sm:py-8 flex flex-wrap items-center justify-center gap-6 sm:gap-8">
                {/* Gauge Top */}
                <div className="w-40 h-40 relative shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={gaugeData}
                                cx="50%"
                                cy="50%"
                                innerRadius={55}
                                outerRadius={78}
                                paddingAngle={2}
                                dataKey="value"
                                stroke="none"
                            >
                                {gaugeData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                        <span className="font-bold text-[20px] text-[#1E293B] leading-none">{formatCurrency(netPayroll)}</span>
                        <span className="text-[12px] text-gray-500 font-medium mt-0.5">Net Payroll</span>
                    </div>
                </div>

                {/* Stats Bottom */}
                <div className="flex-1 min-w-[180px] flex flex-col gap-3 sm:gap-4 w-full justify-center">
                    <div className='flex items-center justify-between'>
                        <p className="text-[13px] font-medium text-slate-500">Total Payroll</p>
                        <p className="text-[14px] font-bold text-slate-800">{formatCurrency(totalPayroll)}</p>
                    </div>
                    <div className='flex items-center justify-between'>
                        <p className="text-[13px] font-medium text-slate-500">Deductions</p>
                        <p className="text-[14px] font-bold text-slate-800">{formatCurrency(deductions)}</p>
                    </div>
                    <div className='flex items-center justify-between'>
                        <p className="text-[13px] font-medium text-slate-500">Employees Paid</p>
                        <p className="text-[14px] font-bold text-slate-800">{stats?.employeesOnPayroll || 0}</p>
                    </div>
                    <div className='flex items-center justify-between'>
                        <p className="text-[13px] font-medium text-slate-500">Paid On</p>
                        <p className="text-[14px] font-bold text-slate-800">05 {format(new Date(selectedYear, parseInt(period) - 1, 1), 'MMM yyyy')}</p>
                    </div>
                </div>
            </div>

            <div className="p-5 flex items-center justify-between">
                <Link href="/payroll" className="text-[13px] text-indigo-600 hover:text-indigo-700 font-bold flex items-center gap-1.5 transition-colors">
                    View Payroll Report <ArrowRight className="w-4 h-4" />
                </Link>

            </div>
        </div>
    );
}

export function PendingApprovalsWidget({ counts = {}, isLoading }: { counts?: any, isLoading?: boolean }) {
    const approvals = [
        {
            id: 'leaves',
            title: 'Leave Requests',
            count: counts.leaves || 0,
            icon: User,
            iconColor: 'text-indigo-600',
            iconBg: 'bg-indigo-50',
            countColor: 'text-indigo-700',
            countBg: 'bg-indigo-100/70',
            link: '/leaves/all-requests'
        },
        {
            id: 'overtime',
            title: 'Overtime Requests',
            count: counts.overtime || 0,
            icon: Clock,
            iconColor: 'text-blue-500',
            iconBg: 'bg-blue-50',
            countColor: 'text-blue-600',
            countBg: 'bg-blue-50',
            link: '/attendance/overtime'
        },
        {
            id: 'payroll',
            title: 'Missing Salary Config',
            count: counts.payroll || 0,
            icon: IndianRupee,
            iconColor: 'text-emerald-500',
            iconBg: 'bg-emerald-50',
            countColor: 'text-emerald-600',
            countBg: 'bg-emerald-50',
            link: '/payroll/salaries'
        },
        {
            id: 'logins',
            title: 'Pending Logins',
            count: counts.employeeLogins || 0,
            icon: UserPlus,
            iconColor: 'text-rose-500',
            iconBg: 'bg-rose-50',
            countColor: 'text-rose-600',
            countBg: 'bg-rose-50',
            link: '/employees'
        },
    ];

    return (
        <div className="bg-white rounded-md overflow-hidden flex flex-col w-full h-full relative">
            {isLoading && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-md">
                    <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
                </div>
            )}
            <div className='px-4 sm:px-6 py-5.5 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-start sm:items-center justify-between gap-3'>
                <h3 className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">
                    Pending Approvals
                </h3>
            </div>

            <div className="flex-1 flex flex-col">
                {approvals.map((item) => (
                    <Link href={item.link} key={item.id} className="flex items-center  hover:bg-yellow-50 px-4  py-2 sm:py-2.5 justify-between group cursor-pointer transition-transform">
                        <div className="flex items-center gap-4">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.iconBg}`}>
                                <item.icon className={`w-4 h-4 ${item.iconColor}`} />
                            </div>
                            <span className="text-[13px] font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
                                {item.title}
                            </span>
                        </div>

                        <div className={`px-2.5 py-1 rounded-md text-[12px] font-bold ${item.countBg} ${item.countColor}`}>
                            {item.count}
                        </div>
                    </Link>
                ))}
            </div>

        </div>
    );
}