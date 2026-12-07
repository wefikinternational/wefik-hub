'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Database, Download, FileUp, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import NoPermission from '@/components/ui/NoPermission';
import api from '@/lib/api';
import {
  LearningTabs, Modal, btnGhost, btnPrimary, cardCls, errMsg, inputCls, labelCls, unwrap, useLearningAccess,
} from '@/components/learning/shared';
import QuestionEditor from '@/components/learning/QuestionEditor';

type Bank = {
  id: string; name: string; description: string | null; questionCount: number;
  usedBy: { id: string; title: string; count: number; course: { id: string; title: string } }[];
};

export default function QuestionBanksPage() {
  const access = useLearningAccess();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ bank?: Bank } | null>(null);
  const [questionsFor, setQuestionsFor] = useState<any>(null);
  const [importFor, setImportFor] = useState<Bank | null>(null);

  const banks = useQuery({
    queryKey: ['learning', 'banks'],
    queryFn: async () => (unwrap(await api.get('/learning/admin/question-banks')) ?? []) as Bank[],
    enabled: access.view,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['learning'] });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/learning/admin/question-banks/${id}`),
    onSuccess: () => { toast.success('Question bank deleted'); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const open = useMutation({
    mutationFn: async (id: string) => unwrap(await api.get(`/learning/admin/question-banks/${id}`)),
    onSuccess: (b) => setQuestionsFor({ id: b.id, title: b.name, questions: b.questions }),
    onError: (e) => toast.error(errMsg(e)),
  });

  if (access.loading) return <Topbar title="Question Bank" breadcrumb={['Learning']} />;
  if (!access.view) return (<div><Topbar title="Question Bank" breadcrumb={['Learning']} /><NoPermission action="view question banks" /></div>);

  return (
    <div>
      <Topbar title="Question Bank" breadcrumb={['Learning']} />
      <div className="p-4 md:p-6">
        <LearningTabs />
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p className="text-sm text-gray-500 max-w-2xl">
            Group questions by topic (e.g. “Fire safety”). A quiz or exam can then give each employee a different random set from a bank: set it in the course builder under Quiz settings.
          </p>
          {access.manage && <button className={btnPrimary} onClick={() => setEdit({})}><Plus className="w-4 h-4" /> New bank</button>}
        </div>
        {banks.isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : !banks.data?.length ? (
          <div className={`${cardCls} py-14 text-center`}>
            <Database className="w-10 h-10 mx-auto text-gray-300 mb-3" />
            <p className="font-semibold text-gray-700">No question banks</p>
          </div>
        ) : (
          <div className={`${cardCls} divide-y divide-gray-100`}>
            {banks.data.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-[240px]">
                  <p className="font-medium text-gray-900">{b.name}</p>
                  {b.description && <p className="text-sm text-gray-500">{b.description}</p>}
                  <p className="text-xs text-gray-400 mt-0.5">
                    {b.questionCount} question{b.questionCount === 1 ? '' : 's'}
                    {b.usedBy.length > 0 && (
                      <>
                        {' · used by '}
                        {b.usedBy.map((u, i) => (
                          <span key={u.id}>
                            {i > 0 && ', '}
                            <Link href={`/learning/courses/${u.course.id}`} className="text-brand-600 hover:underline">{u.course.title} → {u.title}</Link> ({u.count})
                          </span>
                        ))}
                      </>
                    )}
                  </p>
                </div>
                {access.manage && (
                  <>
                    <button className={btnGhost} disabled={open.isPending} onClick={() => open.mutate(b.id)}>Questions</button>
                    <button className={btnGhost} onClick={() => setImportFor(b)}><FileUp className="w-4 h-4" /> Import</button>
                    <button className="p-1.5 text-gray-400 hover:text-gray-700" aria-label={`Rename ${b.name}`} onClick={() => setEdit({ bank: b })}><Pencil className="w-4 h-4" /></button>
                    <button className="p-1.5 text-red-400 hover:text-red-600" aria-label={`Delete ${b.name}`}
                      onClick={() => confirm(`Delete question bank "${b.name}" and its ${b.questionCount} questions?`) && del.mutate(b.id)}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {importFor && <ImportModal bank={importFor} onClose={() => setImportFor(null)} onSaved={refresh} />}
      {edit && <BankModal bank={edit.bank} onClose={() => setEdit(null)} onSaved={refresh} />}
      {questionsFor && (
        <QuestionEditor
          quiz={questionsFor}
          allowEmpty
          savePath={`/learning/admin/question-banks/${questionsFor.id}/questions`}
          onClose={() => setQuestionsFor(null)}
          onSaved={() => { refresh(); setQuestionsFor(null); }}
        />
      )}
    </div>
  );
}

function BankModal({ bank, onClose, onSaved }: { bank?: Bank; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(bank?.name ?? '');
  const [description, setDescription] = useState(bank?.description ?? '');
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: description.trim() };
      return bank ? api.patch(`/learning/admin/question-banks/${bank.id}`, body) : api.post('/learning/admin/question-banks', body);
    },
    onSuccess: () => { toast.success('Question bank saved'); onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal title={bank ? 'Edit question bank' : 'New question bank'} onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      <button className={btnPrimary} disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>
        {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save
      </button>
    </>}>
      <div className="space-y-3">
        <div>
          <label className={labelCls} htmlFor="bank-name">Name</label>
          <input id="bank-name" className={inputCls} value={name} autoFocus maxLength={200} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="bank-desc">Description (optional)</label>
          <textarea id="bank-desc" rows={2} className={inputCls} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

const TEMPLATE = [
  'type,question,option a,option b,option c,option d,correct,points,explanation',
  'single,What colour is the fire exit sign?,Red,Green,Blue,,B,1,Green means the way out',
  'multi,Which extinguishers are safe on electrical fires?,Water,CO2,Dry powder,Foam,B;C,2,',
  'true/false,You should use the lift during a fire,,,,,false,1,',
  'short,What is the national emergency number?,,,,,112,1,',
].join('\r\n');

const TYPE_LABEL: Record<string, string> = { MCQ_SINGLE: 'Single choice', MCQ_MULTI: 'Multiple choice', TRUE_FALSE: 'True / false', SHORT: 'Short answer' };

type ImportResult = {
  valid: number; existing: number; total: number; replace: boolean; saved: boolean;
  errors: string[]; errorCount: number;
  preview: { row: number; type: string; text: string; options: { id: string; text: string }[]; correct: string[]; points: number }[];
};

function ImportModal({ bank, onClose, onSaved }: { bank: Bank; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [replace, setReplace] = useState(false);
  const [check, setCheck] = useState<ImportResult | null>(null);
  const send = async (dryRun: boolean) => {
    const fd = new FormData();
    fd.append('file', file!);
    fd.append('replace', String(replace));
    fd.append('dryRun', String(dryRun));
    return unwrap(await api.post(`/learning/admin/question-banks/${bank.id}/import`, fd)) as ImportResult;
  };
  const dry = useMutation({ mutationFn: () => send(true), onSuccess: setCheck, onError: (e) => toast.error(errMsg(e)) });
  const save = useMutation({
    mutationFn: () => send(false),
    onSuccess: (r) => { toast.success(`${r.valid} question${r.valid === 1 ? '' : 's'} imported`); onSaved(); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const template = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'question-bank-template.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const reset = () => setCheck(null);
  const ok = check && check.errorCount === 0 && check.valid > 0;

  return (
    <Modal title={`Import questions into “${bank.name}”`} onClose={onClose} footer={<>
      <button className={btnGhost} onClick={onClose}>Cancel</button>
      {ok ? (
        <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {replace ? 'Replace with' : 'Add'} {check!.valid} question{check!.valid === 1 ? '' : 's'}
        </button>
      ) : (
        <button className={btnPrimary} disabled={!file || dry.isPending} onClick={() => dry.mutate()}>
          {dry.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Check file
        </button>
      )}
    </>}>
      <div className="space-y-4 text-sm">
        <div className="rounded-md bg-gray-50 p-3 text-gray-600 space-y-1">
          <p>Upload a <b>.csv</b> or <b>.xlsx</b> file, one question per row (max 500). Columns: <i>type</i> (single, multi, true/false, short), <i>question</i>, <i>option a</i> to <i>option f</i>, <i>correct</i>, <i>points</i>, <i>explanation</i>.</p>
          <p><i>correct</i> is the option letter (B, or A;C for multi), true/false, or for short answers the accepted answers separated by |.</p>
          <button type="button" className="inline-flex items-center gap-1 text-brand-600 font-medium hover:underline" onClick={template}><Download className="w-4 h-4" /> Download template</button>
        </div>
        <div>
          <label className={labelCls} htmlFor="import-file">File</label>
          <input id="import-file" type="file" accept=".csv,.xlsx,.xls,text/csv" className="block w-full text-sm"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} />
        </div>
        <fieldset className="space-y-1">
          <legend className={labelCls}>What to do with the {bank.questionCount} question{bank.questionCount === 1 ? '' : 's'} already in the bank</legend>
          <label className="flex items-center gap-2"><input type="radio" name="mode" checked={!replace} onChange={() => { setReplace(false); reset(); }} /> Keep them and add the new ones</label>
          <label className="flex items-center gap-2"><input type="radio" name="mode" checked={replace} onChange={() => { setReplace(true); reset(); }} /> Replace them with the file</label>
        </fieldset>
        {check && (
          check.errorCount > 0 ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-3">
              <p className="font-medium text-red-700">Nothing can be imported yet: fix {check.errorCount} problem{check.errorCount === 1 ? '' : 's'} and choose the file again.</p>
              <ul className="mt-2 list-disc pl-5 text-red-700 max-h-40 overflow-y-auto">
                {check.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
              {check.errorCount > check.errors.length && <p className="text-xs text-red-600 mt-1">…and {check.errorCount - check.errors.length} more</p>}
            </div>
          ) : (
            <div className="rounded-md border border-green-200 bg-green-50 p-3">
              <p className="font-medium text-green-800">
                {check.valid} question{check.valid === 1 ? '' : 's'} ready. The bank will have {check.total} question{check.total === 1 ? '' : 's'}.
              </p>
              <ul className="mt-2 space-y-1.5">
                {check.preview.map((q) => (
                  <li key={q.row} className="text-gray-700">
                    <span className="text-xs text-gray-400">Row {q.row} · {TYPE_LABEL[q.type] ?? q.type} · {q.points} pt</span><br />
                    {q.text} <span className="text-green-700">→ {q.type === 'MCQ_SINGLE' || q.type === 'MCQ_MULTI'
                      ? q.correct.map((c) => q.options.find((o) => o.id === c)?.text ?? c).join(', ')
                      : q.correct.join(' / ')}</span>
                  </li>
                ))}
              </ul>
              {check.valid > check.preview.length && <p className="text-xs text-gray-500 mt-1">…and {check.valid - check.preview.length} more</p>}
            </div>
          )
        )}
      </div>
    </Modal>
  );
}
