'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Pencil, Plus, RefreshCw, Trash2, Workflow } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import NoPermission from '@/components/ui/NoPermission';
import api from '@/lib/api';
import {
  LearningTabs, Modal, TARGET_TYPES, btnGhost, btnPrimary, cardCls, errMsg, inputCls, labelCls, unwrap, useLearningAccess,
} from '@/components/learning/shared';
import EmployeePicker, { PickedEmployee } from '@/components/learning/EmployeePicker';

type Rule = {
  id: string; name: string | null; targetType: string; targetId: string | null; targetName: string;
  courseId: string | null; pathId: string | null; mandatory: boolean; dueInDays: number | null; active: boolean;
  course: { id: string; title: string; status: string } | null; path: { id: string; title: string } | null;
  _count: { enrollments: number };
};

const syncMsg = (s: any) =>
  s ? `${s.created} enrolled, ${s.reinstated} reinstated, ${s.revoked} revoked` : 'Saved';

export default function LearningRulesPage() {
  const access = useLearningAccess();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ rule?: Rule } | null>(null);
  const invalidate = () => qc.invalidateQueries({ queryKey: ['learning'] });

  const rules = useQuery({
    queryKey: ['learning', 'rules'],
    queryFn: async () => (unwrap(await api.get('/learning/admin/rules')) ?? []) as Rule[],
    enabled: access.view,
  });
  const act = useMutation({
    mutationFn: async (fn: () => Promise<any>) => fn(),
    onSuccess: (r: any) => { toast.success(syncMsg(unwrap(r)?.sync ?? unwrap(r))); invalidate(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (access.loading) return <Topbar title="Learning" breadcrumb={['Learning', 'Rules']} />;
  if (!access.view) return (<div><Topbar title="Learning" breadcrumb={['Learning', 'Rules']} /><NoPermission action="view assignment rules" /></div>);

  return (
    <div>
      <Topbar title="Learning" breadcrumb={['Learning', 'Assignment rules']} />
      <div className="p-4 md:p-6">
        <LearningTabs />
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <p className="text-sm text-gray-500 flex-1 min-w-[260px]">
            Rules enroll people automatically — now, when someone joins, and when their department, job role or level changes.
            Rules only grant courses; removing a rule revokes unfinished courses it granted.
          </p>
          {access.manage && (
            <>
              <button className={btnGhost} disabled={act.isPending} onClick={() => act.mutate(() => api.post('/learning/admin/sync'))}>
                <RefreshCw className={`w-4 h-4 ${act.isPending ? 'animate-spin' : ''}`} /> Re-apply all
              </button>
              <button className={btnPrimary} onClick={() => setEdit({})}><Plus className="w-4 h-4" /> New rule</button>
            </>
          )}
        </div>
        {rules.isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : !rules.data?.length ? (
          <div className={`${cardCls} py-14 text-center`}>
            <Workflow className="w-10 h-10 mx-auto text-gray-300 mb-3" />
            <p className="font-semibold text-gray-700">No rules yet</p>
            <p className="text-sm text-gray-500 mt-1">Example: Department “Engineering” → path “Frontend onboarding”, due in 30 days.</p>
          </div>
        ) : (
          <div className={`${cardCls} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5">Who</th>
                  <th className="text-left px-4 py-2.5">Gets</th>
                  <th className="text-left px-4 py-2.5">Due</th>
                  <th className="text-left px-4 py-2.5">Enrollments</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rules.data.map((r) => (
                  <tr key={r.id} className={r.active ? '' : 'opacity-60'}>
                    <td className="px-4 py-2.5">
                      {r.name && <p className="font-medium text-gray-800">{r.name}</p>}
                      <p className="text-gray-600">
                        <span className="text-xs text-gray-400">{TARGET_TYPES.find((t) => t.value === r.targetType)?.label}: </span>
                        {r.targetName}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.course ? <>Course: {r.course.title}{r.course.status !== 'PUBLISHED' && <span className="text-xs text-amber-600"> (not published)</span>}</> : <>Path: {r.path?.title}</>}
                      <span className="text-xs text-gray-400"> · {r.mandatory ? 'mandatory' : 'optional'}</span>
                    </td>
                    <td className="px-4 py-2.5 text-gray-600">{r.dueInDays ? `${r.dueInDays} days` : '—'}</td>
                    <td className="px-4 py-2.5 text-gray-600">{r._count.enrollments}</td>
                    <td className="px-4 py-2.5">
                      {access.manage ? (
                        <button
                          className={`text-xs font-semibold px-2 py-0.5 rounded-full ${r.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}
                          onClick={() => act.mutate(() => api.patch(`/learning/admin/rules/${r.id}`, { active: !r.active }))}
                        >
                          {r.active ? 'Active' : 'Paused'}
                        </button>
                      ) : r.active ? 'Active' : 'Paused'}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {access.manage && (
                        <>
                          <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500" aria-label="Edit" onClick={() => setEdit({ rule: r })}><Pencil className="w-4 h-4" /></button>
                          <button className="p-1.5 rounded hover:bg-gray-100 text-red-500" aria-label="Delete"
                            onClick={() => confirm('Delete this rule? Unfinished courses it granted will be revoked.') && act.mutate(() => api.delete(`/learning/admin/rules/${r.id}`))}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {edit && <RuleModal rule={edit.rule} onClose={() => setEdit(null)} onSaved={(r) => { toast.success(syncMsg(r?.sync)); invalidate(); }} />}
    </div>
  );
}

function RuleModal({ rule, onClose, onSaved }: { rule?: Rule; onClose: () => void; onSaved: (r: any) => void }) {
  const [f, setF] = useState({
    name: rule?.name ?? '', targetType: rule?.targetType ?? 'DEPARTMENT', targetId: rule?.targetId ?? '',
    grant: rule?.pathId ? 'path' : 'course', courseId: rule?.courseId ?? '', pathId: rule?.pathId ?? '',
    mandatory: rule?.mandatory ?? true, dueInDays: rule?.dueInDays ? String(rule.dueInDays) : '', active: rule?.active ?? true,
  });
  const [emp, setEmp] = useState<PickedEmployee[]>(rule?.targetType === 'EMPLOYEE' && rule.targetId ? [{ id: rule.targetId, name: rule.targetName }] : []);

  const useLookup = (url: string, key: string, enabled: boolean) =>
    useQuery({ queryKey: ['learning', 'lookup', key], queryFn: async () => (unwrap(await api.get(url)) ?? []) as any[], enabled });
  const departments = useLookup('/departments', 'departments', f.targetType === 'DEPARTMENT');
  const designations = useLookup('/designations', 'designations', f.targetType === 'DESIGNATION');
  const levels = useLookup('/levels', 'levels', f.targetType === 'LEVEL');
  const courses = useLookup('/learning/admin/courses', 'courses', true);
  const paths = useLookup('/learning/admin/paths', 'paths', true);

  const options = f.targetType === 'DEPARTMENT' ? departments.data : f.targetType === 'DESIGNATION' ? designations.data : f.targetType === 'LEVEL' ? levels.data : null;
  const targetId = f.targetType === 'EMPLOYEE' ? emp[0]?.id ?? '' : f.targetType === 'ALL' ? '' : f.targetId;

  const save = useMutation({
    mutationFn: async () => {
      const body: any = {
        name: f.name || undefined,
        targetType: f.targetType,
        targetId: targetId || (rule ? null : undefined),
        courseId: f.grant === 'course' ? f.courseId : rule ? null : undefined,
        pathId: f.grant === 'path' ? f.pathId : rule ? null : undefined,
        mandatory: f.mandatory,
        dueInDays: f.dueInDays ? Number(f.dueInDays) : rule ? 0 : undefined,
        active: f.active,
      };
      return unwrap(rule ? await api.patch(`/learning/admin/rules/${rule.id}`, body) : await api.post('/learning/admin/rules', body));
    },
    onSuccess: (r) => { onSaved(r); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const valid = (f.targetType === 'ALL' || !!targetId) && (f.grant === 'course' ? !!f.courseId : !!f.pathId);

  return (
    <Modal title={rule ? 'Edit rule' : 'New assignment rule'} onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!valid || save.isPending} onClick={() => save.mutate()}>
        {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save & apply
      </button>
    </>}>
      <div className="space-y-3">
        <div><label className={labelCls}>Name (optional)</label><input className={inputCls} placeholder="e.g. Engineering onboarding" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div>
          <label className={labelCls}>Applies to</label>
          <select className={inputCls} value={f.targetType} onChange={(e) => setF({ ...f, targetType: e.target.value, targetId: '' })}>
            {TARGET_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {options && (
          <select className={inputCls} value={f.targetId} onChange={(e) => setF({ ...f, targetId: e.target.value })}>
            <option value="">Select…</option>
            {options.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
        {f.targetType === 'EMPLOYEE' && <EmployeePicker value={emp} onChange={setEmp} multi={false} />}
        {f.targetType === 'EMPLOYEE' && emp[0] && <p className="text-xs text-gray-600">Selected: <strong>{emp[0].name}</strong></p>}

        <div>
          <label className={labelCls}>Assign</label>
          <div className="flex gap-4 text-sm mb-2">
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.grant === 'course'} onChange={() => setF({ ...f, grant: 'course' })} /> A course</label>
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.grant === 'path'} onChange={() => setF({ ...f, grant: 'path' })} /> A learning path</label>
          </div>
          {f.grant === 'course' ? (
            <select className={inputCls} value={f.courseId} onChange={(e) => setF({ ...f, courseId: e.target.value })}>
              <option value="">Select a course…</option>
              {(courses.data ?? []).filter((c: any) => c.status !== 'ARCHIVED').map((c: any) => <option key={c.id} value={c.id}>{c.title}{c.status === 'DRAFT' ? ' (draft — applies once published)' : ''}</option>)}
            </select>
          ) : (
            <select className={inputCls} value={f.pathId} onChange={(e) => setF({ ...f, pathId: e.target.value })}>
              <option value="">Select a path…</option>
              {(paths.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>Due in (days after enrollment)</label><input type="number" min={1} className={inputCls} placeholder="No due date" value={f.dueInDays} onChange={(e) => setF({ ...f, dueInDays: e.target.value })} /></div>
          <div className="space-y-1.5 mt-5">
            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.mandatory} onChange={(e) => setF({ ...f, mandatory: e.target.checked })} /> Mandatory</label>
            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
          </div>
        </div>
      </div>
    </Modal>
  );
}
