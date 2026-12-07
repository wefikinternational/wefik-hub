'use client';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import api from '@/lib/api';
import { Modal, btnGhost, btnPrimary, errMsg, inputCls, labelCls } from './shared';

type Opt = { id: string; text: string };
type Q = { type: string; text: string; options: Opt[]; correct: string[]; points: number; explanation: string };

const QTYPES = [
  { value: 'MCQ_SINGLE', label: 'Multiple choice — one answer' },
  { value: 'MCQ_MULTI', label: 'Multiple choice — several answers' },
  { value: 'TRUE_FALSE', label: 'True / False' },
  { value: 'SHORT', label: 'Short answer (exact match)' },
];

const newId = () => Math.random().toString(36).slice(2, 8);
const blank = (): Q => ({
  type: 'MCQ_SINGLE', text: '', options: [{ id: newId(), text: '' }, { id: newId(), text: '' }], correct: [], points: 1, explanation: '',
});

export default function QuestionEditor({
  quiz,
  readOnly,
  onClose,
  onSaved,
  savePath,
  allowEmpty,
}: {
  quiz: { id: string; title: string; questions: any[] };
  /** Defaults to the quiz's questions; a question bank passes its own. */
  savePath?: string;
  /** Start with no question (an exam that only draws from banks). */
  allowEmpty?: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [qs, setQs] = useState<Q[]>(
    quiz.questions.length
      ? quiz.questions.map((q) => ({
          type: q.type, text: q.text, options: q.options ?? [], correct: (q.correct ?? []).map(String),
          points: q.points ?? 1, explanation: q.explanation ?? '',
        }))
      : allowEmpty ? [] : [blank()],
  );
  const set = (i: number, patch: Partial<Q>) => setQs((all) => all.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  const save = useMutation({
    mutationFn: () =>
      api.post(savePath ?? `/learning/admin/quizzes/${quiz.id}/questions`, {
        questions: qs.map((q) => ({
          type: q.type,
          text: q.text,
          options: q.type === 'MCQ_SINGLE' || q.type === 'MCQ_MULTI' ? q.options : undefined,
          correct: q.type === 'SHORT' ? q.correct.map((c) => c.trim()).filter(Boolean) : q.correct,
          points: q.points,
          explanation: q.explanation || undefined,
        })),
      }),
    onSuccess: () => { toast.success('Questions saved'); onSaved(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const changeType = (i: number, type: string) => {
    const q = qs[i];
    if (type === 'TRUE_FALSE') set(i, { type, correct: ['true'] });
    else if (type === 'SHORT') set(i, { type, correct: [''] });
    else set(i, { type, options: q.options.length >= 2 ? q.options : blank().options, correct: type === 'MCQ_SINGLE' ? q.correct.slice(0, 1) : q.correct.filter((c) => q.options.some((o) => o.id === c)) });
  };

  const moveQ = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= qs.length) return;
    const copy = [...qs];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setQs(copy);
  };

  return (
    <Modal
      title={`Questions — ${quiz.title}`}
      wide
      onClose={onClose}
      footer={
        readOnly ? <button className={btnGhost} onClick={onClose}>Close</button> : (
          <>
            <span className="mr-auto text-xs text-gray-500 self-center">Saving replaces all questions. Past attempts keep their score.</span>
            <button className={btnGhost} onClick={onClose}>Cancel</button>
            <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
              {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save {qs.length} questions
            </button>
          </>
        )
      }
    >
      <fieldset disabled={readOnly} className="space-y-4">
        {qs.map((q, i) => (
          <div key={i} className="border border-gray-200 rounded-lg p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-bold text-gray-400">Q{i + 1}</span>
              <select className={`${inputCls} w-auto text-xs py-1`} value={q.type} onChange={(e) => changeType(i, e.target.value)}>
                {QTYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <label className="text-xs text-gray-500 ml-auto">Points</label>
              <input type="number" min={0} max={100} className={`${inputCls} w-16 text-xs py-1`} value={q.points} onChange={(e) => set(i, { points: Number(e.target.value) })} />
              {!readOnly && (
                <>
                  <button type="button" className="p-1 text-gray-400 hover:text-gray-700" onClick={() => moveQ(i, -1)} aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" className="p-1 text-gray-400 hover:text-gray-700" onClick={() => moveQ(i, 1)} aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" className="p-1 text-red-400 hover:text-red-600" onClick={() => setQs(qs.filter((_, j) => j !== i))} aria-label="Delete question"><Trash2 className="w-3.5 h-3.5" /></button>
                </>
              )}
            </div>
            <textarea rows={2} className={inputCls} placeholder="Question" value={q.text} onChange={(e) => set(i, { text: e.target.value })} />

            {(q.type === 'MCQ_SINGLE' || q.type === 'MCQ_MULTI') && (
              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] text-gray-500">Tick the correct {q.type === 'MCQ_SINGLE' ? 'option' : 'options'}.</p>
                {q.options.map((o, oi) => (
                  <div key={o.id} className="flex items-center gap-2">
                    <input
                      type={q.type === 'MCQ_SINGLE' ? 'radio' : 'checkbox'}
                      name={`q${i}`}
                      checked={q.correct.includes(o.id)}
                      onChange={(e) =>
                        set(i, {
                          correct: q.type === 'MCQ_SINGLE' ? [o.id] : e.target.checked ? [...q.correct, o.id] : q.correct.filter((c) => c !== o.id),
                        })
                      }
                    />
                    <input
                      className={`${inputCls} py-1.5`}
                      placeholder={`Option ${oi + 1}`}
                      value={o.text}
                      onChange={(e) => set(i, { options: q.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })}
                    />
                    {!readOnly && q.options.length > 2 && (
                      <button type="button" className="p-1 text-gray-400 hover:text-red-500" onClick={() => set(i, { options: q.options.filter((x) => x.id !== o.id), correct: q.correct.filter((c) => c !== o.id) })} aria-label="Remove option">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {!readOnly && q.options.length < 10 && (
                  <button type="button" className="text-xs text-brand-600 font-medium" onClick={() => set(i, { options: [...q.options, { id: newId(), text: '' }] })}>+ Option</button>
                )}
              </div>
            )}

            {q.type === 'TRUE_FALSE' && (
              <div className="mt-2 flex gap-4 text-sm">
                {['true', 'false'].map((v) => (
                  <label key={v} className="flex items-center gap-1.5">
                    <input type="radio" name={`tf${i}`} checked={q.correct[0] === v} onChange={() => set(i, { correct: [v] })} /> {v === 'true' ? 'True' : 'False'}
                  </label>
                ))}
              </div>
            )}

            {q.type === 'SHORT' && (
              <div className="mt-2">
                <label className={labelCls}>Accepted answers (one per line, case-insensitive)</label>
                <textarea rows={2} className={inputCls} value={q.correct.join('\n')} onChange={(e) => set(i, { correct: e.target.value.split('\n') })} />
              </div>
            )}

            <input className={`${inputCls} mt-2 text-xs`} placeholder="Explanation shown after submitting (optional)" value={q.explanation} onChange={(e) => set(i, { explanation: e.target.value })} />
          </div>
        ))}
        {!readOnly && (
          <button type="button" className={btnGhost} onClick={() => setQs([...qs, blank()])}><Plus className="w-4 h-4" /> Add question</button>
        )}
      </fieldset>
    </Modal>
  );
}
