'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Check, HelpCircle, Loader2, Play } from 'lucide-react';
import Shell from '@/components/Shell';
import Cover from '@/components/Cover';
import { MyCertificates } from '@/components/Certificates';
import { PageTitle, Progress, StatusPill, btnPrimary, card, heading } from '@/components/ui';
import api, { unwrap } from '@/lib/api';
import { cn, fmtDate, fmtDuration, longTime, plural } from '@/lib/format';

type Item = {
  enrollmentId: string; status: string; progressPct: number; mandatory: boolean; dueAt: string | null; completedAt: string | null;
  course: { id: string; title: string; thumbnailUrl: string | null; librarySlug: string | null; estimatedMinutes: number | null; _count: { lessons: number; quizzes: number } };
};

const FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'TODO', label: 'To do' },
  { key: 'COMPLETED', label: 'Finished' },
];

export default function HomePage() {
  return <Shell><Home /></Shell>;
}

function Home() {
  const [filter, setFilter] = useState('ALL');
  const me = useQuery({ queryKey: ['me'], queryFn: async () => unwrap(await api.get('/learning/me')) });
  const q = useQuery({ queryKey: ['dashboard'], queryFn: async () => unwrap(await api.get('/learning/me/dashboard')) });
  if (q.isLoading) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-fg-subtle" aria-label="Loading" /></div>;
  if (q.isError) return <p className="py-24 text-center text-fg-2">Your courses could not be loaded. Refresh the page to try again.</p>;

  const items: Item[] = q.data?.courses ?? [];
  const next = items.find((i) => i.status === 'OVERDUE') ?? items.find((i) => i.status === 'IN_PROGRESS') ?? items.find((i) => i.status === 'NOT_STARTED');
  const shown = items.filter((i) => filter === 'ALL' || (filter === 'COMPLETED') === (i.status === 'COMPLETED'));
  const first = me.data?.firstName;

  return (
    <>
      <PageTitle title={first ? `Welcome back, ${first}` : 'Welcome back'} subtitle={!items.length ? undefined : next ? undefined : 'You have finished every course. Well done.'} />
      {next && <Continue item={next} />}
      {items.length > 0 && q.data?.week && <Week week={q.data.week} more={!!next} />}

      {items.length === 0 ? (
        <div className={cn(card, 'mt-8 px-6 py-16 text-center')}>
          <p className={heading}>No courses yet</p>
          <p className="mx-auto mt-2 max-w-[44ch] text-[16px] text-fg-muted">HR will assign your first course. It will show up here.</p>
        </div>
      ) : (
        <section className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={heading}>Your courses</h2>
            {items.length > 3 && (
              <div className="flex gap-1" role="group" aria-label="Show">
                {FILTERS.map((f) => (
                  <button key={f.key} onClick={() => setFilter(f.key)} aria-pressed={filter === f.key}
                    className={cn('h-10 rounded-full px-4 text-[14px] font-medium transition-colors', filter === f.key ? 'bg-pick text-on-pick' : 'text-fg-2 hover:bg-surface-3')}>{f.label}</button>
                ))}
              </div>
            )}
          </div>
          {shown.length === 0 ? <p className="py-12 text-center text-fg-muted">Nothing here.</p> : (
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3">{shown.map((i) => <li key={i.enrollmentId}><CourseCard item={i} /></li>)}</ul>
          )}
        </section>
      )}
      <MyCertificates />
    </>
  );
}

/** This week, day by day, and how many days in a row. */
function Week({ week, more }: { more: boolean; week: { days: { date: string; active: boolean }[]; run: number; finished: number } }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return (
    <section className={cn(card, 'mt-5 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 px-6 py-5 sm:px-8')} aria-label="This week">
      <div>
        <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">{week.finished ? `${plural(week.finished, 'lesson')} finished this week` : 'Nothing finished yet this week'}</h2>
        <p className="mt-0.5 text-[15px] text-fg-muted">{week.run > 1 ? `You have learned ${week.run} working days in a row.` : !more ? 'Nothing left to do. New courses show up here.' : week.finished ? 'Come back tomorrow to start a run.' : 'One lesson is a good start.'}</p>
      </div>
      <ol className="flex gap-2 sm:gap-3">
        {week.days.map((d) => (
          <li key={d.date} className="text-center">
            <span className={cn('grid h-9 w-9 place-items-center rounded-full sm:h-10 sm:w-10', d.active ? 'bg-brand-400 text-[#191817]' : 'bg-surface-3', d.date === today && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface')}>{d.active && <Check className="h-5 w-5" strokeWidth={3} aria-label="Learned" />}</span>
            <span className="mt-1.5 block text-[13px] text-fg-muted">{new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The next thing to do, in one panel with one button. */
function Continue({ item }: { item: Item }) {
  const course = useQuery({ queryKey: ['course', item.course.id], queryFn: async () => unwrap(await api.get(`/learning/me/courses/${item.course.id}`)) });
  const lessons: any[] = course.data?.lessons ?? [];
  const quizzes: any[] = course.data?.quizzes ?? [];
  // In course order: each lesson, then its questions, then the final test.
  const steps = [...lessons.flatMap((l) => [{ kind: 'lesson', ...l }, ...quizzes.filter((z) => z.lessonId === l.id).map((z) => ({ kind: 'quiz', ...z }))]), ...quizzes.filter((z) => !z.lessonId).map((z) => ({ kind: 'quiz', ...z }))];
  const step = steps.find((s) => !s.locked && (s.kind === 'lesson' ? !['COMPLETED', 'PENDING_APPROVAL'].includes(s.status) : !s.passed && s.required !== false));
  const video = step?.kind === 'lesson' && step.type === 'YOUTUBE';
  const lesson = useQuery({ queryKey: ['lesson', step?.id], queryFn: async () => unwrap(await api.get(`/learning/me/lessons/${step.id}`)), enabled: !!video });
  const poster = lesson.data?.lesson?.providerId;

  const nth = step ? lessons.findIndex((l) => l.id === (step.kind === 'lesson' ? step.id : step.lessonId)) + 1 : 0;
  const questions = step?.kind === 'lesson' ? quizzes.find((z) => z.lessonId === step.id)?.questionCount : step?.questionCount;
  const about = !step ? null
    : step.kind === 'quiz' ? `${plural(questions, 'question')}, pass mark ${step.passMark}%.`
    : [video ? (step.durationSec ? `A video of ${fmtDuration(step.durationSec)}` : 'A video') : step.type === 'TEXT' ? 'A short reading' : step.type === 'ASSIGNMENT' ? 'A task to hand in' : 'A lesson', questions ? `then ${plural(questions, 'question')}` : null].filter(Boolean).join(', ') + '.';
  const href = step ? `/${step.kind === 'quiz' ? 'quizzes' : 'lessons'}/${step.id}` : `/courses/${item.course.id}`;

  return (
    <section className="group mt-7 grid gap-1 rounded-3xl bg-focus p-2.5 sm:p-3 md:grid-cols-[1.35fr_1fr]" aria-label="Continue">
      <Link href={href} tabIndex={-1} aria-hidden className="block aspect-video overflow-hidden rounded-[18px] bg-[#151413]">
        {poster
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={`https://i.ytimg.com/vi/${poster}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" />
          : <Cover course={item.course} className="h-full w-full" />}
      </Link>
      <div className="flex flex-col justify-center px-3 pb-4 pt-4 sm:px-8 sm:py-6">
        <p className="text-[14px] font-medium text-brand-600">{item.course.title}{nth > 0 && `, lesson ${nth} of ${lessons.length}`}</p>
        <h2 className="mt-1.5 text-[28px] font-semibold leading-[1.12] tracking-[-0.022em] text-fg sm:text-[36px]">{step?.title.replace(/^Questions: /, '') ?? item.course.title}</h2>
        {about && <p className="mt-2 text-[15px] text-fg-muted">{about}</p>}
        {item.dueAt && <p className={cn('mt-1 text-[14px]', item.status === 'OVERDUE' ? 'font-medium text-red-600' : 'text-fg-muted')}>{item.status === 'OVERDUE' ? 'Was due' : 'Due'} {fmtDate(item.dueAt)}</p>}
        <Link href={href} className={cn(btnPrimary, 'mt-6 h-12 px-6 max-sm:w-full sm:self-start')}>
          {step?.kind === 'quiz' ? <HelpCircle className="h-5 w-5" /> : <Play className="h-[18px] w-[18px] fill-current" />}{step?.kind === 'quiz' ? 'Answer the questions' : item.progressPct > 0 ? 'Continue' : 'Start'}
        </Link>
        <Progress pct={item.progressPct} onFocus className="mt-7" />
        <p className="mt-2 text-[13px] text-fg-muted">{item.progressPct}% of the course done</p>
      </div>
    </section>
  );
}

function CourseCard({ item: i }: { item: Item }) {
  const c = i.course;
  return (
    <Link href={`/courses/${c.id}`} className="group grid grid-cols-[104px_1fr] items-center gap-4 rounded-2xl max-sm:bg-surface max-sm:p-2.5 sm:block">
      <Cover course={c} className="h-[84px] rounded-lg sm:h-auto sm:aspect-[1.9] sm:rounded-2xl" />
      <div className="min-w-0 sm:mt-4">
        <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-fg sm:text-[18px]">{c.title}</h3>
        <p className="mt-0.5 text-[14px] text-fg-muted">{plural(c._count.lessons, 'lesson')}{c.estimatedMinutes ? `, about ${longTime(c.estimatedMinutes)}` : ''}</p>
        {i.status === 'COMPLETED' ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-brand-600"><Check className="h-4 w-4" />Finished {fmtDate(i.completedAt)}</p>
        ) : i.progressPct > 0 ? (
          <div className="mt-2.5 flex items-center gap-3"><Progress pct={i.progressPct} /><span className="text-[13px] tabular-nums text-fg-muted">{i.progressPct}%</span></div>
        ) : i.status === 'OVERDUE' ? <StatusPill status="OVERDUE" className="mt-2" />
          : i.dueAt ? <p className="mt-1 text-[14px] text-fg-muted">Due {fmtDate(i.dueAt)}</p> : null}
      </div>
    </Link>
  );
}
