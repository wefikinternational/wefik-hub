'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Circle, ClipboardCheck, Clock, FileText, HelpCircle, Hourglass, Link2, Loader2, Lock, PlayCircle } from 'lucide-react';
import Shell from '@/components/Shell';
import { DownloadCertificateButton, useMyCertificates } from '@/components/Certificates';
import { Progress, StatusPill, card } from '@/components/ui';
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

  if (q.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
  if (q.isError) return <p className="text-center py-20 text-slate-600">{errMsg(q.error)}</p>;
  const d = q.data;
  const cert = certs.data?.find((c) => c.courseId === d.course.id);
  const quizzesFor = (lessonId: string | null) => d.quizzes.filter((x: any) => x.lessonId === lessonId);

  return (
    <>
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4" /> My learning</Link>

      <div className={`${card} p-6 mt-3`}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-[240px]">
            {d.course.category && <p className="text-xs text-brand-600 font-semibold">{d.course.category}</p>}
            <h1 className="text-2xl font-bold text-slate-900">{d.course.title}</h1>
            {d.course.description && <p className="text-sm text-slate-600 mt-2 whitespace-pre-line">{d.course.description}</p>}
          </div>
          <div className="flex items-center gap-2">
            {cert && <DownloadCertificateButton cert={cert} primary />}
            <StatusPill status={d.enrollment.status} />
          </div>
        </div>
        <div className="flex items-center gap-3 mt-5"><Progress pct={d.totals.pct} /><span className="text-sm font-semibold text-slate-700 w-12 text-right">{d.totals.pct}%</span></div>
        <p className="text-xs text-slate-500 mt-2 flex flex-wrap gap-x-4">
          <span>{d.totals.done} of {d.totals.total} items done</span>
          {d.enrollment.dueAt && d.enrollment.status !== 'COMPLETED' && <span className={cn('flex items-center gap-1', d.enrollment.status === 'OVERDUE' && 'text-red-600 font-semibold')}><Clock className="w-3 h-3" /> Due {fmtDate(d.enrollment.dueAt)}</span>}
          {d.enrollment.completedAt && <span className="text-green-700">Completed {fmtDate(d.enrollment.completedAt)}</span>}
          {d.course.sequential && <span>Lessons unlock in order</span>}
        </p>
      </div>

      <div className="mt-5 space-y-4">
        {d.course.modules.map((m: any, mi: number) => {
          const lessons = d.lessons.filter((l: any) => l.moduleId === m.id);
          if (!lessons.length) return null;
          return (
            <div key={m.id} className={card}>
              <p className="px-5 py-3 border-b border-slate-100 text-sm font-semibold text-slate-800">
                <span className="text-slate-400 mr-2">Module {mi + 1}</span>{m.title}
              </p>
              <ul className="divide-y divide-slate-50">
                {lessons.map((l: any) => (
                  <li key={l.id}>
                    <Row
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
            </div>
          );
        })}
        {quizzesFor(null).length > 0 && (
          <div className={card}>
            <p className="px-5 py-3 border-b border-slate-100 text-sm font-semibold text-slate-800">Final assessment</p>
            <ul className="divide-y divide-slate-50">{quizzesFor(null).map((qz: any) => <li key={qz.id}><QuizRow q={qz} /></li>)}</ul>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ href, icon: Icon, title, meta, status, locked, indent }: { href: string | null; icon: any; title: string; meta?: string; status: string; locked?: boolean; indent?: boolean }) {
  const StateIcon = locked ? Lock : status === 'COMPLETED' ? CheckCircle2 : status === 'PENDING_APPROVAL' ? Hourglass : Circle;
  const inner = (
    <div className={cn('flex items-center gap-3 px-5 py-3', indent && 'pl-12 bg-slate-50/50', href ? 'hover:bg-slate-50' : 'opacity-60 cursor-not-allowed')}>
      <Icon className="w-4 h-4 text-slate-400 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-800 truncate">{title}</p>
        {meta && <p className="text-xs text-slate-400">{meta}</p>}
      </div>
      {status === 'PENDING_APPROVAL' || status === 'REJECTED' ? <StatusPill status={status} /> : null}
      <StateIcon className={cn('w-5 h-5 shrink-0', status === 'COMPLETED' ? 'text-green-500' : 'text-slate-300')} />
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
