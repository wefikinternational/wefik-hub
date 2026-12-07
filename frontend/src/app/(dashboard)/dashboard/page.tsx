'use client';
import { softTone, StatGrid, StatCell, Panel, ShareBreakdown } from '@/components/ui/primitives';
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
        <div className="bg-surface rounded-md p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 hover:shadow-md hover:border-line-strong transition-all duration-300 border border-line shadow-xs">
            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0 ${softTone(iconColor).tile}`}>
                <Icon className={`w-[18px] h-[18px] ${softTone(iconColor).icon}`} strokeWidth={1.9} />
            </div>
            <div className="flex-1 min-w-0 w-full">
                <p className="text-[12px] text-fg-muted font-medium mb-1 tracking-wide">{label}</p>
                <div className="flex items-end gap-2">
                    <p className="text-xl sm:text-2xl font-semibold text-fg leading-none">{value ?? '—'}</p>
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
        <div className="bg-surface rounded-xl p-3 sm:px-5 sm:py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 hover:shadow-md hover:border-line-strong transition-all duration-300 group border border-line shadow-xs">
            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0 ${softTone(color).tile}`}>
                <Icon className={`w-[18px] h-[18px] ${softTone(color).icon}`} strokeWidth={1.9} />
            </div>
            <div className="flex-1 min-w-0 w-full">
                <p className="text-xs sm:text-[13px] text-fg-muted font-medium leading-tight truncate sm:whitespace-normal">{label}</p>
                <p className="text-xl sm:text-2xl font-semibold text-fg mt-1 sm:mt-2 leading-none">{value ?? '—'}</p>
                {sub && <p className="text-[10px] sm:text-[12px] text-fg-subtle mt-1 sm:mt-1.5 truncate">{sub}</p>}
            </div>
            {href && <ArrowRight className="hidden sm:block w-4 h-4 text-fg-subtle shrink-0 group-hover:text-brand-500 transition-colors" />}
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
        <div className="px-5 sm:px-6 py-6 space-y-5">
            <div className="grid grid-cols-3 gap-4">
                <Stat label="Total Organizations" value={data?.overview?.totalOrgs} icon={Shield} color="bg-violet-500" />
                <Stat label="Active Organizations" value={data?.overview?.activeOrgs} icon={Building2} color="bg-emerald-500" />
                <Stat label="Total Employees" value={data?.overview?.totalEmployees} icon={Users} color="bg-brand-500" />
            </div>
            <div className="bg-surface rounded-xl border border-line overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="px-6 py-4 border-b border-line bg-surface">
                    <p className="text-sm font-semibold text-fg ">Recent Organizations</p>
                </div>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-line bg-surface-2/50">
                            {['Organization', 'Employees', 'Created', 'Status'].map(h => (
                                <th key={h} className="text-left px-6 py-3 text-xs font-semibold text-fg-2 uppercase tracking-wide">{h}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                        {isLoading ? [...Array(4)].map((_, i) => (
                            <tr key={i}><td colSpan={4} className="px-6 py-3"><div className="h-6 bg-surface-3 rounded animate-pulse" /></td></tr>
                        )) : (data?.recentOrgs || []).map((org: any) => (
                            <tr key={org.id} className="hover:bg-surface-2/50 transition-colors">
                                <td className="px-6 py-3 font-semibold text-fg">{org.name}</td>
                                <td className="px-6 py-3 text-fg-2">{org._count?.employees ?? 0}</td>
                                <td className="px-6 py-3 text-fg-muted">{formatDate(org.createdAt)}</td>
                                <td className="px-6 py-3">
                                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${org.active ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-3 text-fg-2'}`}>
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
        <div className="px-5 sm:px-6 py-6 space-y-5">

            <StatGrid>
                <StatCell label="Active employees" value={ov?.activeEmployees ?? '—'} icon={<Users />} href="/employees" accent />
                <StatCell label="Departments" value={ov?.departments ?? '—'} icon={<Building2 />} href="/settings/org-structure" />
                <StatCell label="New this month" value={ov?.newThisMonth ?? '—'} icon={<TrendingUp />} />
                <StatCell label="On notice" value={ov?.onNotice ?? 0} icon={<AlertCircle />} href="/employees" />
            </StatGrid>

            {/* Payroll cost section (Redesigned beautifully) */}
            <Panel title="Payroll cost overview" bodyClassName="p-0" action={<Link href="/payroll" className="text-[13px] text-brand-600 hover:text-brand-700 flex items-center gap-1">View payroll <ArrowRight className="w-3.5 h-3.5" /></Link>}>
                <div>
                    <StatGrid bare className="border-b border-line">
                        <StatCell label="Gross (this month)" value={INR(pay?.thisMonthGross)} />
                        <StatCell label="Net payout" value={INR(pay?.thisMonthNet)} accent />
                        <StatCell label="PF liability" value={INR(pay?.thisMonthPF)} />
                        <StatCell label="YTD total" value={INR(pay?.ytdNet)} />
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
                                <p className="text-sm text-fg font-semibold flex items-center gap-2">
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
                                                    className={`w-full max-w-[60px] rounded-t-lg transition-all relative group ${isZero ? 'bg-surface-3' : 'bg-brand-600 hover:bg-brand-500 shadow-sm cursor-pointer'}`}
                                                    style={{ height: `${Math.max(pct, 4)}%` }}
                                                >
                                                    {!isZero && (
                                                        <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs font-semibold py-1 px-2 rounded whitespace-nowrap pointer-events-none transition-opacity z-10 shadow-lg">
                                                            {INR(t.net)}
                                                        </div>
                                                    )}
                                                </div>
                                                <p className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider ${isZero ? 'text-fg-subtle' : 'text-fg-muted'}`}>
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
                <Panel title="Headcount by department" action={<Link href="/settings/org-structure" className="text-[13px] text-brand-600 hover:text-brand-700 flex items-center gap-1">Org structure <ArrowRight className="w-3.5 h-3.5" /></Link>}>
                    {isLoading ? <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="h-6 bg-surface-3 animate-pulse" />)}</div> :
                        (data?.employeesByDept || []).length === 0
                            ? <p className="text-sm text-fg-muted py-6 text-center">No departments yet</p>
                            : <ShareBreakdown unit="people" group={['department', 'departments']} total={ov?.activeEmployees || undefined}
                                items={(data?.employeesByDept || []).slice(0, 6).map((d: any) => ({ label: d.department, value: d.count }))} />}
                </Panel>
                {/* Work anniversaries */}
                <Panel title="Work anniversaries · next 30 days" bodyClassName="space-y-1">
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
                                        <span className="font-mono text-[12px] text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full shrink-0">
                                            {e.years} yr{e.years !== 1 ? 's' : ''}
                                        </span>
                                    </div>
                                ))}
                </Panel>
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
        <div className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-6 bg-surface-2/30">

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
                    iconColor="bg-violet-500"
                    trendText={<><ArrowUp className="w-3 h-3 inline" /> {ov?.newThisMonth || 0} this month</>}
                    trendColor="text-emerald-500"
                />
                <HrStatCard
                    label="Active Employees"
                    value={ov?.activeEmployees || 0}
                    icon={CheckCircle}
                    iconColor="bg-emerald-500"
                    trendText={`${ov?.totalEmployees ? Math.round((ov?.activeEmployees / ov?.totalEmployees) * 100) : 0}% of total`}
                    trendColor="text-emerald-500"
                />
                <HrStatCard
                    label="New Joiners (30D)"
                    value={ov?.newThisMonth || 0}
                    icon={UserPlus}
                    iconColor="bg-blue-500"
                    trendText={<><ArrowUp className="w-3 h-3 inline" /> {ov?.newThisMonth || 0} this month</>}
                    trendColor="text-emerald-500"
                />
                <HrStatCard
                    label="On Leave Today"
                    value={att?.onLeave || 0}
                    icon={CalendarCheck}
                    iconColor="bg-orange-500"
                    trendText={`${ov?.activeEmployees ? ((att?.onLeave / ov?.activeEmployees) * 100).toFixed(1) : 0}% of total`}
                    trendColor="text-orange-500"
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
        <div className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-6 bg-surface-2/30">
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
                <h2 className="text-lg font-semibold text-fg mb-2">My Team Overview</h2>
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
        <div className="px-5 py-6 space-y-6 bg-surface-2/50">
            {myEmployeeData?.status === 'INACTIVE' && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-3 shadow-sm mb-4">
                    <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
                    <div>
                        <p className="text-sm font-semibold">Account Inactive</p>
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
