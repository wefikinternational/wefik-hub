'use client';
import React, { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Upload, Download, X, Check, AlertTriangle,
    FileSpreadsheet, ChevronDown, ChevronUp, Users, Info,
    Sparkles, Loader2, AlertCircle, CheckCircle2, User
} from 'lucide-react';
import api from '@/lib/api';
import { toast } from 'sonner';
import Select from '@/components/ui/Select';
import { Button } from '../common/Button';

interface ImportLeaveModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    policies?: any[];
}

interface PreviewData {
    total: number;
    totalRows?: number;
    success: number;
    successCount?: number;
    validRowsCount?: number;
    skipped: number;
    invalidRowsCount?: number;
    errors: { row: number; email: string; reason: string }[];
    rows: Array<{
        row: number;
        email: string;
        employeeId: string | null;
        employeeName: string | null;
        year: number;
        allocations: Array<{ leaveType: string; entitled: number; used: number; balance: number }>;
        isValid: boolean;
        errors: string[];
    }>;
}

export function ImportLeaveModal({ isOpen, onClose, onSuccess, policies: propPolicies }: ImportLeaveModalProps) {
    if (!isOpen) return null;

    const qc = useQueryClient();
    const currentYear = new Date().getFullYear();
    const [year, setYear] = useState<number>(currentYear);
    const [file, setFile] = useState<File | null>(null);
    const [stage, setStage] = useState<'idle' | 'validating' | 'preview' | 'importing' | 'done'>('idle');
    const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
    
    // Progress state
    const [progress, setProgress] = useState(0);
    const [progressText, setProgressText] = useState('');
    const [processedRows, setProcessedRows] = useState(0);
    
    // Preview & Result states
    const [preview, setPreview] = useState<PreviewData | null>(null);
    const [result, setResult] = useState<any | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [showErrors, setShowErrors] = useState<boolean>(true);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Fetch policies if not provided as prop
    const { data: fetchedPolicies } = useQuery({
        queryKey: ['leave-policies'],
        queryFn: () => api.get('/leaves/policies').then(r => r.data.data || r.data),
        enabled: isOpen && !propPolicies,
    });

    const activePolicies: any[] = propPolicies || fetchedPolicies || [];
    const importablePolicies = activePolicies.filter(
        (p: any) => !p.leaveType.toLowerCase().includes('compensatory')
    );
    const policyNames = importablePolicies.length > 0
        ? importablePolicies.map((p: any) => p.leaveType).join(', ')
        : 'Casual Leave, Sick Leave, Earned Leave';

    const startYear = 2017;
    const endYear = currentYear + 2;
    const years = Array.from({ length: endYear - startYear + 1 }, (_, i) => endYear - i);

    const handleClose = () => {
        setFile(null);
        setPreview(null);
        setResult(null);
        setErrorMsg(null);
        setStage('idle');
        setProgress(0);
        onClose();
    };

    const handleDownloadTemplate = async () => {
        try {
            setDownloadingTemplate(true);
            const res = await api.get('/leaves/import-template', { responseType: 'blob' });
            const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = blobUrl;
            link.setAttribute('download', 'leave_import_template.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success('Sample template downloaded successfully');
        } catch (e: any) {
            toast.error(e.response?.data?.message || 'Failed to download sample template');
        } finally {
            setDownloadingTemplate(false);
        }
    };

    const handleFile = async (f: File, selectedYear: number = year) => {
        setFile(f);
        setPreview(null);
        setErrorMsg(null);
        setStage('validating');
        setProgress(0);
        setProgressText('Uploading Excel file to server...');

        let currentPct = 0;
        let serverInterval: NodeJS.Timeout | null = null;

        const fd = new FormData();
        fd.append('file', f);

        try {
            const res = await api.post(`/leaves/preview-import-excel?year=${selectedYear}`, fd, {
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
                            setProgressText('Server analyzing Excel structure & validating email accounts...');

                            serverInterval = setInterval(() => {
                                if (currentPct < 88) {
                                    currentPct += 2;
                                    setProgress(currentPct);
                                    if (currentPct <= 50) {
                                        setProgressText('Verifying employee emails & active organization status...');
                                    } else if (currentPct <= 75) {
                                        setProgressText('Matching leave policies & entitlement numeric values...');
                                    } else {
                                        setProgressText('Finalizing pre-import validation summary...');
                                    }
                                }
                            }, 120);
                        }
                    }
                },
            });

            if (serverInterval) clearInterval(serverInterval);
            const payload: PreviewData = res.data.data || res.data;
            setProgress(100);
            setProgressText('Validation completed!');
            setTimeout(() => {
                setPreview({
                    ...payload,
                    total: payload.total ?? payload.totalRows ?? (payload.rows?.length || 0),
                    success: payload.successCount ?? payload.validRowsCount ?? payload.success ?? 0,
                    skipped: payload.skipped ?? payload.invalidRowsCount ?? 0,
                    errors: payload.errors || [],
                    rows: payload.rows || [],
                });
                setStage('preview');
            }, 300);
        } catch (e: any) {
            if (serverInterval) clearInterval(serverInterval);
            setErrorMsg(e.response?.data?.message || 'Failed to validate Excel file format');
            setStage('idle');
        }
    };

    const handleYearChange = (newYear: number) => {
        setYear(newYear);
        if (file) {
            handleFile(file, newYear);
        }
    };

    const handleImport = async () => {
        if (!file || !preview) return;
        setStage('importing');
        setErrorMsg(null);
        setProgress(0);
        setProgressText('Sending leave balance updates to server...');
        setProcessedRows(0);

        const totalTarget = preview.success || 1;
        let currentPct = 0;
        let rowsDone = 0;
        let serverInterval: NodeJS.Timeout | null = null;

        const fd = new FormData();
        fd.append('file', file);

        try {
            const res = await api.post(`/leaves/import-excel?year=${year}`, fd, {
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
                            setProgressText(`Server updating leave allocations (1 of ${totalTarget})...`);

                            const stepTime = Math.max(40, Math.min(150, Math.floor(5000 / totalTarget)));

                            serverInterval = setInterval(() => {
                                if (currentPct < 94) {
                                    currentPct += 1;
                                    rowsDone = Math.min(totalTarget, Math.ceil(((currentPct - 20) / 74) * totalTarget));
                                    setProgress(currentPct);
                                    setProcessedRows(rowsDone);

                                    if (currentPct <= 50) {
                                        setProgressText(`Updating employee leave record ${rowsDone} of ${totalTarget}...`);
                                    } else if (currentPct <= 80) {
                                        setProgressText(`Saving policy entitlements & balances (${rowsDone} of ${totalTarget})...`);
                                    } else {
                                        setProgressText(`Finalizing leave balance records (${rowsDone} of ${totalTarget})...`);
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
            setProgressText(`Successfully updated leave balances for ${data.successCount || totalTarget} employees!`);
            
            setTimeout(() => {
                setResult(data);
                setStage('done');
                toast.success(`Successfully imported leave balances for ${data.successCount} employee(s)`);
                qc.invalidateQueries({ queryKey: ['leave-balances'] });
                qc.invalidateQueries({ queryKey: ['leave-policies'] });
                if (onSuccess) onSuccess();
            }, 300);
        } catch (e: any) {
            if (serverInterval) clearInterval(serverInterval);
            setErrorMsg(e.response?.data?.message || 'Failed to import leave balances');
            setStage('preview');
        }
    };

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f && f.name.match(/\.(xlsx|xls|csv)$/i)) {
            handleFile(f);
        } else {
            setErrorMsg('Please drop a valid Excel (.xlsx, .xls) or CSV file');
        }
    };

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-md w-full animate-scale-up max-w-xl max-h-[90vh] flex flex-col shadow-2xl border border-gray-100 overflow-hidden">
                
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-slate-50/50">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center text-emerald-600 shrink-0 border border-emerald-200">
                            <FileSpreadsheet className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-gray-900 leading-tight">Import Leave Balances</h2>
                            <p className="text-[10px] text-gray-400">Bulk update leave entitlements from Excel</p>
                        </div>
                    </div>
                    <button onClick={handleClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

                    {/* ANIMATED PROGRESS SCREEN (SHOWN DURING VALIDATING & IMPORTING) */}
                    {(stage === 'validating' || stage === 'importing') ? (
                        <div className="py-8 px-4 space-y-6">
                            {/* Animated Center Icon */}
                            <div className="flex flex-col items-center justify-center text-center space-y-4">
                                <div className="relative flex items-center justify-center w-24 h-24">
                                    <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
                                    <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 animate-spin opacity-80 blur-[2px]" />
                                    <div className="relative w-20 h-20 rounded-full bg-white flex items-center justify-center border border-emerald-100 shadow-lg">
                                        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-base font-bold text-gray-900">
                                        {stage === 'validating' ? 'Validating Spreadsheet Data' : 'Updating Employee Leave Balances'}
                                    </h3>
                                    <p className="text-xs text-emerald-600 font-semibold mt-1 animate-pulse">
                                        {progressText}
                                    </p>
                                </div>
                            </div>

                            {/* Progress Bar Container */}
                            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-3.5 shadow-inner">
                                <div className="flex items-center justify-between text-xs font-semibold">
                                    <span className="text-slate-600 flex items-center gap-1.5">
                                        <Sparkles className="w-4 h-4 text-emerald-500 animate-bounce" />
                                        {stage === 'importing' && preview ? (
                                            <span>
                                                Processing record <strong className="text-emerald-700 font-mono text-sm">{processedRows}</strong> of <strong className="text-slate-900 font-mono text-sm">{preview.success}</strong>
                                            </span>
                                        ) : (
                                            <span>Analyzing file integrity & organization employee roster</span>
                                        )}
                                    </span>
                                    <span className="font-mono text-emerald-700 font-extrabold text-base bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-md">
                                        {progress}%
                                    </span>
                                </div>

                                {/* Track & Bar */}
                                <div className="w-full h-3.5 bg-slate-200/90 rounded-full overflow-hidden p-0.5 relative shadow-inner">
                                    <div
                                        className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 rounded-full transition-all duration-300 ease-out relative overflow-hidden shadow-sm"
                                        style={{ width: `${progress}%` }}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
                                    </div>
                                </div>
                            </div>

                            {/* Info Card */}
                            <div className="grid grid-cols-2 gap-3 text-center text-xs">
                                <div className="bg-white border border-gray-200/80 p-3 rounded-xl shadow-2xs">
                                    <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">File Name</p>
                                    <p className="font-semibold text-gray-800 truncate mt-0.5">{file?.name || 'Spreadsheet'}</p>
                                </div>
                                <div className="bg-white border border-gray-200/80 p-3 rounded-xl shadow-2xs">
                                    <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">Target Year</p>
                                    <p className="font-semibold text-emerald-600 capitalize mt-0.5">{year}</p>
                                </div>
                            </div>
                        </div>
                    ) : (stage === 'idle' || stage === 'preview') ? (
                        <>
                            {/* Step 1: Download & Target Year */}
                            <div>
                                <div className="flex items-center gap-2.5 mb-2.5">
                                    <span className="w-6 h-6 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full flex items-center justify-center shrink-0 border border-emerald-200">1</span>
                                    <p className="text-sm font-semibold text-gray-900">Download Template & Target Year</p>
                                </div>
                                <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3 ml-2">
                                    <div className="flex items-center justify-between gap-3">
                                        <Button
                                            label="Download .xlsx Template"
                                            loading={downloadingTemplate}
                                            onClick={handleDownloadTemplate}
                                            icon={!downloadingTemplate && <Download className="w-4 h-4" />}
                                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs py-2 font-semibold"
                                        />
                                        <div className="w-48">
                                            <Select
                                                value={String(year)}
                                                onChange={(val) => handleYearChange(Number(val))}
                                                options={years.map((y) => ({
                                                    value: String(y),
                                                    label: `${y}${y === currentYear ? ' (Current)' : ''}`,
                                                }))}
                                            />
                                        </div>
                                    </div>
                                    <div className="bg-blue-50/50 border border-blue-100/60 rounded-lg p-3 flex gap-2.5">
                                        <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                                        <div className="text-xs text-blue-800 space-y-1 leading-relaxed">
                                            <p><strong>Required Field:</strong> <code className="bg-blue-100 px-1 py-0.5 rounded font-mono">Employee Email</code></p>
                                            <p><strong>Supported Leave Types:</strong> {policyNames}</p>
                                            <p className="text-amber-800 font-medium pt-0.5">Please replace all sample rows in the template with your employee data!</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Step 2: Upload File */}
                            <div className="pt-1">
                                <div className="flex items-center gap-2.5 mb-2.5">
                                    <span className="w-6 h-6 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full flex items-center justify-center shrink-0 border border-emerald-200">2</span>
                                    <p className="text-sm font-semibold text-gray-900">Upload Data File</p>
                                </div>
                                <div className="ml-2">
                                    <div
                                        onDragOver={e => e.preventDefault()}
                                        onDrop={onDrop}
                                        onClick={() => stage === 'idle' && fileInputRef.current?.click()}
                                        className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center transition-all ${
                                            file && stage !== 'idle'
                                                ? 'border-emerald-400 bg-emerald-50/40 cursor-default'
                                                : 'border-gray-200 hover:border-emerald-400 hover:bg-emerald-50/20 cursor-pointer'
                                        }`}
                                    >
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept=".xlsx,.xls,.csv"
                                            className="hidden"
                                            onChange={e => {
                                                if (e.target.files?.[0]) handleFile(e.target.files[0]);
                                                e.target.value = ''; // Reset input so same file can be re-uploaded
                                            }}
                                        />

                                        {file ? (
                                            <div className="flex items-center justify-center gap-3 bg-white px-4 py-2 rounded-lg border border-emerald-200 shadow-sm">
                                                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                                                <span className="text-xs font-semibold text-emerald-800 truncate max-w-[220px]">{file.name}</span>
                                                <button
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        setFile(null);
                                                        setPreview(null);
                                                        setStage('idle');
                                                        setErrorMsg(null);
                                                    }}
                                                    className="text-gray-400 hover:text-red-500 p-1 ml-1 rounded-md hover:bg-red-50 transition-colors"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mb-2">
                                                    <Upload className="w-4 h-4" />
                                                </div>
                                                <p className="text-xs text-gray-700 font-medium">Click to browse or drag and drop file</p>
                                                <p className="text-[11px] text-gray-400 mt-0.5">XLSX, XLS, or CSV format</p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* API Error Alert */}
                            {errorMsg && (
                                <div className="flex items-start gap-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                                    <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                                    <span>{errorMsg}</span>
                                </div>
                            )}

                            {/* Step 3: Review Results */}
                            {stage === 'preview' && preview && (
                                <div className="space-y-3 pt-2">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 bg-emerald-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shrink-0">3</span>
                                        <p className="text-xs font-semibold text-gray-700">Review Results</p>
                                    </div>

                                    {/* Stat Cards */}
                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="bg-gray-50 rounded-xl p-3 text-center border border-gray-200">
                                            <p className="text-xl font-bold text-gray-900">{preview.total}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">Total rows</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.success > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
                                            <p className={`text-xl font-bold ${preview.success > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>{preview.success}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">Ready to import</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.errors.length > 0 ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'}`}>
                                            <p className={`text-xl font-bold ${preview.errors.length > 0 ? 'text-red-600' : 'text-gray-400'}`}>{preview.errors.length}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5 font-medium">Issues</p>
                                        </div>
                                    </div>

                                    {/* Issues Collapsible Section */}
                                    {preview.errors.length > 0 && (
                                        <div className="border border-amber-200 rounded-xl overflow-hidden">
                                            <button
                                                onClick={() => setShowErrors(e => !e)}
                                                className="w-full flex items-center justify-between px-4 py-2.5 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100/80 transition-colors"
                                            >
                                                <div className="flex items-center gap-1.5">
                                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                                    <span>{preview.errors.length} row{preview.errors.length !== 1 ? 's' : ''} with issues — will be skipped</span>
                                                </div>
                                                {showErrors ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                            </button>
                                            {showErrors && (
                                                <div className="divide-y divide-gray-100 max-h-36 overflow-y-auto bg-white">
                                                    {preview.errors.map((e, i) => (
                                                        <div key={i} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                            <span className="text-gray-400 shrink-0 font-mono w-10">Row {e.row}</span>
                                                            <span className="text-gray-500 font-mono shrink-0 max-w-[140px] truncate">{e.email}</span>
                                                            <span className="text-red-600 font-medium flex-1">{e.reason}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Zero Valid Rows Alert */}
                                    {preview.success === 0 && (
                                        <div className="text-xs text-red-700 bg-red-50 rounded-xl px-4 py-3 border border-red-200 font-medium">
                                            No valid employee rows found to import. Fix the issues in your Excel sheet above, then re-upload.
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    ) : null}

                    {/* STUNNING DONE STAGE */}
                    {stage === 'done' && (
                        <div className="py-6 px-3 space-y-6">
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
                                        Leave entitlement balances have been successfully updated and assigned for {year}.
                                    </p>
                                </div>
                            </div>

                            {/* Summary Stat Grid */}
                            <div className="grid grid-cols-3 gap-2.5">
                                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-emerald-700 font-mono">
                                        {result?.successCount ?? preview?.success ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider mt-1">Updated</p>
                                </div>
                                <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-amber-700 font-mono">
                                        {result?.errorCount ?? preview?.skipped ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider mt-1">Skipped</p>
                                </div>
                                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-center shadow-2xs">
                                    <p className="text-2xl font-black text-slate-800 font-mono">
                                        {result?.processedRows ?? preview?.total ?? 0}
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wider mt-1">Total Rows</p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center gap-3 px-5 py-4 border-t border-gray-100 bg-gray-50/50">
                    {stage === 'preview' && preview && preview.success > 0 && (
                        <button
                            onClick={handleImport}
                            className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors shadow-sm"
                        >
                            <Users className="w-4 h-4" />
                            Import {preview.success} Employee Balances
                        </button>
                    )}
                    {(stage === 'validating' || stage === 'importing') && (
                        <div className="flex-1 flex items-center justify-center gap-2 bg-slate-100 text-slate-400 text-sm font-semibold py-2.5 rounded-lg cursor-not-allowed border border-slate-200">
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                            Processing Transfer...
                        </div>
                    )}
                    {stage === 'done' && (
                        <button
                            onClick={handleClose}
                            className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-2.5 rounded-lg shadow-md transition-all"
                        >
                            <Check className="w-4 h-4" />
                            Done ({result?.successCount ?? preview?.success ?? 0} Employees Updated)
                        </button>
                    )}
                    {stage !== 'validating' && stage !== 'importing' && stage !== 'done' && (
                        <button
                            onClick={handleClose}
                            className="border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-100 py-2.5 px-5 transition-colors font-medium"
                        >
                            Cancel
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
