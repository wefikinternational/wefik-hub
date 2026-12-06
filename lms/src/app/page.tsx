'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Award, BookOpen, CheckCircle2, Clock, Loader2, PlayCircle, Target } from 'lucide-react';
import Shell from '@/components/Shell';
import { MyCertificates } from '@/components/Certificates';
import { Progress, StatusPill, card } from '@/components/ui';
import api, { unwrap } from '@/lib/api';
import { cn, fmtDate } from '@/lib/format';

type Item = {
  enrollmentId: string; status: string; progressPct: number; mandatory: boolean; dueAt: string | null; completedAt: string | null;
  course: { id: string; title: string; description: string | null; thumbnailUrl: string | null; category: string | null; estimatedMinutes: number | null; _count: { lessons: number; quizzes: number } };
};

const FILTERS = [
  { key: 'ALL', label: 'All assigned' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'NOT_STARTED', label: 'Not started' },
  { key: 'OVERDUE', label: 'Overdue' },
  { key: 'COMPLETED', label: 'Completed' },
];

export default function Dashboard() {
  return (
    <Shell>
      <DashboardBody />
    </Shell>
  );
}

function DashboardBody() {
  const [filter, setFilter] = useState('ALL');
  const q = useQuery({ queryKey: ['dashboard'], queryFn: async () => unwrap(await api.get('/learning/me/dashboard')) });
  if (q.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
  const s = q.data?.stats ?? {};
  const items: Item[] = q.data?.courses ?? [];
  const shown = filter === 'ALL' ? items : items.filter((i) => i.status === filter);
  const next = items.find((i) => i.status === 'IN_PROGRESS' || i.status === 'OVERDUE') ?? items.find((i) => i.status === 'NOT_STARTED');

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-900">My learning</h1>
      <p className="text-sm text-slate-500 mt-1">Courses assigned to you by HR and your team.</p>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-5">
        <Stat icon={<BookOpen className="w-4 h-4" />} label="Assigned" value={s.assigned} />
        <Stat icon={<PlayCircle className="w-4 h-4" />} label="In progress" value={s.inProgress} tone="text-blue-600" />
        <Stat icon={<CheckCircle2 className="w-4 h-4" />} label="Completed" value={s.completed} tone="text-green-600" />
        <Stat icon={<AlertTriangle className="w-4 h-4" />} label="Overdue" value={s.overdue} tone={s.overdue ? 'text-red-600' : undefined} />
        <Stat icon={<Target className="w-4 h-4" />} label="Overall progress" value={`${s.overallPct ?? 0}%`} />
        <Stat icon={<Award className="w-4 h-4" />} label="Avg quiz score" value={s.avgScore != null ? `${s.avgScore}%` : '—'} />
      </div>

      {next && (
        <Link href={`/courses/${next.course.id}`} className={`${card} mt-5 p-5 flex items-center gap-4 hover:shadow-md transition-shadow`}>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-brand-600 uppercase">{next.progressPct > 0 ? 'Continue learning' : 'Up next'}</p>
            <p className="font-semibold text-slate-900 truncate mt-0.5">{next.course.title}</p>
            <div className="flex items-center gap-3 mt-2"><Progress pct={next.progressPct} className="max-w-xs" /><span className="text-xs text-slate-500">{next.progressPct}%</span></div>
          </div>
          <span className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold">{next.progressPct > 0 ? 'Resume' : 'Start'}</span>
        </Link>
      )}

      <div className="flex gap-1 mt-7 mb-4 overflow-x-auto">
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className={cn('px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap', filter === f.key ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600')}>
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={`${card} py-14 text-center text-sm text-slate-500`}>{items.length ? 'Nothing in this list.' : 'No courses have been assigned to you yet.'}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i) => (
            <Link key={i.enrollmentId} href={`/courses/${i.course.id}`} className={`${card} overflow-hidden hover:shadow-md transition-shadow flex flex-col`}>
              <div className="h-28 bg-gradient-to-br from-brand-500 to-brand-700 relative">
                {i.course.thumbnailUrl && /^https?:\/\//.test(i.course.thumbnailUrl) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.course.thumbnailUrl} alt="" className="absolute inset-0 w-full h-full object-cover" referrerPolicy="no-referrer" />
                )}
                <div className="absolute top-2 right-2"><StatusPill status={i.status} /></div>
              </div>
              <div className="p-4 flex-1 flex flex-col">
                {i.course.category && <p className="text-xs text-brand-600 font-semibold">{i.course.category}</p>}
                <h3 className="font-semibold text-slate-900 mt-0.5 line-clamp-2">{i.course.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {i.course._count.lessons} {i.course._count.lessons === 1 ? 'lesson' : 'lessons'}{i.course._count.quizzes ? ` · ${i.course._count.quizzes} ${i.course._count.quizzes === 1 ? 'quiz' : 'quizzes'}` : ''}
                  {i.course.estimatedMinutes ? ` · ~${i.course.estimatedMinutes} min` : ''}
                  {!i.mandatory && ' · optional'}
                </p>
                <div className="flex-1" />
                <div className="flex items-center gap-2 mt-4"><Progress pct={i.progressPct} /><span className="text-xs text-slate-500 w-9 text-right">{i.progressPct}%</span></div>
                <p className={cn('text-xs mt-2 flex items-center gap-1', i.status === 'OVERDUE' ? 'text-red-600 font-semibold' : 'text-slate-400')}>
                  {i.status === 'COMPLETED' ? <>Completed {fmtDate(i.completedAt)}</> : i.dueAt ? <><Clock className="w-3 h-3" /> Due {fmtDate(i.dueAt)}</> : 'No due date'}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

      <MyCertificates />
    </>
  );
}

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: any; tone?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-xs text-slate-500 flex items-center gap-1.5">{icon}{label}</p>
      <p className={cn('text-2xl font-bold mt-1', tone ?? 'text-slate-900')}>{value ?? 0}</p>
    </div>
  );
}
