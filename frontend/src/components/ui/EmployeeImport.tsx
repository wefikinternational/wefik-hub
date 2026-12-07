'use client';
import { showCredentials, showCredentialsFromResponse } from '@/components/employees/CredentialsDialog';
import Input from '@/components/ui/Input';
import { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import {
    Upload, Download, X, Check, AlertTriangle,
    FileSpreadsheet, ChevronDown, ChevronUp, Users, Info,
    Sparkles, Loader2
} from 'lucide-react';

interface ImportResult {
    total: number;
    success: number;
    skipped: number;
    errors: { row: number; email: string; reason: string }[];
    credentials?: { name: string; email: string; tempPassword: string }[];
}

export default function EmployeeImport({ onClose }: { onClose: () => void }) {
    const qc = useQueryClient();
    const fileRef = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [stage, setStage] = useState<'idle' | 'validating' | 'preview' | 'importing' | 'done'>('idle');
    const [preview, setPreview] = useState<ImportResult | null>(null);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [apiError, setApiError] = useState('');
    const [showErrors, setShowErrors] = useState(true);
    const [dragging, setDragging] = useState(false);

    // Progress animation state
    const [progress, setProgress] = useState(0);
    const [progressText, setProgressText] = useState('');
    const [processedRows, setProcessedRows] = useState(0);

    const downloadTemplate = async () => {
        try {
            const res = await api.get('/employees/import/template', { responseType: 'blob' });
            const url = URL.createObjectURL(res.data);
            const a = document.createElement('a');
            a.href = url; a.download = 'wefikhr_employee_import_template.xlsx'; a.click();
            URL.revokeObjectURL(url);
        } catch { setApiError('Failed to download template'); }
    };

    const handleFile = async (f: File) => {
        setFile(f); setPreview(null); setApiError(''); setStage('validating');
        setProgress(0);
        setProgressText('Uploading file bytes to server...');

        let currentPct = 0;
        let serverInterval: NodeJS.Timeout | null = null;

        const fd = new FormData(); fd.append('file', f);
        try {
            const res = await api.post('/employees/import/preview', fd, {
                onUploadProgress: (progressEvent) => {
                    if (progressEvent.total) {
                        const uploadPct = Math.round((progressEvent.loaded * 100) / progressEvent.total);

                        // Map file upload to 0 - 25%
                        const scaledUpload = Math.round(uploadPct * 0.25);
                        if (scaledUpload > currentPct && currentPct < 25) {
                            currentPct = scaledUpload;
                            setProgress(currentPct);
                            setProgressText(`Uploading file bytes (${uploadPct}%)...`);
                        }

                        // When upload finishes (25%), start server row processing animation up to 88%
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
                                        setProgressText('Verifying email uniqueness & department matches...');
                                    } else {
                                        setProgressText('Finalizing pre-import validation...');
                                    }
                                }
                            }, 120);
                        }
                    }
                },
            });
            if (serverInterval) clearInterval(serverInterval);
            const data = res.data.data || res.data;
            setProgress(100);
            setProgressText('Validation completed!');
            setTimeout(() => {
                setPreview(data);
                setStage('preview');
            }, 300);
        } catch (e: any) {
            if (serverInterval) clearInterval(serverInterval);
            setApiError(e.response?.data?.message || 'Failed to validate file. Check the format.');
            setStage('idle');
        }
    };

    const handleImport = async () => {
        if (!file || !preview) return;
        setStage('importing'); setApiError('');
        setProgress(0);
        setProgressText('Sending payload to server...');
        setProcessedRows(0);

        const totalTarget = preview.success || preview.total || 1;
        let currentPct = 0;
        let rowsDone = 0;
        let serverInterval: NodeJS.Timeout | null = null;

        const fd = new FormData(); fd.append('file', file);
        try {
            const res = await api.post('/employees/import', fd, {
                onUploadProgress: (progressEvent) => {
                    if (progressEvent.total) {
                        const uploadPct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                        // Map upload to 0 - 20%
                        const scaledUpload = Math.round(uploadPct * 0.20);
                        if (scaledUpload > currentPct && currentPct < 20) {
                            currentPct = scaledUpload;
                            setProgress(currentPct);
                            setProgressText(`Sending file payload (${uploadPct}%)...`);
                        }

                        // When upload reaches 100% (20% progress), start server row-by-row creation up to 94%m
                        if (uploadPct >= 100 && !serverInterval) {
                            currentPct = 20;
                            setProgress(20);
                            setProgressText(`Server creating employee records (1 of ${totalTarget})...`);

                            const stepTime = Math.max(40, Math.min(150, Math.floor(5000 / totalTarget)));

                            serverInterval = setInterval(() => {
                                if (currentPct < 94) {
                                    currentPct += 1;
                                    rowsDone = Math.min(totalTarget, Math.ceil(((currentPct - 20) / 74) * totalTarget));
                                    setProgress(currentPct);
                                    setProcessedRows(rowsDone);

                                    if (currentPct <= 50) {
                                        setProgressText(`Creating employee record ${rowsDone} of ${totalTarget}...`);
                                    } else if (currentPct <= 80) {
                                        setProgressText(`Assigning departments & logins (${rowsDone} of ${totalTarget})...`);
                                    } else {
                                        setProgressText(`Finalizing database records & directory cache (${rowsDone} of ${totalTarget})...`);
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
            setProgressText(`All ${totalTarget} employees successfully imported!`);
            // Logins created by the import: shown once so HR can hand them over (CSV download).
            if (data?.credentials?.length) showCredentials(data.credentials, { title: `Login details for ${data.credentials.length} imported employees` });
            setTimeout(() => {
                setResult(data);
                setStage('done');
                qc.invalidateQueries({ queryKey: ['employees'] });
            }, 300);
        } catch (e: any) {
            if (serverInterval) clearInterval(serverInterval);
            console.error('Import API error:', e);
            const errMsg = e.response?.data?.message || e.message || 'Import failed';
            setApiError(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
            setStage('preview');
        }
    };

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault(); setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) handleFile(f);
    };

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
            <div className="bg-surface rounded-md w-full animate-scale-up max-w-xl max-h-[90vh] flex flex-col shadow-2xl border border-line shadow-xs">

                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-line">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-brand-100 rounded-lg flex items-center justify-center">
                            <Upload className="w-4 h-4 text-brand-600" />
                        </div>
                        <div>
                            <h2 className="text-[15px]  font-medium text-fg">Import Employees</h2>
                            <p className="text-[10px] text-fg-subtle">Bulk-import from Excel or CSV</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-surface-3 rounded-lg text-fg-subtle">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

                    {/* ANIMATED PROGRESS SCREEN (ONLY SHOWN DURING VALIDATING & IMPORTING) */}
                    {(stage === 'validating' || stage === 'importing') ? (
                        <div className="py-8 px-4 space-y-6">
                            {/* Animated Center Icon */}
                            <div className="flex flex-col items-center justify-center text-center space-y-4">
                                <div className="relative flex items-center justify-center w-24 h-24">
                                    <div className="absolute inset-0 rounded-full bg-brand-500/20 animate-ping" />
                                    <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-brand-500 via-indigo-500 to-purple-500 animate-spin opacity-80 blur-[2px]" />
                                    <div className="relative w-20 h-20 rounded-full bg-surface flex items-center justify-center border border-brand-100 shadow-lg">
                                        <Loader2 className="w-10 h-10 text-brand-600 animate-spin" />
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-[15px]  font-medium text-fg">
                                        {stage === 'validating' ? 'Validating Spreadsheet Data' : 'Importing Employee Profiles'}
                                    </h3>
                                    <p className="text-xs text-brand-600 font-semibold mt-1 animate-pulse">
                                        {progressText}
                                    </p>
                                </div>
                            </div>

                            {/* Progress Bar Container */}
                            <div className="bg-surface-2 border border-line/80 rounded-2xl p-5 space-y-3.5 shadow-inner">
                                <div className="flex items-center justify-between text-xs font-semibold">
                                    <span className="text-fg-2 flex items-center gap-1.5">
                                        <Sparkles className="w-4 h-4 text-brand-500 animate-bounce" />
                                        {stage === 'importing' && preview ? (
                                            <span>
                                                Processing record <strong className="text-brand-700 font-mono text-sm">{processedRows}</strong> of <strong className="text-fg font-mono text-sm">{preview.success}</strong>
                                            </span>
                                        ) : (
                                            <span>Analyzing file integrity & server database setup</span>
                                        )}
                                    </span>
                                    <span className="font-mono text-brand-700 font-semibold text-base bg-brand-50 border border-brand-200/70 px-2.5 py-0.5 rounded-md">
                                        {progress}%
                                    </span>
                                </div>

                                {/* Track & Bar */}
                                <div className="w-full h-3.5 bg-surface-4/90 rounded-full overflow-hidden p-0.5 relative shadow-inner">
                                    <div
                                        className="h-full bg-gradient-to-r from-brand-500 via-indigo-500 to-purple-500 rounded-full transition-all duration-300 ease-out relative overflow-hidden shadow-sm"
                                        style={{ width: `${progress}%` }}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
                                    </div>
                                </div>
                            </div>

                            {/* Info Card */}
                            <div className="grid grid-cols-2 gap-3 text-center text-xs">
                                <div className="bg-surface border border-line/80 p-3 rounded-xl shadow-2xs">
                                    <p className="text-[10px] text-fg-subtle font-semibold uppercase tracking-wider">File Name</p>
                                    <p className="font-semibold text-fg truncate mt-0.5">{file?.name || 'Spreadsheet'}</p>
                                </div>
                                <div className="bg-surface border border-line/80 p-3 rounded-xl shadow-2xs">
                                    <p className="text-[10px] text-fg-subtle font-semibold uppercase tracking-wider">Status</p>
                                    <p className="font-semibold text-brand-600 capitalize mt-0.5">{stage}...</p>
                                </div>
                            </div>
                        </div>
                    ) : (stage === 'idle' || stage === 'preview') ? (
                        <>
                            {/* Step 1 */}
                            <div>
                                <div className="flex items-center gap-2.5 mb-3">
                                    <span className="w-6 h-6 bg-brand-100 text-brand-700 text-xs font-semibold rounded-full flex items-center justify-center shrink-0 border border-brand-200">1</span>
                                    <p className="text-sm font-semibold text-fg">Download & Fill Template</p>
                                </div>
                                <div className="bg-surface rounded-xl border border-line p-4 space-y-3 ml-2">
                                    <button onClick={downloadTemplate}
                                        className="flex items-center justify-center w-full sm:w-auto gap-2 text-sm font-semibold text-brand-700 bg-brand-50 border border-brand-200 hover:bg-brand-100 px-4 py-2.5 rounded-lg transition-colors">
                                        <Download className="w-4 h-4" /> Download .xlsx Template
                                    </button>
                                    <div className="bg-blue-50/50 border border-blue-100/60 rounded-lg p-3 flex gap-2.5">
                                        <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                                        <div className="text-xs text-blue-800 space-y-1.5 leading-relaxed">
                                            <p><span className="font-semibold text-blue-900">Required:</span> First Name, Last Name, Work Email, Personal Email, Joining Date (DD/MM/YYYY)</p>
                                            <p><span className="font-semibold text-blue-900">Custom fields</span> appear as extra columns at the end of the template. Required custom fields must be filled.</p>
                                            <p><span className="font-semibold text-blue-900">Matching:</span> Department & Designation must match exactly.</p>
                                            <p className="text-red-600 font-medium pt-1">Remove the sample row before uploading!</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Step 2 */}
                            <div className="pt-2">
                                <div className="flex items-center gap-2.5 mb-3">
                                    <span className="w-6 h-6 bg-brand-100 text-brand-700 text-xs font-semibold rounded-full flex items-center justify-center shrink-0 border border-brand-200">2</span>
                                    <p className="text-sm font-semibold text-fg">Upload Data File</p>
                                </div>
                                <div className="ml-2">
                                    <div
                                        onDragOver={e => { e.preventDefault(); setDragging(true); }}
                                        onDragLeave={() => setDragging(false)}
                                        onDrop={onDrop}
                                        onClick={() => stage === 'idle' && fileRef.current?.click()}
                                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all ${dragging ? 'border-brand-500 bg-brand-50 cursor-pointer' :
                                            file && stage !== 'idle' ? 'border-emerald-300 bg-emerald-50/50 cursor-default' :
                                                'border-line hover:border-brand-400 hover:bg-surface-2 cursor-pointer'
                                            }`}>
                                        <Input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
                                            onChange={e => {
                                                if (e.target.files?.[0]) handleFile(e.target.files[0]);
                                                e.target.value = ''; // Reset input so same file can be uploaded again
                                            }} />

                                        {file ? (
                                            <div className="flex items-center justify-center gap-3 bg-surface px-4 py-2 rounded-lg border border-emerald-100 shadow-sm">
                                                <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
                                                <span className="text-sm font-medium text-emerald-700 truncate max-w-[200px]">{file.name}</span>
                                                <button onClick={e => { e.stopPropagation(); setFile(null); setPreview(null); setStage('idle'); setApiError(''); }}
                                                    className="text-fg-subtle hover:text-red-500 p-1 ml-1 rounded-md hover:bg-red-50 transition-colors">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="w-12 h-12 bg-surface-3 rounded-full flex items-center justify-center mb-3">
                                                    <Upload className="w-5 h-5 text-fg-muted" />
                                                </div>
                                                <p className="text-sm text-fg-2 font-medium">Click to upload or drag and drop</p>
                                                <p className="text-xs text-fg-subtle mt-1">XLSX, XLS, or CSV (max. 5MB)</p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* API error */}
                            {apiError && (
                                <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    {apiError}
                                </div>
                            )}

                            {/* Preview */}
                            {stage === 'preview' && preview && (
                                <div className="space-y-3 pt-2">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 bg-brand-600 text-white text-[10px] font-semibold rounded-full flex items-center justify-center shrink-0">3</span>
                                        <p className="text-xs font-semibold text-fg-2">Review Results</p>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="bg-surface-2 rounded-xl p-3 text-center border border-line">
                                            <p className="text-xl font-semibold text-fg">{preview.total}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">Total rows</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.success > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-surface-2 border-line'}`}>
                                            <p className={`text-xl font-semibold ${preview.success > 0 ? 'text-emerald-700' : 'text-fg-subtle'}`}>{preview.success}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">Ready to import</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.errors.length > 0 ? 'bg-red-50 border-red-200' : 'bg-surface-2 border-line'}`}>
                                            <p className={`text-xl font-semibold ${preview.errors.length > 0 ? 'text-red-600' : 'text-fg-subtle'}`}>{preview.errors.length}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">Issues</p>
                                        </div>
                                    </div>

                                    {preview.errors.length > 0 && (
                                        <div className="border border-amber-200 rounded-xl overflow-hidden">
                                            <button onClick={() => setShowErrors(e => !e)}
                                                className="w-full flex items-center justify-between px-4 py-2.5 bg-amber-50 text-xs font-semibold text-amber-700">
                                                <div className="flex items-center gap-1.5">
                                                    <AlertTriangle className="w-3.5 h-3.5" />
                                                    {preview.errors.length} row{preview.errors.length !== 1 ? 's' : ''} with issues — will be skipped
                                                </div>
                                                {showErrors ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                            </button>
                                            {showErrors && (
                                                <div className="divide-y divide-line max-h-36 overflow-y-auto">
                                                    {preview.errors.map((e, i) => (
                                                        <div key={i} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                            <span className="text-fg-subtle shrink-0 font-mono w-10">Row {e.row}</span>
                                                            <span className="text-fg-muted shrink-0 max-w-[120px] truncate">{e.email}</span>
                                                            <span className="text-red-600 flex-1">{e.reason}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {preview.success === 0 && (
                                        <p className="text-xs text-red-600 bg-red-50 rounded-lg px-4 py-3 border border-red-200">
                                            No valid rows to import. Fix the issues above, then re-upload the file.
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
                                    <h3 className="text-xl font-semibold text-fg tracking-tight">Import Successful!</h3>
                                    <p className="text-xs text-fg-muted mt-1 max-w-sm mx-auto leading-relaxed">
                                        Employee profiles have been successfully created and linked to your organization workspace.
                                    </p>
                                </div>
                            </div>

                            {/* Summary Stat Grid */}
                            <div className="grid grid-cols-3 gap-2.5">
                                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-semibold text-emerald-700 font-mono">
                                        {result?.success ?? preview?.success ?? 0}
                                    </p>
                                    <p className="text-[10px] font-semibold text-emerald-800 uppercase tracking-wider mt-1">Imported</p>
                                </div>
                                <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-semibold text-amber-700 font-mono">
                                        {result?.skipped ?? preview?.skipped ?? 0}
                                    </p>
                                    <p className="text-[10px] font-semibold text-amber-800 uppercase tracking-wider mt-1">Duplicates</p>
                                </div>
                                <div className="bg-rose-50/80 border border-rose-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-semibold text-rose-600 font-mono">
                                        {result?.errors?.length ?? preview?.errors?.length ?? 0}
                                    </p>
                                    <p className="text-[10px] font-semibold text-rose-800 uppercase tracking-wider mt-1">Issues</p>
                                </div>
                            </div>

                            {/* Info Highlights */}
                            <div className="bg-surface-2 border border-line/70 rounded-xl p-3.5 flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-lg bg-brand-100 text-brand-600 flex items-center justify-center font-semibold">
                                        ✓
                                    </div>
                                    <div>
                                        <p className="font-semibold text-fg">Profiles Active & Ready</p>
                                        <p className="text-[10px] text-fg-muted">Employee roster & organization directory updated.</p>
                                    </div>
                                </div>
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase border border-emerald-200">
                                    Ready
                                </span>
                            </div>

                            {/* Issues Breakdown (if any) */}
                            {result?.errors && result.errors.length > 0 && (
                                <div className="border border-red-200 rounded-xl overflow-hidden text-left">
                                    <button onClick={() => setShowErrors(e => !e)}
                                        className="w-full flex items-center justify-between px-4 py-2.5 bg-red-50 text-xs font-semibold text-red-700">
                                        <span>{result.errors.length} skipped row issues</span>
                                        {showErrors ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                    </button>
                                    {showErrors && (
                                        <div className="divide-y divide-line max-h-36 overflow-y-auto bg-surface">
                                            {result.errors.map((e, i) => (
                                                <div key={i} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                    <span className="text-fg-subtle font-mono w-10 shrink-0">Row {e.row}</span>
                                                    <span className="text-red-600">{e.reason}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex gap-3 px-5 py-4 border-t border-line">
                    {stage === 'preview' && preview && preview.success > 0 && (
                        <button onClick={handleImport}
                            className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors shadow-sm">
                            <Users className="w-4 h-4" />
                            Import {preview.success} Employee{preview.success !== 1 ? 's' : ''}
                        </button>
                    )}
                    {(stage === 'validating' || stage === 'importing') && (
                        <div className="flex-1 flex items-center justify-center gap-2 bg-surface-3 text-fg-subtle text-sm font-semibold py-2.5 rounded-lg cursor-not-allowed border border-line">
                            <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
                            Processing Transfer...
                        </div>
                    )}
                    {stage === 'done' && (
                        <button onClick={onClose}
                            className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white text-sm font-semibold py-3 rounded-xl shadow-md transition-all">
                            <Users className="w-4 h-4" />
                            View Employees ({result?.success ?? preview?.success ?? 0})
                        </button>
                    )}
                    {stage !== 'validating' && stage !== 'importing' && stage !== 'done' && (
                        <button onClick={onClose}
                            className="border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2 py-2.5 px-5 transition-colors">
                            Cancel
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
