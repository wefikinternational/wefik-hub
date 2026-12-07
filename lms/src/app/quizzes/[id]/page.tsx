'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Clock, Loader2, Lock, XCircle } from 'lucide-react';
import Shell from '@/components/Shell';
import { Eyebrow, Panel, btnGhost, btnPrimary, input } from '@/components/ui';
import api, { errMsg, unwrap } from '@/lib/api';
import { cn, fmtDate, fmtDuration } from '@/lib/format';

export default function QuizPage() {
  return (
    <Shell>
      <QuizBody />
    </Shell>
  );
}

type Attempt = {
  id: string; status: string; attemptNo: number; expiresAt: string | null; serverNow: string;
  score: number | null; maxScore: number | null; scorePct: number | null; passed: boolean | null; answersRevealed?: boolean;
  focusLost?: number;
  quiz: { id: string; title: string; description: string | null; passMark: number; timeLimitSec: number | null; maxAttempts: number | null; courseId: string; lessonId: string | null; isExam?: boolean };
  questions: { id: string; type: string; text: string; points: number; options: { id: string; text: string }[]; answer: string[]; correct?: string[]; isCorrect?: boolean; explanation?: string | null }[];
};

function QuizBody() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const info = useQuery({ queryKey: ['quiz', id], queryFn: async () => unwrap(await api.get(`/learning/me/quizzes/${id}`)) });

  const start = useMutation({
    mutationFn: async () => unwrap<Attempt>(await api.post(`/learning/me/quizzes/${id}/attempts`)),
    onSuccess: (a) => setAttempt(a),
    onError: (e) => toast.error(errMsg(e)),
  });
  const view = useMutation({
    mutationFn: async (attemptId: string) => unwrap<Attempt>(await api.get(`/learning/me/attempts/${attemptId}`)),
    onSuccess: (a) => setAttempt(a),
    onError: (e) => toast.error(errMsg(e)),
  });

  const finished = (a: Attempt) => {
    setAttempt(a);
    qc.invalidateQueries({ queryKey: ['quiz', id] });
    qc.invalidateQueries({ queryKey: ['course'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  if (info.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>;
  if (info.isError) return <p className="text-center py-20 text-fg-2">{errMsg(info.error)}</p>;
  const { quiz, state, attempts } = info.data;
  const back = (
    <Link href={`/courses/${quiz.course.id}`} className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-fg-muted hover:text-fg max-w-full">
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{quiz.course.title}</span>
    </Link>
  );

  if (attempt?.status === 'IN_PROGRESS') return <>{back}<TakeQuiz attempt={attempt} onSubmitted={finished} /></>;
  if (attempt?.status === 'SUBMITTED') return <>{back}<Result attempt={attempt} onBack={() => setAttempt(null)} canRetry={!state?.passed && !(state?.maxAttempts && state.attemptsUsed >= state.maxAttempts)} /></>;

  const left = state?.maxAttempts ? state.maxAttempts - state.attemptsUsed : null;
  return (
    <>
      {back}
      <div className="max-w-3xl mt-5">
        <Eyebrow>{quiz.isExam ? 'Exam' : 'Quiz'}{quiz.lesson ? ` · after ${quiz.lesson.title}` : ''}</Eyebrow>
        <h1 className="mt-2 text-[28px] sm:text-[34px] leading-[1.1] font-light tracking-[-0.025em] text-fg">{quiz.title}</h1>
        {quiz.description && <p className="text-[15px] text-fg-muted mt-3 whitespace-pre-line">{quiz.description}</p>}
      </div>
      <div className="cf-frame bg-surface mt-6 max-w-3xl">
        <span className="cf-corner-b" aria-hidden />
        <div className="grid grid-cols-3 gap-px bg-line">
          <QuizFact label="Questions" value={state?.questionCount} hint={`pass mark ${state?.passMark}%`} />
          <QuizFact label="Time limit" value={state?.timeLimitSec ? fmtDuration(state.timeLimitSec) : 'None'} hint={state?.timeLimitSec ? 'keeps running if you leave' : 'take your time'} />
          <QuizFact label="Attempts" value={state?.maxAttempts ? <>{left}<span className="text-fg-subtle text-[18px]"> / {state.maxAttempts}</span></> : '∞'} hint={state?.maxAttempts ? 'left' : 'unlimited'} />
        </div>
        <div className="bg-surface border-t border-line p-5">
        {quiz.isExam && (
          <div className="mb-5 text-sm border-l-2 border-amber-500 bg-amber-50 text-amber-900 px-4 py-3">
            <p className="font-medium">Before you start</p>
            <ul className="list-disc ml-5 mt-1 space-y-0.5">
              <li>Each attempt gets its own set of questions in a random order.</li>
              <li>Stay on this page. Each time you switch tab or window it is recorded and your trainer can see it.</li>
              <li>You will see your score, not the correct answers.</li>
            </ul>
          </div>
        )}
        <div>
          {state?.passed ? (
            <p className="text-green-700 font-medium flex items-center gap-1.5"><CheckCircle2 className="w-5 h-5" /> Passed — best score {state.bestScorePct}%</p>
          ) : state?.locked ? (
            <p className="text-fg-muted flex items-center gap-1.5"><Lock className="w-4 h-4" /> {state.lockReason}</p>
          ) : left === 0 && !state?.inProgressAttemptId ? (
            <p className="text-fg-2">No attempts left. Ask your trainer for another attempt.</p>
          ) : (
            <button className={btnPrimary} disabled={start.isPending} onClick={() => start.mutate()}>
              {start.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {state?.inProgressAttemptId ? 'Resume attempt' : attempts.length ? 'Try again' : quiz.isExam ? 'Start exam' : 'Start quiz'}
            </button>
          )}
        </div>
        </div>
      </div>

      {attempts.length > 0 && (
        <Panel className="mt-6 max-w-3xl" title="Your attempts" bodyClassName="p-0 divide-y divide-line">
          {attempts.map((a: any) => (
            <button key={a.id} disabled={a.status !== 'SUBMITTED'} onClick={() => view.mutate(a.id)} className="w-full flex items-center gap-3 px-5 py-3 text-sm text-left hover:bg-surface-2 disabled:hover:bg-transparent">
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-fg-muted w-24">Attempt {String(a.attemptNo).padStart(2, '0')}</span>
              <span className="flex-1 font-mono text-[11px] text-fg-subtle">{fmtDate(a.submittedAt ?? a.startedAt)}</span>
              {a.status === 'SUBMITTED' ? (
                <span className={cn('font-medium tabular-nums', a.passed ? 'text-green-700' : 'text-red-600')}>{a.scorePct}% {a.passed ? 'passed' : 'not passed'}</span>
              ) : <span className="text-amber-600">in progress</span>}
            </button>
          ))}
        </Panel>
      )}
    </>
  );
}

function QuizFact({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-surface p-4 sm:p-5">
      <p className="eyebrow">{label}</p>
      <p className="mt-2.5 text-[26px] leading-none font-light tracking-[-0.02em] text-fg tabular-nums">{value ?? 0}</p>
      {hint && <p className="font-mono text-[11px] text-fg-subtle mt-2">{hint}</p>}
    </div>
  );
}

function TakeQuiz({ attempt, onSubmitted }: { attempt: Attempt; onSubmitted: (a: Attempt) => void }) {
  const [answers, setAnswers] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(attempt.questions.map((q) => [q.id, q.answer ?? []])),
  );
  const dirty = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  // Server-side timer: offset the local clock by the server's "now".
  const skew = useRef(new Date(attempt.serverNow).getTime() - Date.now());
  const deadline = attempt.expiresAt ? new Date(attempt.expiresAt).getTime() : null;
  const [remaining, setRemaining] = useState<number | null>(deadline ? deadline - (Date.now() + skew.current) : null);
  const submitting = useRef(false);

  const submit = useMutation({
    mutationFn: async () => unwrap<Attempt>(await api.post(`/learning/me/attempts/${attempt.id}/submit`, { answers: answersRef.current })),
    onSuccess: (a) => onSubmitted(a),
    onError: (e) => { submitting.current = false; toast.error(errMsg(e)); },
  });
  const doSubmit = useCallback(() => {
    if (submitting.current) return;
    submitting.current = true;
    submit.mutate();
  }, [submit]);

  // Autosave every 15 s.
  useEffect(() => {
    const t = setInterval(() => {
      if (!dirty.current) return;
      dirty.current = false;
      api.post(`/learning/me/attempts/${attempt.id}/answers`, { answers: answersRef.current }).catch(() => {});
    }, 15_000);
    return () => clearInterval(t);
  }, [attempt.id]);

  // Countdown; auto-submit at zero.
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => {
      const left = deadline - (Date.now() + skew.current);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(t);
        toast.info('Time is up — submitting');
        doSubmit();
      }
    }, 500);
    return () => clearInterval(t);
  }, [deadline, doSubmit]);

  // Tab-switch warning (a deterrent, not a guarantee). Exams also report it to the server.
  const exam = !!attempt.quiz.isExam;
  const [leftCount, setLeftCount] = useState(attempt.focusLost ?? 0);
  useEffect(() => {
    let away = false;
    const left = () => {
      if (away || submitting.current) return;
      away = true;
      if (!exam) {
        toast.warning('You left the quiz tab. The timer keeps running.');
        return;
      }
      setLeftCount((n) => n + 1);
      api.post(`/learning/me/attempts/${attempt.id}/focus-lost`)
        .then((r) => { const n = unwrap<{ focusLost: number }>(r)?.focusLost; if (typeof n === 'number') setLeftCount(n); })
        .catch(() => {});
    };
    const back = () => {
      if (!away) return;
      away = false;
      if (exam) toast.warning('You left the exam page. This has been recorded.');
    };
    const onVis = () => (document.visibilityState === 'hidden' ? left() : back());
    document.addEventListener('visibilitychange', onVis);
    // A window blur also catches switching to another app with the tab still visible.
    if (exam) { window.addEventListener('blur', left); window.addEventListener('focus', back); }
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', left);
      window.removeEventListener('focus', back);
    };
  }, [attempt.id, exam]);

  const set = (qid: string, v: string[]) => {
    dirty.current = true;
    setAnswers((a) => ({ ...a, [qid]: v }));
  };
  const answered = attempt.questions.filter((q) => (answers[q.id] ?? []).some((x) => x.trim())).length;
  const mmss = (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-3xl mt-4">
      <div className="sticky top-14 z-20 bg-canvas/90 backdrop-blur border-b border-line py-3 mb-5 flex items-center gap-3">
        <h1 className="text-[17px] font-light text-fg flex-1 truncate">{attempt.quiz.title}</h1>
        {exam && leftCount > 0 && (
          <span className="h-7 inline-flex items-center rounded-full text-[11px] font-medium text-amber-800 bg-amber-100 px-2.5" title="Times you left the exam page">Left page {leftCount}×</span>
        )}
        <span className="font-mono text-[11px] text-fg-muted">{answered}/{attempt.questions.length} answered</span>
        {remaining !== null && (
          <span className={cn('inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-sm font-mono tabular-nums', remaining < 60_000 ? 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20' : 'bg-surface border border-line text-fg-2')}>
            <Clock className="w-4 h-4" /> {mmss(remaining)}
          </span>
        )}
      </div>
      <div className="space-y-4">
        {attempt.questions.map((q, i) => (
          <div key={q.id} className="bg-surface border border-line p-5 sm:p-6">
            <p className="eyebrow">Q{String(i + 1).padStart(2, '0')} · {q.points} {q.points === 1 ? 'point' : 'points'}{q.type === 'MCQ_MULTI' ? ' · select all that apply' : ''}</p>
            <p className="text-[17px] text-fg mt-2 whitespace-pre-line">{q.text}</p>
            <div className="mt-3 space-y-2">
              {q.type === 'SHORT' ? (
                <input className={input} placeholder="Your answer" value={answers[q.id]?.[0] ?? ''} onChange={(e) => set(q.id, [e.target.value])} maxLength={500} />
              ) : (
                q.options.map((o) => {
                  const multi = q.type === 'MCQ_MULTI';
                  const checked = (answers[q.id] ?? []).includes(o.id);
                  return (
                    <label key={o.id} className={cn('flex items-center gap-3 px-3.5 py-3 rounded-md border cursor-pointer text-sm transition-colors accent-[var(--color-brand-600)]', checked ? 'border-brand-500 bg-brand-50 text-fg' : 'border-line text-fg-2 hover:bg-surface-2 hover:border-line-strong')}>
                      <input
                        type={multi ? 'checkbox' : 'radio'}
                        name={q.id}
                        checked={checked}
                        onChange={(e) => set(q.id, multi ? (e.target.checked ? [...(answers[q.id] ?? []), o.id] : (answers[q.id] ?? []).filter((x) => x !== o.id)) : [o.id])}
                      />
                      <span>{o.text}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-3 mt-5 mb-10">
        <button className={btnPrimary} disabled={submit.isPending} onClick={() => {
          if (answered < attempt.questions.length && !confirm(`${attempt.questions.length - answered} question(s) unanswered. Submit anyway?`)) return;
          doSubmit();
        }}>
          {submit.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Submit answers
        </button>
      </div>
    </div>
  );
}

function Result({ attempt, onBack, canRetry }: { attempt: Attempt; onBack: () => void; canRetry: boolean }) {
  return (
    <div className="max-w-3xl mt-3">
      <div className="relative overflow-hidden cf-frame bg-surface p-8 sm:p-10 text-center">
        <span className="cf-corner-b" aria-hidden />
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: attempt.passed ? 'radial-gradient(ellipse 50% 90% at 50% 120%, color-mix(in oklab, var(--color-brand-500) 28%, transparent), transparent 70%)' : 'none' }} />
        <div className="relative">
        <p className="eyebrow inline-flex items-center gap-2">{attempt.passed ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <XCircle className="w-3.5 h-3.5 text-red-500" />}{attempt.passed ? 'Passed' : 'Not passed'}</p>
        <p className={cn('text-[64px] leading-none font-light tracking-[-0.04em] tabular-nums mt-4', attempt.passed ? 'text-brand-600' : 'text-fg')}>{attempt.scorePct}%</p>
        <p className="font-mono text-[12px] text-fg-muted mt-3">{attempt.score} / {attempt.maxScore} points · pass mark {attempt.quiz.passMark}%</p>
        <p className={cn('text-[17px] font-light mt-3', attempt.passed ? 'text-green-700' : 'text-red-600')}>{attempt.passed ? 'You passed!' : 'Not passed this time'}</p>
        <div className="flex justify-center gap-3 mt-6">
          <Link href={`/courses/${attempt.quiz.courseId}`} className={btnGhost}>Back to course</Link>
          {!attempt.passed && canRetry && <button className={btnPrimary} onClick={onBack}>Try again</button>}
        </div>
        </div>
      </div>
      {attempt.quiz.isExam ? (
        <p className="text-sm text-fg-muted mt-4 mb-10 text-center">This is an exam: only your score is shown, not the answers.</p>
      ) : (<>
      <Eyebrow className="mt-8 mb-1">Review</Eyebrow>
      {!attempt.answersRevealed && <p className="text-xs text-fg-muted mb-3 mt-2">Correct answers are shown once you pass (or have no attempts left).</p>}
      <div className="space-y-3 mt-3 mb-10">
        {attempt.questions.map((q, i) => (
          <div key={q.id} className={cn('bg-surface border border-line p-5 border-l-2', q.isCorrect ? 'border-l-green-500' : 'border-l-red-500')}>
            <p className="eyebrow">Q{String(i + 1).padStart(2, '0')} · {q.isCorrect ? 'correct' : 'incorrect'}</p>
            <p className="text-[15px] text-fg mt-1.5 whitespace-pre-line">{q.text}</p>
            {q.type === 'SHORT' ? (
              <p className="text-sm mt-2">Your answer: <strong>{q.answer?.[0] || '—'}</strong>{!q.isCorrect && q.correct && <> · Accepted: {q.correct.join(', ')}</>}</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {q.options.map((o) => {
                  const mine = q.answer?.includes(o.id);
                  // Without revealed answers we can still mark a fully-correct choice green.
                  const right = q.correct ? q.correct.includes(o.id) : mine && q.isCorrect;
                  return (
                    <li key={o.id} className={cn('text-sm px-2.5 py-1.5 rounded-md', right ? 'bg-green-50 text-green-800' : mine ? 'bg-red-50 text-red-700' : 'text-fg-2')}>
                      {right ? '✓ ' : mine ? '✗ ' : '  '}{o.text}{mine ? ' (your answer)' : ''}
                    </li>
                  );
                })}
              </ul>
            )}
            {q.explanation && <p className="text-xs text-fg-muted mt-2">{q.explanation}</p>}
          </div>
        ))}
      </div>
      </>)}
    </div>
  );
}
