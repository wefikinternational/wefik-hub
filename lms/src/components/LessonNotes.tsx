'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { Panel, input } from '@/components/ui';
import api from '@/lib/api';

/** The learner's own notes. They save themselves shortly after typing stops, and when the page is left. */
export default function LessonNotes({ lessonId, start }: { lessonId: string; start: string }) {
  const qc = useQueryClient();
  const [text, setText] = useState(start);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const now = useRef(start);
  const saved = useRef(start);

  const save = useCallback(async () => {
    const t = now.current;
    if (t === saved.current) return;
    setState('saving');
    try {
      await api.put(`/learning/me/lessons/${lessonId}/note`, { text: t });
      saved.current = t;
      qc.setQueryData(['lesson', lessonId], (o: any) => (o ? { ...o, note: t } : o));
      qc.invalidateQueries({ queryKey: ['notes'] });
      setState(now.current === t ? 'saved' : 'saving');
    } catch { setState('failed'); }
  }, [lessonId, qc]);

  useEffect(() => {
    if (text === saved.current) return;
    const t = setTimeout(save, 900);
    return () => clearTimeout(t);
  }, [text, save]);
  useEffect(() => () => { void save(); }, [save]);

  return (
    <Panel className="mt-8" title="Your notes" action={<Link href="/notes" className="text-[14px] font-medium text-brand-600 hover:underline">All my notes</Link>}>
      <textarea aria-label="Your notes on this lesson" className={input} rows={4} maxLength={20000} value={text} placeholder="Write down what you want to remember"
        onChange={(e) => { now.current = e.target.value; setText(e.target.value); setState('saving'); }} onBlur={() => void save()} />
      <p className="mt-2 text-[14px] text-fg-muted" role="status">
        {state === 'failed' ? <span className="text-red-600">Not saved. <button className="font-medium underline" onClick={() => void save()}>Try again</button></span> : state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : 'Only you can read these.'}
      </p>
    </Panel>
  );
}
