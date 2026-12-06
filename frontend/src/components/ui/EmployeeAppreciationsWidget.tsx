import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ThumbsUp, Plus, Award } from 'lucide-react';
import { getAvatarUrl, formatDate } from '@/lib/utils';
import api from '@/lib/api';
import CreateAppreciationModal from '@/components/modal/CreateAppreciationModal';
import { format } from 'date-fns';
import { Button } from '../common/Button';

export function EmployeeAppreciationsWidget({ isHr, restrictToManagerId }: { isHr?: boolean, restrictToManagerId?: string }) {
    const [isCreateModalOpen, setCreateModalOpen] = useState(false);

    const { data: appreciations, isLoading } = useQuery({
        queryKey: ['appreciations'],
        queryFn: () => api.get('/appreciations').then(r => r.data.data || r.data),
    });

    return (
        <>
            <div className="bg-white w-full min-h-[150px] max-h-[350px] flex flex-col overflow-hidden rounded-md border border-gray-100">
                <div className="px-4 py-3 md:px-6 md:py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2 md:gap-3">
                        <Award className="w-4 h-4 text-pink-500" />
                        <p className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-wide">Employee Appreciations</p>
                    </div>
                    {isHr && (
                        <Button
                            onClick={() => setCreateModalOpen(true)}
                            className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-3  text-xs font-semibold transition-colors flex items-center gap-1"
                            label='Create'
                        />
                    )}
                </div>
                <div className="overflow-y-auto scrollbar scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                    {isLoading ? (
                        <div className="p-4 space-y-4">
                            {[...Array(4)].map((_, i) => <div key={i} className="h-16 bg-gray-50 rounded-lg animate-pulse" />)}
                        </div>
                    ) : (!appreciations || !Array.isArray(appreciations) || appreciations.length === 0) ? (
                        <p className="text-sm text-gray-500 py-8 text-center font-medium">
                            {(!Array.isArray(appreciations) && appreciations && typeof appreciations === 'object') ? JSON.stringify(appreciations) : "No appreciations yet"}
                        </p>
                    ) : (
                        <div className="flex flex-col">
                            {appreciations.map((app: any) => (
                                <div key={app.id} className="group flex flex-col sm:flex-row sm:items-center justify-between px-4 md:px-6 py-4 border-b border-gray-50 hover:bg-pink-50/30 transition-all duration-300 last:border-0 gap-3 sm:gap-0">
                                    <div className="flex items-center gap-4 min-w-0 flex-1">
                                        <div className="relative">
                                            <img src={app.employee?.profilePhoto || getAvatarUrl(`${app.employee?.firstName} ${app.employee?.lastName}`)} alt="" className="w-11 h-11 rounded-full object-cover shrink-0 shadow-sm ring-2 ring-white" />
                                            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-gradient-to-br from-pink-400 to-rose-500 rounded-full flex items-center justify-center border-2 border-white shadow-sm">
                                                <Award className="w-3 h-3 text-white" />
                                            </div>
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-gray-900 uppercase tracking-tight truncate">{app.employee?.firstName} {app.employee?.lastName}</p>
                                            <p className="text-xs text-gray-500 font-medium truncate">{app.employee?.designation?.name || 'Employee'}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0 sm:min-w-[200px]">
                                        <div className="text-left sm:text-right">
                                            <p className="text-[13px] md:text-sm font-bold bg-gradient-to-r from-pink-600 to-rose-500 bg-clip-text text-transparent">{app.awardName}</p>
                                            <p className="text-[10px] md:text-[11px] text-gray-500 font-bold uppercase tracking-wider mt-0.5">{format(new Date(app.date), 'dd MMM yyyy')}</p>
                                        </div>
                                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-50 to-rose-50/50 border border-pink-100/50 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform duration-300">
                                            <Award className="w-5 h-5 text-pink-500" />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {isCreateModalOpen && (
                <CreateAppreciationModal
                    onClose={() => setCreateModalOpen(false)}
                    managerId={restrictToManagerId}
                />
            )}
        </>
    );
}
