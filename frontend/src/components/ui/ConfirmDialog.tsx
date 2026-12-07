'use client';
import { AlertTriangle, AlertCircle, Info, CheckCircle, X } from 'lucide-react';

interface ConfirmDialogProps {
    title: string;
    message: string;
    warning?: string;
    confirmLabel: string;
    confirmColor?: string;
    onConfirm: () => void;
    onCancel: () => void;
    loading?: boolean;
    type?: 'info' | 'success' | 'warning' | 'danger';
}

export default function ConfirmDialog({
    title,
    message,
    warning,
    confirmLabel,
    confirmColor = 'bg-brand-600 hover:bg-brand-700',
    onConfirm,
    onCancel,
    loading,
    type = 'warning',
}: ConfirmDialogProps) {
    const getTypeIcon = (t: string) => {
        switch (t) {
            case 'success':
                return <CheckCircle className="w-6 h-6 text-emerald-600" />;
            case 'danger':
                return <AlertTriangle className="w-6 h-6 text-rose-600" />;
            case 'warning':
                return <AlertTriangle className="w-6 h-6 text-orange-600" />;
            default:
                return <Info className="w-6 h-6 text-blue-600" />;
        }
    };

    const getTypeBg = (t: string) => {
        switch (t) {
            case 'success':
                return 'bg-emerald-50 border-emerald-100 text-emerald-600';
            case 'danger':
                return 'bg-rose-50 border-rose-100 text-rose-600';
            case 'warning':
                return 'bg-orange-50 border-orange-100 text-orange-600';
            default:
                return 'bg-blue-50 border-blue-100 text-blue-600';
        }
    };

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4" onClick={onCancel}>
            <div className="bg-surface rounded-xl w-full max-w-sm p-6 text-center animate-scale-up border border-line shadow-xl relative" onClick={e => e.stopPropagation()}>
                <button
                    onClick={onCancel}
                    className="absolute right-3 top-3 p-1.5 hover:bg-surface-3 rounded-md text-fg-subtle hover:text-fg-2 transition-colors cursor-pointer"
                >
                    <X className="w-4 h-4" />
                </button>
                <div className="flex flex-col items-center gap-3.5 mb-5 mt-2">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 border ${getTypeBg(type)}`}>
                        {getTypeIcon(type)}
                    </div>
                    <div>
                        <h3 className="text-fg font-semibold text-base leading-snug">{title}</h3>
                        <p className="text-fg-muted text-[13px] mt-1.5 leading-relaxed px-2">{message}</p>
                    </div>
                </div>
                {warning && (
                    <div className="bg-surface-2 border border-line rounded-lg px-3.5 py-3 text-xs text-fg-muted flex items-start gap-2 text-left leading-relaxed">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-fg-subtle" />
                        <span>{warning}</span>
                    </div>
                )}
                <div className="flex gap-2.5 mt-6 w-full">
                    <button
                        onClick={onCancel}
                        className="flex-1 h-9 border border-line-strong bg-surface text-fg-2 text-sm font-medium rounded-md shadow-xs hover:bg-surface-3 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={loading}
                        className={`flex-1 h-9 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-md shadow-sm transition-colors disabled:opacity-60 ${confirmColor}`}
                    >
                        {loading ? 'Processing…' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

