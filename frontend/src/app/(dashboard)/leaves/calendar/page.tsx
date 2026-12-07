'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { getDaysInMonth, startOfMonth, getDay } from 'date-fns';
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';

const LEAVE_COLORS = [
    'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-pink-500',
    'bg-purple-500', 'bg-teal-500', 'bg-orange-500', 'bg-cyan-500',
];

export default function LeaveCalendarPage() {
    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [expandedDay, setExpandedDay] = useState<number | null>(null);

    const { data: leaveData } = useQuery({
        queryKey: ['team-calendar', month, year],
        queryFn: () => api.get(`/leaves/calendar?month=${month}&year=${year}`).then(r => r.data.data || r.data),
    });

    const { data: holidayData } = useQuery({
        queryKey: ['holidays', year],
        queryFn: () => api.get(`/leaves/holidays?year=${year}`).then(r => r.data.data || r.data),
    });

    const leaves: any[] = leaveData || [];
    const holidays: any[] = holidayData || [];

    const prev = () => { setExpandedDay(null); if (month === 1) { setMonth(12); setYear(y => y - 1); } else setMonth(m => m - 1); };
    const next = () => { setExpandedDay(null); if (month === 12) { setMonth(1); setYear(y => y + 1); } else setMonth(m => m + 1); };

    const daysInMonth = getDaysInMonth(new Date(year, month - 1));
    const firstDow = getDay(startOfMonth(new Date(year, month - 1))); // 0=Sun

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];

    // Build per-day leave map
    const dayLeaveMap: Record<number, any[]> = {};
    for (const leave of leaves) {
        const from = new Date(leave.fromDate);
        const to = new Date(leave.toDate);
        const cur = new Date(from);
        while (cur <= to) {
            if (cur.getMonth() + 1 === month && cur.getFullYear() === year) {
                const d = cur.getDate();
                if (!dayLeaveMap[d]) dayLeaveMap[d] = [];
                dayLeaveMap[d].push(leave);
            }
            cur.setDate(cur.getDate() + 1);
        }
    }

    // Holiday map
    const holidayMap: Record<number, string> = {};
    for (const h of holidays) {
        const d = new Date(h.date);
        if (d.getMonth() + 1 === month) holidayMap[d.getDate()] = h.name;
    }

    // Assign colors to leave types
    const leaveColorMap: Record<string, string> = {};
    const uniqueLeaveTypes = [...new Set(leaves.map(l => l.leaveType))];
    uniqueLeaveTypes.forEach((type, i) => {
        leaveColorMap[type as string] = LEAVE_COLORS[i % LEAVE_COLORS.length];
    });

    const today = now.getDate();
    const isCurrentMonth = now.getMonth() + 1 === month && now.getFullYear() === year;

    const uniqueEmployees = Array.from(
        new Map(leaves.filter(l => l.employee).map(l => [l.employee.id, l.employee])).values()
    );

    return (
        <div className="bg-gradient-to-b from-surface-2/50 to-surface min-h-[calc(100vh-64px)]">
            <Topbar title="Team Leave Calendar" />
            <div className="px-5 py-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                    <Link href="/leaves" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg-2 transition-colors">
                        <ArrowLeft className="w-4 h-4" /> Back to Leaves
                    </Link>
                    <div className="flex items-center py-1 justify-between gap-2 bg-surface border border-line rounded-md overflow-hidden px-1 w-full sm:w-auto">
                        <button onClick={prev} className="p-2 hover:bg-surface-2 text-fg-subtle transition-colors rounded-lg">
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-semibold text-fg-2 flex-1 sm:flex-none sm:min-w-[150px] text-center">
                            {monthNames[month - 1]} {year}
                        </span>
                        <button onClick={next} className="p-2 hover:bg-surface-2 text-fg-subtle transition-colors rounded-lg">
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    {/* Calendar grid */}
                    <div className="lg:col-span-3 bg-surface rounded-md shadow overflow-hidden border border-line shadow-xs">
                        <div className="overflow-x-auto">
                            <div className="min-w-[600px] sm:min-w-full">
                                {/* Day headers */}
                                <div className="grid grid-cols-7 border-b border-line">
                                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                                        <div key={d} className={`py-2.5 text-center text-xs font-semibold ${d === 'Sun' || d === 'Sat' ? 'text-fg-subtle' : 'text-fg-2'}`}>{d}</div>
                                    ))}
                                </div>

                                {/* Days grid */}
                                <div className="grid grid-cols-7">
                                    {/* Empty cells for first week */}
                                    {[...Array(firstDow)].map((_, i) => (
                                        <div key={`empty-${i}`} className="min-h-[100px] border-b border-r border-line bg-surface-2/50" />
                                    ))}

                                    {[...Array(daysInMonth)].map((_, i) => {
                                        const d = i + 1;
                                        const dow = (firstDow + i) % 7;
                                        const isWeekend = dow === 0 || dow === 6;
                                        const isToday = isCurrentMonth && d === today;
                                        const dayLeaves = dayLeaveMap[d] || [];
                                        const holiday = holidayMap[d];

                                        return (
                                            <div key={d} className={`relative min-h-[120px] border-b border-r border-line p-2 transition-colors ${isWeekend ? 'bg-surface-2/50' : 'bg-surface hover:bg-surface-2/30'}`}>
                                                <div className="flex items-start justify-between mb-1.5">
                                                    <span className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${isToday ? 'bg-brand-600 text-white shadow-sm' :
                                                        isWeekend ? 'text-fg-subtle' : 'text-fg-2'
                                                        }`}>{d}</span>
                                                    {holiday && (
                                                        <span className="text-[9px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full font-medium truncate max-w-[70px] border border-purple-200">{holiday}</span>
                                                    )}
                                                </div>
                                                <div className="space-y-1">
                                                    {dayLeaves.slice(0, 3).map((l: any) => (
                                                        <div key={l.id}
                                                            className={`${leaveColorMap[l.leaveType]} text-white text-[10px] px-1.5 py-0.5 rounded truncate font-medium shadow-sm`}
                                                            title={`${l.employee.firstName} ${l.employee.lastName} — ${l.leaveType}`}>
                                                            {l.employee.firstName} {l.employee.lastName}
                                                        </div>
                                                    ))}
                                                    {dayLeaves.length > 3 && (
                                                        <button onClick={(e) => { e.stopPropagation(); setExpandedDay(d); }} className="text-[10px] text-brand-600 hover:text-brand-700 font-medium px-1 cursor-pointer w-full text-left bg-brand-50 hover:bg-brand-100 rounded py-0.5 transition-colors">
                                                            +{dayLeaves.length - 3} more
                                                        </button>
                                                    )}
                                                </div>

                                                {/* Popover Modal for More Leaves */}
                                                {expandedDay === d && (
                                                    <>
                                                        <div className="fixed inset-0 z-40" onClick={() => setExpandedDay(null)} />
                                                        <div className="absolute top-10 left-1/2 -translate-x-1/2 z-50 w-56 bg-surface rounded-xl shadow-2xl border border-line overflow-hidden">
                                                            <div className="flex items-center justify-between px-4 py-2.5 bg-surface-2 border-b border-line">
                                                                <span className="text-xs font-semibold text-fg">{monthNames[month - 1]} {d}, {year}</span>
                                                                <button onClick={(e) => { e.stopPropagation(); setExpandedDay(null); }} className="text-fg-subtle hover:text-fg-2 transition-colors p-1 rounded-md hover:bg-surface-4">
                                                                    <X className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                            <div className="p-2.5 space-y-1.5 max-h-60 overflow-y-auto">
                                                                {dayLeaves.map((l: any) => (
                                                                    <div key={l.id} className={`text-xs font-medium text-white px-2.5 py-1.5 rounded-md shadow-sm ${leaveColorMap[l.leaveType]}`}>
                                                                        {l.employee.firstName} {l.employee.lastName}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Legend + on-leave today */}
                        <div className="space-y-4">
                            {/* Who's on leave this month */}


                            {/* Holidays this month */}
                            {Object.keys(holidayMap).length > 0 && (
                                <div className="bg-surface rounded-xl border border-line p-4">
                                    <h3 className="text-[15px]  font-medium text-fg mb-3">Holidays</h3>
                                    <div className="space-y-2">
                                        {Object.entries(holidayMap).sort(([a], [b]) => +a - +b).map(([day, name]) => (
                                            <div key={day} className="flex items-center gap-2.5">
                                                <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center shrink-0">
                                                    <span className="text-xs font-semibold text-purple-700">{day}</span>
                                                </div>
                                                <p className="text-xs text-fg-2">{name as string}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="bg-surface rounded-md shadow p-4 border border-line shadow-xs">
                        <h3 className="text-[15px]  font-medium text-fg mb-3">On Leave This Month</h3>
                        {uniqueEmployees.length === 0 ? (
                            <p className="text-sm text-fg-subtle">No approved leaves</p>
                        ) : (
                            <div className="space-y-2">
                                {uniqueEmployees.map((e: any) => {
                                    const empLeaves = leaves.filter(l => l.employee.id === e.id);
                                    return (
                                        <div key={e.id} className="flex items-start gap-2.5">
                                            <img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName}`)} alt=""
                                                className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5" />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-medium text-fg truncate">{e.firstName} {e.lastName}</p>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {empLeaves.map((l: any) => (
                                                        <span key={l.id} className={`text-[9px] text-white px-1.5 py-0.5 rounded shadow-sm ${leaveColorMap[l.leaveType]}`}>
                                                            {l.leaveType}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
