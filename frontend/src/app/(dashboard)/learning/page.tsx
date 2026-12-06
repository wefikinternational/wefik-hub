'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, Loader2, Plus, Search } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import NoPermission from '@/components/ui/NoPermission';
import api from '@/lib/api';
import {
  LearningTabs, Modal, StatusBadge, btnGhost, btnPrimary, cardCls, errMsg, inputCls, labelCls, unwrap, useLearningAccess,
} from '@/components/learning/shared';

type Course = {
  id: string; title: string; description: string | null; category: string | null; status: string;
  estimatedMinutes: number | null; sequential: boolean; updatedAt: string;
  _count: { lessons: number; quizzes: number; modules: number };
  stats: { enrolled: number; completed: number; inProgress: number };
};

export default function LearningCoursesPage() {
  const access = useLearningAccess();
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', category: '', estimatedMinutes: '', sequential: false, certificateEnabled: true });

  const courses = useQuery({
    queryKey: ['learning', 'courses', status, search],
    queryFn: async () => (unwrap(await api.get('/learning/admin/courses', { params: { status: status || undefined, search: search || undefined } })) ?? []) as Course[],
    enabled: access.view,
  });

  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.post('/learning/admin/courses', {
          title: form.title,
          description: form.description || undefined,
          category: form.category || undefined,
          estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : undefined,
          sequential: form.sequential,
          certificateEnabled: form.certificateEnabled,
        }),
      ),
    onSuccess: (c: any) => {
      toast.success('Course created');
      router.push(`/learning/courses/${c.id}`);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (access.loading) return <Topbar title="Courses" breadcrumb={['Learning']} />;
  if (!access.view) {
    return (
      <div>
        <Topbar title="Courses" breadcrumb={['Learning']} />
        <NoPermission action="manage learning" />
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Courses" breadcrumb={['Learning']} />
      <div className="p-4 md:p-6">
        <LearningTabs />
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input className={`${inputCls} pl-9`} placeholder="Search courses" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <div className="flex-1" />
          {access.manage && (
            <button className={btnPrimary} onClick={() => setCreating(true)}>
              <Plus className="w-4 h-4" /> New course
            </button>
          )}
        </div>

        {courses.isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : !courses.data?.length ? (
          <div className={`${cardCls} py-16 text-center`}>
            <BookOpen className="w-10 h-10 mx-auto text-gray-300 mb-3" />
            <p className="font-semibold text-gray-700">No courses yet</p>
            <p className="text-sm text-gray-500 mt-1">Create a course, add YouTube / Drive / Udemy lessons and quizzes, then publish it.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {courses.data.map((c) => (
              <Link key={c.id} href={`/learning/courses/${c.id}`} className={`${cardCls} p-4 hover:shadow-md transition-shadow flex flex-col`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-gray-900 line-clamp-2">{c.title}</h3>
                  <StatusBadge status={c.status} />
                </div>
                {c.category && <p className="text-xs text-brand-600 font-medium mt-1">{c.category}</p>}
                {c.description && <p className="text-sm text-gray-500 mt-2 line-clamp-2">{c.description}</p>}
                <div className="flex-1" />
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mt-4 pt-3 border-t border-gray-100">
                  <span>{c._count.modules} modules</span>
                  <span>{c._count.lessons} lessons</span>
                  <span>{c._count.quizzes} quizzes</span>
                  <span className="ml-auto font-medium text-gray-700">
                    {c.stats.completed}/{c.stats.enrolled} completed
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {creating && (
        <Modal
          title="New course"
          onClose={() => setCreating(false)}
          footer={
            <>
              <button className={btnGhost} onClick={() => setCreating(false)}>Cancel</button>
              <button className={btnPrimary} disabled={!form.title.trim() || create.isPending} onClick={() => create.mutate()}>
                {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Create
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Title *</label>
              <input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus />
            </div>
            <div>
              <label className={labelCls}>Description</label>
              <textarea className={inputCls} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Category</label>
                <input className={inputCls} placeholder="e.g. Onboarding" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Estimated minutes</label>
                <input type="number" min={0} className={inputCls} value={form.estimatedMinutes} onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })} />
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" className="mt-0.5" checked={form.sequential} onChange={(e) => setForm({ ...form, sequential: e.target.checked })} />
              <span>
                <strong>Sequential</strong> — learners must finish each lesson (and its required quiz) before the next one unlocks.
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" className="mt-0.5" checked={form.certificateEnabled} onChange={(e) => setForm({ ...form, certificateEnabled: e.target.checked })} />
              <span><strong>Certificate</strong> — give a PDF certificate when someone completes the course.</span>
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
