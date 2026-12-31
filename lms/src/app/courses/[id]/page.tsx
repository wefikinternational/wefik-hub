'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, ClipboardCheck, FileText, HelpCircle, Hourglass, Link2, Loader2, Lock, Play } from 'lucide-react';
import Shell from '@/components/Shell';
import Celebrate from '@/components/Celebrate';
import Cover from '@/components/Cover';
import { DownloadCertificateButton, useMyCertificates } from '@/components/Certificates';
import { PageTitle, Progress, StatusPill, btnPrimary, card, heading } from '@/components/ui';
import api, { errMsg, unwrap } from '@/lib/api';
import { cn, fmtDate, fmtDuration, plural } from '@/lib/format';

export default function CoursePage() {
  return <Shell><CourseBody /></Shell>;
}

const backLink = 'inline-flex h-10 max-w-full items-center gap-1.5 rounded-full text-[14px] font-medium text-fg-muted hover:text-fg';

const lessonIcon = (type: string) => (type === 'YOUTUBE' ? Play : type === 'TEXT' ? FileText : type === 'ASSIGNMENT' ? ClipboardCheck : Link2);

function CourseBody() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['course', id], queryFn: async () => unwrap(await api.get(`/learning/me/courses/${id}`)) });
  const certs = useMyCertificates(q.data?.enrollment?.status === 'COMPLETED');

  if (q.isLoading) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-fg-subtle" aria-label="Loading" /></div>;
  if (q.isError) return <p className="py-24 text-center text-fg-2">{errMsg(q.error)}</p>;
  const d = q.data;
  const e = d.enrollment;
  const cert = certs.data?.find((c) => c.courseId === d.course.id);
  const quizzesFor = (lessonId: string | null) => d.quizzes.filter((x: any) => x.lessonId === lessonId);
  const steps = [...d.lessons.flatMap((l: any) => [{ href: `/lessons/${l.id}`, open: !l.locked && !['COMPLETED', 'PENDING_APPROVAL'].includes(l.status) }, ...quizzesFor(l.id).map((z: any) => ({ href: `/quizzes/${z.id}`, open: !z.locked && !z.passed }))]), ...quizzesFor(null).map((z: any) => ({ href: `/quizzes/${z.id}`, open: !z.locked && !z.passed }))];
  const next = steps.find((s: any) => s.open);

  return (
    <>
      {e.status === 'COMPLETED' && <Celebrate id={e.id} finishedAt={e.completedAt} />}
      <Link href="/" className={backLink}><ArrowLeft className="h-4 w-4" />My courses</Link>

      <div className="mt-3 grid items-center gap-6 md:grid-cols-[1fr_300px] md:gap-12">
        <div>
          <PageTitle title={d.course.title} subtitle={d.course.description} />
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {cert ? <DownloadCertificateButton cert={cert} primary /> : next && <Link href={next.href} className={btnPrimary}>{d.totals.pct > 0 ? 'Continue' : 'Start the course'}</Link>}
            <p className="text-[15px] text-fg-muted">
              {e.status === 'COMPLETED' ? `Finished ${fmtDate(e.completedAt)}` : e.dueAt ? <span className={e.status === 'OVERDUE' ? 'font-medium text-red-600' : ''}>{e.status === 'OVERDUE' ? 'Was due' : 'Due'} {fmtDate(e.dueAt)}</span> : null}
            </p>
          </div>
          <div className="mt-7 flex max-w-lg items-center gap-4"><Progress pct={d.totals.pct} /><span className="whitespace-nowrap text-[14px] text-fg-muted">{d.totals.done} of {d.totals.total} done</span></div>
        </div>
        <Cover course={d.course} className="hidden aspect-square rounded-3xl md:block" />
      </div>

      {d.course.sequential && e.status !== 'COMPLETED' && <p className="mt-10 text-[14px] text-fg-muted">Lessons open one after another. Pass the questions to open the next lesson.</p>}

      <div className={cn('space-y-9', d.course.sequential && e.status !== 'COMPLETED' ? 'mt-5' : 'mt-12')}>
        {d.course.modules.map((m: any) => {
          const lessons = d.lessons.filter((l: any) => l.moduleId === m.id);
          if (!lessons.length) return null;
          const done = lessons.filter((l: any) => l.status === 'COMPLETED').length;
          return (
            <section key={m.id}>
              <div className="mb-3 flex items-baseline justify-between gap-4 px-1">
                <h2 className={heading}>{m.title}</h2>
                <span className="shrink-0 text-[14px] text-fg-muted">{done === lessons.length ? 'All done' : `${done} of ${lessons.length}`}</span>
              </div>
              <ul className={cn(card, 'divide-y divide-line overflow-hidden')}>
                {lessons.map((l: any) => (
                  <li key={l.id}>
                    <Row href={l.locked ? null : `/lessons/${l.id}`} icon={lessonIcon(l.type)} title={l.title} status={l.status} locked={l.locked}
                      meta={[l.type === 'YOUTUBE' ? (l.durationSec ? `Video, ${fmtDuration(l.durationSec)}` : 'Video') : l.type === 'TEXT' ? 'Reading' : l.type === 'ASSIGNMENT' ? 'Task to hand in' : 'Link', l.type === 'YOUTUBE' && l.watchedPct && l.status !== 'COMPLETED' ? `${l.watchedPct}% watched` : null].filter(Boolean).join(', ')} />
                    {quizzesFor(l.id).map((z: any) => <QuizRow key={z.id} q={z} under={l.title} />)}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {quizzesFor(null).length > 0 && (
          <section>
            <h2 className={cn(heading, 'mb-3 px-1')}>Final test</h2>
            <ul className={cn(card, 'divide-y divide-line overflow-hidden')}>{quizzesFor(null).map((z: any) => <li key={z.id}><QuizRow q={z} /></li>)}</ul>
          </section>
        )}
      </div>
    </>
  );
}

function Row({ href, icon: Icon, title, meta, status, locked, small }: { href: string | null; icon: any; title: string; meta?: string; status: string; locked?: boolean; small?: boolean }) {
  const done = status === 'COMPLETED';
  const inner = (
    <div className={cn('flex min-h-[60px] items-center gap-4 px-4 transition-colors sm:px-6', small ? 'pb-4 pl-[72px] sm:pl-20' : 'py-4', href && 'hover:bg-surface-2')}>
      {!small && (
        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-full', done ? 'area area-learning' : locked ? 'bg-surface-3 text-fg-subtle' : 'bg-pick text-on-pick')}>
          {done ? <Check className="h-5 w-5" /> : <Icon className={cn('h-[18px] w-[18px]', Icon === Play && 'fill-current')} strokeWidth={1.9} />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn('block', small ? 'text-[15px]' : 'text-[16px] font-medium', locked ? 'text-fg-muted' : 'text-fg')}>{title}</span>
        {meta && <span className="block text-[14px] text-fg-muted">{meta}</span>}
      </span>
      {['PENDING_APPROVAL', 'REJECTED'].includes(status) && <StatusPill status={status} />}
      {locked ? <Lock className="h-[18px] w-[18px] shrink-0 text-fg-subtle" aria-label="Locked" /> : status === 'PENDING_APPROVAL' ? <Hourglass className="h-[18px] w-[18px] shrink-0 text-fg-subtle" aria-hidden /> : small && done ? <Check className="h-5 w-5 shrink-0 text-brand-600" aria-label="Passed" /> : null}
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}

function QuizRow({ q, under }: { q: any; under?: string }) {
  // The questions after a lesson carry the lesson's name; do not say it twice.
  const own = !under || q.title.replace(/^Questions: /, '') !== under;
  const meta = [
    q.isExam ? 'Exam' : null,
    own || !under ? plural(q.questionCount, 'question') : null,
    `pass mark ${q.passMark}%`,
    q.timeLimitSec ? fmtDuration(q.timeLimitSec) : null,
    q.maxAttempts ? `${q.attemptsUsed} of ${q.maxAttempts} tries used` : null,
    q.bestScorePct != null ? `your best ${q.bestScorePct}%` : null,
    !q.required ? 'optional' : null,
  ].filter(Boolean).join(', ');
  return (
    <Row small={!!under} href={q.locked ? null : `/quizzes/${q.id}`} icon={HelpCircle} title={own ? q.title : plural(q.questionCount, 'question')} meta={q.locked && !under ? q.lockReason : meta.charAt(0).toUpperCase() + meta.slice(1)} status={q.passed ? 'COMPLETED' : 'NOT_STARTED'} locked={q.locked} />
  );
}
