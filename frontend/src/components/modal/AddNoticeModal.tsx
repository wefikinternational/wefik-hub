import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from 'sonner';
import { X, Check } from 'lucide-react';

import Textarea from '../ui/Textarea';
import { Button } from '../common/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';

export default function AddNoticeModal({ onClose }: { onClose: () => void }) {
    const qc = useQueryClient();
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [type, setType] = useState('INFO');

    const addMutation = useMutation({
        mutationFn: async (data: any) => {
            const res = await api.post('/dashboard/announcements', data);
            return res.data;
        },
        onSuccess: () => {
            toast.success('Notice posted successfully');
            qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
            qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] });
            qc.invalidateQueries({ queryKey: ['employee-stats-dash'] });
            onClose();
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to post notice');
        }
    });

    const handleAdd = (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        addMutation.mutate({ title, message, type, date });
    };

    return (
        <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[120] p-4" onClick={onClose}>
            <div className="bg-white animate-scale-up rounded-md w-full max-w-lg overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                    <p className="text-sm font-semibold text-gray-900 uppercase">New Notice</p>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <form onSubmit={handleAdd} className="flex flex-col p-6 overflow-y-auto">
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                                <Input
                                    required autoFocus
                                    value={title} onChange={e => setTitle(e.target.value)}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                                    placeholder="e.g. Independence Day Holiday"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
                                <Input
                                    type="date"
                                    required
                                    value={date} onChange={e => setDate(e.target.value)}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                                />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                                <label className="block text-sm font-medium text-gray-700 mb-1">Type *</label>
                                <Select
                                    value={type}
                                    onChange={(val) => setType(val)}
                                    options={[
                                        { label: 'INFO', value: 'INFO' },
                                        { label: 'HOLIDAY', value: 'HOLIDAY' },
                                        { label: 'POLICY', value: 'POLICY' },
                                        { label: 'ALERT', value: 'ALERT' }
                                    ]}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Message (Optional)</label>
                            <Textarea
                                value={message} onChange={e => setMessage(e.target.value)}
                                rows={4}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                                placeholder="Any extra details..."
                            />
                        </div>
                    </div>
                    <div className="mt-6 flex items-center justify-center gap-3">
                        <button type="button" onClick={onClose} className="px-6 cursor-pointer py-2 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium text-sm w-full">
                            Cancel
                        </button>
                        <Button type="submit" loading={addMutation.isPending} label="Post" icon={<Check className="w-4 h-4" />} className="w-full text-white" />
                    </div>
                </form>
            </div>
        </div>
    );
}
