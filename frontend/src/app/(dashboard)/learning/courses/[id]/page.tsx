'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowLeft, ArrowUp, Copy, FileText, HelpCircle, Link2, Loader2, Pencil, Plus, Trash2, UserPlus, PlayCircle,
} from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import NoPermission from '@/components/ui/NoPermission';
import api from '@/lib/api';
import {
  COMPLETION_RULES, LESSON_TYPES, LearningTabs, Modal, StatusBadge, btnDanger, btnGhost, btnPrimary, cardCls, errMsg,
  inputCls, labelCls, unwrap, useLearningAccess,
} from '@/components/learning/shared';
import QuestionEditor from '@/components/learning/QuestionEditor';
import EmployeePicker, { PickedEmployee } from '@/components/learning/EmployeePicker';

type Lesson = {
  id: string; moduleId: string; title: string; type: string; url: string | null; content: string | null;
  durationSec: number | null; completionRule: string; sortOrder: number;
  maxScore?: number | null; passScore?: number | null;
};
type Mod = { id: string; title: string; sortOrder: number; lessons: Lesson[] };
type Question = { id: string; type: string; text: string; options: { id: string; text: string }[]; correct: string[]; points: number; explanation: string | null };
type Quiz = {
  id: string; lessonId: string | null; title: string; description: string | null; passMark: number; timeLimitSec: number | null;
  maxAttempts: number | null; shuffle: boolean; unlockMode: string; required: boolean; questions: Question[];
  isExam: boolean; revealAnswers: boolean;
  draws: { bankId: string; count: number; bank: { name: string; _count: { questions: number } } }[];
};
type Bank = { id: string; name: string; questionCount: number };
type Course = {
  id: string; title: string; description: string | null; category: string | null; thumbnailUrl: string | null; status: string;
  estimatedMinutes: number | null; sequential: boolean; certificateEnabled: boolean; modules: Mod[]; quizzes: Quiz[];
};

const typeIcon = (t: string) =>
  t === 'YOUTUBE' ? <PlayCircle className="w-4 h-4 text-red-500" /> : t === 'TEXT' ? <FileText className="w-4 h-4 text-gray-500" /> : <Link2 className="w-4 h-4 text-blue-500" />;

export default function CourseBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const access = useLearningAccess();
  const ro = !access.manage;

  const course = useQuery({
    queryKey: ['learning', 'course', id],
    queryFn: async () => unwrap(await api.get(`/learning/admin/courses/${id}`)) as Course,
    enabled: access.view && !!id,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['learning', 'course', id] });

  const [details, setDetails] = useState(false);
  const [lessonModal, setLessonModal] = useState<{ moduleId: string; lesson?: Lesson } | null>(null);
  const [moduleModal, setModuleModal] = useState<{ mod?: Mod } | null>(null);
  const [quizModal, setQuizModal] = useState<{ quiz?: Quiz } | null>(null);
  const [questionsFor, setQuestionsFor] = useState<Quiz | null>(null);
  const [enrollOpen, setEnrollOpen] = useState(false);

  const call = useMutation({
    mutationFn: async (fn: () => Promise<any>) => fn(),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(errMsg(e)),
  });

  const setStatus = (status: string) =>
    call.mutate(async () => {
      await api.patch(`/learning/admin/courses/${id}`, { status });
      toast.success(status === 'PUBLISHED' ? 'Published — assignment rules are being applied' : `Course is now ${status.toLowerCase()}`);
    });

  const move = (modIdx: number, lessonIdx: number | null, dir: -1 | 1) => {
    if (!course.data) return;
    const mods = course.data.modules.map((m) => ({ id: m.id, lessonIds: m.lessons.map((l) => l.id) }));
    if (lessonIdx === null) {
      const j = modIdx + dir;
      if (j < 0 || j >= mods.length) return;
      [mods[modIdx], mods[j]] = [mods[j], mods[modIdx]];
    } else {
      const ids = mods[modIdx].lessonIds;
      const j = lessonIdx + dir;
      if (j >= 0 && j < ids.length) {
        [ids[lessonIdx], ids[j]] = [ids[j], ids[lessonIdx]];
      } else {
        // Move across modules.
        const target = modIdx + dir;
        if (target < 0 || target >= mods.length) return;
        const [lid] = ids.splice(lessonIdx, 1);
        if (dir === 1) mods[target].lessonIds.unshift(lid);
        else mods[target].lessonIds.push(lid);
      }
    }
    call.mutate(() => api.post(`/learning/admin/courses/${id}/reorder`, { modules: mods }));
  };

  if (access.loading) return <Topbar title="Course" breadcrumb={['Learning', 'Courses']} />;
  if (!access.view) return (<div><Topbar title="Course" breadcrumb={['Learning', 'Courses']} /><NoPermission action="view courses" /></div>);

  const c = course.data;
  const allLessons = c?.modules.flatMap((m) => m.lessons) ?? [];

  return (
    <div>
      <Topbar title={c?.title ?? 'Course'} breadcrumb={['Learning', 'Courses']} />
      <div className="p-4 md:p-6">
        <LearningTabs />
        <Link href="/learning" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-3">
          <ArrowLeft className="w-4 h-4" /> All courses
        </Link>

        {course.isLoading || !c ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : (
          <>
            {/* Header */}
            <div className={`${cardCls} p-5 mb-5`}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-900">{c.title}</h2>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="text-sm text-gray-500 mt-1 whitespace-pre-line">{c.description || 'No description'}</p>
                  <div className="flex flex-wrap gap-x-4 text-xs text-gray-500 mt-2">
                    {c.category && <span>Category: {c.category}</span>}
                    {c.estimatedMinutes ? <span>~{c.estimatedMinutes} min</span> : null}
                    <span>{c.sequential ? 'Sequential (lessons unlock in order)' : 'Free order'}</span>
                    <span>{c.certificateEnabled === false ? 'No certificate' : 'Certificate on completion'}</span>
                  </div>
                </div>
                {!ro && (
                  <div className="flex flex-wrap gap-2">
                    <button className={btnGhost} onClick={() => setDetails(true)}><Pencil className="w-4 h-4" /> Edit</button>
                    {c.status === 'PUBLISHED' && (
                      <button className={btnGhost} onClick={() => setEnrollOpen(true)}><UserPlus className="w-4 h-4" /> Enroll people</button>
                    )}
                    <button className={btnGhost} onClick={() => call.mutate(async () => {
                      const copy = unwrap(await api.post(`/learning/admin/courses/${id}/duplicate`));
                      toast.success('Copy created');
                      router.push(`/learning/courses/${copy.id}`);
                    })}><Copy className="w-4 h-4" /> Duplicate</button>
                    {c.status !== 'PUBLISHED' && <button className={btnPrimary} onClick={() => setStatus('PUBLISHED')}>Publish</button>}
                    {c.status === 'PUBLISHED' && <button className={btnGhost} onClick={() => setStatus('DRAFT')}>Unpublish</button>}
                    {c.status !== 'ARCHIVED' && (
                      <button className={btnGhost} onClick={() => confirm('Archive this course? Unfinished enrollments will be closed.') && setStatus('ARCHIVED')}>Archive</button>
                    )}
                    <button className={btnDanger} onClick={() => confirm('Delete this course permanently?') && call.mutate(async () => {
                      await api.delete(`/learning/admin/courses/${id}`);
                      toast.success('Course deleted');
                      router.push('/learning');
                    })}><Trash2 className="w-4 h-4" /></button>
                  </div>
                )}
              </div>
              {c.status === 'DRAFT' && (
                <p className="mt-3 text-xs text-amber-700 bg-amber-50 rounded-md px-3 py-2">
                  Draft courses are invisible to learners. Publish to apply assignment rules and allow manual enrollment.
                </p>
              )}
            </div>

            {/* Modules & lessons */}
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-800">Modules & lessons</h3>
              {!ro && <button className={btnGhost} onClick={() => setModuleModal({})}><Plus className="w-4 h-4" /> Module</button>}
            </div>
            {c.modules.length === 0 && (
              <div className={`${cardCls} p-6 text-center text-sm text-gray-500 mb-5`}>Add a module, then add lessons to it.</div>
            )}
            <div className="space-y-3 mb-6">
              {c.modules.map((m, mi) => (
                <div key={m.id} className={cardCls}>
                  <div className="flex items-center gap-2 px-4 py-2.5 border-b border-gray-100 bg-gray-50/60 rounded-t-xl">
                    <span className="text-xs font-bold text-gray-400">M{mi + 1}</span>
                    <span className="font-semibold text-gray-800 flex-1">{m.title}</span>
                    {!ro && (
                      <>
                        <IconBtn title="Move up" onClick={() => move(mi, null, -1)}><ArrowUp className="w-3.5 h-3.5" /></IconBtn>
                        <IconBtn title="Move down" onClick={() => move(mi, null, 1)}><ArrowDown className="w-3.5 h-3.5" /></IconBtn>
                        <IconBtn title="Rename" onClick={() => setModuleModal({ mod: m })}><Pencil className="w-3.5 h-3.5" /></IconBtn>
                        <IconBtn title="Delete module" onClick={() => confirm(`Delete "${m.title}" and its ${m.lessons.length} lesson(s)?`) && call.mutate(() => api.delete(`/learning/admin/modules/${m.id}`))}>
                          <Trash2 className="w-3.5 h-3.5 text-red-500" />
                        </IconBtn>
                      </>
                    )}
                  </div>
                  <div className="divide-y divide-gray-50">
                    {m.lessons.map((l, li) => {
                      const quizzes = c.quizzes.filter((q) => q.lessonId === l.id);
                      return (
                        <div key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                          {typeIcon(l.type)}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate">{l.title}</p>
                            <p className="text-xs text-gray-400">
                              {LESSON_TYPES.find((t) => t.value === l.type)?.label} · {COMPLETION_RULES[l.completionRule]?.label}
                              {quizzes.length > 0 && ` · ${quizzes.length} quiz`}
                            </p>
                          </div>
                          {!ro && (
                            <>
                              <IconBtn title="Move up" onClick={() => move(mi, li, -1)}><ArrowUp className="w-3.5 h-3.5" /></IconBtn>
                              <IconBtn title="Move down" onClick={() => move(mi, li, 1)}><ArrowDown className="w-3.5 h-3.5" /></IconBtn>
                              <IconBtn title="Edit" onClick={() => setLessonModal({ moduleId: m.id, lesson: l })}><Pencil className="w-3.5 h-3.5" /></IconBtn>
                              <IconBtn title="Delete" onClick={() => confirm(`Delete lesson "${l.title}"?`) && call.mutate(() => api.delete(`/learning/admin/lessons/${l.id}`))}>
                                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                              </IconBtn>
                            </>
                          )}
                        </div>
                      );
                    })}
                    {!ro && (
                      <button className="w-full text-left px-4 py-2.5 text-sm text-brand-600 hover:bg-brand-50/40 rounded-b-xl" onClick={() => setLessonModal({ moduleId: m.id })}>
                        + Add lesson
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Quizzes */}
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-800">Quizzes</h3>
              {!ro && <button className={btnGhost} onClick={() => setQuizModal({})}><Plus className="w-4 h-4" /> Quiz</button>}
            </div>
            <div className={`${cardCls} divide-y divide-gray-50`}>
              {c.quizzes.length === 0 && <p className="p-6 text-center text-sm text-gray-500">No quizzes. A quiz can follow a lesson or close the course.</p>}
              {c.quizzes.map((q) => (
                <div key={q.id} className="flex items-center gap-3 px-4 py-3">
                  <HelpCircle className="w-4 h-4 text-purple-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      {q.title}
                      {q.isExam && <span className="ml-2 text-[11px] font-semibold text-purple-700 bg-purple-50 rounded px-1.5 py-0.5 align-middle">Exam</span>}
                    </p>
                    <p className="text-xs text-gray-400">
                      {q.lessonId ? `After: ${allLessons.find((l) => l.id === q.lessonId)?.title ?? 'lesson'}` : 'Course-level (after all lessons)'}
                      {' · '}{q.questions.length + q.draws.reduce((n, d) => n + d.count, 0)} questions
                      {q.draws.length ? ` (${q.draws.map((d) => `${d.count} from ${d.bank.name}`).join(', ')})` : ''} · pass {q.passMark}%
                      {q.timeLimitSec ? ` · ${Math.round(q.timeLimitSec / 60)} min` : ''}
                      {q.maxAttempts ? ` · ${q.maxAttempts} attempts` : ' · unlimited attempts'}
                      {q.unlockMode === 'MANUAL' ? ' · trainer unlocks' : ''}
                      {!q.required ? ' · optional' : ''}
                    </p>
                  </div>
                  <button className={btnGhost} onClick={() => setQuestionsFor(q)}>{ro ? 'View' : 'Questions'}</button>
                  {!ro && (
                    <>
                      <IconBtn title="Settings" onClick={() => setQuizModal({ quiz: q })}><Pencil className="w-3.5 h-3.5" /></IconBtn>
                      <IconBtn title="Delete" onClick={() => confirm(`Delete quiz "${q.title}" and all attempts?`) && call.mutate(() => api.delete(`/learning/admin/quizzes/${q.id}`))}>
                        <Trash2 className="w-3.5 h-3.5 text-red-500" />
                      </IconBtn>
                    </>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {details && c && <CourseDetailsModal course={c} onClose={() => setDetails(false)} onSaved={refresh} />}
      {moduleModal && <ModuleModal courseId={id} mod={moduleModal.mod} onClose={() => setModuleModal(null)} onSaved={refresh} />}
      {lessonModal && <LessonModal {...lessonModal} onClose={() => setLessonModal(null)} onSaved={refresh} />}
      {quizModal && c && <QuizModal courseId={id} quiz={quizModal.quiz} lessons={allLessons} onClose={() => setQuizModal(null)} onSaved={refresh} />}
      {questionsFor && (
        <QuestionEditor quiz={questionsFor} readOnly={ro} allowEmpty={questionsFor.draws.length > 0} onClose={() => setQuestionsFor(null)} onSaved={() => { refresh(); setQuestionsFor(null); }} />
      )}
      {enrollOpen && c && <EnrollModal courseId={id} onClose={() => setEnrollOpen(false)} />}
    </div>
  );
}

function IconBtn({ children, title, onClick }: { children: React.ReactNode; title: string; onClick: () => void }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
      {children}
    </button>
  );
}

function CourseDetailsModal({ course, onClose, onSaved }: { course: Course; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: course.title, description: course.description ?? '', category: course.category ?? '',
    thumbnailUrl: course.thumbnailUrl ?? '', estimatedMinutes: course.estimatedMinutes?.toString() ?? '', sequential: course.sequential,
    certificateEnabled: course.certificateEnabled !== false,
  });
  const save = useMutation({
    mutationFn: () =>
      api.patch(`/learning/admin/courses/${course.id}`, {
        title: f.title, description: f.description, category: f.category, thumbnailUrl: f.thumbnailUrl,
        estimatedMinutes: f.estimatedMinutes ? Number(f.estimatedMinutes) : undefined, sequential: f.sequential,
        certificateEnabled: f.certificateEnabled,
      }),
    onSuccess: () => { toast.success('Saved'); onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal title="Course details" onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!f.title.trim() || save.isPending} onClick={() => save.mutate()}>Save</button>
    </>}>
      <div className="space-y-3">
        <div><label className={labelCls}>Title</label><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div><label className={labelCls}>Description</label><textarea rows={3} className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>Category</label><input className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></div>
          <div><label className={labelCls}>Estimated minutes</label><input type="number" min={0} className={inputCls} value={f.estimatedMinutes} onChange={(e) => setF({ ...f, estimatedMinutes: e.target.value })} /></div>
        </div>
        <div><label className={labelCls}>Thumbnail image URL</label><input className={inputCls} placeholder="https://…" value={f.thumbnailUrl} onChange={(e) => setF({ ...f, thumbnailUrl: e.target.value })} /></div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={f.sequential} onChange={(e) => setF({ ...f, sequential: e.target.checked })} /> Sequential (lessons unlock in order)
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={f.certificateEnabled} onChange={(e) => setF({ ...f, certificateEnabled: e.target.checked })} /> Issue a certificate when someone completes the course
        </label>
      </div>
    </Modal>
  );
}

function ModuleModal({ courseId, mod, onClose, onSaved }: { courseId: string; mod?: Mod; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(mod?.title ?? '');
  const save = useMutation({
    mutationFn: () => (mod ? api.patch(`/learning/admin/modules/${mod.id}`, { title }) : api.post(`/learning/admin/courses/${courseId}/modules`, { title })),
    onSuccess: () => { onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal title={mod ? 'Rename module' : 'New module'} onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>Save</button>
    </>}>
      <label className={labelCls}>Title</label>
      <input className={inputCls} value={title} autoFocus onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && title.trim() && save.mutate()} />
    </Modal>
  );
}

function LessonModal({ moduleId, lesson, onClose, onSaved }: { moduleId: string; lesson?: Lesson; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: lesson?.title ?? '', type: lesson?.type ?? 'YOUTUBE', url: lesson?.url ?? '', content: lesson?.content ?? '',
    durationMin: lesson?.durationSec ? String(Math.round(lesson.durationSec / 60)) : '', completionRule: lesson?.completionRule ?? '',
    maxScore: lesson?.maxScore != null ? String(lesson.maxScore) : '', passScore: lesson?.passScore != null ? String(lesson.passScore) : '',
  });
  const isAsg = f.type === 'ASSIGNMENT';
  const rules = Object.entries(COMPLETION_RULES).filter(([, r]) => r.types.includes(f.type));
  useEffect(() => {
    if (f.completionRule && !COMPLETION_RULES[f.completionRule]?.types.includes(f.type)) setF((x) => ({ ...x, completionRule: '' }));
  }, [f.type, f.completionRule]);

  const save = useMutation({
    mutationFn: () => {
      const body: any = {
        title: f.title, type: f.type,
        url: f.type === 'TEXT' ? undefined : f.url,
        content: f.type === 'TEXT' ? f.content : f.content || undefined,
        durationSec: f.durationMin ? Math.round(Number(f.durationMin) * 60) : undefined,
        completionRule: f.completionRule || undefined,
      };
      if (isAsg) {
        body.url = f.url.trim() || null;
        body.maxScore = f.maxScore ? Number(f.maxScore) : null;
        body.passScore = f.maxScore && f.passScore ? Number(f.passScore) : null;
        body.completionRule = undefined;
      }
      return lesson ? api.patch(`/learning/admin/lessons/${lesson.id}`, body) : api.post(`/learning/admin/modules/${moduleId}/lessons`, body);
    },
    onSuccess: () => { toast.success('Lesson saved'); onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const hint: Record<string, string> = {
    YOUTUBE: 'Public or unlisted video. Anyone with the link can watch it outside the LMS. Completion is tracked by watched segments (seeking does not count).',
    DRIVE: 'Share the file with your Google Workspace domain or "anyone with the link". Only opening can be tracked.',
    UDEMY: 'Udemy cannot be embedded or tracked. Each learner needs their own Udemy login, uploads their certificate, and a trainer approves it.',
    EXTERNAL_LINK: 'Opens in a new tab. Only opening can be tracked.',
    FILE: 'Link to a PDF or file hosted elsewhere.',
    TEXT: 'Written content shown inside the LMS.',
    ASSIGNMENT: 'Learners hand in text, a link and/or a file. A trainer (Progress & Grading > Assignments) passes it or asks for changes; the next lessons unlock only after a pass.',
  };

  return (
    <Modal title={lesson ? 'Edit lesson' : 'New lesson'} onClose={onClose} wide footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!f.title.trim() || save.isPending} onClick={() => save.mutate()}>
        {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save
      </button>
    </>}>
      <div className="space-y-3">
        <div><label className={labelCls}>Title</label><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Type</label>
            <select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              {LESSON_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Completed when</label>
            <select className={inputCls} value={f.completionRule} onChange={(e) => setF({ ...f, completionRule: e.target.value })} disabled={f.type === 'UDEMY' || isAsg}>
              <option value="">Default for this type</option>
              {rules.map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
            </select>
          </div>
        </div>
        <p className="text-xs text-gray-500 bg-gray-50 rounded-md px-3 py-2">{hint[f.type]}</p>
        {f.type !== 'TEXT' && (
          <div>
            <label className={labelCls}>{f.type === 'YOUTUBE' ? 'YouTube link' : f.type === 'DRIVE' ? 'Drive / Docs link' : isAsg ? 'Reference material link (optional)' : 'Link'}</label>
            <input className={inputCls} placeholder="https://…" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
          </div>
        )}
        {f.type === 'YOUTUBE' && (
          <div className="w-40">
            <label className={labelCls}>Length (minutes, optional)</label>
            <input type="number" min={0} className={inputCls} value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })} />
            <p className="text-[11px] text-gray-400 mt-1">Read from the player if left empty.</p>
          </div>
        )}
        {isAsg && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Maximum score (optional)</label>
              <input type="number" min={1} max={1000} className={inputCls} placeholder="No score" value={f.maxScore} onChange={(e) => setF({ ...f, maxScore: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Pass mark (optional)</label>
              <input type="number" min={0} max={1000} className={inputCls} disabled={!f.maxScore} value={f.passScore} onChange={(e) => setF({ ...f, passScore: e.target.value })} />
            </div>
          </div>
        )}
        <div>
          <label className={labelCls}>{f.type === 'TEXT' ? 'Content' : isAsg ? 'Instructions' : 'Notes for learners (optional)'}</label>
          <textarea rows={f.type === 'TEXT' || isAsg ? 10 : 3} className={inputCls} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} />
        </div>
      </div>
    </Modal>
  );
}

function QuizModal({ courseId, quiz, lessons, onClose, onSaved }: { courseId: string; quiz?: Quiz; lessons: Lesson[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: quiz?.title ?? '', description: quiz?.description ?? '', lessonId: quiz?.lessonId ?? '',
    passMark: String(quiz?.passMark ?? 60), timeMin: quiz?.timeLimitSec ? String(Math.round(quiz.timeLimitSec / 60)) : '',
    maxAttempts: quiz?.maxAttempts ? String(quiz.maxAttempts) : '', shuffle: quiz?.shuffle ?? false,
    unlockMode: quiz?.unlockMode ?? 'AUTO_AFTER_PREREQS', required: quiz?.required ?? true,
    isExam: quiz?.isExam ?? false, revealAnswers: quiz?.revealAnswers ?? true,
  });
  const [draws, setDraws] = useState<{ bankId: string; count: string }[]>(
    (quiz?.draws ?? []).map((d) => ({ bankId: d.bankId, count: String(d.count) })),
  );
  const banks = useQuery({
    queryKey: ['learning', 'banks'],
    queryFn: async () => (unwrap(await api.get('/learning/admin/question-banks')) ?? []) as Bank[],
  });
  const drawsChanged =
    JSON.stringify(draws.map((d) => [d.bankId, Number(d.count)])) !==
    JSON.stringify((quiz?.draws ?? []).map((d) => [d.bankId, d.count]));
  const save = useMutation({
    mutationFn: async () => {
      const body: any = {
        title: f.title, description: f.description, passMark: Number(f.passMark || 0), shuffle: f.shuffle,
        unlockMode: f.unlockMode, required: f.required, isExam: f.isExam, revealAnswers: f.revealAnswers,
      };
      const saveDraws = async (quizId: string) => {
        if (!drawsChanged) return;
        await api.post(`/learning/admin/quizzes/${quizId}/draws`, {
          draws: draws.filter((d) => d.bankId).map((d) => ({ bankId: d.bankId, count: Number(d.count || 0) })),
        });
      };
      if (quiz) {
        body.lessonId = f.lessonId || null;
        body.timeLimitSec = f.timeMin ? Math.round(Number(f.timeMin) * 60) : 0;
        body.maxAttempts = f.maxAttempts ? Number(f.maxAttempts) : 0;
        await saveDraws(quiz.id);
        return api.patch(`/learning/admin/quizzes/${quiz.id}`, body);
      }
      if (f.lessonId) body.lessonId = f.lessonId;
      if (f.timeMin) body.timeLimitSec = Math.round(Number(f.timeMin) * 60);
      if (f.maxAttempts) body.maxAttempts = Number(f.maxAttempts);
      const created = unwrap(await api.post(`/learning/admin/courses/${courseId}/quizzes`, body));
      try {
        await saveDraws(created.id);
      } catch (e) {
        onSaved(); // the quiz exists; show it even though the draws failed
        throw e;
      }
      return created;
    },
    onSuccess: () => { toast.success('Quiz saved'); onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal title={quiz ? 'Quiz settings' : 'New quiz'} onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!f.title.trim() || save.isPending} onClick={() => save.mutate()}>Save</button>
    </>}>
      <div className="space-y-3">
        <div><label className={labelCls}>Title</label><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></div>
        <div><label className={labelCls}>Instructions</label><textarea rows={2} className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div>
          <label className={labelCls}>Placement</label>
          <select className={inputCls} value={f.lessonId} onChange={(e) => setF({ ...f, lessonId: e.target.value })}>
            <option value="">Course-level (after all lessons)</option>
            {lessons.map((l) => <option key={l.id} value={l.id}>After lesson: {l.title}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div><label className={labelCls}>Pass mark %</label><input type="number" min={0} max={100} className={inputCls} value={f.passMark} onChange={(e) => setF({ ...f, passMark: e.target.value })} /></div>
          <div><label className={labelCls}>Time limit (min)</label><input type="number" min={0} className={inputCls} placeholder="None" value={f.timeMin} onChange={(e) => setF({ ...f, timeMin: e.target.value })} /></div>
          <div><label className={labelCls}>Max attempts</label><input type="number" min={0} className={inputCls} placeholder="Unlimited" value={f.maxAttempts} onChange={(e) => setF({ ...f, maxAttempts: e.target.value })} /></div>
        </div>
        <div>
          <label className={labelCls}>Unlock</label>
          <select className={inputCls} value={f.unlockMode} onChange={(e) => setF({ ...f, unlockMode: e.target.value })}>
            <option value="AUTO_AFTER_PREREQS">Automatically, after the lesson (or all lessons)</option>
            <option value="MANUAL">Manually, by a trainer per learner</option>
          </select>
        </div>
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-0.5" checked={f.isExam} onChange={(e) => setF({ ...f, isExam: e.target.checked })} />
          <span>
            Exam
            <span className="block text-xs text-gray-500">Questions and options are shuffled, correct answers are never shown (only the score), and the LMS records each time the employee leaves the exam page. Set a time limit too.</span>
          </span>
        </label>
        <label className={`flex items-center gap-2 text-sm ${f.isExam ? 'text-gray-400' : 'text-gray-700'}`}><input type="checkbox" disabled={f.isExam} checked={f.isExam || f.shuffle} onChange={(e) => setF({ ...f, shuffle: e.target.checked })} /> Shuffle questions and options</label>
        <label className={`flex items-center gap-2 text-sm ${f.isExam ? 'text-gray-400' : 'text-gray-700'}`}><input type="checkbox" disabled={f.isExam} checked={!f.isExam && f.revealAnswers} onChange={(e) => setF({ ...f, revealAnswers: e.target.checked })} /> Show correct answers after passing (or when out of attempts)</label>
        <div className="border-t border-gray-100 pt-3">
          <p className="text-sm font-medium text-gray-800">Questions from the question bank</p>
          <p className="text-xs text-gray-500 mb-2">Each attempt gets this many random questions from each bank, on top of the quiz's own questions.</p>
          {draws.map((d, i) => {
            const bank = banks.data?.find((b) => b.id === d.bankId);
            return (
              <div key={i} className="flex items-center gap-2 mb-2">
                <select className={`${inputCls} flex-1 min-w-0`} value={d.bankId} aria-label="Question bank"
                  onChange={(e) => setDraws(draws.map((x, j) => (j === i ? { ...x, bankId: e.target.value } : x)))}>
                  <option value="">Choose a bank…</option>
                  {(banks.data ?? []).map((b) => (
                    <option key={b.id} value={b.id} disabled={draws.some((x, j) => j !== i && x.bankId === b.id)}>{b.name} ({b.questionCount})</option>
                  ))}
                </select>
                <div className="w-20 shrink-0">
                  <input type="number" min={1} max={bank?.questionCount ?? 200} className={inputCls} aria-label="Number of questions" value={d.count}
                    onChange={(e) => setDraws(draws.map((x, j) => (j === i ? { ...x, count: e.target.value } : x)))} />
                </div>
                <span className="text-xs text-gray-500 whitespace-nowrap">of {bank?.questionCount ?? '—'}</span>
                <button type="button" className="p-1 text-red-400 hover:text-red-600" aria-label="Remove bank" onClick={() => setDraws(draws.filter((_, j) => j !== i))}><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            );
          })}
          {banks.data && banks.data.length === 0 ? (
            <p className="text-xs text-gray-500">No question banks yet. <Link href="/learning/question-banks" className="text-brand-600 underline">Create one</Link>.</p>
          ) : (
            <button type="button" className={btnGhost} onClick={() => setDraws([...draws, { bankId: '', count: '5' }])}><Plus className="w-4 h-4" /> Add bank</button>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.required} onChange={(e) => setF({ ...f, required: e.target.checked })} /> Required to complete the course</label>
      </div>
    </Modal>
  );
}

function EnrollModal({ courseId, onClose }: { courseId: string; onClose: () => void }) {
  const [people, setPeople] = useState<PickedEmployee[]>([]);
  const [dueAt, setDueAt] = useState('');
  const [mandatory, setMandatory] = useState(true);
  const save = useMutation({
    mutationFn: async () =>
      unwrap(await api.post('/learning/admin/enrollments', { courseId, employeeIds: people.map((p) => p.id), dueAt: dueAt || undefined, mandatory })),
    onSuccess: (r: any) => {
      toast.success(`Enrolled ${r.created}${r.reinstated ? `, reinstated ${r.reinstated}` : ''}${r.skipped ? `, skipped ${r.skipped} (already enrolled or exited)` : ''}`);
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal title="Enroll people" onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!people.length || save.isPending} onClick={() => save.mutate()}>Enroll {people.length || ''}</button>
    </>}>
      <p className="text-xs text-gray-500 mb-3">For whole teams use an Assignment Rule instead: it also covers people who join later.</p>
      <EmployeePicker value={people} onChange={setPeople} />
      <div className="grid grid-cols-2 gap-3 mt-3">
        <div><label className={labelCls}>Due date</label><input type="date" className={inputCls} value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></div>
        <label className="flex items-center gap-2 text-sm text-gray-700 mt-5"><input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} /> Mandatory</label>
      </div>
    </Modal>
  );
}
