import React from 'react';
import { X } from 'lucide-react';

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    icon: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel: () => void;
    isLoading?: boolean;
    danger?: boolean; // Red for danger actions, blue for normal
}

export function ConfirmAlertModal({
    isOpen,
    title,
    message,
    icon,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    onConfirm,
    onCancel,
    isLoading = false,
    danger = true,
}: ConfirmModalProps) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
            <div className="bg-surface border border-line rounded-3xl shadow-xl animate-scale-up max-w-sm w-full p-6 text-center">
                <div className="flex justify-center mb-4">
                    {icon}
                </div>
                <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg mb-1.5">
                    {title}
                </h2>
                <p className="text-[13px] text-fg-muted mb-6 leading-relaxed">
                    {message}
                </p>

                <div className="flex gap-3">
                    <button
                        onClick={onCancel}
                        disabled={isLoading}
                        className="flex-1 h-9 rounded-md cursor-pointer font-medium text-sm transition-colors bg-surface border border-line-strong hover:bg-surface-3 text-fg-2 disabled:opacity-50 disabled:pointer-events-none"
                    >
                        {cancelText}
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={isLoading}
                        className={`flex-1 h-9 rounded-md cursor-pointer font-medium text-sm transition-colors shadow-sm text-white disabled:opacity-50 disabled:pointer-events-none ${danger
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-brand-600 hover:bg-brand-700'
                            }`}
                    >
                        {isLoading ? `${confirmText}...` : confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}
