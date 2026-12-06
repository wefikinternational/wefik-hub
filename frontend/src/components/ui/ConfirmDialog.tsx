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
            <div className="bg-white rounded-md w-full max-w-sm p-6 text-center animate-scale-up border border-slate-100 relative" onClick={e => e.stopPropagation()}>
                <button
                    onClick={onCancel}
                    className="absolute right-4 top-4 p-1 hover:bg-slate-50 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                    <X className="w-4 h-4" />
                </button>
                <div className="flex flex-col items-center gap-3.5 mb-5 mt-2">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 border ${getTypeBg(type)}`}>
                        {getTypeIcon(type)}
                    </div>
                    <div>
                        <h3 className="text-gray-900 font-bold text-base leading-snug">{title}</h3>
                        <p className="text-gray-500 text-xs mt-1.5 leading-relaxed px-2 font-medium">{message}</p>
                    </div>
                </div>
                {warning && (
                    <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 text-[11px] text-slate-500 flex items-start gap-2 text-left leading-relaxed font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                        <span>{warning}</span>
                    </div>
                )}
                <div className="flex gap-2.5 mt-6 w-full">
                    <button
                        onClick={onCancel}
                        className="flex-1 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={loading}
                        className={`flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60 ${confirmColor}`}
                    >
                        {loading ? 'Processing…' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

