'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Loader2, Upload } from 'lucide-react';
import Shell from '@/components/Shell';
import YouTubePlayer, { WatchReport } from '@/components/YouTubePlayer';
import { Progress, StatusPill, btnGhost, btnPrimary, card, input } from '@/components/ui';
import api, { errMsg, unwrap } from '@/lib/api';

export default function LessonPage() {
  return (
    <Shell>
      <LessonBody />
    </Shell>
  );
}

const RULE_HINT: Record<string, string> = {
  VIDEO_WATCHED_90: 'Completes automatically once you have watched 90% of the video. Skipping ahead does not count.',
  OPENED: 'Completes when you open it.',
  ACKNOWLEDGED: 'Click “Mark as done” when you have finished.',
  SELF_REPORT_WITH_PROOF: 'Finish it, then upload your certificate or a screenshot. A trainer approves it.',
};

/** Google Drive / Docs link → embeddable preview URL. */
function drivePreview(url: string | null, id: string | null) {
  if (url) {
    const m = url.match(/^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/);
    if (m) return `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  }
  return id ? `https://drive.google.com/file/d/${id}/preview` : null;
}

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
  const [startAt, setStartAt] = useState<number | null>(null);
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
    setStartAt(progress?.lastPositionSec ?? 0);
    // Inline content counts as opened on view; outside links count when clicked.
    if (['YOUTUBE', 'DRIVE', 'TEXT'].includes(lesson.type)) {
      api.post(`/learning/me/lessons/${lesson.id}/open`).then((r) => apply(unwrap(r))).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson]);

  const ack = useMutation({
    mutationFn: async () => unwrap(await api.post(`/learning/me/lessons/${id}/acknowledge`)),
    onSuccess: (r) => { apply(r); toast.success('Marked as done'); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const report = (r: WatchReport) => {
    api.post(`/learning/me/lessons/${id}/video-progress`, r).then((res) => {
      const out = unwrap(res);
      const wasDone = current === 'COMPLETED';
      apply(out);
      if (!wasDone && out?.lessonStatus === 'COMPLETED') toast.success('Lesson completed');
    }).catch(() => {});
  };

  const openExternal = () => {
    api.post(`/learning/me/lessons/${id}/open`).then((r) => apply(unwrap(r))).catch(() => {});
  };

  if (q.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
  if (q.isError) return (
    <div className="text-center py-20">
      <p className="text-slate-600">{errMsg(q.error)}</p>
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
  const watchedPct = watched ?? progress?.watchedPct ?? 0;
  const ytId = lesson.type === 'YOUTUBE' ? lesson.providerId : null;
  const preview = lesson.type === 'DRIVE' ? drivePreview(lesson.url, lesson.providerId) : null;

  return (
    <>
      <Link href={`/courses/${lesson.courseId}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="w-4 h-4" /> {course.data?.course?.title ?? 'Course'}
      </Link>
      <div className="flex flex-wrap items-center gap-3 mt-3 mb-4">
        <h1 className="text-xl font-bold text-slate-900 flex-1">{lesson.title}</h1>
        <StatusPill status={current} />
      </div>

      {ytId && startAt !== null && (
        <>
          <YouTubePlayer videoId={ytId} startAt={startAt} onReport={report} />
          {lesson.completionRule === 'VIDEO_WATCHED_90' && current !== 'COMPLETED' && (
            <div className="flex items-center gap-3 mt-3"><Progress pct={watchedPct} className="max-w-sm" /><span className="text-xs text-slate-500">{watchedPct}% watched · 90% needed</span></div>
          )}
        </>
      )}

      {preview && (
        <div className="w-full aspect-[4/3] md:aspect-video bg-slate-100 rounded-xl overflow-hidden border border-slate-200">
          <iframe src={preview} className="w-full h-full" allow="autoplay" referrerPolicy="no-referrer" title={lesson.title} />
        </div>
      )}
      {preview && (
        <p className="text-xs text-slate-500 mt-2">
          Can’t see it? You may need to be signed in to the company Google account.{' '}
          {lesson.url && <a className="text-brand-600 underline" href={lesson.url} target="_blank" rel="noopener noreferrer">Open in Google Drive</a>}
        </p>
      )}

      {['EXTERNAL_LINK', 'FILE', 'UDEMY'].includes(lesson.type) && lesson.url && (
        <div className={`${card} p-6 flex flex-wrap items-center gap-4`}>
          <div className="flex-1 min-w-[220px]">
            <p className="font-semibold text-slate-800">{lesson.type === 'UDEMY' ? 'This lesson is on Udemy' : 'This lesson opens in a new tab'}</p>
            <p className="text-sm text-slate-500 mt-1 break-all">{new URL(lesson.url).hostname}</p>
            {lesson.type === 'UDEMY' && <p className="text-xs text-slate-500 mt-2">Use your own Udemy account. When you finish, upload the certificate below.</p>}
          </div>
          <a href={lesson.url} target="_blank" rel="noopener noreferrer" onClick={openExternal} className={btnPrimary}>
            Open <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      )}

      {lesson.content && (
        <div className={`${card} p-6 mt-4 prose-lesson text-[15px] text-slate-800`}>
          {String(lesson.content).split(/\n{2,}/).map((p: string, i: number) => <p key={i} className="whitespace-pre-line">{p}</p>)}
        </div>
      )}

      <p className="text-xs text-slate-500 mt-4">{RULE_HINT[lesson.completionRule]}</p>

      {lesson.completionRule === 'SELF_REPORT_WITH_PROOF' && (
        <ProofForm lessonId={id} status={current} progress={progress} onDone={apply} />
      )}

      <div className="flex flex-wrap items-center gap-3 mt-6 pt-5 border-t border-slate-200">
        {['ACKNOWLEDGED', 'OPENED'].includes(lesson.completionRule) && current !== 'COMPLETED' && (
          <button className={btnPrimary} disabled={ack.isPending} onClick={() => ack.mutate()}>
            {ack.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Mark as done
          </button>
        )}
        {current === 'COMPLETED' && <span className="text-sm text-green-700 font-semibold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Completed</span>}
        <div className="flex-1" />
        {q.data.quizzes?.filter((x: any) => !x.locked && !x.passed).map((x: any) => (
          <Link key={x.id} href={`/quizzes/${x.id}`} className={btnGhost}>Take quiz: {x.title}</Link>
        ))}
        {nextHref && <Link href={nextHref} className={btnPrimary}>Next <ArrowRight className="w-4 h-4" /></Link>}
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
    <div className={`${card} p-5 mt-4`}>
      <p className="font-semibold text-slate-800">Submit proof of completion</p>
      {status === 'PENDING_APPROVAL' && <p className="text-sm text-amber-700 mt-1">Your proof is waiting for approval. You can replace it below.</p>}
      {status === 'REJECTED' && progress?.reviewNote && <p className="text-sm text-red-600 mt-1">Trainer: {progress.reviewNote}</p>}
      <div className="grid gap-3 md:grid-cols-2 mt-3">
        <label className={`${input} flex items-center gap-2 cursor-pointer text-slate-500`}>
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
    </div>
  );
}
