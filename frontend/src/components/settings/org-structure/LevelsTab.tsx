'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Plus, Pencil, Trash2, X, Save, Layers } from 'lucide-react';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import { toast } from 'sonner';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';

function LevelModal({ level, onClose }: any) {
  const [name, setName] = useState(level?.name || '');
  const [code, setCode] = useState(level?.code || '');
  const [rank, setRank] = useState(level?.rank || 1);
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: (data: any) => level?.id ? api.patch(`/levels/${level.id}`, data) : api.post('/levels', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['levels'] });
      toast.success(level?.id ? 'Level updated successfully' : 'Level created successfully');
      onClose();
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error saving level'),
  });

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
      <div className="bg-surface rounded-md w-full max-w-[420px] overflow-hidden flex flex-col border border-line shadow-xs">
        {/* Header */}
        <div className="relative bg-gradient-to-r from-brand-50/80 via-surface to-brand-50/30 px-6 py-5 border-b border-line flex items-start justify-between">
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 bg-surface rounded-full flex items-center justify-center shadow-sm border border-brand-100/50">
              <Layers className="w-6 h-6 text-brand-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-fg">{level?.id ? 'Edit Level' : 'New Level'}</h2>
              <p className="text-xs text-fg-muted font-medium mt-0.5">Manage your organization's hierarchy</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 bg-surface hover:bg-surface-2 rounded-full border border-line shadow-sm text-fg-muted transition-colors z-10 relative">
            <X className="w-4 h-4" />
          </button>

          <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none">
            <svg width="120" height="60" viewBox="0 0 120 60" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 60C0 60 20 40 40 40C60 40 80 20 100 20C120 20 120 0 120 0V60H0Z" fill="currentColor" className="text-brand-300" />
            </svg>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          <div>
            <div className="mb-1.5">
              <label className="block text-[13px] font-semibold text-fg-2">Code *</label>
              <p className="text-xs text-fg-muted font-medium">Internal identifier for this level</p>
            </div>
            <Input value={code} onChange={e => setCode(e.target.value)} placeholder="e.g. L1" className="border-line-strong" />
          </div>

          <div>
            <div className="mb-1.5">
              <label className="block text-[13px] font-semibold text-fg-2">Name *</label>
              <p className="text-xs text-fg-muted font-medium">Display name for this level</p>
            </div>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Junior" className="border-line-strong" />
          </div>

          <div>
            <div className="mb-1.5">
              <label className="block text-[13px] font-semibold text-fg-2">Rank *</label>
              <p className="text-xs text-fg-muted font-medium">Numeric order (1 is lowest)</p>
            </div>
            <Input type="number" min={1} value={rank} onChange={e => setRank(+e.target.value)} className="border-line-strong" />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-line flex gap-3 justify-end bg-surface-2/50">
          <button
            onClick={onClose}
            className="px-5 py-2 cursor-pointer font-semibold border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-3 transition-colors bg-surface shadow-sm"
          >
            Cancel
          </button>
          <Button
            onClick={() => mutation.mutate({ name, code, rank: Number(rank) })}
            disabled={!name || !code || !rank || mutation.isPending}
            label={mutation.isPending ? 'Saving…' : (level?.id ? 'Save Changes' : 'Create Level')}
            icon={!mutation.isPending && <Save className="w-4 h-4" />}
            className="text-white px-5 py-2 font-semibold shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}

export default function LevelsTab() {
  const { user } = useAuth();
  const [modal, setModal] = useState<any>(null);
  const [levelToDelete, setLevelToDelete] = useState<any>(null);
  const qc = useQueryClient();
  const canEdit = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? '');

  const { data: levels, isLoading } = useQuery({
    queryKey: ['levels'],
    queryFn: () => api.get('/levels').then(r => r.data.data || r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/levels/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['levels'] });
      toast.success('Level deleted successfully');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Cannot delete level'),
  });

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4 sm:mb-5">
          <Button
            onClick={() => setModal({})}
            label="Add Level"
            icon={<Plus className="w-4 h-4" />}
            className="py-2 text-white"
          />
        </div>
      )}

      {isLoading ? (
        <div className="animate-pulse space-y-3">
          {[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-surface-3 rounded-lg" />)}
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-lg overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="min-w-full divide-y divide-line">
              <thead className="bg-surface-2">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Rank</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Code</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Name</th>
                  {canEdit && <th className="px-6 py-3 text-right text-xs font-medium text-fg-muted uppercase tracking-wider">Actions</th>}
                </tr>
              </thead>
              <tbody className="bg-surface divide-y divide-line">
                {levels?.map((lvl: any) => (
                  <tr key={lvl.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-fg-muted">{lvl.rank}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-fg">{lvl.code}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-fg-muted">{lvl.name}</td>
                    {canEdit && (
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button onClick={() => setModal(lvl)} className="text-brand-600 hover:text-brand-900 mr-4">Edit</button>
                        <button onClick={() => setLevelToDelete(lvl)} className="text-red-600 hover:text-red-900">Delete</button>
                      </td>
                    )}
                  </tr>
                ))}
                {!levels?.length && (
                  <tr>
                    <td colSpan={canEdit ? 4 : 3} className="px-6 py-8 text-center text-fg-muted text-sm">
                      No levels configured yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal !== null && <LevelModal level={Object.keys(modal).length ? modal : null} onClose={() => setModal(null)} />}

      <ConfirmAlertModal
        isOpen={!!levelToDelete}
        title="Delete Level"
        message={`Are you sure you want to delete the level "${levelToDelete?.name}"? This action cannot be undone.`}
        icon={<Trash2 className="w-6 h-6 text-red-500" />}
        confirmText="Delete"
        onConfirm={() => {
          deleteMutation.mutate(levelToDelete.id);
          setLevelToDelete(null);
        }}
        onCancel={() => setLevelToDelete(null)}
      />
    </div>
  );
}
