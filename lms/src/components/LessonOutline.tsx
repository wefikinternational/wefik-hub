'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, HelpCircle, Lock } from 'lucide-react';
import { Progress, card } from '@/components/ui';
import { cn } from '@/lib/format';

/** The whole course beside the lesson: where you are, what is done and what is still closed. */
export default function LessonOutline({ data, lessonId }: { data: any; lessonId: string }) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const here = list.current?.querySelector<HTMLElement>('[aria-current]');
    if (list.current && here) list.current.scrollTop = here.offsetTop - list.current.offsetTop - 90;
  }, [lessonId, open]);

  const row = 'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-[14px] leading-snug';
  const quiz = (z: any) => {
    const inner = <>{z.passed ? <Check className="h-4 w-4 shrink-0 text-brand-600" aria-label="Passed" /> : z.locked ? <Lock className="h-4 w-4 shrink-0 text-fg-subtle" aria-label="Closed" /> : <HelpCircle className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />}<span className="min-w-0 flex-1">{z.lessonId ? 'Questions' : z.title}</span></>;
    return z.locked ? <span key={z.id} className={cn(row, 'text-fg-subtle', z.lessonId && 'pl-10')}>{inner}</span>
      : <Link key={z.id} href={`/quizzes/${z.id}`} className={cn(row, 'text-fg-muted hover:bg-surface-2', z.lessonId && 'pl-10')}>{inner}</Link>;
  };
  return (
    <aside className={cn(card, 'overflow-hidden lg:sticky lg:top-24')} aria-label="Lessons of this course">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-6 pb-4 pt-5 text-left lg:pointer-events-none">
        <span className="min-w-0 flex-1"><span className="block text-[18px] font-semibold tracking-[-0.012em] text-fg">Lessons</span><span className="mt-2 flex items-center gap-3"><Progress pct={data.totals.pct} /><span className="shrink-0 text-[13px] text-fg-muted">{data.totals.done} of {data.totals.total}</span></span></span>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-fg-subtle transition-transform lg:hidden', open && 'rotate-180')} aria-hidden />
      </button>
      <div ref={list} className={cn('max-h-[60vh] overflow-y-auto px-3 pb-4 lg:block lg:max-h-[calc(100vh-15rem)]', !open && 'hidden')}>
        {data.course.modules.map((m: any) => {
          const lessons = data.lessons.filter((l: any) => l.moduleId === m.id);
          return lessons.length > 0 && (
            <section key={m.id} className="mt-3 first:mt-0">
              <h3 className="px-3 pb-1 text-[13px] font-medium text-fg-muted">{m.title}</h3>
              {lessons.map((l: any) => {
                const here = l.id === lessonId, done = l.status === 'COMPLETED';
                const inner = <>
                  <span aria-hidden className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold', done ? 'area area-learning' : here ? 'bg-main text-on-main' : 'bg-surface-3 text-fg-muted')}>{done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : l.locked ? <Lock className="h-3 w-3" /> : data.lessons.indexOf(l) + 1}</span>
                  <span className="min-w-0 flex-1">{l.title}{l.locked && <span className="sr-only"> (closed)</span>}</span>
                </>;
                return (
                  <div key={l.id}>
                    {l.locked ? <span className={cn(row, 'text-fg-subtle')}>{inner}</span> : <Link href={`/lessons/${l.id}`} aria-current={here ? 'page' : undefined} className={cn(row, here ? 'bg-pick font-semibold text-on-pick' : 'text-fg-2 hover:bg-surface-2')}>{inner}</Link>}
                    {data.quizzes.filter((z: any) => z.lessonId === l.id).map(quiz)}
                  </div>
                );
              })}
            </section>
          );
        })}
        {data.quizzes.some((z: any) => !z.lessonId) && <section className="mt-3">{data.quizzes.filter((z: any) => !z.lessonId).map(quiz)}</section>}
      </div>
    </aside>
  );
}
