import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Button } from '../common/Button';
import Select from '../ui/Select';

export default function BulkAttendanceModal({
    onClose,
    selectedIds,
    setSelectedIds
}: {
    onClose: () => void,
    selectedIds: string[],
    setSelectedIds: (ids: string[]) => void
}) {
    const qc = useQueryClient();
    const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
    const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
    const todayStr = new Date().toISOString().split('T')[0];
    const [status, setStatus] = useState<any>('PRESENT');
    const [note, setNote] = useState('');
    const [shiftId, setShiftId] = useState('');

    const { data: shifts = [] } = useQuery({
        queryKey: ['shifts'],
        queryFn: () => api.get('/shifts').then(r => r.data.data || r.data),
    });

    const { data: employees, isLoading } = useQuery({
        queryKey: ['employees-basic'],
        queryFn: () => api.get('/employees', { params: { limit: 1000 } }).then(r => r.data.data || r.data),
    });

    const createMutation = useMutation({
        mutationFn: (data: any) => api.post('/attendance/bulk-manual', data),
        onSuccess: (res: any) => {
            const skipped = res?.data?.data?.skipped ?? res?.data?.skipped ?? 0;
            toast.success(skipped > 0
                ? `Bulk attendance updated. ${skipped} entr${skipped === 1 ? 'y' : 'ies'} before the joining date ${skipped === 1 ? 'was' : 'were'} skipped.`
                : 'Bulk attendance updated successfully!');
            qc.invalidateQueries({ queryKey: ['attendance-matrix'] });
            qc.invalidateQueries({ queryKey: ['attendance'] });
            setSelectedIds([]); // Clear selection after success
            onClose();
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to update attendance');
        }
    });

    const handleSubmit = () => {
        if (selectedIds.length === 0) return toast.error('Please select at least one employee');
        if (!startDate || !endDate) return toast.error('Please select both start and end dates');
        if (new Date(startDate) > new Date(endDate)) return toast.error('Start date cannot be after end date');
        if (new Date(startDate) > new Date() || new Date(endDate) > new Date()) return toast.error('Future attendance cannot be edited');
        if (!status) return toast.error('Please select a status');

        if ((status !== 'ABSENT' && status !== 'ON_LEAVE' && status !== 'HOLIDAY') && !shiftId) return toast.error('Please select a shift');

        createMutation.mutate({
            employeeIds: selectedIds,
            startDate,
            endDate,
            status,
            note: note.trim() || undefined,
            shiftId: shiftId || undefined
        });
    };

    const shiftOptions = shifts.map((s: any) => ({
        value: s.id,
        label: `${s.name} (${s.startTime} - ${s.endTime})`
    }));

    const statusOptions = [
        { value: 'PRESENT', label: 'Present' },
        { value: 'ABSENT', label: 'Absent' },
        { value: 'HALF_DAY', label: 'Half Day' },
        { value: 'LATE', label: 'Late' },
        { value: 'ON_LEAVE', label: 'On Leave' },
        { value: 'HOLIDAY', label: 'Holiday' }
    ];

    return (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-md w-full max-w-md flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center p-4 border-b border-gray-100 bg-gray-50/50 rounded-t-md">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Bulk Edit Attendance</h2>
                        <p className="text-xs text-gray-500 mt-0.5">Mark attendance for multiple employees at once.</p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-visible p-5 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Start Date</label>
                            <input
                                type="date"
                                required
                                max={todayStr}
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">End Date</label>
                            <input
                                type="date"
                                required
                                max={todayStr}
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Status</label>
                        <Select
                            value={status}
                            onChange={setStatus}
                            options={statusOptions}
                        />
                    </div>

                    {status !== 'ABSENT' && status !== 'ON_LEAVE' && status !== 'HOLIDAY' && (
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Shift</label>
                            <Select
                                value={shiftId}
                                onChange={setShiftId}
                                options={shiftOptions}
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Note (Optional)</label>
                        <textarea
                            placeholder="e.g. Company holiday"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                        />
                    </div>
                </div>

                <div className="p-4 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3 rounded-b-md">
                    <Button
                        onClick={onClose}
                        label='Cancel'
                        className='bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                    />

                    <Button
                        onClick={handleSubmit}
                        disabled={selectedIds.length === 0 || createMutation.isPending}
                        label={createMutation.isPending ? 'Saving...' : `Save for ${selectedIds.length}`}
                        loading={createMutation.isPending}
                        className='bg-brand-600 text-white hover:bg-brand-700'
                    />
                </div>
            </div>
        </div>
    );
}