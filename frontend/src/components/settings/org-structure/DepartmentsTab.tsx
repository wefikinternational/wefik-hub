'use client';
import Textarea from '@/components/ui/Textarea';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Building2, Plus, Pencil, Trash2, Users, X, Save } from 'lucide-react';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import Select from '@/components/ui/Select';
import { toast } from 'sonner';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';

function DeptModal({ dept, onClose, departmentsList }: any) {
  const [name, setName] = useState(dept?.name || '');
  const [code, setCode] = useState(dept?.code || '');
  const [costCenter, setCostCenter] = useState(dept?.costCenter || '');
  const [parentId, setParentId] = useState(dept?.parentId || '');
  const [description, setDescription] = useState(dept?.description || '');
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: (data: any) => dept?.id ? api.patch(`/departments/${dept.id}`, data) : api.post('/departments', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['departments'] });
      toast.success(dept?.id ? 'Department updated successfully' : 'Department created successfully');
      onClose();
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error saving department'),
  });

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
      <div className="bg-surface rounded-md w-full max-w-[520px] overflow-hidden flex flex-col max-h-[90vh] border border-line shadow-xs">
        {/* Header */}
        <div className="relative bg-gradient-to-r from-brand-50/80 via-surface to-brand-50/30 px-6 py-5 border-b border-line flex items-start justify-between">
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 bg-surface rounded-full flex items-center justify-center shadow-sm border border-brand-100/50">
              <Building2 className="w-6 h-6 text-brand-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-fg">{dept?.id ? 'Edit Department' : 'New Department'}</h2>
              <p className="text-xs text-fg-muted font-medium mt-0.5">Manage your organization's units</p>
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
        <div className="p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Name *</label>
              <Input value={name} onChange={e => setName(e.target.value)} className="border-line-strong" />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Code</label>
              <Input value={code} onChange={e => setCode(e.target.value)} placeholder="e.g. ENG" className="border-line-strong" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="col-span-2">
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Cost Center</label>
              <Input value={costCenter} onChange={e => setCostCenter(e.target.value)} placeholder="e.g. CC-ENG-01" className="border-line-strong" />
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Parent Department</label>
            <Select
              value={parentId}
              onChange={setParentId}
              options={departmentsList.filter((d: any) => d.id !== dept?.id).map((d: any) => ({ value: d.id, label: d.name }))}
              placeholder="None (Top Level)"
              className="w-full"
            />
          </div>
          <div>
            <div className="mb-1.5">
              <label className="block text-[13px] font-semibold text-fg-2">Description</label>
              <p className="text-xs text-fg-muted font-medium">Add a short description for this department</p>
            </div>
            <div className="relative">
              <Textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={3}
                className="resize-none border-line-strong text-sm pb-6"
                placeholder="e.g. Responsible for software development and engineering operations..."
                maxLength={250}
              />
              <span className="absolute bottom-2 right-3 text-[10px] font-medium text-fg-subtle">
                {description.length}/250
              </span>
            </div>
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
            onClick={() => mutation.mutate({
              name,
              code: code || undefined,
              costCenter: costCenter || undefined,
              parentId: parentId || undefined,
              description: description || undefined
            })}
            disabled={!name || mutation.isPending}
            label={mutation.isPending ? 'Saving…' : (dept?.id ? 'Save Changes' : 'Create Department')}
            icon={!mutation.isPending && <Save className="w-4 h-4" />}
            className="text-white px-5 py-2 font-semibold shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}

export default function DepartmentsTab() {
  const { user } = useAuth();
  const [modal, setModal] = useState<any>(null);
  const [deptToDelete, setDeptToDelete] = useState<any>(null);
  const qc = useQueryClient();
  const canEdit = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? '');

  const { data: departments, isLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.get('/departments').then(r => r.data.data || r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/departments/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['departments'] });
      toast.success('Department deleted successfully');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Cannot delete department'),
  });

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4 sm:mb-5">
          <Button
            onClick={() => setModal({})}
            label="Add Department"
            icon={<Plus className="w-4 h-4" />}
            className="py-2 text-white"
          />
        </div>
      )}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <div key={i} className="h-28 bg-surface-3 rounded-xl animate-pulse" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments?.map((d: any) => (
            <div key={d.id} className="bg-surface rounded-xl border border-line p-5 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="w-10 h-10 bg-brand-50 rounded-lg flex items-center justify-center text-brand-600 font-semibold text-sm">
                  {d.code || <Building2 className="w-5 h-5" />}
                </div>
                {canEdit && (
                  <div className="flex gap-1">
                    <button onClick={() => setModal(d)} className="p-1.5 hover:bg-surface-3 rounded-lg text-fg-subtle hover:text-fg-2 transition-colors">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setDeptToDelete(d)}
                      className="p-1.5 hover:bg-red-50 rounded-lg text-fg-subtle hover:text-red-500 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <h3 className="font-semibold text-fg mt-3">{d.name}</h3>
              {d.description && (
                <p className="text-xs text-fg-muted mt-1 line-clamp-2" title={d.description}>
                  {d.description}
                </p>
              )}

              <div className="mt-4 space-y-2 bg-surface-2 rounded-md p-2.5 border border-line">
                <div className="text-xs text-fg-2 flex justify-between">
                  <span className="text-fg-subtle font-medium">Parent:</span>
                  <span className={d.parent ? 'font-medium' : 'text-fg-subtle'}>{d.parent?.name || '-'}</span>
                </div>

                <div className="text-xs text-fg-2 flex justify-between">
                  <span className="text-fg-subtle font-medium">Cost Center:</span>
                  <span className={d.costCenter ? 'font-medium' : 'text-fg-subtle'}>{d.costCenter || '-'}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 mt-4 pt-3 border-t border-line text-xs font-medium text-fg-2">
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-brand-500" />
                  <span>{d._count?.employees ?? 0} {d._count?.employees === 1 ? 'employee' : 'employees'}</span>
                </div>
                {d.code && (
                  <span className="bg-surface-3 text-fg-muted px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold">
                    CODE: {d.code}
                  </span>
                )}
              </div>
            </div>
          ))}
          {!departments?.length && (
            <div className="col-span-3 text-center py-16 text-fg-subtle">
              <Building2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>No departments yet.</p>
            </div>
          )}
        </div>
      )}
      {modal !== null && <DeptModal dept={Object.keys(modal).length ? modal : null} departmentsList={departments || []} onClose={() => setModal(null)} />}

      <ConfirmAlertModal
        isOpen={!!deptToDelete}
        title="Delete Department"
        message={`Are you sure you want to delete the department "${deptToDelete?.name}"? This action cannot be undone.`}
        icon={<Trash2 className="w-6 h-6 text-red-500" />}
        confirmText="Delete"
        onConfirm={() => {
          deleteMutation.mutate(deptToDelete.id);
          setDeptToDelete(null);
        }}
        onCancel={() => setDeptToDelete(null)}
      />
    </div>
  );
}
