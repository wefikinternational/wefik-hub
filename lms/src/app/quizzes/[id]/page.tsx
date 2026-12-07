'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Clock, Loader2, Lock, XCircle } from 'lucide-react';
import Shell from '@/components/Shell';
import { btnGhost, btnPrimary, card, input } from '@/components/ui';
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

  if (info.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
  if (info.isError) return <p className="text-center py-20 text-slate-600">{errMsg(info.error)}</p>;
  const { quiz, state, attempts } = info.data;
  const back = (
    <Link href={`/courses/${quiz.course.id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
      <ArrowLeft className="w-4 h-4" /> {quiz.course.title}
    </Link>
  );

  if (attempt?.status === 'IN_PROGRESS') return <>{back}<TakeQuiz attempt={attempt} onSubmitted={finished} /></>;
  if (attempt?.status === 'SUBMITTED') return <>{back}<Result attempt={attempt} onBack={() => setAttempt(null)} canRetry={!state?.passed && !(state?.maxAttempts && state.attemptsUsed >= state.maxAttempts)} /></>;

  const left = state?.maxAttempts ? state.maxAttempts - state.attemptsUsed : null;
  return (
    <>
      {back}
      <div className={`${card} p-6 mt-3 max-w-2xl`}>
        <h1 className="text-xl font-bold text-slate-900">
          {quiz.title}
          {quiz.isExam && <span className="ml-2 text-xs font-semibold text-purple-700 bg-purple-50 rounded px-2 py-0.5 align-middle">Exam</span>}
        </h1>
        {quiz.lesson && <p className="text-xs text-slate-500 mt-1">After lesson: {quiz.lesson.title}</p>}
        {quiz.description && <p className="text-sm text-slate-600 mt-3 whitespace-pre-line">{quiz.description}</p>}
        <ul className="text-sm text-slate-600 mt-4 space-y-1">
          <li>{state?.questionCount} questions · pass mark {state?.passMark}%</li>
          <li>{state?.timeLimitSec ? `Time limit: ${fmtDuration(state.timeLimitSec)} (the timer keeps running if you leave)` : 'No time limit'}</li>
          <li>{state?.maxAttempts ? `${left} of ${state.maxAttempts} attempts left` : 'Unlimited attempts'}</li>
        </ul>
        {quiz.isExam && (
          <div className="mt-4 text-sm bg-amber-50 text-amber-900 rounded-lg px-4 py-3">
            <p className="font-semibold">Before you start</p>
            <ul className="list-disc ml-5 mt-1 space-y-0.5">
              <li>Each attempt gets its own set of questions in a random order.</li>
              <li>Stay on this page. Each time you switch tab or window it is recorded and your trainer can see it.</li>
              <li>You will see your score, not the correct answers.</li>
            </ul>
          </div>
        )}
        <div className="mt-5">
          {state?.passed ? (
            <p className="text-green-700 font-semibold flex items-center gap-1.5"><CheckCircle2 className="w-5 h-5" /> Passed — best score {state.bestScorePct}%</p>
          ) : state?.locked ? (
            <p className="text-slate-500 flex items-center gap-1.5"><Lock className="w-4 h-4" /> {state.lockReason}</p>
          ) : left === 0 && !state?.inProgressAttemptId ? (
            <p className="text-slate-600">No attempts left. Ask your trainer for another attempt.</p>
          ) : (
            <button className={btnPrimary} disabled={start.isPending} onClick={() => start.mutate()}>
              {start.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {state?.inProgressAttemptId ? 'Resume attempt' : attempts.length ? 'Try again' : quiz.isExam ? 'Start exam' : 'Start quiz'}
            </button>
          )}
        </div>
      </div>

      {attempts.length > 0 && (
        <div className={`${card} mt-4 max-w-2xl divide-y divide-slate-100`}>
          <p className="px-5 py-3 text-sm font-semibold text-slate-700">Your attempts</p>
          {attempts.map((a: any) => (
            <button key={a.id} disabled={a.status !== 'SUBMITTED'} onClick={() => view.mutate(a.id)} className="w-full flex items-center gap-3 px-5 py-2.5 text-sm text-left hover:bg-slate-50 disabled:hover:bg-transparent">
              <span className="text-slate-500 w-20">Attempt {a.attemptNo}</span>
              <span className="flex-1 text-slate-400">{fmtDate(a.submittedAt ?? a.startedAt)}</span>
              {a.status === 'SUBMITTED' ? (
                <span className={cn('font-semibold', a.passed ? 'text-green-700' : 'text-red-600')}>{a.scorePct}% {a.passed ? 'passed' : 'not passed'}</span>
              ) : <span className="text-amber-600">in progress</span>}
            </button>
          ))}
        </div>
      )}
    </>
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
    <div className="max-w-3xl mt-3">
      <div className="sticky top-14 z-20 bg-slate-50/95 backdrop-blur py-3 flex items-center gap-3">
        <h1 className="text-lg font-bold text-slate-900 flex-1 truncate">{attempt.quiz.title}</h1>
        {exam && leftCount > 0 && (
          <span className="text-xs font-semibold text-amber-800 bg-amber-100 rounded px-2 py-1" title="Times you left the exam page">Left page {leftCount}×</span>
        )}
        <span className="text-sm text-slate-500">{answered}/{attempt.questions.length} answered</span>
        {remaining !== null && (
          <span className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-sm font-mono font-semibold', remaining < 60_000 ? 'bg-red-50 text-red-700' : 'bg-white border border-slate-200 text-slate-700')}>
            <Clock className="w-4 h-4" /> {mmss(remaining)}
          </span>
        )}
      </div>
      <div className="space-y-4">
        {attempt.questions.map((q, i) => (
          <div key={q.id} className={`${card} p-5`}>
            <p className="text-xs text-slate-400 font-semibold">Question {i + 1} · {q.points} {q.points === 1 ? 'point' : 'points'}{q.type === 'MCQ_MULTI' ? ' · select all that apply' : ''}</p>
            <p className="text-slate-900 font-medium mt-1 whitespace-pre-line">{q.text}</p>
            <div className="mt-3 space-y-2">
              {q.type === 'SHORT' ? (
                <input className={input} placeholder="Your answer" value={answers[q.id]?.[0] ?? ''} onChange={(e) => set(q.id, [e.target.value])} maxLength={500} />
              ) : (
                q.options.map((o) => {
                  const multi = q.type === 'MCQ_MULTI';
                  const checked = (answers[q.id] ?? []).includes(o.id);
                  return (
                    <label key={o.id} className={cn('flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer text-sm', checked ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:bg-slate-50')}>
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
      <div className={`${card} p-6 text-center`}>
        {attempt.passed ? <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto" /> : <XCircle className="w-12 h-12 text-red-400 mx-auto" />}
        <p className="text-3xl font-bold text-slate-900 mt-2">{attempt.scorePct}%</p>
        <p className="text-sm text-slate-500">{attempt.score} / {attempt.maxScore} points · pass mark {attempt.quiz.passMark}%</p>
        <p className={cn('font-semibold mt-2', attempt.passed ? 'text-green-700' : 'text-red-600')}>{attempt.passed ? 'You passed!' : 'Not passed this time'}</p>
        <div className="flex justify-center gap-3 mt-5">
          <Link href={`/courses/${attempt.quiz.courseId}`} className={btnGhost}>Back to course</Link>
          {!attempt.passed && canRetry && <button className={btnPrimary} onClick={onBack}>Try again</button>}
        </div>
      </div>
      {attempt.quiz.isExam ? (
        <p className="text-sm text-slate-500 mt-4 mb-10 text-center">This is an exam: only your score is shown, not the answers.</p>
      ) : (<>
      <h2 className="font-semibold text-slate-800 mt-6 mb-1">Review</h2>
      {!attempt.answersRevealed && <p className="text-xs text-slate-500 mb-3">Correct answers are shown once you pass (or have no attempts left).</p>}
      <div className="space-y-3 mb-10">
        {attempt.questions.map((q, i) => (
          <div key={q.id} className={cn(card, 'p-4 border-l-4', q.isCorrect ? 'border-l-green-400' : 'border-l-red-400')}>
            <p className="text-xs text-slate-400 font-semibold">Question {i + 1}</p>
            <p className="text-slate-900 font-medium mt-0.5 whitespace-pre-line">{q.text}</p>
            {q.type === 'SHORT' ? (
              <p className="text-sm mt-2">Your answer: <strong>{q.answer?.[0] || '—'}</strong>{!q.isCorrect && q.correct && <> · Accepted: {q.correct.join(', ')}</>}</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {q.options.map((o) => {
                  const mine = q.answer?.includes(o.id);
                  // Without revealed answers we can still mark a fully-correct choice green.
                  const right = q.correct ? q.correct.includes(o.id) : mine && q.isCorrect;
                  return (
                    <li key={o.id} className={cn('text-sm px-2 py-1 rounded', right ? 'bg-green-50 text-green-800' : mine ? 'bg-red-50 text-red-700' : 'text-slate-600')}>
                      {right ? '✓ ' : mine ? '✗ ' : '  '}{o.text}{mine ? ' (your answer)' : ''}
                    </li>
                  );
                })}
              </ul>
            )}
            {q.explanation && <p className="text-xs text-slate-500 mt-2">{q.explanation}</p>}
          </div>
        ))}
      </div>
      </>)}
    </div>
  );
}
