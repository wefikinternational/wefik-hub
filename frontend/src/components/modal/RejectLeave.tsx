import Textarea from '@/components/ui/Textarea';
import { useState, useEffect } from 'react';
import { Button } from '../common/Button';

interface RejectLeaveModalProps {
    isOpen: boolean;
    isPending: boolean;
    onClose: () => void;
    onSubmit: (note: string) => void;
    what?: 'leave' | 'overtime';
}

export function RejectLeave({ isOpen, isPending, onClose, onSubmit, what = 'leave' }: RejectLeaveModalProps) {
    const [note, setNote] = useState('');

    useEffect(() => {
        if (isOpen) {
            setNote('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4">
            <div className="bg-surface animate-scale-up rounded-3xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 border border-line">
                <h2 className="text-lg font-semibold text-fg mb-2">Decline this {what === 'leave' ? 'leave' : 'overtime'}?</h2>
                <p className="text-sm text-fg-2 mb-4">Say why, so that they understand. You can leave this empty.</p>
                <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Reason"
                    rows={3}
                    className="w-full px-3 py-2 border border-line-strong rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none mb-5"
                />
                <div className="flex gap-3">
                    <Button
                        onClick={onClose}
                        disabled={isPending}
                        label='Cancel'
                        variant="secondary" size="lg" className="flex-1"
                    />

                    <Button
                        onClick={() => onSubmit(note)}
                        disabled={isPending}
                        loading={isPending}
                        label={isPending ? 'Declining' : 'Decline'}
                        variant="danger" size="lg" className="flex-1"
                    />
                </div>
            </div>
        </div>
    );
}
