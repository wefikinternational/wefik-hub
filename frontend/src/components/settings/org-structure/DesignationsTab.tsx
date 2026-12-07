'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Plus, Pencil, Trash2, X, Save, Users, Briefcase, FileText } from 'lucide-react';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import Textarea from '@/components/ui/Textarea';
import Select from '@/components/ui/Select';
import MultiSelect from '@/components/ui/MultiSelect';
import { ConfirmAlertModal } from '@/components/modal/ConfirmAlert';
import { toast } from 'sonner';

function DesigModal({ desig, levels, departments, onClose }: any) {
    const [name, setName] = useState(desig?.name || '');
    const [levelId, setLevelId] = useState(desig?.levelId || '');
    const [track, setTrack] = useState(desig?.track || '');

    const [isPeopleManager, setIsPeopleManager] = useState(desig?.isPeopleManager || false);
    const [description, setDescription] = useState(desig?.description || '');
    const [minCtc, setMinCtc] = useState(desig?.minCtc || '');
    const [maxCtc, setMaxCtc] = useState(desig?.maxCtc || '');
    const [departmentIds, setDepartmentIds] = useState<string[]>(desig?.departments?.map((d: any) => d.departmentId) || []);
    const qc = useQueryClient();

    const mutation = useMutation({
        mutationFn: (data: any) => desig?.id ? api.patch(`/designations/${desig.id}`, data) : api.post('/designations', data),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['designations'] }); onClose(); },
        onError: (e: any) => alert(e.response?.data?.message || 'Error saving designation'),
    });

    const tracks = ['IC', 'MANAGEMENT', 'SUPPORT'];


    return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
      <div className="bg-surface rounded-md w-full max-w-[520px] overflow-hidden flex flex-col max-h-[90vh] border border-line shadow-xs">
        {/* Header */}
        <div className="relative bg-gradient-to-r from-brand-50/80 via-surface to-brand-50/30 px-6 py-5 border-b border-line flex items-start justify-between">
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 bg-surface rounded-full flex items-center justify-center shadow-sm border border-brand-100/50">
              <Briefcase className="w-6 h-6 text-brand-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-fg">{desig?.id ? 'Edit Designation' : 'New Designation'}</h2>
              <p className="text-xs text-fg-muted font-medium mt-0.5">{desig?.id ? 'Update the details for this role' : 'Create a new role in your organization'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 bg-surface hover:bg-surface-2 rounded-full border border-line shadow-sm text-fg-muted transition-colors z-10 relative">
            <X className="w-4 h-4" />
          </button>

          {/* Subtle background decoration (optional) */}
          <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none">
            <svg width="120" height="60" viewBox="0 0 120 60" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 60C0 60 20 40 40 40C60 40 80 20 100 20C120 20 120 0 120 0V60H0Z" fill="currentColor" className="text-brand-300" />
            </svg>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
                    <div>
                        <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Job Title *</label>
                        <div className="relative">
                            <Input
                                value={name}
                                onChange={e => setName(e.target.value)}
                                placeholder="e.g. Senior Frontend Developer"
                                className="pr-10 border-line-strong focus:border-brand-500"
                            />
                            <FileText className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div>
                            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Grade Level</label>
                            <Select
                                value={levelId}
                                onChange={setLevelId}
                                options={levels.map((lvl: any) => ({ value: lvl.id, label: `${lvl.code} - ${lvl.name}` }))}
                                placeholder="Select grade level"
                                className="w-full"
                            />
                        </div>
                        <div>
                            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Track</label>
                            <Select
                                value={track}
                                onChange={setTrack}
                                options={tracks.map(t => ({ value: t, label: t }))}
                                placeholder="Select track"
                                className="w-full"
                            />
                        </div>
                    </div>

                    <div className="flex items-start mt-2">
                        <label className="flex items-start gap-3 cursor-pointer group">
                            <div className="relative flex items-center justify-center mt-0.5">
                                <input
                                    type="checkbox"
                                    checked={isPeopleManager}
                                    onChange={e => setIsPeopleManager(e.target.checked)}
                                    className="peer appearance-none w-4 h-4 border border-line-strong rounded bg-surface checked:bg-brand-500 checked:border-brand-500 transition-all cursor-pointer focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
                                />
                                <svg className="absolute w-3 h-3 text-white opacity-0 peer-checked:opacity-100 pointer-events-none" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M2.5 7L5.5 10L11.5 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[13px] font-semibold text-fg-2">Is People Manager</span>
                                <span className="text-xs text-fg-muted font-medium">This role will manage other employees</span>
                            </div>
                        </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div>
                            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Min Salary (₹)</label>
                            <Input type="number" value={minCtc} onChange={(e: any) => setMinCtc(e.target.value)} placeholder="e.g. 500000" className="border-line-strong" />
                        </div>
                        <div>
                            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Max Salary (₹)</label>
                            <Input type="number" value={maxCtc} onChange={(e: any) => setMaxCtc(e.target.value)} placeholder="e.g. 1000000" className="border-line-strong" />
                        </div>
                    </div>

                    <div>
                        <div className="mb-1.5">
                            <label className="block text-[13px] font-semibold text-fg-2">Mapped Departments *</label>
                            <p className="text-xs text-fg-muted font-medium">Select one or more departments</p>
                        </div>
                        <MultiSelect
                            value={departmentIds}
                            onChange={setDepartmentIds}
                            options={departments.map((d: any) => ({ value: d.id, label: d.name }))}
                            placeholder="Select departments..."
                        />
                    </div>

                    <div>
                        <div className="mb-1.5">
                            <label className="block text-[13px] font-semibold text-fg-2">Description</label>
                            <p className="text-xs text-fg-muted font-medium">Add a short description for this designation</p>
                        </div>
                        <div className="relative">
                            <Textarea
                                value={description}
                                onChange={e => setDescription(e.target.value)}
                                rows={3}
                                className="resize-none border-line-strong text-sm pb-6"
                                placeholder="e.g. Responsible for leading the engineering team and delivering high-quality solutions..."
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
                        onClick={() => {
                            if (!name.trim()) {
                                toast.error('Job Title is required');
                                return;
                            }
                            if (departmentIds.length === 0) {
                                toast.error('At least one department must be selected');
                                return;
                            }
                            if (minCtc && maxCtc && Number(minCtc) > Number(maxCtc)) {
                                toast.error('Minimum salary cannot be greater than maximum salary');
                                return;
                            }
                            mutation.mutate({
                                name,
                                levelId: levelId || undefined,
                                track: track || undefined,
                                isPeopleManager,
                                description: description || undefined,
                                minCtc: minCtc ? Number(minCtc) : null,
                                maxCtc: maxCtc ? Number(maxCtc) : null,
                                departmentIds: departmentIds
                            });
                        }}
                        disabled={mutation.isPending}
                        label={mutation.isPending ? 'Saving…' : (desig?.id ? 'Save Changes' : 'Create Designation')}
                        icon={!mutation.isPending && <Save className="w-4 h-4" />}
                        className="text-white px-5 py-2 font-semibold shadow-sm"
                    />
                </div>
            </div>
        </div>
    );
}

export default function DesignationsTab() {
    const { user } = useAuth();
    const [modal, setModal] = useState<any>(null);
    const [designationToDelete, setDesignationToDelete] = useState<any>(null);
    const qc = useQueryClient();
    const canEdit = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? '');

    const { data: designations, isLoading: isLoadingDesig } = useQuery({
        queryKey: ['designations'],
        queryFn: () => api.get('/designations').then(r => r.data.data || r.data),
    });

    const { data: levels, isLoading: isLoadingLevels } = useQuery({
        queryKey: ['levels'],
        queryFn: () => api.get('/levels').then(r => r.data.data || r.data),
    });

    const { data: departments, isLoading: isLoadingDepts } = useQuery({
        queryKey: ['departments'],
        queryFn: () => api.get('/departments').then(r => r.data.data || r.data),
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/designations/${id}`),
        onSuccess: () => {
            toast.success('Designation deleted successfully');
            qc.invalidateQueries({ queryKey: ['designations'] });
        },
        onError: (e: any) => toast.error(e.response?.data?.message || 'Cannot delete'),
    });

    const isLoading = isLoadingDesig || isLoadingLevels || isLoadingDepts;

    return (
        <div>
            {canEdit && (
                <div className="flex justify-end mb-4 sm:mb-5">
                    <Button
                        onClick={() => setModal({})}
                        label="Add Designation"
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
                <>
                    {/* Mobile View */}
                    <div className="block md:hidden space-y-4">
                        {designations?.map((desig: any) => (
                            <div key={desig.id} className="bg-surface border border-line rounded-lg p-4">
                                <div className="flex justify-between items-start mb-3">
                                    <div>
                                        <h3 className="text-[15px]  font-medium text-fg">{desig.name}</h3>
                                        {desig.description && <p className="text-xs text-fg-muted mt-1 line-clamp-2">{desig.description}</p>}
                                    </div>
                                    {canEdit && (
                                        <div className="flex gap-2">
                                            <button onClick={() => setModal(desig)} className="text-brand-600 hover:text-brand-900 p-1.5 bg-surface-2 hover:bg-surface-3 rounded-lg transition-colors">
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => setDesignationToDelete(desig)} className="text-red-600 hover:text-red-900 p-1.5 bg-red-50 hover:bg-red-100 rounded-lg transition-colors">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm mt-4 pt-4 border-t border-line">
                                    <div>
                                        <div className="text-xs text-fg-muted mb-1">Level</div>
                                        <div>
                                            {desig.level ? (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                                    {desig.level.code}
                                                </span>
                                            ) : <span className="text-fg-subtle">-</span>}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-fg-muted mb-1">Track</div>
                                        <div className="text-fg font-medium">{desig.track || '-'}</div>
                                    </div>
                                    <div className="col-span-2">
                                        <div className="text-xs text-fg-muted mb-1">Salary Band</div>
                                        <div className="text-fg font-medium">
                                            {desig.minCtc && desig.maxCtc
                                                ? `₹${Intl.NumberFormat('en-IN').format(desig.minCtc)} - ₹${Intl.NumberFormat('en-IN').format(desig.maxCtc)}`
                                                : desig.minCtc
                                                    ? `Min ₹${Intl.NumberFormat('en-IN').format(desig.minCtc)}`
                                                    : desig.maxCtc
                                                        ? `Max ₹${Intl.NumberFormat('en-IN').format(desig.maxCtc)}`
                                                        : <span className="text-fg-subtle">Not Set</span>}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-fg-muted mb-1">Manager</div>
                                        <div>
                                            {desig.isPeopleManager ? (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                                    Yes
                                                </span>
                                            ) : (
                                                <span className="text-fg-subtle">No</span>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-fg-muted mb-1">Employees</div>
                                        <div className="flex items-center gap-1.5 text-fg font-medium">
                                            <Users className="w-3.5 h-3.5 text-fg-muted" />{desig._count?.employees ?? 0}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {!designations?.length && (
                            <div className="bg-surface border border-line rounded-lg p-6 text-center text-fg-muted text-sm">
                                No designations configured yet.
                            </div>
                        )}
                    </div>

                    {/* Desktop View */}
                    <div className="hidden md:block bg-surface border border-line rounded-lg overflow-hidden">
                        <div className="overflow-x-auto custom-scrollbar">
                            <table className="min-w-full divide-y divide-line">
                                <thead className="bg-surface-2">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Job Title</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-fg-muted uppercase tracking-wider">Level</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Track</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-fg-muted uppercase tracking-wider">Salary Band</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-fg-muted uppercase tracking-wider">Manager</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-fg-muted uppercase tracking-wider">Employees</th>
                                        {canEdit && <th className="px-6 py-3 text-right text-xs font-medium text-fg-muted uppercase tracking-wider">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="bg-surface divide-y divide-line">
                                    {designations?.map((desig: any) => (
                                        <tr key={desig.id}>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <div className="text-sm font-medium text-fg">{desig.name}</div>
                                                {desig.description && <div className="text-xs text-fg-muted max-w-[200px] truncate">{desig.description}</div>}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-center">
                                                {desig.level ? (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                        {desig.level.code}
                                                    </span>
                                                ) : <span className="text-fg-subtle text-xs">-</span>}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <div className="text-sm text-fg">{desig.track || '-'}</div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <div className="text-sm text-fg">
                                                    {desig.minCtc && desig.maxCtc
                                                        ? `₹${Intl.NumberFormat('en-IN').format(desig.minCtc)} - ₹${Intl.NumberFormat('en-IN').format(desig.maxCtc)}`
                                                        : desig.minCtc
                                                            ? `Min ₹${Intl.NumberFormat('en-IN').format(desig.minCtc)}`
                                                            : desig.maxCtc
                                                                ? `Max ₹${Intl.NumberFormat('en-IN').format(desig.maxCtc)}`
                                                                : <span className="text-fg-subtle text-xs">Not Set</span>}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-center">
                                                {desig.isPeopleManager ? (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                                        Yes
                                                    </span>
                                                ) : (
                                                    <span className="text-fg-subtle text-xs">No</span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-fg-muted">
                                                <div className="flex items-center justify-center gap-1.5">
                                                    <Users className="w-3.5 h-3.5" />{desig._count?.employees ?? 0}
                                                </div>
                                            </td>
                                            {canEdit && (
                                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                    <button onClick={() => setModal(desig)} className="text-brand-600 hover:text-brand-900 mr-4">Edit</button>
                                                    <button onClick={() => setDesignationToDelete(desig)} className="text-red-600 hover:text-red-900">Delete</button>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                    {!designations?.length && (
                                        <tr>
                                            <td colSpan={canEdit ? 7 : 6} className="px-6 py-8 text-center text-fg-muted text-sm">
                                                No designations configured yet.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            {modal && <DesigModal desig={modal} levels={levels || []} departments={departments || []} onClose={() => setModal(null)} />}

            <ConfirmAlertModal
                isOpen={!!designationToDelete}
                title="Delete Designation"
                message={`Are you sure you want to delete the designation "${designationToDelete?.name}"? This action cannot be undone.`}
                icon={<Trash2 className="w-6 h-6 text-red-500" />}
                confirmText="Delete"
                onConfirm={() => {
                    deleteMutation.mutate(designationToDelete.id);
                    setDesignationToDelete(null);
                }}
                onCancel={() => setDesignationToDelete(null)}
            />
        </div>
    );
}
