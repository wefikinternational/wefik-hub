import Textarea from '@/components/ui/Textarea';
import { useState, useEffect } from 'react';
import { Button } from '../common/Button';

interface RejectLeaveModalProps {
    isOpen: boolean;
    isPending: boolean;
    onClose: () => void;
    onSubmit: (note: string) => void;
}

export function RejectLeave({ isOpen, isPending, onClose, onSubmit }: RejectLeaveModalProps) {
    const [note, setNote] = useState('');

    useEffect(() => {
        if (isOpen) {
            setNote('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4">
            <div className="bg-surface animate-scale-up rounded-md max-w-sm w-full p-6 animate-in fade-in zoom-in-95 border border-line shadow-xs">
                <h2 className="text-lg font-semibold text-fg mb-2">Reject Leave Request</h2>
                <p className="text-sm text-fg-2 mb-4">Please provide a reason for rejecting this leave request (optional).</p>
                <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Reason for rejection..."
                    rows={3}
                    className="w-full px-3 py-2 border border-line-strong rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none mb-5"
                />
                <div className="flex gap-3">
                    <Button
                        onClick={onClose}
                        disabled={isPending}
                        label='Cancel'
                        className="flex-1 py-2 rounded-lg font-semibold text-sm bg-surface-3 hover:bg-surface-4 text-fg-2 transition-colors disabled:opacity-50"
                    />

                    <Button
                        onClick={() => onSubmit(note)}
                        disabled={isPending}
                        loading={isPending}
                        label={isPending ? 'Rejecting...' : 'Reject'}
                        className="flex-1 py-2 rounded-lg font-semibold text-sm bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
                    />
                </div>
            </div>
        </div>
    );
}
