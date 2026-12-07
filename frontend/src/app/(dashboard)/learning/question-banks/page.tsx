'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Database, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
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
