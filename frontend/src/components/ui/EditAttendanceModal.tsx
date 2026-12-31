'use client';

import Textarea from '@/components/ui/Textarea';
import { useState, useEffect } from 'react';
import { X, Save, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { getAvatarUrl } from '@/lib/utils';
import Select from '@/components/ui/Select';
import { useAuth } from '@/lib/auth';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import Input from '@/components/ui/Input';
import { toast } from 'sonner';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  record: any;
  onSave: () => void;
}

export default function EditAttendanceModal({ isOpen, onClose, record, onSave }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>('');
  const [checkIn, setCheckIn] = useState<string>('');
  const [checkOut, setCheckOut] = useState<string>('');
  const [isAbsent, setIsAbsent] = useState<boolean>(false);
  const [note, setNote] = useState<string>('');
  const [shiftId, setShiftId] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts'],
    queryFn: () => api.get('/shifts').then(r => r.data.data),
    enabled: isOpen
  });

  const employeeIdToFetch = record?.employeeId || record?.employee?.id;
  const dateStr = record?.date ? record.date.split('T')[0] : '';
  const { data: assignedShift } = useQuery({
    queryKey: ['shift-assignment', employeeIdToFetch, dateStr],
    queryFn: () => api.get(`/shifts/assignment/${employeeIdToFetch}/${dateStr}`).then(r => r.data.data || r.data),
    enabled: isOpen && !!employeeIdToFetch && !!dateStr
  });

  useEffect(() => {
    if (assignedShift) {
      setShiftId(assignedShift.shiftId || '');
    } else if (record?.shiftId) {
      setShiftId(record.shiftId);
    }
  }, [assignedShift, record]);

  useEffect(() => {
    if (record) {
      setStatus(record.status || 'PRESENT');
      setCheckIn(record.checkIn && !isNaN(new Date(record.checkIn).getTime()) ? format(new Date(record.checkIn), "yyyy-MM-dd'T'HH:mm") : '');
      setCheckOut(record.checkOut && !isNaN(new Date(record.checkOut).getTime()) ? format(new Date(record.checkOut), "yyyy-MM-dd'T'HH:mm") : '');
      setIsAbsent(!record.checkIn && !record.checkOut);
      setNote(record.note || '');
    }
  }, [record]);

  if (!isOpen || !record) return null;

  const handleSave = async () => {
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const dateStr = record.date.split('T')[0];

      if (new Date(dateStr) > new Date(todayStr)) {
        toast.error('Future attendance cannot be edited');
        return;
      }

      setIsSaving(true);

      let finalCheckIn = isAbsent ? null : (checkIn ? new Date(checkIn).toISOString() : null);
      let finalCheckOut = isAbsent ? null : (checkOut ? new Date(checkOut).toISOString() : null);

      let finalStatus = status;
      if (finalCheckIn && (!record.checkIn || status === 'ABSENT' || status === '-' || status === 'W')) {
        finalStatus = 'PRESENT';
      } else if (!finalCheckIn && !finalCheckOut) {
        finalStatus = 'ABSENT';
      }

      const payload = {
        employeeId: record.employeeId || record.employee?.id, // fallback in case of different data shape
        date: record.date.split('T')[0],
        status: finalStatus,
        note,
        checkIn: finalCheckIn,
        checkOut: finalCheckOut,
        shiftId: shiftId || null,
      };

      const initialShiftId = record.shiftId || record.shift?.id || '';

      if (shiftId !== initialShiftId) {
        if (shiftId) {
          await api.post('/shifts/assign', {
            employeeId: record.employeeId || record.employee?.id,
            shiftId,
            effectiveFrom: dateStr,
            effectiveTo: dateStr
          });
        } else {
          await api.post('/shifts/assign/remove', {
            employeeId: record.employeeId || record.employee?.id,
            date: dateStr
          });
        }
      }

      await api.post('/attendance/manual', payload);
      queryClient.invalidateQueries({ queryKey: ['shift-assignment'] });
      onSave();
    } catch (err) {
      console.error('Failed to update attendance', err);
      alert('Failed to update attendance. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center z-[120] p-4" onClick={onClose}>
      <div className="bg-surface animate-scale-up rounded-3xl w-full max-w-lg flex flex-col border border-line" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-surface rounded-t-lg">
          <h2 className="text-lg font-semibold text-fg">Edit Attendance</h2>
          <button onClick={onClose} className="p-1.5 text-fg-subtle hover:text-fg-2 hover:bg-surface-3 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 bg-surface-2/50 flex flex-col gap-6">
          <div className="bg-surface rounded-2xl p-4 flex items-center gap-4 shadow border border-line">
            <img src={record.employee?.profilePhoto || getAvatarUrl(`${record.employee?.firstName} ${record.employee?.lastName}`)} alt="" className="w-12 h-12 rounded-lg object-cover" />
            <div>
              <h3 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">{record.employee?.firstName} {record.employee?.lastName}</h3>
              <p className="text-sm text-fg-muted">{record.employee?.employeeCode} • {format(new Date(record.date), 'MMMM d, yyyy')}</p>
            </div>
          </div>

          <div className="flex items-center">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isAbsent}
                onChange={e => setIsAbsent(e.target.checked)}
                className="w-4 h-4 text-brand-600 rounded border-line-strong focus:ring-brand-500 cursor-pointer"
              />
              <span className="text-sm font-semibold text-fg-2">Mark as Absent</span>
            </label>
          </div>

          {!isAbsent && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-fg-2">Check In Time</label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-fg-subtle" />
                  <Input
                    type="datetime-local"
                    value={checkIn}
                    onChange={e => setCheckIn(e.target.value)}
                    className="w-full text-xs font-medium border border-line rounded-lg pl-9 pr-3 py-2.5 focus:ring-2 focus:ring-brand-500 bg-surface"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-fg-2">Check Out Time</label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-fg-subtle" />
                  <Input
                    type="datetime-local"
                    value={checkOut}
                    onChange={e => setCheckOut(e.target.value)}
                    className="w-full text-xs font-medium border border-line rounded-lg pl-9 pr-3 py-2.5 focus:ring-2 focus:ring-brand-500 bg-surface"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-fg-2">Shift Override</label>
            <Select
              value={shiftId}
              onChange={val => setShiftId(val)}
              triggerClassName="px-3 py-2.5 rounded-lg text-xs font-medium"
              options={[
                { value: '', label: 'No Shift (Default)' },
                ...(Array.isArray(shifts) ? shifts : []).map((s: any) => ({ value: s.id, label: s.name }))
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-fg-2">Note (Optional)</label>
            <Textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Reason for manual edit..."
              className="w-full text-xs font-medium border border-line rounded-lg p-3 focus:ring-2 focus:ring-brand-500 bg-surface min-h-[80px]"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-line flex items-center justify-end gap-3 bg-surface rounded-b-3xl">
          <button onClick={onClose} className="px-4 py-2 text-xs font-semibold text-fg-2 bg-surface-4 hover:bg-surface-3 rounded-md cursor-pointer transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-md transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
