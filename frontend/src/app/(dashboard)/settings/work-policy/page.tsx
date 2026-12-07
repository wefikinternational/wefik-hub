'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import {
  Calendar as CalendarIcon,
  Clock,
  Pencil,
  CheckCircle2,
  Settings,
  Building2,
  ClipboardList,
  Save,
  Check,
  Plus,
  Trash2,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

const DAYS_OF_WEEK = [
  { id: 'MONDAY', short: 'MON', label: 'Monday' },
  { id: 'TUESDAY', short: 'TUE', label: 'Tuesday' },
  { id: 'WEDNESDAY', short: 'WED', label: 'Wednesday' },
  { id: 'THURSDAY', short: 'THU', label: 'Thursday' },
  { id: 'FRIDAY', short: 'FRI', label: 'Friday' },
  { id: 'SATURDAY', short: 'SAT', label: 'Saturday' },
  { id: 'SUNDAY', short: 'SUN', label: 'Sunday' },
];

const PRESETS = [
  {
    id: 'FIVE_DAY',
    title: 'Standard 5-Day Week',
    description: 'Mon to Fri working, Sat & Sun off',
    bgColor: 'bg-blue-50 text-blue-600',
    icon: CalendarIcon,
    workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    weekendType: 'SATURDAY_SUNDAY',
    offSaturdays: [1, 2, 3, 4, 5],
  },
  {
    id: 'SIX_DAY',
    title: '6-Day Work Week',
    description: 'Mon to Sat working, Sunday off only',
    bgColor: 'bg-emerald-50 text-emerald-600',
    icon: CalendarIcon,
    workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
    weekendType: 'SUNDAY_ONLY',
    offSaturdays: [],
  },
  {
    id: 'ALTERNATE_SAT',
    title: 'Alternate Saturdays Off',
    description: 'Every Sunday off + 2nd & 4th Saturday off (1st, 3rd, 5th work)',
    bgColor: 'bg-rose-50 text-rose-600',
    icon: CalendarIcon,
    workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
    weekendType: 'ALTERNATE_SATURDAY',
    offSaturdays: [2, 4],
  },
  {
    id: 'CUSTOM',
    title: 'Custom Schedule',
    description: 'Manually select working days and off-Saturdays',
    bgColor: 'bg-amber-50 text-amber-600',
    icon: Settings,
    workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    weekendType: 'CUSTOM',
    offSaturdays: [2, 4],
  },
];

export default function WorkPolicyPage() {
  const { isHR, isOrgAdmin, systemRole, loading: roleLoading } = useEffectiveRole();
  const qc = useQueryClient();

  const [policy, setPolicy] = useState({
    preset: 'FIVE_DAY',
    workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    weekendType: 'SATURDAY_SUNDAY',
    offSaturdays: [1, 2, 3, 4, 5],
  });

  // Fetch active work policy
  const { data: remotePolicy } = useQuery({
    queryKey: ['work-policy'],
    queryFn: async () => {
      const res = await api.get('/organizations/current/work-policy');
      return res.data?.data || res.data;
    },
  });

  useEffect(() => {
    if (remotePolicy) {
      setPolicy((prev) => ({
        ...prev,
        ...remotePolicy,
      }));
    }
  }, [remotePolicy]);

  // Special Working Days state & queries
  const [showSpecialModal, setShowSpecialModal] = useState(false);
  const [specialForm, setSpecialForm] = useState({ date: '', title: '', description: '' });

  const { data: specialWorkingDays = [] } = useQuery({
    queryKey: ['special-working-days'],
    queryFn: async () => {
      const res = await api.get('/organizations/current/special-working-days');
      return Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];
    },
  });

  const addSpecialMutation = useMutation({
    mutationFn: async (payload: { date: string; title: string; description?: string }) => {
      const res = await api.post('/organizations/current/special-working-days', payload);
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['special-working-days'] });
      qc.invalidateQueries({ queryKey: ['shift-roster'] });
      qc.invalidateQueries({ queryKey: ['monthly-attendance'] });
      toast.success('Special working day added successfully');
      setShowSpecialModal(false);
      setSpecialForm({ date: '', title: '', description: '' });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to add special working day');
    },
  });

  const deleteSpecialMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/organizations/current/special-working-days/${id}`);
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['special-working-days'] });
      qc.invalidateQueries({ queryKey: ['shift-roster'] });
      qc.invalidateQueries({ queryKey: ['monthly-attendance'] });
      toast.success('Special working day removed');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to remove special working day');
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.patch('/organizations/current/work-policy', payload);
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-policy'] });
      toast.success('Work policy saved successfully!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to update work policy');
    },
  });

  const hasAccess =
    systemRole !== 'SUPER_ADMIN' &&
    (isOrgAdmin || systemRole === 'HR_MANAGER' || systemRole === 'ORG_ADMIN' || isHR);

  if (!roleLoading && !hasAccess) {
    return (
      <div>
        <Topbar title="Work Policy & Weekend Settings" />
        <NoPermission action="configure organization work policy" />
      </div>
    );
  }

  const applyPreset = (preset: typeof PRESETS[0]) => {
    setPolicy({
      ...policy,
      preset: preset.id,
      workingDays: [...preset.workingDays],
      weekendType: preset.weekendType,
      offSaturdays: [...preset.offSaturdays],
    });
  };

  const toggleDay = (dayId: string) => {
    setPolicy((prev) => {
      const exists = prev.workingDays.includes(dayId);
      const updatedDays = exists
        ? prev.workingDays.filter((d) => d !== dayId)
        : [...prev.workingDays, dayId];

      return {
        ...prev,
        preset: 'CUSTOM',
        workingDays: updatedDays,
      };
    });
  };

  const toggleSaturdayOff = (satIndex: number) => {
    setPolicy((prev) => {
      const exists = prev.offSaturdays.includes(satIndex);
      const updated = exists
        ? prev.offSaturdays.filter((s) => s !== satIndex)
        : [...prev.offSaturdays, satIndex].sort();

      return {
        ...prev,
        preset: 'CUSTOM',
        offSaturdays: updated,
      };
    });
  };

  const handleSave = () => {
    saveMutation.mutate(policy);
  };

  const formattedDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="bg-surface-2/50 min-h-screen pb-12">
      {/* Top Header */}
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-8 pb-4 sm:pb-6 bg-surface border-b border-line mb-4 sm:mb-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-fg tracking-tight">
              Work Policy & Weekend Settings
            </h1>
            <p className="text-xs sm:text-sm text-fg-muted mt-1 font-normal">
              Configure weekly working days, weekend rules and off-Saturdays for your organization.
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4 sm:space-y-6">
        {/* Section 1: Choose Work Week Pattern */}
        <div className="bg-surface rounded-xl p-4 sm:p-6 lg:p-7 border border-line shadow-xs">
          <div className="flex items-center gap-3 mb-4 sm:mb-6">
            <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-sm font-semibold flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <h2 className="text-[15px] sm:text-base  font-medium text-fg">Choose Work Week Pattern</h2>
              <p className="text-xs text-fg-subtle font-normal">
                Select a preset work week pattern or create your own
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {PRESETS.map((p) => {
              const isSelected = policy.preset === p.id;
              const IconComp = p.icon;
              return (
                <div
                  key={p.id}
                  onClick={() => applyPreset(p)}
                  className={`cursor-pointer rounded-2xl border p-4 sm:p-5 transition-all duration-200 flex flex-col justify-between relative ${isSelected
                    ? 'border-indigo-500 bg-indigo-50/30 shadow-xs ring-1 ring-indigo-500/20'
                    : 'border-line/90 bg-surface hover:border-line-strong hover:bg-surface-2/50'
                    }`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className={`p-2.5 rounded-xl ${p.bgColor}`}>
                      <IconComp className="w-5 h-5" />
                    </div>
                    {isSelected ? (
                      <div className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full border border-line-strong" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-[15px]  font-medium text-fg mb-1">{p.title}</h3>
                    <p className="text-xs text-fg-muted leading-relaxed font-normal">{p.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 2: Set Active Working Days */}
        <div className="bg-surface rounded-xl p-4 sm:p-6 lg:p-7 border border-line shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0 mb-4 sm:mb-6">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-sm font-semibold flex items-center justify-center shrink-0">
                2
              </span>
              <div>
                <h2 className="text-[15px] sm:text-base  font-medium text-fg">Set Active Working Days</h2>
                <p className="text-xs text-fg-subtle font-normal">
                  Toggle the days your organization is open for work
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 sm:px-4 py-1.5 rounded-full border border-indigo-100 self-start sm:self-auto">
              {policy.workingDays.length} Working Days / Week
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-3 mb-6">
            {DAYS_OF_WEEK.map((day) => {
              const isWorking = policy.workingDays.includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={`p-3 sm:p-4 rounded-2xl border text-center transition-all relative flex flex-col items-center justify-between min-h-[100px] sm:min-h-[120px] ${isWorking
                    ? 'border-emerald-400 bg-emerald-50/40 text-emerald-950 shadow-2xs'
                    : 'border-line/80 bg-surface-2/50 text-fg-subtle hover:bg-surface-3/50'
                    }`}
                >
                  <div className="w-full flex items-center justify-end">
                    {isWorking ? (
                      <div className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-line-strong" />
                    )}
                  </div>

                  <div className="my-1">
                    <span className="text-xs font-semibold uppercase tracking-wider block text-fg">
                      {day.short}
                    </span>
                    <span className="text-xs text-fg-muted font-medium">{day.label}</span>
                  </div>

                  <span
                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold ${isWorking
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-surface-4/70 text-fg-muted'
                      }`}
                  >
                    {isWorking ? 'Working' : 'Off'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Optional Saturday Config if Saturday is active */}
          {policy.workingDays.includes('SATURDAY') && (
            <div className="mb-6 p-3.5 sm:p-4 rounded-xl bg-surface-2 border border-line/60">
              <h3 className="text-xs font-semibold text-fg uppercase tracking-wide mb-3">
                Configure Saturday Off Rules
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5">
                {[
                  { index: 1, label: '1st Saturday' },
                  { index: 2, label: '2nd Saturday' },
                  { index: 3, label: '3rd Saturday' },
                  { index: 4, label: '4th Saturday' },
                  { index: 5, label: '5th Saturday' },
                ].map((sat) => {
                  const isOff = policy.offSaturdays.includes(sat.index);
                  return (
                    <button
                      key={sat.index}
                      type="button"
                      onClick={() => toggleSaturdayOff(sat.index)}
                      className={`p-2.5 rounded-lg border text-center transition-all ${isOff
                        ? 'border-amber-400 bg-amber-50 text-amber-900 font-semibold'
                        : 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold'
                        }`}
                    >
                      <div className="text-xs">{sat.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 font-semibold ${isOff ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                      >
                        {isOff ? 'OFF' : 'WORKING'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Section 2.5: Special Working Days (Weekend & Holiday Overrides) */}
        <div className="bg-surface rounded-xl p-4 sm:p-6 border border-line shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4 sm:mb-6">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 shrink-0" />
                <h2 className="text-[15px] sm:text-lg  font-medium text-fg">
                  Special Working Days (Weekend & Holiday Overrides)
                </h2>
              </div>
              <p className="text-xs text-fg-muted mt-1">
                Declare specific weekend or holiday dates (e.g., audit days or compensatory workdays) as active working days for the company.
              </p>
            </div>
            <Button
              label="Add Special Working Day"
              icon={<Plus className="w-3 h-3" />}
              onClick={() => setShowSpecialModal(true)}
              className="text-white !text-xs w-full sm:w-auto shrink-0"
            />
          </div>

          {specialWorkingDays.length === 0 ? (
            <div className="bg-surface-2/60 border border-dashed border-line rounded-xl p-6 text-center text-xs text-fg-subtle font-medium">
              No special working days configured. Click "Add Special Working Day" to declare a weekend as a working day.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5">
              {specialWorkingDays.map((item: any) => {
                const dateStr = item.date ? new Date(item.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
                return (
                  <div key={item.id} className="flex items-center justify-between p-3.5 rounded-xl border border-line bg-amber-50/40 min-w-0">
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="text-xs font-semibold text-fg truncate">{item.title}</div>
                      <div className="text-[11px] font-semibold text-amber-700 mt-0.5">{dateStr}</div>
                      {item.description && (
                        <div className="text-[10px] text-fg-subtle mt-0.5 truncate">{item.description}</div>
                      )}
                    </div>
                    <button
                      onClick={() => deleteSpecialMutation.mutate(item.id)}
                      disabled={deleteSpecialMutation.isPending}
                      className="p-1.5 hover:bg-red-50 text-fg-subtle hover:text-red-500 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Remove special working day"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Special Working Day Modal */}
        {showSpecialModal && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
            <div className="bg-surface rounded-xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-line shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[15px]  font-medium text-fg flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  Add Special Working Day
                </h3>
                <button onClick={() => setShowSpecialModal(false)} className="text-fg-subtle hover:text-fg-2 cursor-pointer p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Date *</label>
                  <Input
                    type="date"
                    value={specialForm.date}
                    onChange={(e) => setSpecialForm({ ...specialForm, date: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Title / Event Name *</label>
                  <Input
                    type="text"
                    placeholder="e.g. Working Saturday - Q3 Audit"
                    value={specialForm.title}
                    onChange={(e) => setSpecialForm({ ...specialForm, title: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Reason / Notes (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Compensatory working day for festival holiday"
                    value={specialForm.description}
                    onChange={(e) => setSpecialForm({ ...specialForm, description: e.target.value })}
                    className="w-full px-3 py-2.5 bg-surface border border-line rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-fg-subtle text-fg resize-none font-medium"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-2.5 mt-6">
                <Button
                  label="Cancel"
                  onClick={() => setShowSpecialModal(false)}
                  className="bg-surface-3 hover:bg-surface-4 text-fg-2 font-semibold w-full sm:w-auto"
                />
                <Button
                  label="Add Working Day"
                  loading={addSpecialMutation.isPending}
                  disabled={addSpecialMutation.isPending}
                  onClick={() => {
                    if (!specialForm.date || !specialForm.title) {
                      toast.error('Please fill date and title');
                      return;
                    }
                    addSpecialMutation.mutate(specialForm);
                  }}
                  className="text-white w-full sm:w-auto"
                />
              </div>
            </div>
          </div>
        )}

        {/* Section 3: Work Policy Summary Banner */}
        <div className="bg-indigo-50/60 border border-indigo-100/80 rounded-xl p-4 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <span className="text-[10px] sm:text-xs font-semibold text-fg-muted uppercase tracking-wider block mb-0.5">
                Work Policy Summary
              </span>
              <h3 className="text-lg sm:text-xl font-semibold text-fg">
                {policy.workingDays.length} Working Days / Week
              </h3>
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-2 sm:gap-4 text-xs text-fg-muted mt-2 font-medium">
                <span className="flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  {policy.workingDays.length === 5
                    ? 'Mon - Fri Working'
                    : policy.workingDays.length === 6
                      ? 'Mon - Sat Working'
                      : `${policy.workingDays.length} Days Working`}
                </span>
                <span className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0" />
                  {policy.workingDays.includes('SATURDAY') && policy.offSaturdays.length > 0
                    ? `Sat (${policy.offSaturdays.join(', ')} Off), Sun Off`
                    : policy.workingDays.includes('SATURDAY')
                      ? 'Sun Off Only'
                      : 'Sat, Sun Off'}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  Effective from {formattedDate}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-1.5 w-full md:w-auto">
            <Button
              label="Save Work Policy"
              icon={<Save className="w-4 h-4" />}
              loading={saveMutation.isPending}
              disabled={saveMutation.isPending}
              onClick={handleSave}
              className="w-full md:w-auto text-white px-7 py-2.5"
            />
            <span className="text-[11px] text-fg-subtle font-normal text-center sm:text-right">
              Changes will apply to all employees
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
