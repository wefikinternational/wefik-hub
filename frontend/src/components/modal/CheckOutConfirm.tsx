'use client';

import { X, Clock, LogIn, LogOut, Star, Info, CalendarDays, ChevronDown } from 'lucide-react';
import { format } from 'date-fns';
import { getAvatarUrl } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useState, useEffect } from 'react';
import { Button } from '../common/Button';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    pending: boolean;
    checkInTime: string;
    userName: string;
    shiftName?: string;
    lateMark?: boolean;
    shiftData?: any;
}

export default function CheckoutConfirm({ isOpen, onClose, onConfirm, pending, checkInTime, userName, shiftName, lateMark, shiftData }: Props) {
    const [now, setNow] = useState(new Date());
    const { user } = useAuth();

    useEffect(() => {
        if (!isOpen) return;
        const t = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(t);
    }, [isOpen]);

    if (!isOpen) return null;

    const clockIn = new Date(checkInTime);
    const diff = Math.max(0, now.getTime() - clockIn.getTime());
    const h = Math.floor(diff / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);
    const hoursStr = `${h}h ${m}m ${s}s`;

    // Calculate shift progress based on actual shift times
    let shiftDurationMs = 9 * 60 * 60 * 1000;
    if (shiftData?.shift?.startTime && shiftData?.shift?.endTime) {
        const [startH, startM] = shiftData.shift.startTime.split(':').map(Number);
        const [endH, endM] = shiftData.shift.endTime.split(':').map(Number);
        let durationMinutes = (endH * 60 + endM) - (startH * 60 + startM);
        if (durationMinutes < 0) durationMinutes += 24 * 60;
        shiftDurationMs = durationMinutes * 60 * 1000;
    }

    const progress = Math.min(Math.round((diff / shiftDurationMs) * 100), 100);

    return (
        <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[120] p-4 " onClick={onClose}>
            <div className="bg-surface rounded-md animate-scale-up w-full max-w-4xl flex flex-col overflow-hidden max-h-[95dvh] border border-line shadow-xs" onClick={e => e.stopPropagation()}>

                {/* Header */}
                <div className="px-6 py-5 flex items-start justify-between bg-surface shrink-0 z-10 border-b border-line">
                    <div className="flex gap-4 items-center">
                        <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                            <LogOut className="w-6 h-6" />
                        </div>
                        <div>
                            <h2 className="text-xl font-semibold text-fg">Clock Out</h2>
                            <p className="text-sm text-fg-muted font-medium mt-0.5">Record your end time and complete your attendance.</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-fg-subtle hover:text-fg-2 hover:bg-surface-3 rounded-full transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="p-6 bg-surface overflow-y-auto flex-1">
                    <div className="flex flex-col gap-6 max-w-5xl mx-auto">

                        {/* Employee Header */}
                        <div className="bg-surface border border-line rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div className="flex items-center gap-4">
                                <img src={user?.profilePhoto || getAvatarUrl(userName || '')} alt="" className="w-12 h-12 rounded-full object-cover" />
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-[15px]  font-medium text-fg">{userName}</h3>
                                        <span className="px-2 py-0.5 rounded bg-brand-50 text-brand-600 text-[10px] font-semibold">It's you</span>
                                    </div>
                                    <p className="text-sm text-fg-muted mt-0.5">
                                        {user?.department?.name} • {user?.employeeCode}
                                    </p>
                                </div>
                            </div>
                            <div className="bg-brand-50/50 rounded-lg p-3 border border-brand-100/50 flex items-center gap-3">
                                <div className="bg-surface p-2 rounded-md shadow-sm"><CalendarDays className="w-4 h-4 text-brand-500" /></div>
                                <div>
                                    <p className="text-[11px] font-semibold text-fg leading-none mb-1">{format(now, 'EEE, dd MMM yyyy')}</p>
                                    <p className="text-xs text-fg-muted leading-none">{shiftName}</p>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Left Panel - Today's Summary */}
                            <div className="bg-gradient-to-br from-brand-50/40 to-surface rounded-xl p-5 md:p-6 border border-brand-100/50 flex flex-col justify-between">
                                <h3 className="font-semibold text-fg text-sm mb-6">Today's Summary</h3>

                                <div className="flex flex-col items-center mb-6">
                                    <div className="w-36 h-36 relative">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={[{ value: progress }, { value: 100 - progress }]}
                                                    cx="50%" cy="50%" innerRadius={55} outerRadius={68}
                                                    startAngle={90} endAngle={-270}
                                                    dataKey="value" stroke="none"
                                                    isAnimationActive={false}
                                                >
                                                    <Cell fill="var(--color-brand-500)" />
                                                    <Cell fill="var(--surface-3)" />
                                                </Pie>
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                                            <span className="text-lg font-semibold text-fg">{hoursStr}</span>
                                            <span className="text-[11px] text-fg-muted font-medium mt-1">Worked so far</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 mb-4">
                                    <div className="rounded-lg p-4 border border-line bg-surface/60 backdrop-blur-sm flex flex-col justify-between min-h-[90px]">
                                        <div className="flex items-center gap-2">
                                            <LogIn className="w-3.5 h-3.5 text-emerald-500" />
                                            <p className="text-xs font-semibold text-fg-2">Clock In</p>
                                        </div>
                                        <div className="mt-3">
                                            <p className="text-sm font-semibold text-fg">{format(clockIn, 'hh:mm a')}</p>
                                            <span className={`inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-semibold ${lateMark
                                                ? 'bg-rose-50 text-rose-600'
                                                : 'bg-emerald-50 text-emerald-600'
                                                }`}>
                                                {lateMark ? 'Late' : 'On Time'}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="rounded-lg p-4 border border-line bg-surface/60 backdrop-blur-sm flex flex-col justify-between min-h-[90px]">
                                        <div className="flex items-center gap-2">
                                            <LogOut className="w-3.5 h-3.5 text-orange-500" />
                                            <p className="text-xs font-semibold text-fg-2">Clock Out</p>
                                        </div>
                                        <div className="mt-3">
                                            <p className="text-sm font-semibold text-fg">--:--</p>
                                            <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-[10px] font-semibold">Not clocked out</span>
                                        </div>
                                    </div>
                                </div>

                            </div>

                            {/* Right Panel - Today's Timeline */}
                            <div className="bg-surface rounded-xl p-5 md:p-6 border border-line flex flex-col">
                                <h3 className="font-semibold text-fg text-sm mb-6">Today's Timeline</h3>
                                <div className="relative pl-7 space-y-8 before:absolute before:inset-0 before:ml-[11px] before:-translate-x-px before:h-full before:w-px before:bg-surface-3 mt-2 flex-1">

                                    {/* Clock In Node */}
                                    <div className="relative">
                                        <div className="absolute left-[-20px] w-1.5 h-1.5 bg-emerald-400 rounded-full mt-2.5 z-10" />
                                        <div className="flex items-start gap-3">
                                            <div className="w-7 h-7 rounded bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                                <LogIn className="w-3.5 h-3.5" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-fg">Clock In</p>
                                                    <span className="bg-emerald-50 text-emerald-700 text-[10px] px-2 py-0.5 rounded font-semibold">
                                                        {shiftName}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1.5 text-xs text-fg-subtle font-medium mt-1">
                                                    <Clock className="w-3.5 h-3.5" />
                                                    <span>{format(clockIn, 'EEE dd MMM yyyy hh:mm a')}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Clock Out Node */}
                                    <div className="relative">
                                        <div className="absolute left-[-20px] w-1.5 h-1.5 bg-line-strong rounded-full mt-2.5 z-10" />
                                        <div className="flex items-start gap-3">
                                            <div className="w-7 h-7 rounded bg-surface-2 text-fg-muted flex items-center justify-center shrink-0">
                                                <LogOut className="w-3.5 h-3.5" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-fg">Clock Out</p>
                                                    <span className="bg-surface-3 text-fg-2 text-[10px] px-2 py-0.5 rounded font-semibold">
                                                        Pending
                                                    </span>
                                                </div>
                                                <div className="mt-0.5">
                                                    <span className="text-[11px] text-fg-subtle font-medium">Not clocked out yet</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                </div>

                                {/* Note Card */}
                                <div className="rounded-lg p-4 border border-amber-200 bg-amber-50/50 flex items-start gap-3 mt-4 shrink-0">
                                    <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                                        <Star className="w-3 h-3" fill="currentColor" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-semibold text-fg">Note</p>
                                        <p className="text-[11px] text-fg-2 mt-0.5">Don't forget to clock out when you finish your work.</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>

                {/* Fixed Footer */}
                <div className="px-6 py-5 bg-surface border-t border-line shrink-0 z-10 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.02)] flex flex-col gap-5">

                    {/* Action Buttons */}
                    <div className="flex justify-end gap-3">
                        <Button
                            onClick={onClose}
                            className="bg-surface border border-line hover:bg-surface-2 text-fg-2 font-semibold text-sm px-6 py-2.5 rounded-lg transition-all"
                            label="Cancel"
                        />
                        <Button
                            onClick={onConfirm}
                            disabled={pending}
                            className="bg-red-600 hover:bg-red-700 text-white font-semibold text-sm px-6 py-2.5 rounded-lg transition-all shadow-sm flex items-center gap-2 disabled:opacity-50"
                            icon={<LogOut className="w-4 h-4" />}
                            label={pending ? 'Clocking out...' : 'Clock Out'}
                        />
                    </div>
                </div>

            </div>
        </div>
    );
}
