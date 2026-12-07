'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Award, BookOpen, CheckCircle2, Clock, Loader2, PlayCircle, Target } from 'lucide-react';
import Shell from '@/components/Shell';
import { MyCertificates } from '@/components/Certificates';
import { PageTitle, Progress, StatGrid, StatCell, StatusPill, btnPrimary } from '@/components/ui';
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
  if (q.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>;
  const s = q.data?.stats ?? {};
  const items: Item[] = q.data?.courses ?? [];
  const shown = filter === 'ALL' ? items : items.filter((i) => i.status === filter);
  const next = items.find((i) => i.status === 'IN_PROGRESS' || i.status === 'OVERDUE') ?? items.find((i) => i.status === 'NOT_STARTED');

  return (
    <>
      <PageTitle eyebrow="Dashboard" title="My learning" subtitle="Courses assigned to you by HR and your team." />

      <StatGrid className="mt-7">
        <StatCell icon={<BookOpen />} label="Assigned" value={s.assigned} />
        <StatCell icon={<PlayCircle />} label="In progress" value={s.inProgress} />
        <StatCell icon={<CheckCircle2 />} label="Completed" value={s.completed} />
        <StatCell icon={<AlertTriangle />} label="Overdue" value={s.overdue} accent={!!s.overdue} />
        <StatCell icon={<Target />} label="Progress" value={`${s.overallPct ?? 0}%`} accent />
        <StatCell icon={<Award />} label="Avg quiz" value={s.avgScore != null ? `${s.avgScore}%` : '—'} />
      </StatGrid>

      {next && (
        <Link href={`/courses/${next.course.id}`} className="group relative mt-6 flex flex-col sm:flex-row sm:items-center gap-4 overflow-hidden border border-line bg-surface p-6 hover:border-line-strong transition-colors">
          <div aria-hidden className="absolute inset-y-0 right-0 w-1/2 pointer-events-none opacity-70"
            style={{ background: 'radial-gradient(ellipse 60% 120% at 100% 50%, color-mix(in oklab, var(--color-brand-500) 22%, transparent), transparent 70%)' }} />
          <div className="relative flex-1 min-w-0">
            <p className="eyebrow flex items-center gap-2"><span className="w-1.5 h-1.5 bg-brand-500" />{next.progressPct > 0 ? 'Continue learning' : 'Up next'}</p>
            <p className="text-[22px] font-light tracking-[-0.02em] text-fg truncate mt-2">{next.course.title}</p>
            <div className="flex items-center gap-3 mt-3"><Progress pct={next.progressPct} className="max-w-xs" /><span className="font-mono text-xs text-fg-muted">{next.progressPct}%</span></div>
          </div>
          <span className={`${btnPrimary} relative h-10 px-5`}>{next.progressPct > 0 ? 'Resume' : 'Start'} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      )}

      <div className="flex items-center justify-between gap-3 mt-10 mb-4">
        <h2 className="eyebrow flex items-center gap-2"><span className="w-1.5 h-1.5 bg-brand-500" />Courses</h2>
        <div className="flex gap-1 p-1 rounded-full border border-line bg-surface overflow-x-auto">
          {FILTERS.map((f) => (
            <button key={f.key} onClick={() => setFilter(f.key)}
              className={cn('h-7 px-3 rounded-full text-[13px] whitespace-nowrap transition-colors', filter === f.key ? 'bg-fg text-canvas' : 'text-fg-muted hover:text-fg')}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="border border-dashed border-line-strong py-14 text-center text-sm text-fg-muted">{items.length ? 'Nothing in this list.' : 'No courses have been assigned to you yet.'}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i, idx) => (
            <Link key={i.enrollmentId} href={`/courses/${i.course.id}`} className="group bg-surface border border-line hover:border-line-strong hover:bg-surface-2 transition-colors flex flex-col">
              <div className="h-32 relative overflow-hidden border-b border-line bg-canvas">
                {i.course.thumbnailUrl && /^https?:\/\//.test(i.course.thumbnailUrl) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.course.thumbnailUrl} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" referrerPolicy="no-referrer" />
                ) : (
                  <>
                    <div aria-hidden className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(var(--dot) 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
                    <div aria-hidden className="absolute -bottom-1/2 left-1/2 -translate-x-1/2 w-[85%] aspect-square rounded-full transition-transform duration-500 group-hover:scale-110"
                      style={{ background: 'radial-gradient(closest-side, color-mix(in oklab, var(--color-brand-300) 80%, transparent), color-mix(in oklab, var(--color-brand-500) 45%, transparent) 45%, transparent 75%)' }} />
                    <span className="absolute top-3 left-4 font-mono text-[11px] text-fg-subtle">{String(idx + 1).padStart(2, '0')}</span>
                  </>
                )}
                <div className="absolute top-3 right-3"><StatusPill status={i.status} /></div>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                {i.course.category && <p className="eyebrow">{i.course.category}</p>}
                <h3 className="text-[17px] text-fg mt-1 line-clamp-2">{i.course.title}</h3>
                <p className="text-[13px] text-fg-muted mt-1.5">
                  {i.course._count.lessons} {i.course._count.lessons === 1 ? 'lesson' : 'lessons'}{i.course._count.quizzes ? ` · ${i.course._count.quizzes} ${i.course._count.quizzes === 1 ? 'quiz' : 'quizzes'}` : ''}
                  {i.course.estimatedMinutes ? ` · ~${i.course.estimatedMinutes} min` : ''}
                  {!i.mandatory && ' · optional'}
                </p>
                <div className="flex-1" />
                <div className="flex items-center gap-3 mt-5"><Progress pct={i.progressPct} /><span className="font-mono text-xs text-fg-muted w-10 text-right">{i.progressPct}%</span></div>
                <p className={cn('text-xs mt-2.5 flex items-center gap-1', i.status === 'OVERDUE' ? 'text-red-600 font-medium' : 'text-fg-subtle')}>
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
