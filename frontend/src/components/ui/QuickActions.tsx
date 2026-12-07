import React, { useState } from 'react';
import { Button } from '../common/Button';
import { UserPlus, Award, CreditCard, Megaphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import AddEmployeeModal from './AddEmployeeModal';
import CreateAppreciationModal from '../modal/CreateAppreciationModal';
import AddNoticeModal from '../modal/AddNoticeModal';

export default function QuickActions() {
    const router = useRouter();
    const [isAddEmployeeOpen, setIsAddEmployeeOpen] = useState(false);
    const [isAppreciationOpen, setIsAppreciationOpen] = useState(false);
    const [isNoticeOpen, setIsNoticeOpen] = useState(false);

    return (
        <div className="bg-surface rounded-md p-4 flex flex-col md:flex-row md:items-center gap-4 lg:gap-6 mb-6 border border-line shadow-xs">
            <div className="flex-shrink-0 mr-2 md:mr-4">
                <h3 className="font-semibold text-fg text-base">Quick Actions</h3>
                <p className="text-xs text-fg-muted">Common tasks at your fingertips</p>
            </div>
            <div className="flex-1 grid grid-cols-2 md:flex md:flex-wrap items-center justify-start gap-3 w-full">
                <button className="flex flex-col md:flex-row items-center justify-center md:justify-start bg-surface text-fg-2 border border-line hover:bg-purple-50 hover:text-purple-700 hover:border-purple-200 p-4 md:px-3 md:py-1.5 rounded-xl md:rounded-lg text-sm transition-colors w-full md:w-auto active:scale-95" onClick={() => setIsAddEmployeeOpen(true)}>
                    <UserPlus className="w-6 h-6 md:w-4 md:h-4 mb-2 md:mb-0 md:mr-2 text-purple-500" />
                    <span className="whitespace-nowrap text-xs md:text-sm font-semibold md:font-medium">Add Employee</span>
                </button>
                <button className="flex flex-col md:flex-row items-center justify-center md:justify-start bg-surface text-fg-2 border border-line hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 p-4 md:px-3 md:py-1.5 rounded-xl md:rounded-lg text-sm transition-colors w-full md:w-auto active:scale-95" onClick={() => setIsAppreciationOpen(true)}>
                    <Award className="w-6 h-6 md:w-4 md:h-4 mb-2 md:mb-0 md:mr-2 text-emerald-500" />
                    <span className="whitespace-nowrap text-xs md:text-sm font-semibold md:font-medium">Appreciate</span>
                </button>
                <button className="flex flex-col md:flex-row items-center justify-center md:justify-start bg-surface text-fg-2 border border-line hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 p-4 md:px-3 md:py-1.5 rounded-xl md:rounded-lg text-sm transition-colors w-full md:w-auto active:scale-95" onClick={() => router.push('/payroll/run')}>
                    <CreditCard className="w-6 h-6 md:w-4 md:h-4 mb-2 md:mb-0 md:mr-2 text-blue-500" />
                    <span className="whitespace-nowrap text-xs md:text-sm font-semibold md:font-medium">Run Payroll</span>
                </button>
                <button className="flex flex-col md:flex-row items-center justify-center md:justify-start bg-surface text-fg-2 border border-line hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200 p-4 md:px-3 md:py-1.5 rounded-xl md:rounded-lg text-sm transition-colors w-full md:w-auto active:scale-95" onClick={() => setIsNoticeOpen(true)}>
                    <Megaphone className="w-6 h-6 md:w-4 md:h-4 mb-2 md:mb-0 md:mr-2 text-orange-500" />
                    <span className="whitespace-nowrap text-xs md:text-sm font-semibold md:font-medium">Post Notice</span>
                </button>
            </div>

            {isAddEmployeeOpen && (
                <AddEmployeeModal isOpen={isAddEmployeeOpen} onClose={() => setIsAddEmployeeOpen(false)} />
            )}

            {isAppreciationOpen && (
                <CreateAppreciationModal onClose={() => setIsAppreciationOpen(false)} />
            )}

            {isNoticeOpen && (
                <AddNoticeModal onClose={() => setIsNoticeOpen(false)} />
            )}
        </div>
    );
}
