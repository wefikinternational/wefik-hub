'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock, Loader2, Lock, X } from 'lucide-react';
import Celebrate from '@/components/Celebrate';
import Shell from '@/components/Shell';
import { PageTitle, Panel, Progress, btnGhost, btnPrimary, card, input } from '@/components/ui';
import api, { errMsg, unwrap } from '@/lib/api';
import { cn, fmtDate, fmtDuration, plural } from '@/lib/format';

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

  if (info.isLoading) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>;
  if (info.isError) return <p className="text-center py-20 text-fg-2">{errMsg(info.error)}</p>;
  const { quiz, state, attempts } = info.data;
  const back = (
    <Link href={`/courses/${quiz.course.id}`} className="inline-flex h-10 max-w-full items-center gap-1.5 text-[14px] font-medium text-fg-muted hover:text-fg">
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{quiz.course.title}</span>
    </Link>
  );

  if (attempt?.status === 'IN_PROGRESS') return <><div className="mx-auto max-w-[760px]">{back}</div><TakeQuiz attempt={attempt} onSubmitted={finished} /></>;
  if (attempt?.status === 'SUBMITTED') return <><div className="mx-auto max-w-[760px]">{back}</div><Result attempt={attempt} onBack={() => setAttempt(null)} canRetry={!state?.passed && !(state?.maxAttempts && state.attemptsUsed >= state.maxAttempts)} /></>;

  const left = state?.maxAttempts ? state.maxAttempts - state.attemptsUsed : null;
  const facts = [
    plural(state?.questionCount, 'question'),
    `pass mark ${state?.passMark}%`,
    state?.timeLimitSec ? `${fmtDuration(state.timeLimitSec)}, and the clock keeps running if you leave` : 'no time limit',
    state?.maxAttempts ? `${left} of ${plural(state.maxAttempts, 'try', 'tries')} left` : 'try as often as you like',
  ];
  return (
    <div className="mx-auto max-w-[760px]">
      {back}
      <div className={`${card} mt-3 p-6 sm:p-10`}>
        <PageTitle above={quiz.isExam ? 'Exam' : undefined} title={quiz.title.replace(/^Questions: /, '')} subtitle={quiz.description} />
        <ul className="mt-6 space-y-2.5 text-[16px] text-fg-2">
          {facts.map((f) => <li key={f} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />{f.charAt(0).toUpperCase() + f.slice(1)}</li>)}
        </ul>
        {quiz.isExam && (
          <div className="mt-6 rounded-2xl bg-amber-50 px-5 py-4 text-[15px] text-amber-900">
            <p className="font-semibold">Before you start</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>Each try gets its own questions in a random order.</li>
              <li>Stay on this page. Each time you switch tab or window it is recorded, and your trainer can see it.</li>
              <li>You will see your score, not the correct answers.</li>
            </ul>
          </div>
        )}
        <div className="mt-8">
          {state?.passed ? (
            <div className="flex flex-wrap items-center gap-4"><p className="flex items-center gap-2 text-[17px] font-semibold text-brand-600"><CheckCircle2 className="h-6 w-6" />Passed with {state.bestScorePct}%</p><Link href={`/courses/${quiz.course.id}`} className={btnPrimary}>Back to the course</Link></div>
          ) : state?.locked ? (
            <p className="flex items-center gap-2 text-fg-muted"><Lock className="h-5 w-5" />{state.lockReason}</p>
          ) : left === 0 && !state?.inProgressAttemptId ? (
            <p className="text-fg-2">You have used every try. Ask your trainer for another one.</p>
          ) : (
            <button className={`${btnPrimary} h-12 px-7 max-sm:w-full`} disabled={start.isPending} onClick={() => start.mutate()}>
              {start.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {state?.inProgressAttemptId ? 'Continue' : attempts.length ? 'Try again' : quiz.isExam ? 'Start the exam' : 'Start'}
            </button>
          )}
        </div>
      </div>

      {attempts.length > 0 && (
        <Panel className="mt-5" title="Your tries" bodyClassName="mt-2 divide-y divide-line px-2 pb-3 sm:px-4">
          {attempts.map((a: any) => (
            <button key={a.id} disabled={a.status !== 'SUBMITTED'} onClick={() => view.mutate(a.id)} className="flex min-h-14 w-full items-center gap-4 rounded-lg px-4 text-left text-[15px] transition-colors enabled:hover:bg-surface-2">
              <span className="font-medium text-fg">Try {a.attemptNo}</span>
              <span className="flex-1 text-fg-muted">{fmtDate(a.submittedAt ?? a.startedAt)}</span>
              {a.status === 'SUBMITTED' ? <span className={cn('font-medium tabular-nums', a.passed ? 'text-brand-600' : 'text-red-600')}>{a.scorePct}%, {a.passed ? 'passed' : 'not passed'}</span> : <span className="text-amber-700">Not finished</span>}
            </button>
          ))}
        </Panel>
      )}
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
  const total = attempt.questions.length;
  // Start at the first question without an answer, so a page refresh continues where you were.
  const [at, setAt] = useState(() => Math.max(0, attempt.questions.findIndex((q) => !(q.answer ?? []).some((x) => x.trim()))));
  const top = useRef<HTMLDivElement>(null);
  const go = (n: number) => { setAt(n); requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }); };
  const answered = attempt.questions.filter((q) => (answers[q.id] ?? []).some((x) => x.trim())).length;
  const mmss = (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const q = attempt.questions[at];
  const multi = q.type === 'MCQ_MULTI';
  const given = answers[q.id] ?? [];
  const last = at === total - 1;
  const missing = total - answered;
  return (
    <div className="mx-auto max-w-[760px]">
      <div className="mb-5 mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="text-[15px] font-medium text-fg">Question {at + 1} of {total}</p>
        <Progress pct={(answered / total) * 100} className="order-last w-full sm:order-none sm:w-auto sm:flex-1" />
        <span className="flex-1 sm:hidden" />
        {exam && leftCount > 0 && <span className="inline-flex h-8 items-center rounded-full bg-amber-100 px-3 text-[13px] font-medium text-amber-800">Left the page {leftCount === 1 ? 'once' : `${leftCount} times`}</span>}
        {remaining !== null && (
          <span className={cn('inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium tabular-nums', remaining < 60_000 ? 'bg-red-50 text-red-700' : 'bg-surface text-fg-2')} role="timer"><Clock className="h-4 w-4" />{mmss(remaining)}</span>
        )}
      </div>

      <div ref={top} tabIndex={-1} className={`${card} p-6 outline-none sm:p-10`}>
        <fieldset>
          <legend className="whitespace-pre-line text-[21px] font-semibold leading-snug tracking-[-0.015em] text-fg sm:text-[25px]">{q.text}</legend>
          {(multi || q.points > 1) && <p className="mt-2 text-[15px] text-fg-muted">{[multi ? 'Choose every answer that is right.' : null, q.points > 1 ? `Worth ${q.points} points.` : null].filter(Boolean).join(' ')}</p>}
          <div className="mt-6 space-y-2.5">
            {q.type === 'SHORT' ? (
              <input className={input} aria-label="Your answer" placeholder="Your answer" value={given[0] ?? ''} onChange={(e) => set(q.id, [e.target.value])} maxLength={500} />
            ) : (
              q.options.map((o) => {
                const checked = given.includes(o.id);
                return (
                  <label key={o.id} className={cn('flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl px-5 py-3.5 text-[16px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500', checked ? 'bg-pick font-medium text-on-pick' : 'bg-surface-2 text-fg-2 hover:bg-surface-3')}>
                    <input type={multi ? 'checkbox' : 'radio'} name={q.id} checked={checked} className="sr-only"
                      onChange={(e) => set(q.id, multi ? (e.target.checked ? [...given, o.id] : given.filter((x) => x !== o.id)) : [o.id])} />
                    <span aria-hidden className={cn('grid h-6 w-6 shrink-0 place-items-center border-2', multi ? 'rounded-md' : 'rounded-full', checked ? 'border-main bg-brand-600 text-white' : 'border-line-strong')}>{checked && <Check className="h-4 w-4" strokeWidth={3} />}</span>
                    <span>{o.text}</span>
                  </label>
                );
              })
            )}
          </div>
        </fieldset>
      </div>

      <div className="mt-5 flex items-center gap-3 max-sm:sticky max-sm:bottom-[calc(72px+env(safe-area-inset-bottom))] max-sm:z-10 max-sm:-mx-4 max-sm:bg-canvas/90 max-sm:px-4 max-sm:py-3 max-sm:backdrop-blur">
        {at > 0 && <button className={btnGhost} onClick={() => go(at - 1)}><ArrowLeft className="h-4 w-4" />Back</button>}
        <span className="flex-1" />
        {last ? (
          <button className={btnPrimary} disabled={submit.isPending} onClick={() => {
            if (missing && !confirm(`${plural(missing, 'question has', 'questions have')} no answer yet. Finish anyway?`)) return;
            doSubmit();
          }}>{submit.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Finish</button>
        ) : <button className={btnPrimary} onClick={() => go(at + 1)}>Next <ArrowRight className="h-4 w-4" /></button>}
      </div>
      {last && missing > 0 && (
        <p className="mt-4 text-right text-[14px] text-fg-muted">No answer yet: {attempt.questions.map((x, i) => ({ x, i })).filter(({ x }) => !(answers[x.id] ?? []).some((v) => v.trim())).map(({ i }) => <button key={i} className="ml-1.5 min-w-9 rounded-full px-2 py-1 font-medium text-brand-600 underline underline-offset-2" onClick={() => go(i)}>{i + 1}</button>)}</p>
      )}
    </div>
  );
}

function Result({ attempt, onBack, canRetry }: { attempt: Attempt; onBack: () => void; canRetry: boolean }) {
  const right = attempt.questions.filter((q) => q.isCorrect).length;
  const course = useQuery({ queryKey: ['course', attempt.quiz.courseId], queryFn: async () => unwrap(await api.get(`/learning/me/courses/${attempt.quiz.courseId}`)), enabled: !!attempt.passed });
  const finished = course.data?.enrollment?.status === 'COMPLETED';
  return (
    <div className="mx-auto mt-3 max-w-[760px]">
      <div className={cn('rounded-3xl px-6 py-12 text-center sm:py-14', attempt.passed ? 'bg-focus' : 'bg-surface')}>
        <span className={cn('mx-auto grid h-14 w-14 place-items-center rounded-full', attempt.passed ? 'bg-brand-600 text-white' : 'bg-surface-3 text-fg-2')}>{attempt.passed ? <Check className="h-7 w-7" strokeWidth={2.6} /> : <X className="h-7 w-7" />}</span>
        <h1 className="mt-5 text-[32px] font-semibold tracking-[-0.022em] text-fg sm:text-[40px]">{attempt.passed ? `Passed with ${attempt.scorePct}%` : `${attempt.scorePct}% this time`}</h1>
        <p className="mt-2 text-[16px] text-fg-muted">{attempt.quiz.isExam ? `${attempt.score} of ${attempt.maxScore} points.` : `${right} of ${attempt.questions.length} right.`} {attempt.passed ? '' : `You need ${attempt.quiz.passMark}% to pass.`}{finished && ' That was the last step: you have finished the course.'}</p>
        {finished && <Celebrate id={course.data.enrollment.id} finishedAt={course.data.enrollment.completedAt} />}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {!attempt.passed && canRetry && <button className={btnPrimary} onClick={onBack}>Try again</button>}
          <Link href={`/courses/${attempt.quiz.courseId}`} className={attempt.passed ? btnPrimary : btnGhost}>{finished ? 'See your certificate' : attempt.passed ? 'Continue the course' : 'Back to the course'}</Link>
        </div>
      </div>
      {attempt.quiz.isExam ? (
        <p className="mt-5 text-center text-[14px] text-fg-muted">This is an exam: you see your score, not the answers.</p>
      ) : (
        <section className="mt-10">
          <h2 className="px-1 text-[21px] font-semibold tracking-[-0.015em] text-fg">Your answers</h2>
          {!attempt.answersRevealed && <p className="mt-1 px-1 text-[14px] text-fg-muted">The right answers are shown once you pass, or when you have no tries left.</p>}
          <ol className="mt-4 space-y-3">
            {attempt.questions.map((q) => (
              <li key={q.id} className={`${card} p-5 sm:p-7`}>
                <div className="flex items-start gap-3">
                  <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full', q.isCorrect ? 'area-learning area' : 'bg-red-50 text-red-600')}>{q.isCorrect ? <Check className="h-4 w-4" strokeWidth={3} aria-label="Right" /> : <X className="h-4 w-4" strokeWidth={3} aria-label="Wrong" />}</span>
                  <p className="whitespace-pre-line text-[16px] font-medium text-fg">{q.text}</p>
                </div>
                <div className="mt-3 sm:pl-9">
                  {q.type === 'SHORT' ? (
                    <p className="text-[15px] text-fg-2">Your answer: <b className="font-semibold">{q.answer?.[0] || 'none'}</b>{!q.isCorrect && q.correct && <>. Accepted: {q.correct.join(', ')}</>}</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {q.options.map((o) => {
                        const mine = q.answer?.includes(o.id);
                        // Without revealed answers we can still mark a fully correct choice green.
                        const ok = q.correct ? q.correct.includes(o.id) : mine && q.isCorrect;
                        return <li key={o.id} className={cn('flex flex-wrap items-baseline gap-x-2 rounded-lg px-4 py-2.5 text-[15px]', ok ? 'bg-focus text-fg' : mine ? 'bg-red-50 text-red-700' : 'text-fg-muted')}><span className="flex-1">{o.text}</span>{(mine || ok) && <span className="text-[13px] font-medium">{mine ? 'Your answer' : 'Right answer'}</span>}</li>;
                      })}
                    </ul>
                  )}
                  {q.explanation && <p className="mt-3 text-[15px] text-fg-muted">{q.explanation}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
