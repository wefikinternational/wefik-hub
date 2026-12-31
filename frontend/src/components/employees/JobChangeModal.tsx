import { useState, useEffect } from 'react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { X, Briefcase, Calendar, MapPin, User, Save, Star, Building2, BarChart2, UserPlus, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/common/Button';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Select from '@/components/ui/Select';

export default function JobChangeModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [emp, setEmp] = useState<any>(null);
  const qc = useQueryClient();

  const [reason, setReason] = useState('PROMOTION');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [departmentId, setDepartmentId] = useState('');
  const [designationId, setDesignationId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [reportsToId, setReportsToId] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [notes, setNotes] = useState('');

  // Fetch lookups
  const { data: depts } = useQuery({ queryKey: ['departments'], queryFn: () => api.get('/departments').then(r => r.data.data), enabled: isOpen });
  const { data: desigs } = useQuery({ queryKey: ['designations'], queryFn: () => api.get('/designations').then(r => r.data.data), enabled: isOpen });
  const { data: levels } = useQuery({ queryKey: ['levels'], queryFn: () => api.get('/levels').then(r => r.data.data), enabled: isOpen });
  const { data: emps } = useQuery({ queryKey: ['employees'], queryFn: () => api.get('/employees').then(r => r.data.data), enabled: isOpen });

  useEffect(() => {
    const handler = (e: any) => {
      setEmp(e.detail);
      setReason('PROMOTION');
      setEffectiveDate(new Date().toISOString().split('T')[0]);
      setDepartmentId(e.detail.departmentId || '');
      setDesignationId(e.detail.designationId || '');
      setLevelId(e.detail.assignments?.[0]?.levelId || '');
      setReportsToId(e.detail.reportsToId || '');
      setEmploymentType(e.detail.employmentType || '');
      setNotes('');
      setIsOpen(true);
    };
    window.addEventListener('open-job-change-modal', handler);
    return () => window.removeEventListener('open-job-change-modal', handler);
  }, []);

  const mutation = useMutation({
    mutationFn: (data: any) => api.post(`/employees/${emp.id}/job-change`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee', emp.id] });
      setIsOpen(false);
    },
    onError: (e: any) => alert(e.response?.data?.message || 'Error saving job change')
  });

  if (!isOpen) return null;

  const REASONS = [
    'PROMOTION', 'LATERAL_MOVE', 'DEPARTMENT_TRANSFER',
    'TRACK_CHANGE', 'DEMOTION', 'CORRECTION',
    'CONVERSION', 'MANAGER_CHANGE'
  ];

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
      <div className="bg-surface rounded-3xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] border border-line">
        {/* Header */}
        <div className="relative bg-gradient-to-r from-brand-50/80 via-surface to-brand-50/30 px-6 py-5 border-b border-line flex items-start justify-between">
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 bg-surface rounded-full flex items-center justify-center shadow-sm border border-brand-100/50">
              <Briefcase className="w-6 h-6 text-brand-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-fg">Log Job Change</h2>
              <p className="text-xs text-fg-muted font-medium mt-0.5">Record changes in employee role or responsibilities</p>
            </div>
          </div>
          <button onClick={() => setIsOpen(false)} className="p-1.5 bg-surface hover:bg-surface-2 rounded-full border border-line shadow-sm text-fg-muted transition-colors z-10 relative">
            <X className="w-4 h-4" />
          </button>

          <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none">
            <svg width="120" height="60" viewBox="0 0 120 60" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 60C0 60 20 40 40 40C60 40 80 20 100 20C120 20 120 0 120 0V60H0Z" fill="currentColor" className="text-brand-300" />
            </svg>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Change Reason *</label>
              <Select
                value={reason}
                onChange={setReason}
                options={REASONS.map(r => ({ value: r, label: r.replace(/_/g, ' ') }))}
                icon={<Star className="w-4 h-4" />}
                className="border-line-strong"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Effective Date *</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Calendar className="h-4 w-4 text-fg-subtle" />
                </div>
                <Input
                  type="date"
                  value={effectiveDate}
                  onChange={e => setEffectiveDate(e.target.value)}
                  className="pl-10 border-line-strong"
                />
              </div>
            </div>
          </div>

          <div className="bg-brand-50/50 rounded-lg p-3 flex items-center gap-2 border border-brand-100/50 mt-2 mb-2">
            <UserPlus className="w-4 h-4 text-brand-600" />
            <h3 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">New Assignment Details</h3>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Department</label>
              <Select
                value={departmentId}
                onChange={setDepartmentId}
                options={depts?.map((d: any) => ({ value: d.id, label: d.name })) || []}
                placeholder="Select Department"
                icon={<Building2 className="w-4 h-4" />}
                className="border-line-strong"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Designation</label>
              <Select
                value={designationId}
                onChange={setDesignationId}
                options={desigs?.map((d: any) => ({ value: d.id, label: d.name })) || []}
                placeholder="Select Designation"
                icon={<Briefcase className="w-4 h-4" />}
                className="border-line-strong"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Grade Level</label>
              <Select
                value={levelId}
                onChange={setLevelId}
                options={levels?.map((l: any) => ({ value: l.id, label: `${l.code} - ${l.name}` })) || []}
                placeholder="Select Level"
                icon={<BarChart2 className="w-4 h-4" />}
                className="border-line-strong"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Reports To (Manager)</label>
              <Select
                value={reportsToId}
                onChange={setReportsToId}
                options={emps?.map((e: any) => ({ value: e.id, label: `${e.firstName} ${e.lastName}` })) || []}
                placeholder="No Manager"
                icon={<User className="w-4 h-4" />}
                className="border-line-strong"
              />
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Employment Type</label>
            <Select
              value={employmentType}
              onChange={setEmploymentType}
              options={[
                { value: 'FULL_TIME', label: 'Full Time' },
                { value: 'PART_TIME', label: 'Part Time' },
                { value: 'CONTRACT', label: 'Contract' },
                { value: 'INTERN', label: 'Intern' },
                { value: 'TRAINEE', label: 'Trainee' },
                { value: 'PROBATION', label: 'Probation' },
                { value: 'CONSULTANT', label: 'Consultant' }
              ]}
              placeholder="Select Employment Type"
              icon={<Briefcase className="w-4 h-4" />}
              className="border-line-strong"
            />
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-fg-2 mb-1.5">Notes / Justification</label>
            <Textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Why is this change happening?"
              className="border-line-strong resize-none"
            />
            <div className="flex justify-end mt-1">
              <span className="text-2xs text-fg-subtle font-medium">{notes.length}/250</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-line flex gap-3 justify-end bg-surface-2/50">
          <button
            onClick={() => setIsOpen(false)}
            className="px-5 py-2 cursor-pointer font-semibold border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-3 transition-colors bg-surface shadow-sm"
          >
            Cancel
          </button>
          <Button
            label={mutation.isPending ? 'Saving...' : 'Confirm Change'}
            icon={!mutation.isPending && <CheckCircle2 className="w-4" />}
            disabled={mutation.isPending || !reason || !effectiveDate}
            className="text-white px-5 py-2 font-semibold shadow-sm"
            onClick={() => mutation.mutate({
              reason, effectiveDate: new Date(effectiveDate).toISOString(),
              departmentId: departmentId || undefined,
              designationId: designationId || undefined,
              levelId: levelId || undefined,
              reportsToId: reportsToId || undefined,
              employmentType: employmentType || undefined,
              notes: notes || undefined
            })}
          />
        </div>
      </div>
    </div>
  );
}
