'use client';
import React, { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
    Upload, Download, X, Check, AlertTriangle,
    FileSpreadsheet, ChevronDown, ChevronUp, Info,
    Sparkles, Loader2
} from 'lucide-react';
import api from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '../common/Button';

interface ImportLeaveRequestsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

interface RequestPreviewRow {
    row: number;
    email: string;
    employeeName: string;
    leaveType: string;
    fromDate: string;
    toDate: string;
    isHalfDay: boolean;
    days: number;
    status?: string;
    reason: string;
    approvedBy?: string;
    rejectNote?: string;
    isValid: boolean;
    issues: string[];
    warnings?: string[];
    action?: 'CREATE' | 'UPDATE' | 'UNCHANGED' | null;
    existingStatus?: string;
    changes?: string[];
}

interface RequestPreviewData {
    totalRows: number;
    validCount: number;
    invalidCount: number;
    createCount?: number;
    updateCount?: number;
    unchangedCount?: number;
    warningCount?: number;
    rowPreviews: RequestPreviewRow[];
}

export function ImportLeaveRequestsModal({ isOpen, onClose, onSuccess }: ImportLeaveRequestsModalProps) {
    if (!isOpen) return null;

    const qc = useQueryClient();
    const fileRef = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [stage, setStage] = useState<'idle' | 'validating' | 'preview' | 'importing' | 'done'>('idle');
    const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
    const [dragging, setDragging] = useState<boolean>(false);

    // Progress animation state
    const [progress, setProgress] = useState(0);
    const [progressText, setProgressText] = useState('');
    const [processedRows, setProcessedRows] = useState(0);

    // Preview & Result states
    const [preview, setPreview] = useState<RequestPreviewData | null>(null);
    const [result, setResult] = useState<any | null>(null);
    const [apiError, setApiError] = useState('');
    const [showErrors, setShowErrors] = useState(true);

    const handleClose = () => {
        setFile(null);
        setPreview(null);
        setResult(null);
        setApiError('');
        setStage('idle');
        setProgress(0);
        onClose();
    };

    const downloadTemplate = async () => {
        try {
            setDownloadingTemplate(true);
            const res = await api.get('/leaves/download-requests-import-template', { responseType: 'blob' });
            const url = URL.createObjectURL(new Blob([res.data]));
            const a = document.createElement('a');
            a.href = url;
            a.download = 'wefikhr_leave_requests_import_template.xlsx';
            a.click();
            URL.revokeObjectURL(url);
            toast.success('Sample template downloaded successfully');
        } catch {
            setApiError('Failed to download sample template');
            toast.error('Failed to download sample template');
        } finally {
            setDownloadingTemplate(false);
        }
    };

    const handleFile = async (f: File) => {
        setFile(f);
        setPreview(null);
        setApiError('');
        setStage('validating');
        setProgress(0);
        setProgressText('Uploading file bytes to server...');

        let currentPct = 0;
        let serverInterval: NodeJS.Timeout | null = null;

        const fd = new FormData();
        fd.append('file', f);

        try {
            const res = await api.post('/leaves/preview-import-requests-excel', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (progressEvent) => {
                    if (progressEvent.total) {
                        const uploadPct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                        const scaledUpload = Math.round(uploadPct * 0.25);
                        if (scaledUpload > currentPct && currentPct < 25) {
                            currentPct = scaledUpload;
                            setProgress(currentPct);
                            setProgressText(`Uploading file bytes (${uploadPct}%)...`);
                        }

                        if (uploadPct >= 100 && !serverInterval) {
                            currentPct = 25;
                            setProgress(25);
                            setProgressText('Server analyzing Excel structure & validating rows...');

                            serverInterval = setInterval(() => {
                                if (currentPct < 88) {
                                    currentPct += 2;
                                    setProgress(currentPct);
                                    if (currentPct <= 50) {
                                        setProgressText('Checking column headers & required fields...');
                                    } else if (currentPct <= 75) {
                                        setProgressText('Verifying employee emails & leave policies...');
                                    } else {
                                        setProgressText('Calculating working days & checking balances...');
                                    }
                                }
                            }, 120);
                        }
                    }
                },
            });

            if (serverInterval) clearInterval(serverInterval);
            const data: RequestPreviewData = res.data.data || res.data;
            setProgress(100);
            setProgressText('Validation completed!');
            setTimeout(() => {
                setPreview(data);
                setStage('preview');
            }, 300);
        } catch (e: any) {
            if (serverInterval) clearInterval(serverInterval);
            const errMsg = e.response?.data?.message || 'Failed to validate file. Check format.';
            setApiError(errMsg);
            setStage('idle');
            toast.error(errMsg);
        }
    };

    const handleImport = async () => {
        if (!file || !preview) return;

        setStage('importing');
        setApiError('');
        setProgress(0);
        setProgressText('Sending payload to server...');
        setProcessedRows(0);

        const totalTarget = (preview.createCount !== undefined ? (preview.createCount + (preview.updateCount ?? 0)) : preview.validCount) || preview.totalRows || 1;
        let currentPct = 0;
        let rowsDone = 0;
        let serverInterval: NodeJS.Timeout | null = null;

        const fd = new FormData();
        fd.append('file', file);

        try {
            const res = await api.post('/leaves/import-requests-excel', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (progressEvent) => {
                    if (progressEvent.total) {
                        const uploadPct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                        const scaledUpload = Math.round(uploadPct * 0.20);
                        if (scaledUpload > currentPct && currentPct < 20) {
                            currentPct = scaledUpload;
                            setProgress(currentPct);
                            setProgressText(`Sending file payload (${uploadPct}%)...`);
                        }

                        if (uploadPct >= 100 && !serverInterval) {
                            currentPct = 20;
                            setProgress(20);
                            setProgressText(`Server creating leave requests (1 of ${totalTarget})...`);

                            const stepTime = Math.max(40, Math.min(150, Math.floor(5000 / totalTarget)));

                            serverInterval = setInterval(() => {
                                if (currentPct < 94) {
                                    currentPct += 1;
                                    rowsDone = Math.min(totalTarget, Math.ceil(((currentPct - 20) / 74) * totalTarget));
                                    setProgress(currentPct);
                                    setProcessedRows(rowsDone);

                                    if (currentPct <= 50) {
                                        setProgressText(`Creating leave request ${rowsDone} of ${totalTarget}...`);
                                    } else if (currentPct <= 80) {
                                        setProgressText(`Processing and saving leave requests (${rowsDone} of ${totalTarget})...`);
                                    } else {
                                        setProgressText(`Finalizing database records (${rowsDone} of ${totalTarget})...`);
                                    }
                                }
                            }, stepTime);
                        }
                    }
                },
            });

            if (serverInterval) clearInterval(serverInterval);
            const data = res.data.data || res.data;
            setProgress(100);
            setProcessedRows(totalTarget);
            setProgressText(`All ${totalTarget} leave requests successfully saved!`);

            setTimeout(() => {
                setResult(data);
                setStage('done');
                qc.invalidateQueries({ queryKey: ['leave-requests'] });
                qc.invalidateQueries({ queryKey: ['my-leaves'] });
                qc.invalidateQueries({ queryKey: ['dashboard-hr-manager'] });
                qc.invalidateQueries({ queryKey: ['dashboard-org-admin'] });

                if (onSuccess) onSuccess();
            }, 300);
        } catch (e: any) {
            if (serverInterval) clearInterval(serverInterval);
            const errMsg = e.response?.data?.message || e.message || 'Import failed';
            setApiError(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
            setStage('preview');
            toast.error(errMsg);
        }
    };

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) handleFile(f);
    };

    const invalidRows = preview?.rowPreviews.filter(r => !r.isValid) || [];
    const validCount = preview?.validCount || 0;
    const invalidCount = preview?.invalidCount || 0;
    const totalCount = preview?.totalRows || 0;
    const createCount = preview?.createCount ?? validCount;
    const updateCount = preview?.updateCount ?? 0;
    const unchangedCount = preview?.unchangedCount ?? 0;
    const warningCount = preview?.warningCount ?? 0;
    const importableCount = createCount + updateCount;
    const updateRows = preview?.rowPreviews.filter(r => r.isValid && r.action === 'UPDATE') || [];
    const warningRows = preview?.rowPreviews.filter(r => r.isValid && (r.warnings?.length || 0) > 0) || [];

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
            <div className="bg-white rounded-md w-full animate-scale-up max-w-xl max-h-[90vh] flex flex-col shadow-2xl">

                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-brand-100 rounded-lg flex items-center justify-center">
                            <FileSpreadsheet className="w-4 h-4 text-brand-600" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-gray-900">Import Leave Requests</h2>
                            <p className="text-[10px] text-gray-400">Bulk-import leave applications from Excel spreadsheet</p>
                        </div>
                    </div>
                    <button onClick={handleClose} className="p-1 hover:bg-gray-100 rounded-lg text-gray-400 cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body Content */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

                    {/* ANIMATED PROGRESS SCREEN (ONLY SHOWN DURING VALIDATING & IMPORTING) */}
                    {(stage === 'validating' || stage === 'importing') ? (
                        <div className="py-8 px-4 space-y-6">
                            {/* Animated Center Icon */}
                            <div className="flex flex-col items-center justify-center text-center space-y-4">
                                <div className="relative flex items-center justify-center w-24 h-24">
                                    <div className="absolute inset-0 rounded-full bg-brand-500/20 animate-ping" />
                                    <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-brand-500 via-indigo-500 to-purple-500 animate-spin opacity-80 blur-[2px]" />
                                    <div className="relative w-20 h-20 rounded-full bg-white flex items-center justify-center border border-brand-100 shadow-lg">
                                        <Loader2 className="w-10 h-10 text-brand-600 animate-spin" />
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-base font-bold text-gray-900">
                                        {stage === 'validating' ? 'Validating Spreadsheet Data' : 'Importing Leave Requests'}
                                    </h3>
                                    <p className="text-xs text-brand-600 font-semibold mt-1 animate-pulse">
                                        {progressText}
                                    </p>
                                </div>
                            </div>

                            {/* Progress Bar Container */}
                            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-3.5 shadow-inner">
                                <div className="flex items-center justify-between text-xs font-semibold">
                                    <span className="text-slate-600 flex items-center gap-1.5">
                                        <Sparkles className="w-4 h-4 text-brand-500 animate-bounce" />
                                        {stage === 'importing' && preview ? (
                                            <span>
                                                Processing record <strong className="text-brand-700 font-mono text-sm">{processedRows}</strong> of <strong className="text-slate-900 font-mono text-sm">{importableCount}</strong>
                                            </span>
                                        ) : (
                                            <span>Analyzing file integrity & server database setup</span>
                                        )}
                                    </span>
                                    <span className="font-mono text-brand-700 font-extrabold text-base bg-brand-50 border border-brand-200/70 px-2.5 py-0.5 rounded-md">
                                        {progress}%
                                    </span>
                                </div>

                                {/* Track & Bar */}
                                <div className="w-full h-3.5 bg-slate-200/90 rounded-full overflow-hidden p-0.5 relative shadow-inner">
                                    <div
                                        className="h-full bg-gradient-to-r from-brand-500 via-indigo-500 to-purple-500 rounded-full transition-all duration-300 ease-out relative overflow-hidden shadow-sm"
                                        style={{ width: `${progress}%` }}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
                                    </div>
                                </div>
                            </div>

                            {/* Info Cards */}
                            <div className="grid grid-cols-2 gap-3 text-center text-xs">
                                <div className="bg-white border border-gray-200/80 p-3 rounded-xl shadow-2xs">
                                    <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">File Name</p>
                                    <p className="font-semibold text-gray-800 truncate mt-0.5">{file?.name || 'Spreadsheet'}</p>
                                </div>
                                <div className="bg-white border border-gray-200/80 p-3 rounded-xl shadow-2xs">
                                    <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">Status</p>
                                    <p className="font-semibold text-brand-600 capitalize mt-0.5">{stage}...</p>
                                </div>
                            </div>
                        </div>
                    ) : (stage === 'idle' || stage === 'preview') ? (
                        <>
                            {/* Step 1 */}
                            <div>
                                <div className="flex items-center gap-2.5 mb-3">
                                    <span className="w-6 h-6 bg-brand-100 text-brand-700 text-xs font-bold rounded-full flex items-center justify-center shrink-0 border border-brand-200">1</span>
                                    <p className="text-sm font-semibold text-gray-900">Download & Fill Template</p>
                                </div>
                                <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3 ml-2">
                                    <div className="flex items-center gap-3">
                                        <button
                                            onClick={downloadTemplate}
                                            disabled={downloadingTemplate}
                                            className="flex items-center justify-center gap-2 text-sm font-semibold text-brand-700 bg-brand-50 border border-brand-200 hover:bg-brand-100 px-4 py-2.5 rounded-lg transition-colors cursor-pointer"
                                        >
                                            {downloadingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                            Download .xlsx Template
                                        </button>
                                    </div>

                                    <div className="bg-blue-50/50 border border-blue-100/60 rounded-lg p-3 flex gap-2.5">
                                        <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                                        <div className="text-xs text-blue-800 space-y-1 leading-relaxed">
                                            <p><span className="font-semibold text-blue-900">Required Columns:</span> Employee Email, Leave Type, From Date (YYYY-MM-DD), To Date (YYYY-MM-DD)</p>
                                            <p><span className="font-semibold text-blue-900">Allowed Status Types:</span> <code className="bg-blue-100 px-1 py-0.5 rounded text-blue-900 font-mono">PENDING</code>, <code className="bg-blue-100 px-1 py-0.5 rounded text-blue-900 font-mono">APPROVED</code>, <code className="bg-blue-100 px-1 py-0.5 rounded text-blue-900 font-mono">REJECTED</code>, <code className="bg-blue-100 px-1 py-0.5 rounded text-blue-900 font-mono">CANCELLED</code> <span className="text-blue-700">(Case-insensitive, default if blank: <code className="bg-blue-100 px-1 py-0.5 rounded text-blue-900 font-mono">PENDING</code>)</span></p>
                                            <p><span className="font-semibold text-blue-900">Optional Columns:</span> Status, Half Day (Yes/No), Reason, approvedBy/rejectedBy (Reviewer Email), Reject Note</p>
                                            <p><span className="font-semibold text-blue-900">Validation:</span> Checks valid status, employee email exists, leave policy is active, reviewer email is valid, and balance is available.</p>
                                            <p><span className="font-semibold text-blue-900">Existing leaves:</span> A row with the same employee, From Date and To Date as an existing leave <strong>updates</strong> that leave (status, type, reason, reviewer) and adjusts the balance. Blank Reason / Reviewer cells keep the current values. Identical rows are left untouched.</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Step 2 */}
                            <div className="pt-2">
                                <div className="flex items-center gap-2.5 mb-3">
                                    <span className="w-6 h-6 bg-brand-100 text-brand-700 text-xs font-bold rounded-full flex items-center justify-center shrink-0 border border-brand-200">2</span>
                                    <p className="text-sm font-semibold text-gray-900">Upload Data File</p>
                                </div>
                                <div className="ml-2">
                                    <div
                                        onDragOver={e => { e.preventDefault(); setDragging(true); }}
                                        onDragLeave={() => setDragging(false)}
                                        onDrop={onDrop}
                                        onClick={() => stage === 'idle' && fileRef.current?.click()}
                                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all ${dragging ? 'border-brand-500 bg-brand-50 cursor-pointer' :
                                            file && stage !== 'idle' ? 'border-emerald-300 bg-emerald-50/50 cursor-default' :
                                                'border-gray-200 hover:border-brand-400 hover:bg-gray-50 cursor-pointer'
                                            }`}
                                    >
                                        <input
                                            ref={fileRef}
                                            type="file"
                                            accept=".xlsx,.xls"
                                            className="hidden"
                                            onChange={e => {
                                                if (e.target.files?.[0]) handleFile(e.target.files[0]);
                                                e.target.value = '';
                                            }}
                                        />

                                        {file ? (
                                            <div className="flex items-center justify-center gap-3 bg-white px-4 py-2 rounded-lg border border-emerald-100 shadow-sm">
                                                <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
                                                <span className="text-sm font-medium text-emerald-700 truncate max-w-[200px]">{file.name}</span>
                                                <button
                                                    onClick={e => { e.stopPropagation(); setFile(null); setPreview(null); setStage('idle'); setApiError(''); }}
                                                    className="text-gray-400 hover:text-red-500 p-1 ml-1 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-3">
                                                    <Upload className="w-5 h-5 text-gray-500" />
                                                </div>
                                                <p className="text-sm text-gray-700 font-medium">Click to upload or drag and drop</p>
                                                <p className="text-xs text-gray-400 mt-1">XLSX or XLS (max. 10MB)</p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* API Error Alert */}
                            {apiError && (
                                <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    {apiError}
                                </div>
                            )}

                            {/* Step 3: Preview */}
                            {stage === 'preview' && preview && (
                                <div className="space-y-3 pt-2">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 bg-brand-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shrink-0">3</span>
                                        <p className="text-xs font-semibold text-gray-700">Review Results</p>
                                    </div>

                                    <div className="grid grid-cols-4 gap-2">
                                        <div className="bg-gray-50 rounded-xl p-3 text-center border border-gray-200">
                                            <p className="text-xl font-bold text-gray-900">{totalCount}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">Total rows</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${createCount > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
                                            <p className={`text-xl font-bold ${createCount > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>{createCount}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">New</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${updateCount > 0 ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-200'}`}>
                                            <p className={`text-xl font-bold ${updateCount > 0 ? 'text-blue-700' : 'text-gray-400'}`}>{updateCount}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">Will update</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${invalidCount > 0 ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'}`}>
                                            <p className={`text-xl font-bold ${invalidCount > 0 ? 'text-red-600' : 'text-gray-400'}`}>{invalidCount}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">Issues</p>
                                        </div>
                                    </div>

                                    {updateRows.length > 0 && (
                                        <div className="border border-blue-200 rounded-xl overflow-hidden">
                                            <div className="px-4 py-2.5 bg-blue-50 text-xs font-semibold text-blue-700 flex items-center gap-1.5">
                                                <Info className="w-3.5 h-3.5" />
                                                {updateRows.length} existing leave{updateRows.length !== 1 ? 's' : ''} will be updated (not duplicated)
                                            </div>
                                            <div className="divide-y divide-gray-100 max-h-32 overflow-y-auto">
                                                {updateRows.map((r) => (
                                                    <div key={r.row} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                        <span className="text-gray-400 shrink-0 font-mono w-10">Row {r.row}</span>
                                                        <span className="text-gray-500 shrink-0 max-w-[120px] truncate">{r.email}</span>
                                                        <span className="text-blue-700 flex-1">{(r.changes || []).join(', ')}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {unchangedCount > 0 && (
                                        <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-4 py-2.5 border border-gray-200">
                                            {unchangedCount} row{unchangedCount !== 1 ? 's are' : ' is'} already up to date and will be left as is.
                                        </p>
                                    )}

                                    {warningCount > 0 && (
                                        <div className="border border-yellow-200 rounded-xl overflow-hidden">
                                            <div className="px-4 py-2.5 bg-yellow-50 text-xs font-semibold text-yellow-800 flex items-center gap-1.5">
                                                <AlertTriangle className="w-3.5 h-3.5" />
                                                {warningCount} row{warningCount !== 1 ? 's' : ''} will import with a note
                                            </div>
                                            <div className="divide-y divide-gray-100 max-h-28 overflow-y-auto">
                                                {warningRows.map((r) => (
                                                    <div key={r.row} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                        <span className="text-gray-400 shrink-0 font-mono w-10">Row {r.row}</span>
                                                        <span className="text-yellow-800 flex-1">{(r.warnings || []).join(', ')}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {invalidCount > 0 && (
                                        <div className="border border-amber-200 rounded-xl overflow-hidden">
                                            <button
                                                onClick={() => setShowErrors(e => !e)}
                                                className="w-full flex items-center justify-between px-4 py-2.5 bg-amber-50 text-xs font-semibold text-amber-700 cursor-pointer"
                                            >
                                                <div className="flex items-center gap-1.5">
                                                    <AlertTriangle className="w-3.5 h-3.5" />
                                                    {invalidCount} row{invalidCount !== 1 ? 's' : ''} with issues — will be skipped
                                                </div>
                                                {showErrors ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                            </button>
                                            {showErrors && (
                                                <div className="divide-y divide-gray-100 max-h-36 overflow-y-auto">
                                                    {invalidRows.map((r) => (
                                                        <div key={r.row} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                            <span className="text-gray-400 shrink-0 font-mono w-10">Row {r.row}</span>
                                                            <span className="text-gray-500 shrink-0 max-w-[120px] truncate">{r.email}</span>
                                                            <span className="text-red-600 flex-1">{r.issues.join(', ')}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {validCount === 0 && (
                                        <p className="text-xs text-red-600 bg-red-50 rounded-lg px-4 py-3 border border-red-200">
                                            No valid rows to import. Fix the issues above, then re-upload the file.
                                        </p>
                                    )}
                                    {validCount > 0 && importableCount === 0 && (
                                        <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-4 py-3 border border-gray-200">
                                            Nothing to change - every valid row already matches an existing leave.
                                        </p>
                                    )}
                                </div>
                            )}
                        </>
                    ) : null}

                    {/* STUNNING DONE STAGE */}
                    {stage === 'done' && (
                        <div className="py-6 px-3 space-y-6">
                            {/* Hero Animated Success Badge */}
                            <div className="flex flex-col items-center justify-center text-center space-y-3">
                                <div className="relative flex items-center justify-center w-20 h-20">
                                    <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
                                    <div className="relative w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-300 flex items-center justify-center shadow-lg">
                                        <Check className="w-8 h-8 text-emerald-600" />
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-xl font-extrabold text-gray-900 tracking-tight">Import Successful!</h3>
                                    <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto leading-relaxed">
                                        Leave requests have been saved to your organization - new ones created, existing ones updated.
                                    </p>
                                </div>
                            </div>

                            {/* Summary Stat Grid */}
                            <div className="grid grid-cols-4 gap-2.5">
                                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-emerald-700 font-mono">
                                        {result?.createdCount ?? result?.importedCount ?? result?.successCount ?? preview?.validCount ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider mt-1">Created</p>
                                </div>
                                <div className="bg-blue-50/80 border border-blue-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-blue-700 font-mono">
                                        {result?.updatedCount ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-blue-800 uppercase tracking-wider mt-1">Updated</p>
                                </div>
                                <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-amber-700 font-mono">
                                        {result?.skippedCount ?? preview?.invalidCount ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider mt-1">Skipped</p>
                                </div>
                                <div className="bg-rose-50/80 border border-rose-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-rose-600 font-mono">
                                        {result?.errorCount ?? invalidCount ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-rose-800 uppercase tracking-wider mt-1">Issues</p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between">
                    {stage === 'preview' ? (
                        <>
                            <button
                                onClick={() => { setFile(null); setPreview(null); setStage('idle'); setApiError(''); }}
                                className="text-xs font-semibold text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
                            >
                                ← Choose Different File
                            </button>
                            <div className="flex items-center gap-2">
                                <Button
                                    onClick={handleClose}
                                    className="bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 font-semibold"
                                    label="Cancel"
                                />
                                <Button
                                    onClick={handleImport}
                                    disabled={importableCount === 0}
                                    label={updateCount > 0
                                        ? `Import ${createCount} new, update ${updateCount}`
                                        : `Import ${importableCount} Request${importableCount !== 1 ? 's' : ''}`}
                                    className="bg-brand-600 text-white hover:bg-brand-700 font-semibold"
                                />
                            </div>
                        </>
                    ) : stage === 'done' ? (
                        <div className="w-full flex justify-end">
                            <Button
                                onClick={handleClose}
                                label="Close"
                                className="bg-brand-600 text-white hover:bg-brand-700 font-semibold"
                            />
                        </div>
                    ) : (
                        <div className="w-full flex justify-end gap-2">
                            <Button
                                onClick={handleClose}
                                className="bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 font-semibold"
                                label="Cancel"
                                disabled={stage === 'validating' || stage === 'importing'}
                            />
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}