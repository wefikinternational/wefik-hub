'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Bell, Check, ExternalLink, Eye, Loader2, Search, X } from 'lucide-react';
import { openApiFile } from '@/lib/open-file';
import Topbar from '@/components/layout/Topbar';
import NoPermission from '@/components/ui/NoPermission';
import Pagination from '@/components/ui/Pagination';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  LearningTabs, Modal, ProgressBar, StatusBadge, btnDanger, btnGhost, btnPrimary, cardCls, errMsg, fmtDate, inputCls,
  labelCls, unwrap, useLearningAccess,
} from '@/components/learning/shared';

type View = 'overview' | 'employees' | 'enrollments' | 'proofs' | 'certificates';

export default function LearningProgressPage() {
  const access = useLearningAccess();
  const [view, setView] = useState<View>('overview');

  if (access.loading) return <Topbar title="Progress & Grading" breadcrumb={['Learning']} />;
  if (!access.reports && !access.grade) {
    return (<div><Topbar title="Progress & Grading" breadcrumb={['Learning']} /><NoPermission action="view learning progress" /></div>);
  }

  const views: { key: View; label: string; show: boolean }[] = [
    { key: 'overview', label: 'Overview', show: access.reports },
    { key: 'employees', label: 'By employee', show: access.reports },
    { key: 'enrollments', label: 'Enrollments', show: access.reports || access.grade },
    { key: 'proofs', label: 'Proofs to review', show: access.grade },
    { key: 'certificates', label: 'Certificates', show: access.reports || access.grade || access.manage },
  ];
  const current = views.find((v) => v.key === view && v.show) ? view : views.find((v) => v.show)!.key;

  return (
    <div>
      <Topbar title="Progress & Grading" breadcrumb={['Learning']} />
      <div className="p-4 md:p-6">
        <LearningTabs />
        <div className="inline-flex bg-gray-100 rounded-lg p-1 mb-5">
          {views.filter((v) => v.show).map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={cn('px-3 py-1.5 text-sm rounded-md font-medium', current === v.key ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500')}
            >
              {v.label}
            </button>
          ))}
        </div>
        {current === 'overview' && <Overview onPick={() => setView('enrollments')} />}
        {current === 'employees' && <ByEmployee />}
        {current === 'enrollments' && <Enrollments canManage={access.manage} canGrade={access.grade} />}
        {current === 'proofs' && <Proofs />}
        {current === 'certificates' && <Certificates />}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: any; tone?: string }) {
  return (
    <div className={`${cardCls} p-4`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={cn('text-2xl font-bold mt-1', tone ?? 'text-gray-900')}>{value ?? '—'}</p>
    </div>
  );
}

function useDepartments() {
  return useQuery({
    queryKey: ['learning', 'lookup', 'departments'],
    queryFn: async () => (unwrap(await api.get('/departments')) ?? []) as { id: string; name: string }[],
  });
}

function Overview({ onPick }: { onPick: () => void }) {
  const q = useQuery({ queryKey: ['learning', 'report-summary'], queryFn: async () => unwrap(await api.get('/learning/admin/reports/summary')) });
  if (q.isLoading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>;
  const t = q.data?.totals ?? {};
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-6">
        <Stat label="Enrollments" value={t.enrollments} />
        <Stat label="Not started" value={t.notStarted} />
        <Stat label="In progress" value={t.inProgress} tone="text-blue-600" />
        <Stat label="Completed" value={t.completed} tone="text-green-600" />
        <Stat label="Overdue" value={t.overdue} tone="text-red-600" />
        <Stat label="Avg progress" value={`${t.avgProgress ?? 0}%`} />
        <Stat label="Avg quiz score" value={t.avgScore != null ? `${t.avgScore}%` : '—'} />
      </div>
      {t.pendingProofs > 0 && (
        <p className="mb-4 text-sm bg-amber-50 text-amber-800 rounded-md px-3 py-2">{t.pendingProofs} proof(s) are waiting for review.</p>
      )}
      <div className={`${cardCls} overflow-x-auto`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <h3 className="font-semibold text-gray-800">By department</h3>
          <button className="text-sm text-brand-600" onClick={onPick}>See all enrollments →</button>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="text-left px-4 py-2">Department</th><th className="text-right px-4 py-2">People</th>
              <th className="text-right px-4 py-2">Enrollments</th><th className="text-right px-4 py-2">Not started</th>
              <th className="text-right px-4 py-2">Overdue</th><th className="text-right px-4 py-2">Completed</th>
              <th className="px-4 py-2 w-48">Avg progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(q.data?.byDepartment ?? []).map((d: any) => (
              <tr key={d.id ?? 'none'}>
                <td className="px-4 py-2 font-medium text-gray-800">{d.name}</td>
                <td className="px-4 py-2 text-right">{d.employees}</td>
                <td className="px-4 py-2 text-right">{d.enrollments}</td>
                <td className="px-4 py-2 text-right">{d.notStarted}</td>
                <td className={cn('px-4 py-2 text-right', d.overdue && 'text-red-600 font-semibold')}>{d.overdue}</td>
                <td className="px-4 py-2 text-right">{d.completed} ({d.completionPct}%)</td>
                <td className="px-4 py-2"><div className="flex items-center gap-2"><ProgressBar pct={d.avgProgress} /><span className="text-xs w-9 text-right">{d.avgProgress}%</span></div></td>
              </tr>
            ))}
            {!q.data?.byDepartment?.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No enrollments yet</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ByEmployee() {
  const [departmentId, setDepartmentId] = useState('');
  const [search, setSearch] = useState('');
  const deps = useDepartments();
  const q = useQuery({
    queryKey: ['learning', 'report-employees', departmentId, search],
    queryFn: async () => (unwrap(await api.get('/learning/admin/reports/employees', { params: { departmentId: departmentId || undefined, search: search || undefined } })) ?? []) as any[],
  });
  const exportCsv = () => {
    const rows = [['Employee', 'Code', 'Department', 'Designation', 'Assigned', 'Completed', 'In progress', 'Not started', 'Overdue', 'Avg progress %', 'Avg score %']];
    for (const e of q.data ?? []) rows.push([e.name, e.employeeCode, e.department ?? '', e.designation ?? '', e.assigned, e.completed, e.inProgress, e.notStarted, e.overdue, e.avgProgress, e.avgScore ?? '']);
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'learning-progress.csv';
    a.click();
  };
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3">
        <div className="relative w-64"><Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" /><input className={`${inputCls} pl-9`} placeholder="Search employee" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select className={`${inputCls} w-auto`} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value="">All departments</option>
          {(deps.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <div className="flex-1" />
        <button className={btnGhost} onClick={exportCsv} disabled={!q.data?.length}>Export CSV</button>
      </div>
      <div className={`${cardCls} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="text-left px-4 py-2">Employee</th><th className="text-left px-4 py-2">Department</th>
              <th className="text-right px-4 py-2">Assigned</th><th className="text-right px-4 py-2">Completed</th>
              <th className="text-right px-4 py-2">In progress</th><th className="text-right px-4 py-2">Not started</th>
              <th className="text-right px-4 py-2">Overdue</th><th className="px-4 py-2 w-40">Avg progress</th><th className="text-right px-4 py-2">Avg score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {q.isLoading && <tr><td colSpan={9} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin inline text-gray-400" /></td></tr>}
            {(q.data ?? []).map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2"><p className="font-medium text-gray-800">{e.name}</p><p className="text-xs text-gray-400">{e.employeeCode}{e.designation ? ` · ${e.designation}` : ''}</p></td>
                <td className="px-4 py-2 text-gray-600">{e.department ?? '—'}</td>
                <td className="px-4 py-2 text-right">{e.assigned}</td>
                <td className="px-4 py-2 text-right text-green-700">{e.completed}</td>
                <td className="px-4 py-2 text-right">{e.inProgress}</td>
                <td className="px-4 py-2 text-right">{e.notStarted}</td>
                <td className={cn('px-4 py-2 text-right', e.overdue && 'text-red-600 font-semibold')}>{e.overdue}</td>
                <td className="px-4 py-2"><div className="flex items-center gap-2"><ProgressBar pct={e.avgProgress} /><span className="text-xs w-9 text-right">{e.avgProgress}%</span></div></td>
                <td className="px-4 py-2 text-right">{e.avgScore != null ? `${e.avgScore}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Enrollments({ canManage, canGrade }: { canManage: boolean; canGrade: boolean }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ status: '', courseId: '', departmentId: '', search: '' });
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<string | null>(null);
  const deps = useDepartments();
  const courses = useQuery({
    queryKey: ['learning', 'lookup', 'courses'],
    queryFn: async () => (unwrap(await api.get('/learning/admin/courses')) ?? []) as any[],
  });
  const q = useQuery({
    queryKey: ['learning', 'enrollments', f, page],
    queryFn: async () => {
      const res = await api.get('/learning/admin/enrollments', {
        params: { status: f.status || undefined, courseId: f.courseId || undefined, departmentId: f.departmentId || undefined, search: f.search || undefined, page, limit: 25 },
      });
      return { rows: (res.data?.data ?? []) as any[], meta: res.data?.meta ?? { total: 0, totalPages: 1 } };
    },
  });
  const act = useMutation({
    mutationFn: async (fn: () => Promise<any>) => fn(),
    onSuccess: () => { toast.success('Updated'); qc.invalidateQueries({ queryKey: ['learning'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const upd = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setPage(1); };

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3">
        <div className="relative w-56"><Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" /><input className={`${inputCls} pl-9`} placeholder="Search employee" value={f.search} onChange={(e) => upd({ search: e.target.value })} /></div>
        <select className={`${inputCls} w-auto`} value={f.status} onChange={(e) => upd({ status: e.target.value })}>
          <option value="">Active (all)</option><option value="NOT_STARTED">Not started</option><option value="IN_PROGRESS">In progress</option>
          <option value="OVERDUE">Overdue</option><option value="COMPLETED">Completed</option><option value="REVOKED">Revoked</option>
        </select>
        <select className={`${inputCls} w-auto max-w-[220px]`} value={f.courseId} onChange={(e) => upd({ courseId: e.target.value })}>
          <option value="">All courses</option>
          {(courses.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select className={`${inputCls} w-auto`} value={f.departmentId} onChange={(e) => upd({ departmentId: e.target.value })}>
          <option value="">All departments</option>
          {(deps.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      <div className={`${cardCls} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="text-left px-4 py-2">Employee</th><th className="text-left px-4 py-2">Course</th>
              <th className="text-left px-4 py-2">Source</th><th className="text-left px-4 py-2">Due</th>
              <th className="px-4 py-2 w-36">Progress</th><th className="text-left px-4 py-2">Status</th><th />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {q.isLoading && <tr><td colSpan={7} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin inline text-gray-400" /></td></tr>}
            {!q.isLoading && !q.data?.rows.length && <tr><td colSpan={7} className="py-10 text-center text-gray-400">No enrollments match</td></tr>}
            {(q.data?.rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2">
                  <p className="font-medium text-gray-800">{r.employee.firstName} {r.employee.lastName}</p>
                  <p className="text-xs text-gray-400">{r.employee.employeeCode}{r.employee.department ? ` · ${r.employee.department.name}` : ''}</p>
                </td>
                <td className="px-4 py-2 text-gray-700">{r.course.title}{!r.mandatory && <span className="text-xs text-gray-400"> (optional)</span>}</td>
                <td className="px-4 py-2 text-xs text-gray-500">{r.source === 'RULE' ? `Rule${r.rule?.name ? `: ${r.rule.name}` : ''}` : 'Manual'}</td>
                <td className="px-4 py-2 text-gray-600">{fmtDate(r.dueAt)}</td>
                <td className="px-4 py-2"><div className="flex items-center gap-2"><ProgressBar pct={r.progressPct} /><span className="text-xs w-9 text-right">{r.progressPct}%</span></div></td>
                <td className="px-4 py-2"><StatusBadge status={r.effectiveStatus} /></td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500" aria-label="Details" onClick={() => setDetail(r.id)}><Eye className="w-4 h-4" /></button>
                  {canManage && r.status !== 'REVOKED' && (
                    <button className="text-xs text-red-600 ml-1" onClick={() => confirm('Revoke this enrollment? Rules will not re-add it.') && act.mutate(() => api.post(`/learning/admin/enrollments/${r.id}/revoke`))}>Revoke</button>
                  )}
                  {canManage && r.status === 'REVOKED' && (
                    <button className="text-xs text-brand-600 ml-1" onClick={() => act.mutate(() => api.post(`/learning/admin/enrollments/${r.id}/reinstate`))}>Reinstate</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(q.data?.meta?.totalPages ?? 1) > 1 && (
        <div className="mt-3">
          <Pagination page={page} totalPages={q.data!.meta.totalPages} setPage={setPage} limit={25} totalItems={q.data!.meta.total} />
        </div>
      )}
      {detail && <EnrollmentDetail id={detail} canManage={canManage} canGrade={canGrade} onClose={() => setDetail(null)} />}
    </>
  );
}

/** Automatic reminder history for one enrollment, plus HR's "send now". */
function ReminderInfo({ e, canRemind, onRemind, busy }: { e: any; canRemind: boolean; onRemind: () => void; busy: boolean }) {
  const open = e.status === 'NOT_STARTED' || e.status === 'IN_PROGRESS';
  if (!open) return null;
  // Reminder state belongs to the current due date; after a due-date change it starts over.
  const current = e.dueAt && e.reminderDueAt && e.dueAt === e.reminderDueAt;
  const parts: string[] = [];
  if (current && e.dueSoonRemindedAt) parts.push(`"Due soon" sent ${fmtDate(e.dueSoonRemindedAt)}`);
  if (current && e.overdueReminders > 0) parts.push(`${e.overdueReminders} overdue reminder${e.overdueReminders === 1 ? '' : 's'} (last ${fmtDate(e.lastOverdueRemindAt)})`);
  const text = !e.dueAt
    ? 'No due date, so no automatic reminders.'
    : parts.length ? parts.join(' · ') : 'No reminders sent yet. They go out 3 days before the due date, then weekly once overdue (up to 4).';
  return (
    <div className="flex flex-wrap items-center gap-3 bg-gray-50 border border-gray-100 rounded-md px-3 py-2">
      <Bell className="w-4 h-4 text-gray-400 shrink-0" />
      <span className="text-xs text-gray-600 flex-1">{text}</span>
      {canRemind && (
        <button className={btnGhost} disabled={busy} onClick={onRemind}>Send reminder now</button>
      )}
    </div>
  );
}

function EnrollmentDetail({ id, canManage, canGrade, onClose }: { id: string; canManage: boolean; canGrade: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['learning', 'enrollment', id], queryFn: async () => unwrap(await api.get(`/learning/admin/enrollments/${id}`)) });
  const [due, setDue] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: async (fn: () => Promise<any>) => fn(),
    onSuccess: () => { toast.success('Updated'); qc.invalidateQueries({ queryKey: ['learning'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const remind = useMutation({
    mutationFn: () => api.post(`/learning/admin/enrollments/${id}/remind`),
    onSuccess: () => toast.success('Reminder sent to the employee'),
    onError: (e) => toast.error(errMsg(e)),
  });
  const d = q.data;
  return (
    <Modal title={d ? `${d.employee.firstName} ${d.employee.lastName} — ${d.course.title}` : 'Enrollment'} onClose={onClose} wide>
      {!d ? <Loader2 className="w-5 h-5 animate-spin text-gray-400" /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={d.enrollment.effectiveStatus} />
            <span className="text-sm text-gray-600">{d.totals.done}/{d.totals.total} items · {d.totals.pct}%</span>
            <span className="text-sm text-gray-600">Due {fmtDate(d.enrollment.dueAt)}</span>
            {canManage && (
              <div className="flex items-center gap-2 ml-auto">
                <input type="date" className={`${inputCls} w-auto py-1`} value={due ?? (d.enrollment.dueAt ? d.enrollment.dueAt.slice(0, 10) : '')} onChange={(e) => setDue(e.target.value)} />
                <button className={btnGhost} disabled={due === null} onClick={() => act.mutate(() => api.patch(`/learning/admin/enrollments/${id}`, { dueAt: due ?? '' }))}>Set due date</button>
              </div>
            )}
          </div>
          <ReminderInfo e={d.enrollment} canRemind={canManage || canGrade} onRemind={() => remind.mutate()} busy={remind.isPending} />
          <div>
            <h4 className="text-xs font-semibold text-gray-500 uppercase mb-1.5">Lessons</h4>
            <div className="border border-gray-100 rounded-md divide-y divide-gray-50">
              {d.lessons.map((l: any) => (
                <div key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1">{l.title}{l.locked && <span className="text-xs text-gray-400"> (locked)</span>}</span>
                  {l.type === 'YOUTUBE' && <span className="text-xs text-gray-400">{l.watchedPct}% watched</span>}
                  <StatusBadge status={l.status} />
                </div>
              ))}
              {!d.lessons.length && <p className="px-3 py-2 text-sm text-gray-400">No lessons</p>}
            </div>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-gray-500 uppercase mb-1.5">Quizzes</h4>
            <div className="border border-gray-100 rounded-md divide-y divide-gray-50">
              {d.quizzes.map((qz: any) => (
                <div key={qz.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1">{qz.title}{!qz.required && <span className="text-xs text-gray-400"> (optional)</span>}</span>
                  <span className="text-xs text-gray-500">
                    {qz.attemptsUsed}{qz.maxAttempts ? `/${qz.maxAttempts}` : ''} attempts · best {qz.bestScorePct ?? '—'}{qz.bestScorePct != null ? '%' : ''}
                  </span>
                  {qz.passed ? <StatusBadge status="COMPLETED" /> : qz.locked ? <span className="text-xs text-gray-400">{qz.lockReason}</span> : <StatusBadge status="NOT_STARTED" />}
                  {canGrade && qz.unlockMode === 'MANUAL' && qz.locked && (
                    <button className="text-xs text-brand-600 font-semibold" onClick={() => act.mutate(() => api.post(`/learning/admin/enrollments/${id}/quizzes/${qz.id}/unlock`))}>Unlock</button>
                  )}
                  {canGrade && !qz.passed && qz.maxAttempts && qz.attemptsUsed >= qz.maxAttempts && (
                    <button className="text-xs text-brand-600 font-semibold" onClick={() => act.mutate(() => api.post(`/learning/admin/enrollments/${id}/quizzes/${qz.id}/reset-attempts`))}>Allow retake</button>
                  )}
                </div>
              ))}
              {!d.quizzes.length && <p className="px-3 py-2 text-sm text-gray-400">No quizzes</p>}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Proofs() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING_APPROVAL');
  const [reject, setReject] = useState<any>(null);
  const [note, setNote] = useState('');
  const q = useQuery({
    queryKey: ['learning', 'proofs', status],
    queryFn: async () => (unwrap(await api.get('/learning/admin/proofs', { params: { status } })) ?? []) as any[],
  });
  const review = useMutation({
    mutationFn: ({ id, approve, note }: { id: string; approve: boolean; note?: string }) => api.post(`/learning/admin/proofs/${id}/review`, { approve, note }),
    onSuccess: (_r, v) => { toast.success(v.approve ? 'Approved' : 'Sent back'); setReject(null); setNote(''); qc.invalidateQueries({ queryKey: ['learning'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const openFile = async (id: string) => {
    try {
      const res = await api.get(`/learning/admin/proofs/${id}/file`, { responseType: 'blob' });
      window.open(URL.createObjectURL(res.data), '_blank', 'noopener');
    } catch (e) {
      toast.error(errMsg(e, 'Could not open file'));
    }
  };
  return (
    <>
      <select className={`${inputCls} w-auto mb-3`} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="PENDING_APPROVAL">Waiting for review</option><option value="COMPLETED">Approved</option><option value="REJECTED">Sent back</option>
      </select>
      <div className={`${cardCls} divide-y divide-gray-100`}>
        {q.isLoading && <p className="p-6 text-center"><Loader2 className="w-5 h-5 animate-spin inline text-gray-400" /></p>}
        {!q.isLoading && !q.data?.length && <p className="p-8 text-center text-sm text-gray-400">Nothing here</p>}
        {(q.data ?? []).map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="flex-1 min-w-[220px]">
              <p className="font-medium text-gray-800">{p.enrollment.employee.firstName} {p.enrollment.employee.lastName} <span className="text-xs text-gray-400">{p.enrollment.employee.employeeCode}</span></p>
              <p className="text-sm text-gray-600">{p.lesson.course.title} → {p.lesson.title}</p>
              {p.proofNote && <p className="text-xs text-gray-500 mt-0.5">“{p.proofNote}”</p>}
              {p.reviewNote && <p className="text-xs text-red-600 mt-0.5">Review: {p.reviewNote}</p>}
              <p className="text-[11px] text-gray-400 mt-0.5">Submitted {fmtDate(p.updatedAt)}</p>
            </div>
            {p.proofFileKey && <button className={btnGhost} onClick={() => openFile(p.id)}><Eye className="w-4 h-4" /> File</button>}
            {p.proofUrl && <a className={btnGhost} href={p.proofUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-4 h-4" /> Link</a>}
            {p.status === 'PENDING_APPROVAL' && (
              <>
                <button className={btnPrimary} disabled={review.isPending} onClick={() => review.mutate({ id: p.id, approve: true })}><Check className="w-4 h-4" /> Approve</button>
                <button className={btnDanger} onClick={() => setReject(p)}><X className="w-4 h-4" /> Send back</button>
              </>
            )}
          </div>
        ))}
      </div>
      {reject && (
        <Modal title="Send back" onClose={() => setReject(null)} footer={<>
          <button className={btnGhost} onClick={() => setReject(null)}>Cancel</button>
          <button className={btnPrimary} disabled={review.isPending} onClick={() => review.mutate({ id: reject.id, approve: false, note })}>Send back</button>
        </>}>
          <label className={labelCls}>Tell the learner what is missing</label>
          <textarea rows={3} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
        </Modal>
      )}
    </>
  );
}

type CertRow = {
  id: string; code: string; employeeName: string; courseTitle: string; completedAt: string; issuedAt: string;
  employee: { id: string; employeeCode: string | null; department: { name: string } | null } | null;
};

function Certificates() {
  const [search, setSearch] = useState('');
  const q = useQuery({
    queryKey: ['learning', 'certificates', search],
    queryFn: async () => (unwrap(await api.get('/learning/admin/certificates', { params: { search: search.trim() || undefined } })) ?? []) as CertRow[],
  });
  const open = async (c: CertRow) => {
    try { await openApiFile(`/api/v1/learning/admin/certificates/${c.id}/pdf`); }
    catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative w-72"><Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" /><input className={`${inputCls} pl-9`} placeholder="Search name, course or certificate ID" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <p className="text-xs text-gray-500">Issued automatically when someone completes a course that gives certificates. Anyone can check an ID on the learning site at /verify.</p>
      </div>
      <div className={`${cardCls} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="text-left px-4 py-2">Employee</th><th className="text-left px-4 py-2">Course</th>
              <th className="text-left px-4 py-2">Completed</th><th className="text-left px-4 py-2">Certificate ID</th><th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {q.isLoading && <tr><td colSpan={5} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin inline text-gray-400" /></td></tr>}
            {!q.isLoading && !(q.data ?? []).length && <tr><td colSpan={5} className="py-10 text-center text-gray-400">No certificates yet</td></tr>}
            {(q.data ?? []).map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2">
                  <p className="font-medium text-gray-900">{c.employeeName}</p>
                  <p className="text-xs text-gray-400">{[c.employee?.employeeCode, c.employee?.department?.name].filter(Boolean).join(' · ')}</p>
                </td>
                <td className="px-4 py-2 text-gray-700">{c.courseTitle}</td>
                <td className="px-4 py-2 text-gray-700">{fmtDate(c.completedAt)}</td>
                <td className="px-4 py-2 font-mono text-gray-700">{c.code}</td>
                <td className="px-4 py-2 text-right"><button className={btnGhost} onClick={() => open(c)}><Award className="w-4 h-4" /> View PDF</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
