'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/lib/auth';
import Topbar from '@/components/layout/Topbar';
import CheckInOutCard from '@/components/ui/CheckInOutCard';
import Link from 'next/link';
import api from '@/lib/api';
import { formatDate, getAvatarUrl } from '@/lib/utils';
import { useState } from 'react';
import {
    Users, Building2, TrendingUp, TrendingDown,
    Star, Shield, DollarSign, AlertCircle, Clock,
    CheckCircle, Calendar, FileText, ArrowRight, Zap,
    MoreVertical, Eye, ArrowUp, UserPlus, CalendarCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { AttendanceOverviewWidget, PendingLeavesWidget, UpcomingBirthdaysWidget, OnLeaveTodayWidget, LateArrivalsWidget, JoiningsAnniversariesWidget, PayrollOverviewWidget, PendingApprovalsWidget } from '@/components/ui/DashboardWidgets';
import EmployeeDashboardStats from '@/components/ui/EmployeeDashboardStats';
import { LeaveDetailsModal } from '@/components/modal/LeaveDetails';
import { RejectLeave } from '@/components/modal/RejectLeave';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { EmployeeAppreciationsWidget } from '@/components/ui/EmployeeAppreciationsWidget';
import QuickActions from '@/components/ui/QuickActions';
import { HrManagerSkeleton, OrgAdminSkeleton, SuperAdminSkeleton, EmployeeDashboardSkeleton } from '@/components/skeleton/DashboardSkeleton';
import DashboardNotices from '@/components/ui/DashboardNotices';

function formatShiftName(shiftData: any, fallback: string = 'Shift not assigned') {
    if (!shiftData?.shift) return fallback;
    const isUpcoming = new Date(shiftData.effectiveFrom) > new Date();
    const prefix = isUpcoming ? 'Upcoming: ' : '';
    return `${prefix}${shiftData.shift.name} (${shiftData.shift.startTime} - ${shiftData.shift.endTime})`;
}

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function HrStatCard({ label, value, sub, icon: Icon, color, trendText, trendColor, iconColor }: any) {
    return (
        <div className="bg-white rounded-md p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 hover:shadow-lg transition-all duration-300">
            <div className={`w-[40px] h-[40px] sm:w-[48px] sm:h-[48px] rounded-[12px] sm:rounded-[14px] flex items-center justify-center shrink-0 ${iconColor}`}>
                <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" strokeWidth={2} />
            </div>
            <div className="flex-1 min-w-0 w-full">
                <p className="text-[12px] text-gray-500 font-medium mb-1 tracking-wide">{label}</p>
                <div className="flex items-end gap-2">
                    <p className="text-xl sm:text-2xl font-bold text-gray-900 leading-none">{value ?? '—'}</p>
                </div>
                {trendText && (
                    <p className={`text-[11px] font-semibold mt-1.5 flex items-center gap-1 ${trendColor} whitespace-nowrap`}>
                        {trendText}
                    </p>
                )}
            </div>
        </div>
    );
}

function Stat({ label, value, sub, icon: Icon, color, href }: any) {
    const inner = (
        <div className="bg-white rounded-xl p-3 sm:px-5 sm:py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 hover:shadow-lg transition-all duration-300 group">
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 ${color} shadow-lg`}>
                <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="flex-1 min-w-0 w-full">
                <p className="text-[10px] sm:text-xs text-gray-500 font-semibold uppercase tracking-wide leading-tight truncate sm:whitespace-normal">{label}</p>
                <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-1 sm:mt-2 leading-none">{value ?? '—'}</p>
                {sub && <p className="text-[10px] sm:text-[12px] text-gray-400 mt-1 sm:mt-1.5 truncate">{sub}</p>}
            </div>
            {href && <ArrowRight className="hidden sm:block w-4 h-4 text-gray-300 shrink-0 group-hover:text-brand-500 transition-colors" />}
        </div>
    );
    return href ? <Link href={href}>{inner}</Link> : inner;
}

// ── Super Admin ───────────────────────────────────────────────────────────────
function SuperAdminDash() {
    const { data, isLoading } = useQuery({
        queryKey: ['dashboard-super-admin'],
        queryFn: () => api.get('/dashboard/super-admin').then(r => r.data.data),
    });

    if (isLoading) {
        return <SuperAdminSkeleton />;
    }

    return (
        <div className="px-5 py-6 space-y-6 bg-gray-50/30">
            <div className="grid grid-cols-3 gap-4">
                <Stat label="Total Organizations" value={data?.overview?.totalOrgs} icon={Shield} color="bg-violet-500" />
                <Stat label="Active Organizations" value={data?.overview?.activeOrgs} icon={Building2} color="bg-emerald-500" />
                <Stat label="Total Employees" value={data?.overview?.totalEmployees} icon={Users} color="bg-brand-500" />
            </div>
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="px-6 py-4 border-b border-gray-100 bg-white">
                    <p className="text-sm font-bold text-gray-900 uppercase tracking-wide">Recent Organizations</p>
                </div>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-gray-100 bg-gray-50/50">
                            {['Organization', 'Employees', 'Created', 'Status'].map(h => (
                                <th key={h} className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">{h}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {isLoading ? [...Array(4)].map((_, i) => (
                            <tr key={i}><td colSpan={4} className="px-6 py-3"><div className="h-6 bg-gray-100 rounded animate-pulse" /></td></tr>
                        )) : (data?.recentOrgs || []).map((org: any) => (
                            <tr key={org.id} className="hover:bg-gray-50/50 transition-colors">
                                <td className="px-6 py-3 font-semibold text-gray-900">{org.name}</td>
                                <td className="px-6 py-3 text-gray-600">{org._count?.employees ?? 0}</td>
                                <td className="px-6 py-3 text-gray-500">{formatDate(org.createdAt)}</td>
                                <td className="px-6 py-3">
                                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${org.active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                                        {org.active ? 'Active' : 'Inactive'}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// ── Org Admin ─────────────────────────────────────────────────────────────────
function OrgAdminDash() {
    const qc = useQueryClient();
    const { user } = useAuth();

    const { data, isLoading } = useQuery({
        queryKey: ['dashboard-org-admin'],
        queryFn: () => api.get('/dashboard/org-admin').then(r => r.data.data || r.data),
    });

    const { data: attendanceData } = useQuery({
        queryKey: ['attendance-today-mine'],
        queryFn: () => api.get('/attendance/my/today').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
        refetchInterval: 30000,
    });

    const { data: shiftData } = useQuery({
        queryKey: ['my-shift'],
        queryFn: () => api.get('/attendance/my/shift').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
    });

    const checkIn = useMutation({
        mutationFn: (data?: any) => api.post('/attendance/check-in', { source: 'web', ...data }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkIn: new Date().toISOString(), checkOut: null } : { checkIn: new Date().toISOString(), checkOut: null });
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
        },
        onError: (err: any, vars: any, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const checkOut = useMutation({
        mutationFn: () => api.post('/attendance/check-out', { source: 'web' }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkOut: new Date().toISOString() } : old);
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
        },
        onError: (err: any, vars: void, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const ov = data?.overview;
    const pay = data?.payroll;

    const momPositive = (pay?.momChange ?? 0) >= 0;

    if (isLoading) {
        return <OrgAdminSkeleton />;
    }

    return (
        <div className="px-5 py-6 space-y-6 bg-gray-50/30">

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Stat label="Active Employees" value={ov?.activeEmployees} icon={Users} color="bg-brand-500" href="/employees" />
                <Stat label="Departments" value={ov?.departments} icon={Building2} color="bg-violet-500" href="/settings/org-structure" />
                <Stat label="New This Month" value={ov?.newThisMonth} icon={TrendingUp} color="bg-emerald-500" />
                <Stat label="On Notice" value={ov?.onNotice ?? 0} icon={AlertCircle} color={ov?.onNotice > 0 ? 'bg-red-500' : 'bg-gray-400'} href="/employees" />
            </div>

            {/* Payroll cost section (Redesigned beautifully) */}
            <div className="bg-white rounded-2xl overflow-hidden ">
                <div className="p-4 sm:px-6 sm:py-4 border-b border-gray-100 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0">
                    <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-emerald-500 shrink-0" />
                        <p className="text-sm font-bold text-gray-900 uppercase tracking-wide">Payroll Cost Overview</p>
                    </div>
                    <Link href="/payroll" className="text-sm text-brand-600 hover:text-brand-700 flex items-center gap-2 font-semibold">
                        View Payroll <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>
                <div className="p-4 sm:p-6">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
                        {[
                            { l: 'Gross (This Month)', v: INR(pay?.thisMonthGross), c: 'text-gray-900', bg: 'bg-gray-50 border-gray-200' },
                            { l: 'Net Payout', v: INR(pay?.thisMonthNet), c: 'text-emerald-600', bg: 'bg-emerald-50/50 border-emerald-100' },
                            { l: 'PF Liability', v: INR(pay?.thisMonthPF), c: 'text-amber-600', bg: 'bg-amber-50/50 border-amber-100' },
                            { l: 'YTD Total', v: INR(pay?.ytdNet), c: 'text-brand-600', bg: 'bg-brand-50/50 border-brand-100' },
                        ].map(s => (
                            <div key={s.l} className={`${s.bg} rounded-xl p-3 sm:px-5 sm:py-4 border transition-colors flex flex-col justify-center`}>
                                <p className="text-[10px] sm:text-xs text-gray-500 font-bold uppercase tracking-wide leading-tight mb-1.5 sm:mb-2">{s.l}</p>
                                <p className={`text-lg sm:text-2xl font-black ${s.c}`}>{s.v}</p>
                            </div>
                        ))}
                    </div>

                    {/* MoM change */}
                    {pay?.prevMonthNet > 0 && (
                        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-bold ${momPositive ? 'bg-red-50 text-red-700 border border-red-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}>
                            {momPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                            <span>{Math.abs(pay.momChange)}% {momPositive ? 'increase' : 'decrease'} vs last month</span>
                            <span className="opacity-70 font-medium ml-1">({INR(pay.prevMonthNet)} last month)</span>
                        </div>
                    )}

                    {/* Payroll trend mini chart */}
                    {pay?.trend?.length > 0 && (
                        <div className="mt-8 pt-8 border-t border-gray-100">
                            <div className="flex items-center justify-between mb-6">
                                <p className="text-sm text-gray-900 font-bold uppercase tracking-wider flex items-center gap-2">
                                    <TrendingUp className="w-5 h-5 text-brand-500" /> Net Pay Trend
                                </p>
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
                                                    className={`w-full max-w-[60px] rounded-t-lg transition-all relative group ${isZero ? 'bg-gray-100' : 'bg-brand-600 hover:bg-brand-500 shadow-sm cursor-pointer'}`}
                                                    style={{ height: `${Math.max(pct, 4)}%` }}
                                                >
                                                    {!isZero && (
                                                        <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs font-bold py-1 px-2 rounded whitespace-nowrap pointer-events-none transition-opacity z-10 shadow-lg">
                                                            {INR(t.net)}
                                                        </div>
                                                    )}
                                                </div>
                                                <p className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider ${isZero ? 'text-gray-300' : 'text-gray-500'}`}>
                                                    {MONTHS[month - 1].substring(0, 3)}
                                                </p>
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    )}
                    {isLoading && <div className="h-16 bg-gray-100 rounded animate-pulse mt-4" />}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Department breakdown */}
                <div className="bg-white rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-100 bg-white flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-violet-500" />
                        <p className="text-sm font-bold text-gray-900 uppercase tracking-wide">Headcount by Department</p>
                    </div>
                    <div className="p-5 space-y-4">
                        {isLoading ? [...Array(4)].map((_, i) => <div key={i} className="h-8 bg-gray-100 rounded animate-pulse" />) :
                            (data?.employeesByDept || []).slice(0, 6).map((d: any) => {
                                const pct = ov?.activeEmployees ? Math.round(d.count / ov.activeEmployees * 100) : 0;
                                return (
                                    <div key={d.department}>
                                        <div className="flex justify-between text-sm mb-2">
                                            <span className="text-gray-700 font-semibold">{d.department}</span>
                                            <span className="text-gray-500 font-bold">{pct}%</span>
                                        </div>
                                        <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-brand-500 rounded-full transition-all shadow-sm" style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                </div>
                {/* Work anniversaries */}
                <div className="bg-white rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-100 bg-white flex items-center gap-3">
                        <Star className="w-4 h-4 text-amber-500" />
                        <p className="text-sm font-bold text-gray-900 uppercase tracking-wide">Work Anniversaries (Next 30 Days)</p>
                    </div>
                    <div className="p-5 space-y-2">
                        {isLoading ? [...Array(3)].map((_, i) => <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />) :
                            (data?.upcomingAnniversaries || []).length === 0
                                ? <p className="text-sm text-gray-500 py-6 text-center font-medium">No anniversaries in the next 30 days</p>
                                : (data.upcomingAnniversaries).slice(0, 6).map((e: any) => (
                                    <div key={e.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors">
                                        <img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName}`)} alt=""
                                            className="w-8 h-8 rounded-full object-cover shrink-0 shadow-sm" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-gray-800 truncate">{e.firstName} {e.lastName}</p>
                                        </div>
                                        <span className="text-sm font-bold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-full shrink-0">
                                            {e.years} yr{e.years !== 1 ? 's' : ''}
                                        </span>
                                    </div>
                                ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── HR Manager ────────────────────────────────────────────────────────────────
function HRManagerDash({ managerId, hideCheckInCard }: { managerId?: string, hideCheckInCard?: boolean }) {
    const qc = useQueryClient();
    const { user } = useAuth();
    const { hasPermission } = usePermissions();
    const [selectedLeave, setSelectedLeave] = useState<any>(null);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [rejectModal, setRejectModal] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [confirmApprove, setConfirmApprove] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });

    const { data, isLoading } = useQuery({
        queryKey: ['dashboard-hr-manager', managerId],
        queryFn: () => api.get(`/dashboard/hr-manager${managerId ? `?reportsToId=${managerId}` : ''}`).then(r => r.data.data || r.data),
        refetchInterval: 60000, // refresh every minute for live attendance
    });

    const { data: attendanceData } = useQuery({
        queryKey: ['attendance-today-mine'],
        queryFn: () => api.get('/attendance/my/today').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
        refetchInterval: 30000,
    });

    const { data: shiftData } = useQuery({
        queryKey: ['my-shift'],
        queryFn: () => api.get('/attendance/my/shift').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
    });

    const approveMutation = useMutation({
        mutationFn: ({ id, action }: any) => api.patch(`/leaves/${id}/${action}`),
        onSuccess: (_, { action }) => {
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            toast.success(`Leave request ${action}d successfully`);
            setConfirmApprove({ isOpen: false, id: null });
        },
    });

    const rejectMutation = useMutation({
        mutationFn: ({ id, note }: any) => api.patch(`/leaves/${id}/reject`, { rejectNote: note }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            toast.success('Leave rejected successfully');
            setRejectModal({ isOpen: false, id: null });
        },
    });
    const isManager = user?.role === 'HR_MANAGER' || user?.role === 'ORG_ADMIN';
    const checkIn = useMutation({
        mutationFn: (data?: any) => api.post('/attendance/check-in', { source: 'web', ...data }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkIn: new Date().toISOString(), checkOut: null } : { checkIn: new Date().toISOString(), checkOut: null });
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
            toast.success('Successfully checked in');
        },
        onError: (err: any, vars: any, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const checkOut = useMutation({
        mutationFn: () => api.post('/attendance/check-out', { source: 'web' }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkOut: new Date().toISOString() } : old);
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
            toast.success('Successfully checked out');
        },
        onError: (err: any, vars: void, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const ov = data?.overview;
    const att = data?.todayAttendance;

    const hasCheckIn = !!attendanceData?.checkIn;
    const hasCheckOut = !!attendanceData?.checkOut;

    if (isLoading) {
        return <HrManagerSkeleton hasCheckInCard={!!user?.employeeId && !hideCheckInCard} isManager={isManager} />;
    }

    return (
        <div className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-6 bg-gray-50/30">

            {/* Check In/Out Card Component */}
            {user?.employeeId && !hideCheckInCard && (

                <>
                    <CheckInOutCard
                        userName={user?.name || 'User'}
                        hasCheckIn={hasCheckIn}
                        hasCheckOut={hasCheckOut}
                        attendanceData={attendanceData}
                        checkInPending={checkIn.isPending}
                        checkOutPending={checkOut.isPending}
                        onCheckIn={checkIn.mutateAsync}
                        onCheckOut={checkOut.mutateAsync}
                        shiftName={formatShiftName(shiftData, 'Shift not assigned   ')}
                        shiftData={shiftData}
                    />
                </>
            )}
            {/* 4 Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-2 mb-6">
                <HrStatCard
                    label="Total Employees"
                    value={ov?.totalEmployees || 0}
                    icon={Users}
                    iconColor="bg-[#6B4EE6]"
                    trendText={<><ArrowUp className="w-3 h-3 inline" /> {ov?.newThisMonth || 0} this month</>}
                    trendColor="text-emerald-500"
                />
                <HrStatCard
                    label="Active Employees"
                    value={ov?.activeEmployees || 0}
                    icon={CheckCircle}
                    iconColor="bg-[#0BB671]"
                    trendText={`${ov?.totalEmployees ? Math.round((ov?.activeEmployees / ov?.totalEmployees) * 100) : 0}% of total`}
                    trendColor="text-emerald-500"
                />
                <HrStatCard
                    label="New Joiners (30D)"
                    value={ov?.newThisMonth || 0}
                    icon={UserPlus}
                    iconColor="bg-[#2B86FE]"
                    trendText={<><ArrowUp className="w-3 h-3 inline" /> {ov?.newThisMonth || 0} this month</>}
                    trendColor="text-emerald-500"
                />
                <HrStatCard
                    label="On Leave Today"
                    value={att?.onLeave || 0}
                    icon={CalendarCheck}
                    iconColor="bg-[#FF9B3F]"
                    trendText={`${ov?.activeEmployees ? ((att?.onLeave / ov?.activeEmployees) * 100).toFixed(1) : 0}% of total`}
                    trendColor="text-[#FF9B3F]"
                />
            </div>

            {/* Quick Actions Component */}
            {isManager && <QuickActions />}

            {/* Top 3-Column Widget Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-7 mt-5">
                <div className="lg:col-span-1 xl:col-span-1 h-full">
                    <AttendanceOverviewWidget att={att} />
                </div>
                <div className="lg:col-span-1 xl:col-span-1 h-full">
                    <PayrollOverviewWidget />
                </div>
                <div className="lg:col-span-2 xl:col-span-1 h-full">
                    <PendingApprovalsWidget
                        counts={data?.pendingApprovals}
                        isLoading={isLoading}
                    />
                </div>
            </div>

            {/* Remaining Layout Structure */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 mt-7">
                {/* FIRST COLUMN */}
                <div className="flex flex-col gap-7">
                    {/* Notices */}
                    <DashboardNotices
                        notices={data?.announcements || []}
                        isManager={isManager}
                        className=""
                    />
                </div>

                {/* SECOND COLUMN */}
                <div className="flex flex-col gap-7">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-7">
                        <OnLeaveTodayWidget onLeaveToday={data?.onLeaveToday} isLoading={isLoading} />
                        <LateArrivalsWidget lateToday={data?.lateToday} isLoading={isLoading} />
                    </div>

                    <EmployeeAppreciationsWidget isHr={isManager} />
                    {/* 
                    <JoiningsAnniversariesWidget joiningsAndAnniversaries={data?.todaysJoiningsAndAnniversaries} isLoading={isLoading} /> */}
                </div>
            </div>

            {
                selectedLeave && (
                    <LeaveDetailsModal
                        isOpen={isDetailsOpen}
                        onClose={() => { setIsDetailsOpen(false); setSelectedLeave(null); }}
                        leave={selectedLeave}
                        onApprove={hasPermission('leaves:approve') ? (id) => {
                            setIsDetailsOpen(false);
                            setConfirmApprove({ isOpen: true, id });
                        } : undefined}
                        onReject={hasPermission('leaves:approve') ? (id) => {
                            setIsDetailsOpen(false);
                            setRejectModal({ isOpen: true, id });
                        } : undefined}
                    />
                )
            }

            {
                confirmApprove.isOpen && (
                    <ConfirmAlertModal
                        isOpen={confirmApprove.isOpen}
                        title="Approve Leave"
                        message="Are you sure you want to approve this leave request?"
                        icon={<CheckCircle className="w-8 h-8 text-brand-500" />}
                        confirmText="Approve"
                        danger={false}
                        isLoading={approveMutation.isPending}
                        onCancel={() => setConfirmApprove({ isOpen: false, id: null })}
                        onConfirm={() => {
                            if (confirmApprove.id) {
                                approveMutation.mutate({ id: confirmApprove.id, action: 'approve' });
                            }
                        }}
                    />
                )
            }

            <RejectLeave
                isOpen={rejectModal.isOpen}
                isPending={rejectMutation.isPending}
                onClose={() => setRejectModal({ isOpen: false, id: null })}
                onSubmit={(note) => {
                    if (rejectModal.id) {
                        rejectMutation.mutate({ id: rejectModal.id, note });
                    }
                }}
            />
        </div >
    );
}

function ReportingManagerDash() {
    const { user } = useAuth();
    const { hasPermission } = usePermissions();
    const qc = useQueryClient();
    const [selectedLeave, setSelectedLeave] = useState<any>(null);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [rejectModal, setRejectModal] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [confirmApprove, setConfirmApprove] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });

    const approveMutation = useMutation({
        mutationFn: ({ id, action }: any) => api.patch(`/leaves/${id}/${action}`),
        onSuccess: (_, { action }) => {
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            toast.success(`Leave request ${action}d successfully`);
            setConfirmApprove({ isOpen: false, id: null });
        },
    });

    const rejectMutation = useMutation({
        mutationFn: ({ id, note }: any) => api.patch(`/leaves/${id}/reject`, { rejectNote: note }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            toast.success('Leave rejected successfully');
            setRejectModal({ isOpen: false, id: null });
        },
    });

    const { data: attendanceData } = useQuery({
        queryKey: ['attendance-today-mine'],
        queryFn: () => api.get('/attendance/my/today').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
        refetchInterval: 30000,
    });

    const { data: shiftData } = useQuery({
        queryKey: ['my-shift'],
        queryFn: () => api.get('/attendance/my/shift').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
    });

    const { data: empStats } = useQuery({
        queryKey: ['employee-stats-dash'],
        queryFn: () => api.get('/dashboard/employee-stats').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    const { data: teamStats, isLoading: isTeamStatsLoading } = useQuery({
        queryKey: ['dashboard-hr-manager', user?.employeeId],
        queryFn: () => api.get(`/dashboard/hr-manager?reportsToId=${user?.employeeId}`).then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
        refetchInterval: 60000,
    });

    const checkIn = useMutation({
        mutationFn: (data?: any) => api.post('/attendance/check-in', { source: 'web', ...data }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkIn: new Date().toISOString(), checkOut: null } : { checkIn: new Date().toISOString(), checkOut: null });
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['employee-stats-dash'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
            toast.success('Successfully checked in');
        },
        onError: (err: any, vars: any, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const checkOut = useMutation({
        mutationFn: () => api.post('/attendance/check-out', { source: 'web' }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkOut: new Date().toISOString() } : old);
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['employee-stats-dash'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
            toast.success('Successfully checked out');
        },
        onError: (err: any, vars: void, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const hasCheckIn = !!attendanceData?.checkIn;
    const hasCheckOut = !!attendanceData?.checkOut;

    if (isTeamStatsLoading) {
        return <EmployeeDashboardSkeleton />;
    }

    return (
        <div className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-6 bg-gray-50/30">
            <EmployeeDashboardStats
                userName={user?.name || 'User'}
                stats={empStats}
                attendanceData={attendanceData}
                hasCheckIn={hasCheckIn}
                hasCheckOut={hasCheckOut}
                checkInPending={checkIn.isPending}
                checkOutPending={checkOut.isPending}
                onCheckIn={checkIn.mutateAsync}
                onCheckOut={checkOut.mutateAsync}
                shiftName={formatShiftName(shiftData)}
            />
            <div className="mt-8">
                <h2 className="text-lg font-bold text-gray-900 mb-2">My Team Overview</h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 mt-7">
                    <div className="flex flex-col gap-7">
                        <AttendanceOverviewWidget att={teamStats?.todayAttendance} />
                        <DashboardNotices
                            notices={teamStats?.announcements || []}
                            isManager={false}
                            className=""
                        />

                    </div>

                    <div className="flex flex-col gap-7">
                        <PendingLeavesWidget
                            pendingLeaves={teamStats?.pendingLeaveList}
                            totalPendingCount={teamStats?.overview?.pendingLeaves || 0}
                            isLoading={isTeamStatsLoading}
                            onSelectLeave={(r: any) => {
                                setSelectedLeave(r);
                                setIsDetailsOpen(true);
                            }}
                        />
                        <div className="grid grid-cols-2 gap-7">
                            <OnLeaveTodayWidget onLeaveToday={teamStats?.onLeaveToday} isLoading={isTeamStatsLoading} />
                            <LateArrivalsWidget lateToday={teamStats?.lateToday} isLoading={isTeamStatsLoading} />
                        </div>
                        <EmployeeAppreciationsWidget isHr={true} restrictToManagerId={user?.employeeId} />

                        <UpcomingBirthdaysWidget birthdays={teamStats?.upcomingBirthdays} isLoading={isTeamStatsLoading} />
                    </div>
                </div>
            </div>
            {selectedLeave && (
                <LeaveDetailsModal
                    isOpen={isDetailsOpen}
                    onClose={() => { setIsDetailsOpen(false); setSelectedLeave(null); }}
                    leave={selectedLeave}
                    onApprove={hasPermission('leaves:approve') ? (id) => {
                        setIsDetailsOpen(false);
                        setConfirmApprove({ isOpen: true, id });
                    } : undefined}
                    onReject={hasPermission('leaves:approve') ? (id) => {
                        setIsDetailsOpen(false);
                        setRejectModal({ isOpen: true, id });
                    } : undefined}
                />
            )}

            {confirmApprove.isOpen && (

                <ConfirmAlertModal
                    isOpen={confirmApprove.isOpen}
                    title="Approve Leave"
                    message="Are you sure you want to approve this leave request?"
                    icon={<CheckCircle className="w-8 h-8 text-brand-500" />}
                    confirmText="Approve"
                    cancelText="Cancel"
                    danger={false}
                    onConfirm={() => {
                        if (confirmApprove.id) {
                            approveMutation.mutate({ id: confirmApprove.id, action: 'approve' });
                        }
                    }}
                    onCancel={() => setConfirmApprove({ isOpen: false, id: null })}
                    isLoading={approveMutation.isPending}
                />
            )}

            <RejectLeave
                isOpen={rejectModal.isOpen}
                isPending={rejectMutation.isPending}
                onClose={() => setRejectModal({ isOpen: false, id: null })}
                onSubmit={(note) => {
                    if (rejectModal.id) {
                        rejectMutation.mutate({ id: rejectModal.id, note });
                    }
                }}
            />
        </div>
    );
}


// ── Employee Dashboard ────────────────────────────────────────────────────────
function EmployeeDash() {
    const { user } = useAuth();
    const qc = useQueryClient();

    const { data: attendanceData } = useQuery({
        queryKey: ['attendance-today-mine'],
        queryFn: () => api.get('/attendance/my/today').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
        refetchInterval: 30000,
    });

    const { data: shiftData } = useQuery({
        queryKey: ['my-shift'],
        queryFn: () => api.get('/attendance/my/shift').then(r => r.data.data ?? null),
        enabled: !!user?.employeeId,
    });

    const { data: payslipsData } = useQuery({
        queryKey: ['my-payslips'],
        queryFn: () => api.get('/payroll/my/payslips').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    const { data: myEmployeeData } = useQuery({
        queryKey: ['my-employee-profile'],
        queryFn: () => api.get('/employees/me').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    const { data: hrStats, isLoading: isHrStatsLoading } = useQuery({
        queryKey: ['dashboard-hr-manager'],
        queryFn: () => api.get(`/dashboard/hr-manager`).then(r => r.data.data || r.data),
    });
    const { data: empStats } = useQuery({
        queryKey: ['employee-stats-dash'],
        queryFn: () => api.get('/dashboard/employee-stats').then(r => r.data.data || r.data),
        enabled: !!user?.employeeId,
    });

    const checkIn = useMutation({
        mutationFn: (data?: any) => api.post('/attendance/check-in', { source: 'web', ...data }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkIn: new Date().toISOString(), checkOut: null } : { checkIn: new Date().toISOString(), checkOut: null });
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['employee-stats-dash'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
            toast.success('Successfully checked in');
        },
        onError: (err: any, vars: any, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const checkOut = useMutation({
        mutationFn: () => api.post('/attendance/check-out', { source: 'web' }),
        onMutate: async () => {
            await qc.cancelQueries({ queryKey: ['attendance-today-mine'] });
            const previous = qc.getQueryData(['attendance-today-mine']);
            qc.setQueryData(['attendance-today-mine'], (old: any) => old ? { ...old, checkOut: new Date().toISOString() } : old);
            return { previous };
        },
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['attendance-today-mine'] }),
                qc.invalidateQueries({ queryKey: ['employee-stats-dash'] }),
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] }),
                qc.refetchQueries({ queryKey: ['attendance-monthly'], type: 'all' })
            ]);
            toast.success('Successfully checked out');
        },
        onError: (err: any, vars: void, context: any) => {
            qc.setQueryData(['attendance-today-mine'], context?.previous ?? null);
            qc.invalidateQueries({ queryKey: ['attendance-today-mine'] });
        },
    });

    const hasCheckIn = !!attendanceData?.checkIn;
    const hasCheckOut = !!attendanceData?.checkOut;

    if (isHrStatsLoading) {
        return <EmployeeDashboardSkeleton />;
    }

    return (
        <div className="px-5 py-6 space-y-6 bg-gray-50/50">
            {myEmployeeData?.status === 'INACTIVE' && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-3 shadow-sm mb-4">
                    <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
                    <div>
                        <p className="text-sm font-bold">Account Inactive</p>
                        <p className="text-xs mt-0.5 opacity-90">Your employee account is currently marked as inactive. You may have limited access to features like attendance and leave management.</p>
                    </div>
                </div>
            )}

            {user?.employeeId && (
                <EmployeeDashboardStats
                    userName={user.name || 'User'}
                    stats={empStats}
                    attendanceData={attendanceData}
                    hasCheckIn={hasCheckIn}
                    hasCheckOut={hasCheckOut}
                    checkInPending={checkIn.isPending}
                    checkOutPending={checkOut.isPending}
                    onCheckIn={checkIn.mutateAsync}
                    onCheckOut={checkOut.mutateAsync}
                    shiftName={formatShiftName(shiftData)}
                />
            )}

            {/* Bottom Section Layout (2 Columns) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-7 items-start">
                {/* Column 1: Notices & Birthdays */}
                <div className="flex flex-col gap-5">
                    <DashboardNotices
                        notices={hrStats?.announcements || []}
                        isManager={false}
                    />
                    <UpcomingBirthdaysWidget birthdays={hrStats?.upcomingBirthdays} isLoading={isHrStatsLoading} />
                </div>

                {/* Column 2: Appreciations & On Leave Today */}
                <div className="flex flex-col gap-5">
                    <EmployeeAppreciationsWidget isHr={false} />
                    <OnLeaveTodayWidget onLeaveToday={hrStats?.onLeaveToday} isLoading={isHrStatsLoading} />
                </div>
            </div>
        </div>
    );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
    const { user } = useAuth();
    const role = user?.role;

    // Fetch custom role — employees with custom roles get HR Manager dashboard
    const { data: myRole } = useQuery({
        queryKey: ['my-role'],
        queryFn: () => api.get('/rbac/my-role').then(r => r.data.data || r.data),
        enabled: !!user && !['SUPER_ADMIN', 'ORG_ADMIN'].includes(role ?? ''),
        staleTime: 5 * 60 * 1000,
    });

    // Effective role: if employee has a custom role with HR-level permissions, show HR dashboard
    const hasHRAccess = myRole?.permissions?.some((p: string) =>
        ['attendance:view', 'leaves:approve', 'payroll:view'].includes(p)
    );
    const isCustomReportingManager = myRole?.customRole?.name?.toLowerCase().includes('reporting manager');
    const effectiveRole = (role === 'REPORTING_MANAGER' || isCustomReportingManager) ? 'REPORTING_MANAGER' : hasHRAccess ? 'HR_MANAGER' : role;

    const subtitle = effectiveRole === 'SUPER_ADMIN' ? 'Platform Overview'
        : effectiveRole === 'ORG_ADMIN' ? `Welcome back, ${user?.name?.split(' ')[0]}`
            : effectiveRole === 'HR_MANAGER' ? `Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}, ${user?.name?.split(' ')[0]}`
                : `Welcome back, ${user?.name?.split(' ')[0]}`;

    return (
        <div>
            <Topbar title="Dashboard" subtitle={subtitle} />
            {effectiveRole === 'SUPER_ADMIN' && <SuperAdminDash />}
            {effectiveRole === 'ORG_ADMIN' && <OrgAdminDash />}
            {effectiveRole === 'HR_MANAGER' && <HRManagerDash />}
            {effectiveRole === 'REPORTING_MANAGER' && <ReportingManagerDash />}
            {effectiveRole === 'EMPLOYEE' && <EmployeeDash />}
        </div>
    );
}
