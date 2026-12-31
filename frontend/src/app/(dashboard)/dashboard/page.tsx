'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertCircle, Award, Megaphone, UserPlus } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import { Btn, Panel, Progress, StatCell, StatGrid, buttonClasses } from '@/components/ui/primitives';
import { UpcomingBirthdaysWidget, PayrollOverviewWidget } from '@/components/ui/DashboardWidgets';
import { EmployeeAppreciationsWidget } from '@/components/ui/EmployeeAppreciationsWidget';
import DashboardNotices from '@/components/ui/DashboardNotices';
import AddEmployeeModal from '@/components/ui/AddEmployeeModal';
import CreateAppreciationModal from '@/components/modal/CreateAppreciationModal';
import { MyFirstDays } from '@/components/hub/FirstDays';
import { NoticeForm } from '@/components/hub/Notices';
import Shortcuts from '@/components/hub/Shortcuts';
import AdminMoney from '@/components/home/AdminMoney';
import { LiveToday, TodayNumbers } from '@/components/home/Board';
import { useClock } from '@/components/clock/useClock';
import AwaySoon from '@/components/home/AwaySoon';
import PhoneSetup from '@/components/clock/PhoneSetup';
import ClockCard from '@/components/clock/ClockCard';
import NeedsYou, { leaveName, useNeeds } from '@/components/home/NeedsYou';
import { InToday, LastDays } from '@/components/home/Today';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { formatDate } from '@/lib/utils';

const page = 'space-y-5 px-4 pb-6 pt-3 sm:px-6';
const get = (url: string, params?: object) => () => api.get(url, { params }).then(r => r.data.data ?? r.data);

export default function HomePage() {
    const { user } = useAuth();
    const role = user?.role;
    const { data: myRole } = useQuery({
        queryKey: ['my-role'],
        queryFn: get('/rbac/my-role'),
        enabled: !!user && !['SUPER_ADMIN', 'ORG_ADMIN'].includes(role ?? ''),
        staleTime: 5 * 60 * 1000,
    });
    // An employee whose custom role gives HR rights gets the HR home.
    const hasHRAccess = myRole?.permissions?.some((p: string) => ['attendance:view', 'leaves:approve', 'payroll:view'].includes(p));
    const isTeamLead = role === 'REPORTING_MANAGER' || myRole?.customRole?.name?.toLowerCase().includes('reporting manager');

    if (role === 'SUPER_ADMIN') return <SuperAdminHome />;
    if (role === 'ORG_ADMIN') return <HrHome admin />;
    if (isTeamLead) return <TeamHome />;
    if (hasHRAccess || role === 'HR_MANAGER') return <HrHome />;
    return role ? <EmployeeHome /> : null;
}

function useGreeting() {
    const { user } = useAuth();
    const h = new Date().getHours();
    const first = user?.name && !user.name.includes('@') ? user.name.split(' ')[0] : null;
    return `Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}${first ? `, ${first}` : ''}`;
}
const today = () => format(new Date(), 'EEEE, d MMMM');
const NUMBERS = ['Nothing', 'One thing', 'Two things', 'Three things', 'Four things', 'Five things', 'Six things', 'Seven things', 'Eight things', 'Nine things'];
const needs = (n: number) => `${NUMBERS[n] ?? `${n} things`} ${n === 1 || n === 0 ? 'needs' : 'need'} you today.`;

/** HR and the owner. */
function HrHome({ admin }: { admin?: boolean }) {
    const { user } = useAuth();
    const hello = useGreeting();
    const [open, setOpen] = useState<'employee' | 'notice' | 'thanks' | null>(null);
    const runs = user?.role === 'HR_MANAGER' || user?.role === 'ORG_ADMIN';
    const { data, isLoading } = useQuery({ queryKey: ['dashboard-hr-manager', undefined], queryFn: get('/dashboard/hr-manager'), refetchInterval: 60_000 });
    const waiting = useNeeds({ data, admin: runs }).rows.length, n = waiting + Math.max(0, (data?.overview?.pendingLeaves ?? 0) - (data?.pendingLeaveList?.length ?? 0));
    const close = () => setOpen(null);
    // The own clock is on top only until HR has clocked in; after that the team comes first.
    const { mine, clock } = useClock(), started = !mine || !!clock?.record?.checkIn;
    return (
        <div>
            <Topbar title={hello} subtitle={`${today()}. ${isLoading ? '' : needs(n)}`} actions={runs && <>
                <Btn size="lg" variant="ghost" onClick={() => setOpen('thanks')} className="max-sm:hidden"><Award className="h-[18px] w-[18px]" />Say thank you</Btn>
                <Btn size="lg" variant="ghost" onClick={() => setOpen('notice')} className="max-sm:hidden"><Megaphone className="h-[18px] w-[18px]" />Post a notice</Btn>
                <Btn size="lg" onClick={() => setOpen('employee')}><UserPlus className="h-[18px] w-[18px]" />Add employee</Btn>
            </>} />
            <div className={page}>
                {!started && <ClockCard quiet />}
                {runs && <TodayNumbers />}
                <NeedsYou data={data} admin={runs} loading={isLoading} />
                <PhoneSetup />
                <Shortcuts />
                <div className="grid items-start gap-5 lg:grid-cols-2">
                    {runs ? <LiveToday /> : <InToday data={data} link />}
                    <div className="space-y-5"><LastDays data={data} link /><DashboardNotices isManager={runs} /></div>
                </div>
                {started && <ClockCard quiet />}
                <MyFirstDays />
                {admin && <AdminMoney />}
                <div className="grid items-start gap-5 lg:grid-cols-2">
                    <div className="space-y-5">{!admin && <PayrollOverviewWidget />}<UpcomingBirthdaysWidget birthdays={data?.upcomingBirthdays} isLoading={isLoading} /></div>
                    <div className="space-y-5"><EmployeeAppreciationsWidget isHr={runs} /><AwaySoon /></div>
                </div>
            </div>
            {open === 'employee' && <AddEmployeeModal isOpen onClose={close} />}
            {open === 'thanks' && <CreateAppreciationModal onClose={close} />}
            {open === 'notice' && <NoticeForm onClose={close} />}
        </div>
    );
}

/** A manager: their own day first, then their team. */
function TeamHome() {
    const { user } = useAuth();
    const hello = useGreeting();
    const me = user?.employeeId ?? undefined;
    const { data, isLoading } = useQuery({ queryKey: ['dashboard-hr-manager', me], queryFn: get('/dashboard/hr-manager', { reportsToId: me }), enabled: !!me, refetchInterval: 60_000 });
    return (
        <div>
            <Topbar title={hello} subtitle={`${today()}.`} />
            <div className={page}>
                <ClockCard quiet />
                <PhoneSetup />
                <MyFirstDays />
                <Shortcuts />
                <NeedsYou data={data} admin={false} loading={isLoading} />
                <div className="grid gap-5 lg:grid-cols-2">
                    <InToday data={data} managerId={me} link />
                    <LastDays data={data} link />
                </div>
                <MyThings holidays={data?.upcomingHolidays} />
                <div className="grid items-start gap-5 lg:grid-cols-2">
                    <DashboardNotices isManager={false} />
                    <div className="space-y-5"><EmployeeAppreciationsWidget isHr restrictToManagerId={me} /><AwaySoon /><UpcomingBirthdaysWidget birthdays={data?.upcomingBirthdays} isLoading={isLoading} /></div>
                </div>
            </div>
        </div>
    );
}

function EmployeeHome() {
    const { user } = useAuth();
    const hello = useGreeting();
    const { data, isLoading } = useQuery({ queryKey: ['dashboard-hr-manager'], queryFn: get('/dashboard/hr-manager') });
    const { data: profile } = useQuery({ queryKey: ['my-employee-profile'], queryFn: get('/employees/me'), enabled: !!user?.employeeId });
    return (
        <div>
            <Topbar title={hello} subtitle={`${today()}.`} />
            <div className={page}>
                {profile?.status === 'INACTIVE' && (
                    <p className="flex gap-3 rounded-2xl bg-red-50 px-5 py-4 text-[15px] text-red-700"><AlertCircle className="h-5 w-5 shrink-0" />Your account is set to inactive, so some pages, such as attendance and leave, may not work. Ask HR if this is a mistake.</p>
                )}
                <ClockCard />
                <PhoneSetup />
                <MyFirstDays />
                <Shortcuts />
                <MyThings holidays={data?.upcomingHolidays} />
                <MyMonth />
                <div className="grid items-start gap-5 lg:grid-cols-2">
                    <DashboardNotices isManager={false} />
                    <div className="space-y-5"><EmployeeAppreciationsWidget isHr={false} /><AwaySoon /><UpcomingBirthdaysWidget birthdays={data?.upcomingBirthdays} isLoading={isLoading} /></div>
                </div>
            </div>
        </div>
    );
}

/** Leave left, the next holiday and the course to continue. */
function MyThings({ holidays }: { holidays?: any[] }) {
    const { user } = useAuth();
    const id = user?.employeeId;
    const balances = useQuery({ queryKey: ['leave-balances', id], queryFn: get(`/leaves/balances/${id}`), enabled: !!id });
    const learning = useQuery({ queryKey: ['my-courses'], queryFn: get('/learning/me/dashboard'), enabled: !!id, retry: false });
    const next = (holidays ?? []).find(h => new Date(h.date).setHours(23, 59) >= Date.now());
    const courses: any[] = learning.data?.courses ?? [];
    const course = courses.find(c => ['IN_PROGRESS', 'OVERDUE'].includes(c.status)) ?? courses.find(c => c.status === 'NOT_STARTED');
    const list: any[] = Array.isArray(balances.data) ? balances.data : [];
    return (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <Panel title="Leave left" action={<Link href="/leaves?ask" className="text-[14px] font-medium text-brand-600 hover:underline">Ask for leave</Link>}>
                {list.length === 0 ? <p className="text-[15px] text-fg-muted">HR has not set your leave yet.</p> : (
                    <dl className="space-y-2.5">
                        {list.slice(0, 4).map(b => (
                            <div key={b.id ?? b.leaveType} className="flex items-baseline justify-between gap-4 text-[15px]">
                                <dt className="text-fg-2 first-letter:uppercase">{leaveName(b.leaveType)}</dt>
                                <dd className="text-fg-muted"><b className="text-[20px] font-semibold tracking-[-0.02em] text-fg">{b.balance}</b> of {b.entitled} days</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </Panel>
            <Panel title="Next holiday" action={<Link href="/calendar" className="text-[14px] font-medium text-brand-600 hover:underline">Calendar</Link>}>
                {next ? <><p className="text-[24px] font-semibold tracking-[-0.02em] text-fg">{format(new Date(next.date), 'd MMMM')}</p><p className="mt-1 text-[15px] text-fg-muted">{next.name}, {format(new Date(next.date), 'EEEE')}</p></> : <p className="text-[15px] text-fg-muted">No holiday is planned yet.</p>}
            </Panel>
            {course && (
                <Panel title="Keep learning" className="md:col-span-2 xl:col-span-1">
                    <p className="text-[18px] font-semibold tracking-[-0.012em] text-fg">{course.course.title}</p>
                    <div className="mt-3 flex items-center gap-3"><Progress pct={course.progressPct} /><span className="text-[14px] text-fg-muted">{course.progressPct}%</span></div>
                    <Link href="/learning/open" className={`${buttonClasses('secondary')} mt-4`}>{course.progressPct > 0 ? 'Continue' : 'Start'}</Link>
                </Panel>
            )}
        </div>
    );
}

function MyMonth() {
    const { user } = useAuth();
    const { data } = useQuery({ queryKey: ['employee-stats-dash'], queryFn: get('/dashboard/employee-stats'), enabled: !!user?.employeeId });
    const b = data?.attendanceBreakdown;
    if (!b) return null;
    const here = b.onTime + b.late + b.wfh + (b.halfDay ?? 0);
    const also = [b.wfh && `${b.wfh} from home`, b.halfDay && `${b.halfDay} half ${b.halfDay === 1 ? 'day' : 'days'}`, b.onLeave && `${b.onLeave} on leave`].filter(Boolean).join(', ');
    return (
        <section>
            <h2 className="mb-3 px-1 text-[20px] font-semibold tracking-[-0.015em] text-fg">Your month</h2>
            <StatGrid>
                <StatCell label="Days worked" value={here} hint={also || `of ${b.total} so far`} />
                <StatCell label="Late" value={b.late} hint={here ? `${Math.round(Number(data.onTimeArrivalPct) || 0)}% on time` : undefined} />
                <StatCell label="Absent" value={b.absent} />
                <StatCell label="Average day" value={data.averageHours} hint={data.averageCheckIn !== '—' ? `${data.averageCheckIn} to ${data.averageCheckOut}` : undefined} />
            </StatGrid>
        </section>
    );
}

function SuperAdminHome() {
    const hello = useGreeting();
    const { data } = useQuery({ queryKey: ['dashboard-super-admin'], queryFn: get('/dashboard/super-admin') });
    return (
        <div>
            <Topbar title={hello} subtitle={`${today()}.`} />
            <div className={page}>
                <StatGrid cols={3}>
                    <StatCell label="Companies" value={data?.overview?.totalOrgs ?? '—'} href="/organizations" />
                    <StatCell label="Active companies" value={data?.overview?.activeOrgs ?? '—'} />
                    <StatCell label="Employees" value={data?.overview?.totalEmployees ?? '—'} />
                </StatGrid>
                <Panel title="Newest companies" action={<Link href="/organizations" className="text-[14px] font-medium text-brand-600 hover:underline">See all</Link>}>
                    <ul className="divide-y divide-line">
                        {(data?.recentOrgs ?? []).map((o: any) => (
                            <li key={o.id} className="flex min-h-14 flex-wrap items-center gap-x-4 text-[15px]">
                                <span className="flex-1 font-medium text-fg">{o.name}</span>
                                <span className="text-fg-muted">{o._count?.employees ?? 0} employees, since {formatDate(o.createdAt)}</span>
                                <span className={`inline-flex h-7 items-center rounded-full px-3 text-[13px] font-medium ${o.active ? 'area area-learning' : 'bg-surface-3 text-fg-2'}`}>{o.active ? 'Active' : 'Inactive'}</span>
                            </li>
                        ))}
                    </ul>
                </Panel>
            </div>
        </div>
    );
}
