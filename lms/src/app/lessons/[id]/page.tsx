'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CheckCircle2, Download, ExternalLink, Loader2, Upload } from 'lucide-react';
import Shell from '@/components/Shell';
import LessonPlayer, { WatchReport, WatchResult } from '@/components/LessonPlayer';
import Reading from '@/components/Reading';
import { Eyebrow, Panel, Progress, StatusPill, btnGhost, btnPrimary, input } from '@/components/ui';
import api, { downloadFile, errMsg, unwrap } from '@/lib/api';
import { fmtDate } from '@/lib/format';

export default function LessonPage() {
  return (
    <Shell>
      <LessonBody />
    </Shell>
  );
}

const RULE_HINT: Record<string, string> = {
  VIDEO_WATCHED_90: 'Completes when you have watched the whole video. Skipping ahead does not count.',
  OPENED: 'Completes when you open it.',
  ACKNOWLEDGED: 'Click “Mark as done” when you have finished.',
  SELF_REPORT_WITH_PROOF: 'Finish it, then upload your certificate or a screenshot. A trainer approves it.',
  TRAINER_GRADED: 'Hand in your work below. A trainer reviews it and either passes it or asks for changes.',
};

/** Google Drive / Docs link → embeddable preview URL. */
function drivePreview(url: string | null, id: string | null) {
  if (url) {
    const m = url.match(/^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/);
    if (m) return `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  }
  return id ? `https://drive.google.com/file/d/${id}/preview` : null;
}

const TYPE_LABEL: Record<string, string> = {
  YOUTUBE: 'Video lesson', DRIVE: 'Document', TEXT: 'Reading', EXTERNAL_LINK: 'Link', FILE: 'File', UDEMY: 'Udemy course', ASSIGNMENT: 'Assignment',
};

function LessonBody() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lesson', id], queryFn: async () => unwrap(await api.get(`/learning/me/lessons/${id}`)) });
  const courseId: string | undefined = q.data?.lesson?.courseId;
  const course = useQuery({
    queryKey: ['course', courseId],
    queryFn: async () => unwrap(await api.get(`/learning/me/courses/${courseId}`)),
    enabled: !!courseId,
  });
  const [status, setStatus] = useState<string | null>(null);
  const [watched, setWatched] = useState<number | null>(null);
  const opened = useRef(false);

  const refreshCourse = () => {
    qc.invalidateQueries({ queryKey: ['course'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const apply = (r: any) => {
    if (r?.lessonStatus) setStatus(r.lessonStatus);
    if (typeof r?.watchedPct === 'number') setWatched(r.watchedPct);
    refreshCourse();
  };

  const lesson = q.data?.lesson;
  const progress = q.data?.progress;
  const current = status ?? progress?.status ?? 'NOT_STARTED';

  useEffect(() => {
    if (!lesson || opened.current) return;
    opened.current = true;
    // Inline content counts as opened on view; outside links count when clicked.
    if (['YOUTUBE', 'DRIVE', 'TEXT', 'ASSIGNMENT'].includes(lesson.type)) {
      api.post(`/learning/me/lessons/${lesson.id}/open`).then((r) => apply(unwrap(r))).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson]);

  const ack = useMutation({
    mutationFn: async () => unwrap(await api.post(`/learning/me/lessons/${id}/acknowledge`)),
    onSuccess: (r) => { apply(r); toast.success('Marked as done'); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const report = async (r: WatchReport): Promise<WatchResult> => {
    try {
      const out = unwrap<any>(await api.post(`/learning/me/lessons/${id}/video-progress`, r));
      apply(out);
      return { completed: out?.lessonStatus === 'COMPLETED', watchedToSec: out?.watchedToSec ?? 0 };
    } catch {
      return null;
    }
  };

  const openExternal = () => {
    api.post(`/learning/me/lessons/${id}/open`).then((r) => apply(unwrap(r))).catch(() => {});
  };

  if (q.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>;
  if (q.isError) return (
    <div className="text-center py-20">
      <p className="text-fg-2">{errMsg(q.error)}</p>
      <Link href="/" className="text-sm text-brand-600 underline mt-3 inline-block">Back to my learning</Link>
    </div>
  );

  // Next item in the course (lesson or quiz), for the "Next" button.
  let nextHref: string | null = null;
  if (course.data) {
    const items: { href: string; locked: boolean }[] = [];
    for (const l of course.data.lessons) {
      items.push({ href: `/lessons/${l.id}`, locked: l.locked });
      for (const qz of course.data.quizzes.filter((x: any) => x.lessonId === l.id)) items.push({ href: `/quizzes/${qz.id}`, locked: qz.locked });
    }
    for (const qz of course.data.quizzes.filter((x: any) => !x.lessonId)) items.push({ href: `/quizzes/${qz.id}`, locked: qz.locked });
    const i = items.findIndex((x) => x.href === `/lessons/${id}`);
    const n = items[i + 1];
    if (n && !n.locked) nextHref = n.href;
  }
  // The lesson's own quiz, as soon as the server has opened it.
  const openQuiz = course.data?.quizzes?.find((x: any) => x.lessonId === id && !x.locked && !x.passed);
  const watchedPct = watched ?? progress?.watchedPct ?? 0;
  const ytId = lesson.type === 'YOUTUBE' ? lesson.providerId : null;
  const preview = lesson.type === 'DRIVE' ? drivePreview(lesson.url, lesson.providerId) : null;

  return (
    <>
      <Link href={`/courses/${lesson.courseId}`} className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-fg-muted hover:text-fg max-w-full">
        <ArrowLeft className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{course.data?.course?.title ?? 'Course'}</span>
      </Link>
      <div className="flex flex-wrap items-end gap-4 mt-5 mb-6">
        <div className="flex-1 min-w-0">
          <Eyebrow>{TYPE_LABEL[lesson.type] ?? 'Lesson'}</Eyebrow>
          <h1 className="mt-2 text-[28px] sm:text-[34px] leading-[1.1] font-light tracking-[-0.025em] text-fg">{lesson.title}</h1>
        </div>
        <StatusPill status={current} />
      </div>

      {ytId && (
        <>
          <LessonPlayer key={id} videoId={ytId} title={lesson.title} credit={lesson.credit} watchedTo={progress?.watchedToSec ?? 0} done={current === 'COMPLETED'}
            nextHref={openQuiz ? `/quizzes/${openQuiz.id}` : nextHref} nextLabel={openQuiz ? 'Go to the questions' : 'Next lesson'} onReport={report} />
          {lesson.completionRule === 'VIDEO_WATCHED_90' && current !== 'COMPLETED' && (
            <div className="flex items-center gap-3 mt-3"><Progress pct={watchedPct} className="max-w-sm" /><span className="font-mono text-[11px] text-fg-muted">{watchedPct}% watched</span></div>
          )}
        </>
      )}

      {preview && (
        <div className="w-full aspect-[4/3] md:aspect-video bg-surface-3 overflow-hidden border border-line">
          <iframe src={preview} className="w-full h-full" allow="autoplay" referrerPolicy="no-referrer" title={lesson.title} />
        </div>
      )}
      {preview && (
        <p className="text-xs text-fg-muted mt-2">
          Can’t see it? You may need to be signed in to the company Google account.{' '}
          {lesson.url && <a className="text-brand-600 underline" href={lesson.url} target="_blank" rel="noopener noreferrer">Open in Google Drive</a>}
        </p>
      )}

      {['EXTERNAL_LINK', 'FILE', 'UDEMY'].includes(lesson.type) && lesson.url && (
        <div className="relative overflow-hidden border border-line bg-surface p-6 sm:p-8 flex flex-wrap items-center gap-5">
          <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 45% 120% at 100% 100%, color-mix(in oklab, var(--color-brand-500) 18%, transparent), transparent 70%)' }} />
          <div className="relative flex-1 min-w-[220px]">
            <p className="text-[18px] font-light text-fg">{lesson.type === 'UDEMY' ? 'This lesson is on Udemy' : 'This lesson opens in a new tab'}</p>
            <p className="font-mono text-[12px] text-fg-muted mt-1 break-all">{new URL(lesson.url).hostname}</p>
            {lesson.type === 'UDEMY' && <p className="text-xs text-fg-muted mt-2">Use your own Udemy account. When you finish, upload the certificate below.</p>}
          </div>
          <a href={lesson.url} target="_blank" rel="noopener noreferrer" onClick={openExternal} className={`${btnPrimary} relative`}>
            Open <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      )}

      {lesson.content && (
        <Panel className="mt-4" title={lesson.type === 'ASSIGNMENT'
          ? `Instructions${lesson.maxScore ? ` · scored out of ${lesson.maxScore}${lesson.passScore != null ? `, pass mark ${lesson.passScore}` : ''}` : ''}`
          : 'Reading'} bodyClassName="p-6 sm:p-8">
          <Reading text={String(lesson.content)} />
        </Panel>
      )}

      {lesson.type === 'ASSIGNMENT' && lesson.url && (
        <p className="text-sm mt-3">
          Reference material:{' '}
          <a className="text-brand-600 underline break-all" href={lesson.url} target="_blank" rel="noopener noreferrer">{lesson.url}</a>
        </p>
      )}

      <p className="text-[13px] text-fg-muted mt-4 flex items-start gap-2"><span className="w-1.5 h-1.5 bg-brand-500 mt-[7px] shrink-0" aria-hidden />{RULE_HINT[lesson.completionRule]}</p>

      {lesson.type === 'ASSIGNMENT' && (
        <AssignmentForm lessonId={id} status={current} lesson={lesson} submissions={q.data.submissions ?? []}
          onDone={(r) => { apply(r); qc.invalidateQueries({ queryKey: ['lesson', id] }); }} />
      )}

      {lesson.completionRule === 'SELF_REPORT_WITH_PROOF' && (
        <ProofForm lessonId={id} status={current} progress={progress} onDone={apply} />
      )}

      <div className="flex flex-wrap items-center gap-3 mt-6 pt-5 border-t border-line">
        {['ACKNOWLEDGED', 'OPENED'].includes(lesson.completionRule) && current !== 'COMPLETED' && (
          <button className={btnPrimary} disabled={ack.isPending} onClick={() => ack.mutate()}>
            {ack.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Mark as done
          </button>
        )}
        {current === 'COMPLETED' && <span className="text-sm text-green-700 font-medium flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Completed</span>}
        <div className="flex-1" />
        {openQuiz
          ? <Link href={`/quizzes/${openQuiz.id}`} className={btnPrimary}>Go to the questions <ArrowRight className="w-4 h-4" /></Link>
          : nextHref && <Link href={nextHref} className={btnPrimary}>Next <ArrowRight className="w-4 h-4" /></Link>}
      </div>
    </>
  );
}

function ProofForm({ lessonId, status, progress, onDone }: { lessonId: string; status: string; progress: any; onDone: (r: any) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const submit = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      if (file) fd.append('file', file);
      if (url) fd.append('url', url);
      if (note) fd.append('note', note);
      return unwrap(await api.post(`/learning/me/lessons/${lessonId}/proof`, fd));
    },
    onSuccess: (r) => { onDone(r); toast.success('Sent for approval'); setFile(null); },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (status === 'COMPLETED') return null;
  return (
    <Panel className="mt-4" title="Submit proof of completion">
      {status === 'PENDING_APPROVAL' && <p className="text-sm text-amber-700">Your proof is waiting for approval. You can replace it below.</p>}
      {status === 'REJECTED' && progress?.reviewNote && <p className="text-sm text-red-600">Trainer: {progress.reviewNote}</p>}
      <div className="grid gap-3 md:grid-cols-2 mt-3">
        <label className={`${input} flex items-center gap-2 cursor-pointer text-fg-muted`}>
          <Upload className="w-4 h-4" />
          <span className="truncate">{file ? file.name : 'Certificate (PDF / image, max 10 MB)'}</span>
          <input type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <input className={input} placeholder="…or a certificate link (https://)" value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <textarea className={`${input} mt-3`} rows={2} placeholder="Note for the trainer (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className={`${btnPrimary} mt-3`} disabled={(!file && !url) || submit.isPending} onClick={() => submit.mutate()}>
        {submit.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Submit for approval
      </button>
    </Panel>
  );
}

const SUB_LABEL: Record<string, { text: string; cls: string }> = {
  SUBMITTED: { text: 'Waiting for review', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  PASSED: { text: 'Passed', cls: 'bg-green-50 text-green-700 ring-green-600/20' },
  NEEDS_REVISION: { text: 'Needs changes', cls: 'bg-red-50 text-red-700 ring-red-600/20' },
};

function AssignmentForm({ lessonId, status, lesson, submissions, onDone }: {
  lessonId: string; status: string; lesson: any; submissions: any[]; onDone: (r: any) => void;
}) {
  const latest = submissions[0];
  const pending = latest?.status === 'SUBMITTED';
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  // Editing a not-yet-reviewed attempt starts from what was sent.
  useEffect(() => {
    if (pending) { setText(latest.text ?? ''); setUrl(latest.url ?? ''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest?.id, pending]);

  const submit = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      if (file) fd.append('file', file);
      if (text.trim()) fd.append('text', text.trim());
      if (url.trim()) fd.append('url', url.trim());
      return unwrap(await api.post(`/learning/me/lessons/${lessonId}/submission`, fd));
    },
    onSuccess: (r) => { onDone(r); toast.success(pending ? 'Submission updated' : 'Sent to your trainer'); setFile(null); setFileKey((k) => k + 1); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const keepsFile = pending && latest?.fileName && !file;
  const canSend = !!(text.trim() || url.trim() || file || keepsFile);

  return (
    <>
      {status !== 'COMPLETED' && (
        <Panel className="mt-4" title={pending ? 'Your submission (not reviewed yet)' : latest ? 'Hand in a new version' : 'Your submission'}>
          {pending && <p className="text-sm text-amber-700">Your trainer has not reviewed it yet. You can still change it.</p>}
          {latest?.status === 'NEEDS_REVISION' && (
            <p className="text-sm text-red-600">Your trainer asked for changes{latest.feedback ? `: ${latest.feedback}` : '.'}</p>
          )}
          <label className="block text-[13px] font-medium text-fg-2 mt-3" htmlFor="asg-text">Answer</label>
          <textarea id="asg-text" className={`${input} mt-1`} rows={6} maxLength={20000} placeholder="Write your answer here (optional if you add a file or link)"
            value={text} onChange={(e) => setText(e.target.value)} />
          <div className="grid gap-3 md:grid-cols-2 mt-3">
            <label className={`${input} flex items-center gap-2 cursor-pointer text-fg-muted`}>
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">{file ? file.name : keepsFile ? `Keep ${latest.fileName} (or choose another)` : 'File (PDF, image, Word, Excel, PowerPoint, ZIP, text; max 10 MB)'}</span>
              <input key={fileKey} type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.zip,.txt"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <input className={input} placeholder="Link to your work (https://, optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <button className={`${btnPrimary} mt-3`} disabled={!canSend || submit.isPending} onClick={() => submit.mutate()}>
            {submit.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {pending ? 'Update submission' : 'Submit for review'}
          </button>
        </Panel>
      )}

      {submissions.length > 0 && (
        <Panel className="mt-4" title="Your attempts" bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {submissions.map((s) => (
              <li key={s.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-fg-2">Attempt {String(s.attempt).padStart(2, '0')}</span>
                  <span className="font-mono text-[11px] text-fg-subtle">sent {fmtDate(s.createdAt)}</span>
                  <span className={`px-2 h-5 inline-flex items-center rounded-full text-[11px] font-medium ring-1 ring-inset ${SUB_LABEL[s.status]?.cls}`}>{SUB_LABEL[s.status]?.text ?? s.status}</span>
                  {s.score != null && <span className="text-fg-2">Score {s.score}{lesson.maxScore ? `/${lesson.maxScore}` : ''}</span>}
                </div>
                {s.text && <p className="text-sm text-fg-2 mt-2 whitespace-pre-line line-clamp-6">{s.text}</p>}
                <div className="flex flex-wrap gap-3 mt-2 text-sm">
                  {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 underline break-all">{s.url}</a>}
                  {s.fileName && (
                    <button className="inline-flex items-center gap-1 text-brand-600 underline"
                      onClick={() => downloadFile(`/learning/me/submissions/${s.id}/file`, s.fileName).catch((e) => toast.error(errMsg(e)))}>
                      <Download className="w-3.5 h-3.5" /> {s.fileName}
                    </button>
                  )}
                </div>
                {s.feedback && <p className="text-sm mt-3 border-l-2 border-brand-500 bg-surface-2 px-3 py-2 text-fg-2"><span className="font-medium">Trainer:</span> {s.feedback}</p>}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
