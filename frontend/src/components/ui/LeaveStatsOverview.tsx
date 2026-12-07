import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import api from '@/lib/api';
import {
    Calendar,
    Check,
    Clock,
    X,
    TrendingUp,
    TrendingDown,
    List,
    ArrowRight
} from 'lucide-react';

export default function LeaveStatsOverview() {
    const { data: allRequests = [] } = useQuery({
        queryKey: ['leave-requests', 'stats'],
        queryFn: () => api.get('/leaves', { params: { limit: 500 } }).then(r => r.data.data?.data || r.data?.data || [])
    });

    const totalRequests = allRequests.length;
    const approvedCount = allRequests.filter((r: any) => r.status === 'APPROVED').length;
    const pendingCount = allRequests.filter((r: any) => r.status === 'PENDING').length;
    const rejectedCount = allRequests.filter((r: any) => r.status === 'REJECTED').length;

    const approvedPct = totalRequests > 0 ? ((approvedCount / totalRequests) * 100).toFixed(1) : '0';
    const pendingPct = totalRequests > 0 ? ((pendingCount / totalRequests) * 100).toFixed(1) : '0';
    const rejectedPct = totalRequests > 0 ? ((rejectedCount / totalRequests) * 100).toFixed(1) : '0';

    // Calculate Month-over-Month (MoM) trends dynamically
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;

    const thisMonthRequests = allRequests.filter((r: any) => {
        const d = new Date(r.createdAt || r.fromDate);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });

    const lastMonthRequests = allRequests.filter((r: any) => {
        const d = new Date(r.createdAt || r.fromDate);
        return d.getMonth() === lastMonth && d.getFullYear() === lastMonthYear;
    });

    const calcTrend = (currCount: number, prevCount: number) => {
        if (prevCount === 0) {
            return { text: currCount > 0 ? '+100%' : '0%', isUp: true };
        }
        const diff = Math.round(((currCount - prevCount) / prevCount) * 100);
        return {
            text: `${diff >= 0 ? '+' : ''}${diff}%`,
            isUp: diff >= 0
        };
    };

    const totalTrend = calcTrend(thisMonthRequests.length, lastMonthRequests.length);
    const approvedTrend = calcTrend(
        thisMonthRequests.filter((r: any) => r.status === 'APPROVED').length,
        lastMonthRequests.filter((r: any) => r.status === 'APPROVED').length
    );
    const pendingTrend = calcTrend(
        thisMonthRequests.filter((r: any) => r.status === 'PENDING').length,
        lastMonthRequests.filter((r: any) => r.status === 'PENDING').length
    );
    const rejectedTrend = calcTrend(
        thisMonthRequests.filter((r: any) => r.status === 'REJECTED').length,
        lastMonthRequests.filter((r: any) => r.status === 'REJECTED').length
    );

    // Leave Type distribution
    const typeMap: Record<string, number> = {};
    allRequests.forEach((r: any) => {
        const t = r.leaveType || 'Other';
        typeMap[t] = (typeMap[t] || 0) + 1;
    });

    const COLORS = ['var(--color-brand-600)', '#10b981', '#ef4444', '#f59e0b', '#ec4899', '#8b5cf6', '#3b82f6'];
    const typeData = Object.entries(typeMap)
        .map(([name, value], idx) => {
            const pct = totalRequests > 0 ? Math.round((value / totalRequests) * 100) : 0;
            return {
                name,
                value,
                pct,
                color: COLORS[idx % COLORS.length]
            };
        })
        .sort((a, b) => b.value - a.value);

    const top5Types = typeData.slice(0, 5);
    const extraTypesCount = Math.max(0, typeData.length - 5);

    const approvalData = [
        { name: 'Approved', value: approvedCount, color: '#10b981' },
        { name: 'Pending', value: pendingCount, color: '#f59e0b' },
        { name: 'Rejected', value: rejectedCount, color: '#ef4444' },
    ].filter(d => d.value > 0);

    return (
        <div className="space-y-4 mb-6">
            {/* Top 4 Summary Cards */}
            <div className="cf-frame bg-surface"><span className="cf-corner-b" aria-hidden /><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-line">
                {/* Total Requests Card */}
                <div className="bg-surface p-5 flex items-center justify-between">
                    <div>
                        <span className="eyebrow">Total Requests</span>
                        <div className="flex items-baseline gap-2 mt-3">
                            <span className="text-[30px] leading-none font-light tracking-[-0.03em] text-fg tabular-nums">{totalRequests}</span>
                            <span className={`inline-flex items-center text-xs font-semibold ${totalTrend.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                                {totalTrend.isUp ? <TrendingUp className="w-3 h-3 mr-0.5" /> : <TrendingDown className="w-3 h-3 mr-0.5" />}
                                {totalTrend.text}
                            </span>
                        </div>
                        <span className="text-[11px] text-fg-subtle mt-1 block">vs. last month</span>
                    </div>
                    <div className="w-9 h-9 rounded-full border border-line text-brand-600 flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4" />
                    </div>
                </div>

                {/* Approved Card */}
                <div className="bg-surface p-5 flex items-center justify-between">
                    <div>
                        <span className="eyebrow">Approved</span>
                        <div className="flex items-baseline gap-2 mt-3">
                            <span className="text-[30px] leading-none font-light tracking-[-0.03em] text-fg tabular-nums">{approvedCount}</span>
                            <span className={`inline-flex items-center text-xs font-semibold ${approvedTrend.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                                {approvedTrend.isUp ? <TrendingUp className="w-3 h-3 mr-0.5" /> : <TrendingDown className="w-3 h-3 mr-0.5" />}
                                {approvedTrend.text}
                            </span>
                        </div>
                        <span className="text-[11px] text-fg-subtle mt-1 block">{approvedPct}% of total</span>
                    </div>
                    <div className="w-9 h-9 rounded-full border border-line text-emerald-600 flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                    </div>
                </div>

                {/* Pending Card */}
                <div className="bg-surface p-5 flex items-center justify-between">
                    <div>
                        <span className="eyebrow">Pending</span>
                        <div className="flex items-baseline gap-2 mt-3">
                            <span className="text-[30px] leading-none font-light tracking-[-0.03em] text-fg tabular-nums">{pendingCount}</span>
                            <span className={`inline-flex items-center text-xs font-semibold ${pendingTrend.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                                {pendingTrend.isUp ? <TrendingUp className="w-3 h-3 mr-0.5" /> : <TrendingDown className="w-3 h-3 mr-0.5" />}
                                {pendingTrend.text}
                            </span>
                        </div>
                        <span className="text-[11px] text-fg-subtle mt-1 block">{pendingPct}% of total</span>
                    </div>
                    <div className="w-9 h-9 rounded-full border border-line text-amber-600 flex items-center justify-center shrink-0">
                        <Clock className="w-4 h-4" />
                    </div>
                </div>

                {/* Rejected Card */}
                <div className="bg-surface p-5 flex items-center justify-between">
                    <div>
                        <span className="eyebrow">Rejected</span>
                        <div className="flex items-baseline gap-2 mt-3">
                            <span className="text-[30px] leading-none font-light tracking-[-0.03em] text-fg tabular-nums">{rejectedCount}</span>
                            <span className={`inline-flex items-center text-xs font-semibold ${rejectedTrend.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                                {rejectedTrend.isUp ? <TrendingUp className="w-3 h-3 mr-0.5" /> : <TrendingDown className="w-3 h-3 mr-0.5" />}
                                {rejectedTrend.text}
                            </span>
                        </div>
                        <span className="text-[11px] text-fg-subtle mt-1 block">{rejectedPct}% of total</span>
                    </div>
                    <div className="w-9 h-9 rounded-full border border-line text-red-600 flex items-center justify-center shrink-0">
                        <X className="w-4 h-4" />
                    </div>
                </div>
            </div></div>

            {/* Bottom 3 Analytics Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Donut Chart Card - Leave Type */}
                <div className="lg:col-span-5 bg-surface rounded-md p-5 border border-line flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <span className="w-1.5 h-4 bg-brand-600 rounded-full" />
                            <h3 className="text-[15px]  font-medium text-fg">Leave Type</h3>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                            {/* Donut Ring */}
                            <div className="w-32 h-32 relative shrink-0">
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                                    <span className="text-xl font-semibold text-fg leading-none">{totalRequests}</span>
                                    <span className="text-[10px] text-fg-subtle font-medium mt-0.5">Total Requests</span>
                                </div>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={typeData.length > 0 ? typeData : [{ name: 'None', value: 1, color: 'var(--surface-3)' }]}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={42}
                                            outerRadius={58}
                                            dataKey="value"
                                            stroke="none"
                                            paddingAngle={2}
                                        >
                                            {(typeData.length > 0 ? typeData : [{ color: 'var(--surface-3)' }]).map((entry: any, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip contentStyle={{ background: 'var(--surface)', color: 'var(--fg)', fontSize: '12px', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Legend Breakdown */}
                            <div className="flex-1 space-y-2 max-h-[140px] overflow-y-auto scrollbar-thin pr-1">
                                {top5Types.map((item, idx) => (
                                    <div key={idx} className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2 truncate max-w-[120px]">
                                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                            <span className="text-fg-2 font-medium truncate" title={item.name}>{item.name}</span>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className="font-semibold text-fg">{item.value}</span>
                                            <span className="text-fg-subtle w-7 text-right text-[11px]">{item.pct}%</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {extraTypesCount > 0 && (
                        <div className="mt-3 pt-2 border-t border-line">
                            <Link
                                href="/leaves/policies"
                                className="text-xs font-semibold text-brand-600 hover:text-brand-800 cursor-pointer"
                            >
                                + {extraTypesCount} more types &gt;
                            </Link>
                        </div>
                    )}
                </div>

                {/* Top 5 Leave Types List */}
                <div className="lg:col-span-4 bg-surface rounded-md p-5 border border-line flex flex-col justify-between">
                    <div>
                        <h3 className="text-[15px]  font-medium text-fg mb-3">Top 5 Leave Types</h3>
                        <div className="space-y-2.5">
                            {top5Types.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2 truncate max-w-[130px]">
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                        <span className="text-fg-2 font-medium truncate" title={item.name}>{item.name}</span>
                                    </div>
                                    <div className="flex items-center gap-4 shrink-0">
                                        <span className="font-semibold text-fg">{item.value}</span>
                                        <span className="text-fg-subtle w-8 text-right text-[11px]">{item.pct}%</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-line">
                        <Link
                            href="/leaves/policies"
                            className="text-xs font-semibold text-brand-600 hover:text-brand-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                            View all leave types <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>

                {/* All Leave Types Promo Card */}
                <div className="lg:col-span-3 bg-brand-50 border border-brand-100/90 rounded-md p-5 relative overflow-hidden flex flex-col justify-between">
                    <div>
                        <div className="w-10 h-10 rounded-md bg-brand-100 text-brand-600 flex items-center justify-center mb-3">
                            <List className="w-5 h-5" />
                        </div>
                        <h3 className="text-sm font-semibold text-brand-900">All Leave Types</h3>
                        <p className="text-xs text-brand-700/80 mt-1.5 leading-relaxed">
                            View complete breakdown of leave types with request counts and percentage.
                        </p>
                    </div>

                    <div className="mt-4 z-10">
                        <Link
                            href="/leaves/policies"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface border border-brand-200 text-brand-600 rounded-lg text-xs font-semibold hover:bg-brand-50 transition-colors shadow-2xs cursor-pointer"
                        >
                            View All <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>

                    {/* Decorative Background Illustration */}
                    <svg
                        className="absolute -right-4 -bottom-4 w-28 h-28 text-brand-200/50 pointer-events-none"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 5h5v5h-5z" />
                    </svg>
                </div>
            </div>
        </div>
    );
}
