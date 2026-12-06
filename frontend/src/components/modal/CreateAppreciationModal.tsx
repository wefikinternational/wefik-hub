import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from 'sonner';
import { X, Search } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import { Button } from '../common/Button';

export default function CreateAppreciationModal({ onClose, managerId }: { onClose: () => void, managerId?: string }) {
    const qc = useQueryClient();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
    const [awardName, setAwardName] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

    const { data: employees } = useQuery({
        queryKey: ['employees-basic', managerId],
        queryFn: () => api.get('/employees', { params: { reportsToId: managerId } }).then(r => r.data.data || r.data),
    });

    const createMutation = useMutation({
        mutationFn: (data: any) => api.post('/appreciations', data),
        onSuccess: () => {
            toast.success('Appreciation created successfully!');
            qc.invalidateQueries({ queryKey: ['appreciations'] });
            onClose();
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to create appreciation');
        }
    });

    const handleSubmit = () => {
        if (!selectedEmployee) return toast.error('Please select an employee');
        if (!awardName.trim()) return toast.error('Please enter an award name');
        if (!date) return toast.error('Please select a date');

        createMutation.mutate({
            employeeId: selectedEmployee.id,
            awardName,
            date
        });
    };

    const filteredEmployees = employees?.filter((emp: any) =>
        (emp.firstName + ' ' + emp.lastName).toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.employeeCode.toLowerCase().includes(searchTerm.toLowerCase())
    ) || [];

    return (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-md animate-scale-up w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center p-4 border-b border-gray-100 bg-gray-50/50">
                    <h2 className="text-lg font-bold text-gray-900">Create Appreciation</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">

                    {!selectedEmployee ? (
                        <div className="space-y-3">
                            <label className="block text-sm font-semibold text-gray-700">Select Employee</label>
                            <div className="relative">
                                <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search by name or ID..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition-colors"
                                />
                            </div>
                            <div className="max-h-[200px] overflow-y-auto border border-gray-100 rounded-lg divide-y divide-gray-50">
                                {filteredEmployees.slice(0, 10).map((emp: any) => (
                                    <div
                                        key={emp.id}
                                        onClick={() => setSelectedEmployee(emp)}
                                        className="flex items-center gap-3 p-3 hover:bg-gray-50 cursor-pointer transition-colors"
                                    >
                                        <img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt="" className="w-8 h-8 rounded-full object-cover" />
                                        <div>
                                            <p className="text-sm font-semibold text-gray-900">{emp.firstName} {emp.lastName}</p>
                                            <p className="text-xs text-gray-500">{emp.employeeCode} • {emp.department?.name}</p>
                                        </div>
                                    </div>
                                ))}
                                {filteredEmployees.length === 0 && (
                                    <p className="text-sm text-gray-500 text-center py-4">No employees found.</p>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-3 border border-gray-200 rounded-lg bg-gray-50/50">
                                <div className="flex items-center gap-3">
                                    <img src={selectedEmployee.profilePhoto || getAvatarUrl(`${selectedEmployee.firstName} ${selectedEmployee.lastName}`)} alt="" className="w-10 h-10 rounded-full object-cover" />
                                    <div>
                                        <p className="text-sm font-semibold text-gray-900">{selectedEmployee.firstName} {selectedEmployee.lastName}</p>
                                        <p className="text-xs text-gray-500">{selectedEmployee.designation?.name || 'Employee'}</p>
                                    </div>
                                </div>
                                <button type="button" onClick={() => setSelectedEmployee(null)} className="text-xs text-blue-600 font-semibold hover:underline">
                                    Change
                                </button>
                            </div>

                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">Award Name</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Client's Choice Award"
                                    value={awardName}
                                    onChange={(e) => setAwardName(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">Date</label>
                                <input
                                    type="date"
                                    required
                                    value={date}
                                    onChange={(e) => setDate(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                                />
                            </div>
                        </div>
                    )}

                </form>

                <div className="p-4 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
                    <Button
                        onClick={onClose}
                        label='Cancel'
                        className='bg-gray-100 hover:bg-gray-200'
                    />

                    <Button
                        onClick={handleSubmit}
                        disabled={!selectedEmployee || !awardName.trim() || createMutation.isPending}
                        label={createMutation.isPending ? 'Saving...' : 'Save Appreciation'}
                        loading={createMutation.isPending}
                        className='text-white'
                    />
                </div>
            </div>
        </div>
    );
}
