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
            <div className="bg-white rounded-md animate-scale-up max-w-sm w-full p-8 text-center animate-in fade-in zoom-in-95">
                <div className="flex justify-center mb-4">
                    {icon}
                </div>
                <h2 className="text-lg font-black text-gray-900 mb-2">
                    {title}
                </h2>
                <p className="text-sm text-gray-500 mb-6">
                    {message}
                </p>

                <div className="flex gap-3">
                    <button
                        onClick={onCancel}
                        disabled={isLoading}
                        className="flex-1 py-2.5 rounded-md cursor-pointer font-bold text-sm transition-all bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-50 disabled:pointer-events-none"
                    >
                        {cancelText}
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={isLoading}
                        className={`flex-1 py-2.5 rounded-md cursor-pointer font-bold text-sm transition-all text-white disabled:opacity-50 disabled:pointer-events-none ${danger
                            ? 'bg-red-600 hover:bg-red-500'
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
