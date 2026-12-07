'use client';
import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  Award, BookOpen, CheckCircle2, ClipboardCheck, Eye, FileCheck2, Loader2, PlayCircle, Search, Send, ShieldX, UserPlus, XCircle,
} from 'lucide-react';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { btnGhost, cardCls, inputCls, unwrap } from './shared';

type ActivityEvent = {
  at: string;
  type: string;
  employee: { id: string; name: string; code: string | null };
  course: { id: string; title: string };
  item: string | null;
  detail: string | null;
  enrollmentId: string;
};

const TYPES: Record<string, { label: string; icon: any; tone: string }> = {
  ENROLLED: { label: 'Enrolled', icon: UserPlus, tone: 'text-gray-500' },
  COURSE_STARTED: { label: 'Started the course', icon: PlayCircle, tone: 'text-blue-600' },
  COURSE_COMPLETED: { label: 'Completed the course', icon: CheckCircle2, tone: 'text-green-600' },
  ENROLLMENT_REVOKED: { label: 'Enrolment removed', icon: XCircle, tone: 'text-gray-500' },
  LESSON_OPENED: { label: 'Opened lesson', icon: Eye, tone: 'text-gray-500' },
  LESSON_COMPLETED: { label: 'Completed lesson', icon: CheckCircle2, tone: 'text-green-600' },
  PROOF_SUBMITTED: { label: 'Uploaded proof', icon: Send, tone: 'text-amber-600' },
  PROOF_REVIEWED: { label: 'Proof reviewed', icon: FileCheck2, tone: 'text-blue-600' },
  QUIZ_STARTED: { label: 'Started quiz', icon: BookOpen, tone: 'text-gray-500' },
  QUIZ_SUBMITTED: { label: 'Submitted quiz', icon: ClipboardCheck, tone: 'text-blue-600' },
  ASSIGNMENT_SUBMITTED: { label: 'Handed in assignment', icon: Send, tone: 'text-amber-600' },
  ASSIGNMENT_GRADED: { label: 'Assignment graded', icon: ClipboardCheck, tone: 'text-blue-600' },
  CERTIFICATE_ISSUED: { label: 'Certificate issued', icon: Award, tone: 'text-amber-500' },
  CERTIFICATE_REVOKED: { label: 'Certificate revoked', icon: ShieldX, tone: 'text-red-600' },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Learning activity log (Progress & Grading > Activity, and inside enrolment details with `enrollmentId`).
 * Shows the latest time of each step, built from what the learning tables already record.
 */
export default function ActivityLog({ enrollmentId }: { enrollmentId?: string }) {
  const embedded = !!enrollmentId;
  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState('');
  const [from, setFrom] = useState('');
  const courses = useQuery({
    queryKey: ['learning', 'lookup', 'courses'],
    queryFn: async () => (unwrap(await api.get('/learning/admin/courses')) ?? []) as any[],
    enabled: !embedded,
  });
  const q = useInfiniteQuery({
    queryKey: ['learning', 'activity', enrollmentId ?? null, search.trim(), courseId, from],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const params: Record<string, any> = { limit: embedded ? 100 : 50, before: pageParam || undefined };
      if (enrollmentId) params.enrollmentId = enrollmentId;
      else {
        params.search = search.trim() || undefined;
        params.courseId = courseId || undefined;
        // from = start of that day in the viewer's time zone
        params.from = from ? new Date(`${from}T00:00:00`).toISOString() : undefined;
      }
      return unwrap(await api.get('/learning/admin/activity', { params })) as { events: ActivityEvent[]; nextBefore: string | null };
    },
    getNextPageParam: (last) => last?.nextBefore ?? null,
  });
  const events = (q.data?.pages ?? []).flatMap((p) => p?.events ?? []);

  return (
    <>
      {!embedded && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="relative w-56">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input className={`${inputCls} pl-9`} placeholder="Search employee" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className={`${inputCls} w-auto max-w-[16rem]`} value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Course">
            <option value="">All courses</option>
            {(courses.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-500">
            Since
            <input type="date" className={`${inputCls} w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <p className="text-xs text-gray-500 basis-full">
            Newest first. Each step appears once, at the time it first happened (opening a lesson again is not listed again).
          </p>
        </div>
      )}
      <div className={cn(cardCls, 'divide-y divide-gray-100', embedded && 'shadow-none')}>
        {q.isLoading && <div className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin inline text-gray-400" /></div>}
        {!q.isLoading && !events.length && <p className="py-10 text-center text-sm text-gray-400">No activity {embedded ? 'yet' : 'for these filters'}</p>}
        {events.map((e, i) => {
          const t = TYPES[e.type] ?? { label: e.type, icon: BookOpen, tone: 'text-gray-500' };
          const Icon = t.icon;
          return (
            <div key={`${e.type}-${e.enrollmentId}-${e.at}-${i}`} className="flex items-start gap-3 px-4 py-2.5 text-sm">
              <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', t.tone)} aria-hidden />
              <div className="flex-1 min-w-0">
                <p className="text-gray-900">
                  {!embedded && <span className="font-medium">{e.employee.name}</span>}
                  {!embedded && ' · '}
                  {t.label}
                  {e.item && <span className="text-gray-700"> “{e.item}”</span>}
                </p>
                <p className="text-xs text-gray-500 truncate">
                  {[!embedded && e.course.title, e.detail].filter(Boolean).join(' · ')}
                </p>
              </div>
              <time className="text-xs text-gray-400 whitespace-nowrap" dateTime={e.at}>{when(e.at)}</time>
            </div>
          );
        })}
      </div>
      {q.hasNextPage && (
        <div className="mt-3 text-center">
          <button className={btnGhost} disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {q.isFetchingNextPage && <Loader2 className="w-4 h-4 animate-spin" />} Load older activity
          </button>
        </div>
      )}
    </>
  );
}
