'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Route, Trash2, X } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import NoPermission from '@/components/ui/NoPermission';
import api from '@/lib/api';
import {
  LearningTabs, Modal, StatusBadge, btnGhost, btnPrimary, cardCls, errMsg, inputCls, labelCls, unwrap, useLearningAccess,
} from '@/components/learning/shared';

type Path = {
  id: string; title: string; description: string | null; active: boolean;
  courses: { courseId: string; course: { id: string; title: string; status: string } }[];
  _count: { rules: number };
};

export default function LearningPathsPage() {
  const access = useLearningAccess();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ path?: Path } | null>(null);

  const paths = useQuery({
    queryKey: ['learning', 'paths'],
    queryFn: async () => (unwrap(await api.get('/learning/admin/paths')) ?? []) as Path[],
    enabled: access.view,
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/learning/admin/paths/${id}`),
    onSuccess: () => { toast.success('Path deleted'); qc.invalidateQueries({ queryKey: ['learning', 'paths'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (access.loading) return <Topbar title="Learning" breadcrumb={['Learning', 'Paths']} />;
  if (!access.view) return (<div><Topbar title="Learning" breadcrumb={['Learning', 'Paths']} /><NoPermission action="view learning paths" /></div>);

  return (
    <div>
      <Topbar title="Learning" breadcrumb={['Learning', 'Paths']} />
      <div className="p-4 md:p-6">
        <LearningTabs />
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-500">A path is an ordered bundle of courses, e.g. “Frontend onboarding”. Assign it with a rule.</p>
          {access.manage && <button className={btnPrimary} onClick={() => setEdit({})}><Plus className="w-4 h-4" /> New path</button>}
        </div>
        {paths.isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : !paths.data?.length ? (
          <div className={`${cardCls} py-14 text-center`}>
            <Route className="w-10 h-10 mx-auto text-gray-300 mb-3" />
            <p className="font-semibold text-gray-700">No learning paths</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {paths.data.map((p) => (
              <div key={p.id} className={`${cardCls} p-4`}>
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{p.title} {!p.active && <span className="text-xs text-gray-400 font-normal">(inactive)</span>}</h3>
                    {p.description && <p className="text-sm text-gray-500 mt-0.5">{p.description}</p>}
                  </div>
                  {access.manage && (
                    <>
                      <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500" aria-label="Edit" onClick={() => setEdit({ path: p })}><Pencil className="w-4 h-4" /></button>
                      <button className="p-1.5 rounded hover:bg-gray-100 text-red-500" aria-label="Delete" onClick={() => confirm(`Delete path "${p.title}"? Rules using it are deleted too.`) && del.mutate(p.id)}><Trash2 className="w-4 h-4" /></button>
                    </>
                  )}
                </div>
                <ol className="mt-3 space-y-1.5">
                  {p.courses.map((pc, i) => (
                    <li key={pc.courseId} className="flex items-center gap-2 text-sm">
                      <span className="w-5 h-5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-bold flex items-center justify-center">{i + 1}</span>
                      <span className="flex-1 text-gray-700">{pc.course.title}</span>
                      <StatusBadge status={pc.course.status} />
                    </li>
                  ))}
                  {!p.courses.length && <li className="text-sm text-gray-400">No courses</li>}
                </ol>
                <p className="text-xs text-gray-400 mt-3">Used by {p._count.rules} rule(s). Only published courses are assigned.</p>
              </div>
            ))}
          </div>
        )}
      </div>
      {edit && <PathModal path={edit.path} onClose={() => setEdit(null)} onSaved={() => qc.invalidateQueries({ queryKey: ['learning', 'paths'] })} />}
    </div>
  );
}

function PathModal({ path, onClose, onSaved }: { path?: Path; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(path?.title ?? '');
  const [description, setDescription] = useState(path?.description ?? '');
  const [active, setActive] = useState(path?.active ?? true);
  const [ids, setIds] = useState<string[]>(path?.courses.map((c) => c.courseId) ?? []);
  const courses = useQuery({
    queryKey: ['learning', 'courses', '', ''],
    queryFn: async () => (unwrap(await api.get('/learning/admin/courses')) ?? []) as { id: string; title: string; status: string }[],
  });
  const byId = new Map((courses.data ?? []).map((c) => [c.id, c]));
  const save = useMutation({
    mutationFn: () => {
      const body = { title, description, active, courseIds: ids };
      return path ? api.patch(`/learning/admin/paths/${path.id}`, body) : api.post('/learning/admin/paths', body);
    },
    onSuccess: () => { toast.success('Path saved'); onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    const c = [...ids];
    [c[i], c[j]] = [c[j], c[i]];
    setIds(c);
  };
  return (
    <Modal title={path ? 'Edit path' : 'New learning path'} onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>Save</button>
    </>}>
      <div className="space-y-3">
        <div><label className={labelCls}>Title</label><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></div>
        <div><label className={labelCls}>Description</label><textarea rows={2} className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active (rules using it assign its courses)</label>
        <div>
          <label className={labelCls}>Courses, in order</label>
          <div className="space-y-1.5 mb-2">
            {ids.map((id, i) => (
              <div key={id} className="flex items-center gap-2 border border-gray-100 rounded-md px-2 py-1.5 text-sm">
                <span className="text-xs font-bold text-gray-400 w-5">{i + 1}</span>
                <span className="flex-1">{byId.get(id)?.title ?? '…'}</span>
                <button type="button" className="p-1 text-gray-400" onClick={() => move(i, -1)} aria-label="Up"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" className="p-1 text-gray-400" onClick={() => move(i, 1)} aria-label="Down"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" className="p-1 text-red-400" onClick={() => setIds(ids.filter((x) => x !== id))} aria-label="Remove"><X className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
          <select className={inputCls} value="" onChange={(e) => e.target.value && setIds([...ids, e.target.value])}>
            <option value="">+ Add a course…</option>
            {(courses.data ?? []).filter((c) => !ids.includes(c.id) && c.status !== 'ARCHIVED').map((c) => (
              <option key={c.id} value={c.id}>{c.title}{c.status === 'DRAFT' ? ' (draft)' : ''}</option>
            ))}
          </select>
        </div>
      </div>
    </Modal>
  );
}
