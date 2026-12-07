'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, ClipboardCheck, Clock, FileText, HelpCircle, Hourglass, Link2, Loader2, Lock, PlayCircle } from 'lucide-react';
import Shell from '@/components/Shell';
import { DownloadCertificateButton, useMyCertificates } from '@/components/Certificates';
import { Eyebrow, Progress, StatusPill } from '@/components/ui';
import api, { errMsg, unwrap } from '@/lib/api';
import { cn, fmtDate, fmtDuration } from '@/lib/format';

export default function CoursePage() {
  return (
    <Shell>
      <CourseBody />
    </Shell>
  );
}

const lessonIcon = (type: string) =>
  type === 'YOUTUBE' ? PlayCircle : type === 'TEXT' ? FileText : type === 'ASSIGNMENT' ? ClipboardCheck : Link2;

function CourseBody() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['course', id], queryFn: async () => unwrap(await api.get(`/learning/me/courses/${id}`)) });
  const certs = useMyCertificates(q.data?.enrollment?.status === 'COMPLETED');

  if (q.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>;
  if (q.isError) return <p className="text-center py-20 text-fg-2">{errMsg(q.error)}</p>;
  const d = q.data;
  const cert = certs.data?.find((c) => c.courseId === d.course.id);
  const quizzesFor = (lessonId: string | null) => d.quizzes.filter((x: any) => x.lessonId === lessonId);

  return (
    <>
      <Link href="/" className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-fg-muted hover:text-fg"><ArrowLeft className="w-3.5 h-3.5" /> My learning</Link>

      <div className="mt-5 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="min-w-0 max-w-3xl">
          <Eyebrow>{d.course.category || 'Course'}</Eyebrow>
          <h1 className="mt-2 text-[30px] sm:text-[38px] leading-[1.08] font-light tracking-[-0.03em] text-fg">{d.course.title}</h1>
          {d.course.description && <p className="text-[15px] text-fg-muted mt-3 whitespace-pre-line">{d.course.description}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusPill status={d.enrollment.status} />
          {cert && <DownloadCertificateButton cert={cert} primary />}
        </div>
      </div>

      {/* Progress strip */}
      <div className="cf-frame bg-surface mt-7">
        <span className="cf-corner-b" aria-hidden />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line">
          <Fact label="Progress" value={<span className="text-brand-600">{d.totals.pct}%</span>} />
          <Fact label="Items done" value={<>{d.totals.done}<span className="text-fg-subtle"> / {d.totals.total}</span></>} />
          <Fact
            label={d.enrollment.completedAt ? 'Completed' : 'Due'}
            value={d.enrollment.completedAt ? fmtDate(d.enrollment.completedAt) : d.enrollment.dueAt ? fmtDate(d.enrollment.dueAt) : '—'}
            small
            danger={d.enrollment.status === 'OVERDUE'}
          />
          <Fact label="Order" value={d.course.sequential ? 'Unlock in order' : 'Any order'} small />
        </div>
        <div className="px-5 py-4 bg-surface border-t border-line"><Progress pct={d.totals.pct} /></div>
      </div>

      <div className="mt-10 space-y-8">
        {d.course.modules.map((m: any, mi: number) => {
          const lessons = d.lessons.filter((l: any) => l.moduleId === m.id);
          if (!lessons.length) return null;
          const done = lessons.filter((l: any) => l.status === 'COMPLETED').length;
          return (
            <section key={m.id}>
              <div className="flex items-end justify-between gap-4 mb-3">
                <div className="min-w-0">
                  <Eyebrow>Module {String(mi + 1).padStart(2, '0')}</Eyebrow>
                  <h2 className="mt-1.5 text-[20px] font-light tracking-[-0.015em] text-fg truncate">{m.title}</h2>
                </div>
                <span className="font-mono text-[11px] text-fg-subtle shrink-0">{done}/{lessons.length} done</span>
              </div>
              <ul className="border border-line bg-surface divide-y divide-line">
                {lessons.map((l: any, li: number) => (
                  <li key={l.id}>
                    <Row
                      n={`${mi + 1}.${li + 1}`}
                      href={l.locked ? null : `/lessons/${l.id}`}
                      icon={lessonIcon(l.type)}
                      title={l.title}
                      meta={[l.type === 'YOUTUBE' && l.durationSec ? fmtDuration(l.durationSec) : null, l.type === 'YOUTUBE' && l.watchedPct && l.status !== 'COMPLETED' ? `${l.watchedPct}% watched` : null].filter(Boolean).join(' · ')}
                      status={l.status}
                      locked={l.locked}
                    />
                    {quizzesFor(l.id).map((qz: any) => <QuizRow key={qz.id} q={qz} indent />)}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {quizzesFor(null).length > 0 && (
          <section>
            <div className="mb-3">
              <Eyebrow>Final assessment</Eyebrow>
              <h2 className="mt-1.5 text-[20px] font-light tracking-[-0.015em] text-fg">Check what you learned</h2>
            </div>
            <ul className="border border-line bg-surface divide-y divide-line">{quizzesFor(null).map((qz: any) => <li key={qz.id}><QuizRow q={qz} /></li>)}</ul>
          </section>
        )}
      </div>
    </>
  );
}

function Fact({ label, value, small, danger }: { label: string; value: React.ReactNode; small?: boolean; danger?: boolean }) {
  return (
    <div className="bg-surface p-4 sm:p-5">
      <p className="eyebrow flex items-center gap-1.5">{label === 'Due' && <Clock className="w-3 h-3" />}{label}</p>
      <p className={cn('mt-2.5 leading-none font-light tracking-[-0.02em] tabular-nums', small ? 'text-[18px]' : 'text-[28px]', danger ? 'text-red-600' : 'text-fg')}>{value}</p>
    </div>
  );
}

function Row({ n, href, icon: Icon, title, meta, status, locked, indent }: { n?: string; href: string | null; icon: any; title: string; meta?: string; status: string; locked?: boolean; indent?: boolean }) {
  const done = status === 'COMPLETED';
  const StateIcon = locked ? Lock : done ? CheckCircle2 : status === 'PENDING_APPROVAL' ? Hourglass : Circle;
  const inner = (
    <div className={cn('group flex items-center gap-4 px-5 py-3.5 transition-colors', indent && 'pl-14 bg-surface-2/60', href ? 'hover:bg-surface-2' : 'opacity-55 cursor-not-allowed')}>
      <span className="w-8 font-mono text-[11px] text-fg-subtle shrink-0">{n ?? ''}</span>
      <span className={cn('w-8 h-8 rounded-full border flex items-center justify-center shrink-0', done ? 'border-brand-500/40 text-brand-600 bg-brand-50' : 'border-line text-fg-muted')}>
        <Icon className="w-4 h-4" strokeWidth={1.8} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[15px] text-fg truncate">{title}</p>
        {meta && <p className="font-mono text-[11px] text-fg-subtle mt-0.5 truncate">{meta}</p>}
      </div>
      {status === 'PENDING_APPROVAL' || status === 'REJECTED' ? <StatusPill status={status} /> : null}
      <StateIcon className={cn('w-[18px] h-[18px] shrink-0', done ? 'text-green-600' : 'text-fg-subtle')} />
      {href && <ArrowRight className="w-4 h-4 text-fg-subtle shrink-0 -ml-1 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function QuizRow({ q, indent }: { q: any; indent?: boolean }) {
  const meta = [
    q.isExam ? `Exam · ${q.questionCount} questions` : `${q.questionCount} questions`,
    `pass ${q.passMark}%`,
    q.timeLimitSec ? fmtDuration(q.timeLimitSec) : null,
    q.maxAttempts ? `${q.attemptsUsed}/${q.maxAttempts} attempts` : null,
    q.bestScorePct != null ? `best ${q.bestScorePct}%` : null,
    q.locked ? q.lockReason : null,
    !q.required ? 'optional' : null,
  ].filter(Boolean).join(' · ');
  return (
    <Row href={q.locked ? null : `/quizzes/${q.id}`} icon={HelpCircle} title={q.title} meta={meta} status={q.passed ? 'COMPLETED' : 'NOT_STARTED'} locked={q.locked} indent={indent} />
  );
}
