'use client';
import React, { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronDown, ChevronUp, Check, Download, FileSpreadsheet, Info, Loader2, Upload, X } from 'lucide-react';
import api from '@/lib/api';
import { toast } from 'sonner';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

interface PreviewRow {
    row: number;
    email: string;
    employeeName: string;
    date: string;
    status: string | null;
    action: 'create' | 'update' | null;
    isValid: boolean;
    issues: string[];
    warnings: string[];
}

interface PreviewData {
    totalRows: number;
    validCount: number;
    invalidCount: number;
    willCreate: number;
    willUpdate: number;
    warningCount: number;
    rowPreviews: PreviewRow[];
}

const unwrap = (res: any) => res?.data?.data ?? res?.data;
const msgOf = (e: any, fallback: string) => {
    const m = e?.response?.data?.message;
    return typeof m === 'string' ? m : Array.isArray(m) ? m.join(', ') : fallback;
};

export function ImportAttendanceModal({ isOpen, onClose, onSuccess }: Props) {
    const qc = useQueryClient();
    const fileRef = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [stage, setStage] = useState<'idle' | 'validating' | 'preview' | 'importing' | 'done'>('idle');
    const [downloading, setDownloading] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [preview, setPreview] = useState<PreviewData | null>(null);
    const [result, setResult] = useState<any | null>(null);
    const [apiError, setApiError] = useState('');
    const [showErrors, setShowErrors] = useState(true);
    const [showWarnings, setShowWarnings] = useState(false);

    if (!isOpen) return null;

    const reset = () => {
        setFile(null);
        setPreview(null);
        setResult(null);
        setApiError('');
        setStage('idle');
    };
    const handleClose = () => {
        reset();
        onClose();
    };

    const downloadTemplate = async () => {
        try {
            setDownloading(true);
            const res = await api.get('/attendance/import-template', { responseType: 'blob' });
            const url = URL.createObjectURL(new Blob([res.data]));
            const a = document.createElement('a');
            a.href = url;
            a.download = 'wefikhr_attendance_import_template.xlsx';
            a.click();
            URL.revokeObjectURL(url);
            toast.success('Sample template downloaded');
        } catch {
            setApiError('Failed to download the sample template');
        } finally {
            setDownloading(false);
        }
    };

    const handleFile = async (f: File) => {
        if (!/\.xlsx?$/i.test(f.name)) {
            setApiError('Please choose an Excel file (.xlsx or .xls)');
            return;
        }
        setFile(f);
        setPreview(null);
        setApiError('');
        setStage('validating');
        const fd = new FormData();
        fd.append('file', f);
        try {
            const res = await api.post('/attendance/import/preview', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            setPreview(unwrap(res) as PreviewData);
            setStage('preview');
        } catch (e: any) {
            setApiError(msgOf(e, 'Could not read the file. Check the format and try again.'));
            setStage('idle');
        }
    };

    const handleImport = async () => {
        if (!file || !preview) return;
        setStage('importing');
        setApiError('');
        const fd = new FormData();
        fd.append('file', file);
        try {
            const res = await api.post('/attendance/import', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            setResult(unwrap(res));
            setStage('done');
            qc.invalidateQueries({ queryKey: ['attendance-matrix'] });
            qc.invalidateQueries({ queryKey: ['attendance'] });
            qc.invalidateQueries({ queryKey: ['attendance-monthly-my'] });
            onSuccess?.();
        } catch (e: any) {
            setApiError(msgOf(e, 'Import failed'));
            setStage('preview');
        }
    };

    const invalidRows = preview?.rowPreviews.filter((r) => !r.isValid) || [];
    const warnRows = preview?.rowPreviews.filter((r) => r.isValid && (r.warnings || []).length > 0) || [];
    const busy = stage === 'validating' || stage === 'importing';

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
            <div className="bg-surface rounded-md w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl border border-line shadow-xs">
                <div className="flex items-center justify-between px-5 py-4 border-b border-line">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-brand-100 rounded-lg flex items-center justify-center">
                            <FileSpreadsheet className="w-4 h-4 text-brand-600" />
                        </div>
                        <div>
                            <h2 className="text-[15px]  font-medium text-fg">Import Attendance</h2>
                            <p className="text-[10px] text-fg-subtle">Load past attendance from an Excel spreadsheet</p>
                        </div>
                    </div>
                    <button type="button" onClick={handleClose} aria-label="Close" className="p-1 hover:bg-surface-3 rounded-lg text-fg-subtle cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                    {busy && (
                        <div className="py-12 flex flex-col items-center text-center gap-3">
                            <Loader2 className="w-10 h-10 text-brand-600 animate-spin" />
                            <p className="text-sm font-semibold text-fg">
                                {stage === 'validating' ? 'Checking your file…' : 'Importing attendance…'}
                            </p>
                            <p className="text-xs text-fg-muted truncate max-w-xs">{file?.name}</p>
                        </div>
                    )}

                    {(stage === 'idle' || stage === 'preview') && (
                        <>
                            <div>
                                <div className="flex items-center gap-2.5 mb-3">
                                    <span className="w-6 h-6 bg-brand-100 text-brand-700 text-xs font-semibold rounded-full flex items-center justify-center border border-brand-200">1</span>
                                    <p className="text-sm font-semibold text-fg">Download &amp; fill the template</p>
                                </div>
                                <div className="bg-surface rounded-xl border border-line p-4 space-y-3 ml-2">
                                    <button
                                        type="button"
                                        onClick={downloadTemplate}
                                        disabled={downloading}
                                        className="flex items-center gap-2 text-sm font-semibold text-brand-700 bg-brand-50 border border-brand-200 hover:bg-brand-100 px-4 py-2.5 rounded-lg transition-colors cursor-pointer"
                                    >
                                        {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                        Download .xlsx template
                                    </button>
                                    <div className="bg-blue-50/50 border border-blue-100/60 rounded-lg p-3 flex gap-2.5">
                                        <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                                        <div className="text-xs text-blue-800 space-y-1 leading-relaxed">
                                            <p><b className="text-blue-900">Columns:</b> Employee Email, Date, Status, Check In, Check Out, Check Out Date, Shift, Note.</p>
                                            <p><b className="text-blue-900">Night shifts:</b> use the day the shift <i>starts</i> as Date and give the next day in Check Out Date (or fill the Shift column). One row per employee per day.</p>
                                            <p><b className="text-blue-900">Status:</b> Present, Absent, Half Day, On Leave, Holiday or Weekend. It can be left blank when a Check In time is given.</p>
                                            <p><b className="text-blue-900">Existing days</b> are updated, not duplicated. Dates before an employee&apos;s joining date and future dates are skipped. Worked time and late marks are calculated from the times.</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center gap-2.5 mb-3">
                                    <span className="w-6 h-6 bg-brand-100 text-brand-700 text-xs font-semibold rounded-full flex items-center justify-center border border-brand-200">2</span>
                                    <p className="text-sm font-semibold text-fg">Upload the file</p>
                                </div>
                                <div className="ml-2">
                                    <div
                                        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                                        onDragLeave={() => setDragging(false)}
                                        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
                                        onClick={() => !file && fileRef.current?.click()}
                                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all ${dragging ? 'border-brand-500 bg-brand-50 cursor-pointer' : file ? 'border-emerald-300 bg-emerald-50/50' : 'border-line hover:border-brand-400 hover:bg-surface-2 cursor-pointer'}`}
                                    >
                                        <input
                                            ref={fileRef}
                                            type="file"
                                            accept=".xlsx,.xls"
                                            className="hidden"
                                            data-testid="attendance-file"
                                            onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); e.target.value = ''; }}
                                        />
                                        {file ? (
                                            <div className="flex items-center gap-3 bg-surface px-4 py-2 rounded-lg border border-emerald-100 shadow-sm">
                                                <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
                                                <span className="text-sm font-medium text-emerald-700 truncate max-w-[200px]">{file.name}</span>
                                                <button type="button" aria-label="Remove file" onClick={(e) => { e.stopPropagation(); reset(); }} className="text-fg-subtle hover:text-red-500 p-1 rounded-md hover:bg-red-50 cursor-pointer">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="w-12 h-12 bg-surface-3 rounded-full flex items-center justify-center mb-3">
                                                    <Upload className="w-5 h-5 text-fg-muted" />
                                                </div>
                                                <p className="text-sm text-fg-2 font-medium">Click to upload or drag and drop</p>
                                                <p className="text-xs text-fg-subtle mt-1">XLSX or XLS, up to 5 MB and 5,000 rows</p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {apiError && (
                                <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    {apiError}
                                </div>
                            )}

                            {stage === 'preview' && preview && (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 bg-brand-600 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">3</span>
                                        <p className="text-xs font-semibold text-fg-2">Review</p>
                                    </div>
                                    <div className="grid grid-cols-4 gap-2">
                                        <div className="bg-surface-2 rounded-xl p-3 text-center border border-line">
                                            <p className="text-xl font-semibold text-fg">{preview.totalRows}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">Total rows</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.willCreate > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-surface-2 border-line'}`}>
                                            <p className={`text-xl font-semibold ${preview.willCreate > 0 ? 'text-emerald-700' : 'text-fg-subtle'}`}>{preview.willCreate}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">New</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.willUpdate > 0 ? 'bg-blue-50 border-blue-200' : 'bg-surface-2 border-line'}`}>
                                            <p className={`text-xl font-semibold ${preview.willUpdate > 0 ? 'text-blue-700' : 'text-fg-subtle'}`}>{preview.willUpdate}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">Will update</p>
                                        </div>
                                        <div className={`rounded-xl p-3 text-center border ${preview.invalidCount > 0 ? 'bg-red-50 border-red-200' : 'bg-surface-2 border-line'}`}>
                                            <p className={`text-xl font-semibold ${preview.invalidCount > 0 ? 'text-red-600' : 'text-fg-subtle'}`}>{preview.invalidCount}</p>
                                            <p className="text-[10px] text-fg-muted mt-0.5">Issues</p>
                                        </div>
                                    </div>

                                    {preview.willUpdate > 0 && (
                                        <p className="text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-lg px-4 py-2.5">
                                            {preview.willUpdate} day{preview.willUpdate === 1 ? '' : 's'} already {preview.willUpdate === 1 ? 'has' : 'have'} attendance. Importing will overwrite status, times and late mark for them.
                                        </p>
                                    )}

                                    {warnRows.length > 0 && (
                                        <div className="border border-yellow-200 rounded-xl overflow-hidden">
                                            <button type="button" onClick={() => setShowWarnings((w) => !w)} className="w-full flex items-center justify-between px-4 py-2.5 bg-yellow-50 text-xs font-semibold text-yellow-800 cursor-pointer">
                                                <span className="flex items-center gap-1.5">
                                                    <Info className="w-3.5 h-3.5" />
                                                    {warnRows.length} row{warnRows.length !== 1 ? 's' : ''} will import without a late mark (no shift on that date)
                                                </span>
                                                {showWarnings ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                            </button>
                                            {showWarnings && (
                                                <div className="divide-y divide-line max-h-36 overflow-y-auto">
                                                    {warnRows.map((r) => (
                                                        <div key={r.row} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                            <span className="text-fg-subtle shrink-0 font-mono w-12">Row {r.row}</span>
                                                            <span className="text-fg-muted shrink-0 max-w-[110px] truncate">{r.email}</span>
                                                            <span className="text-yellow-800 flex-1">{r.date}: fill the Shift column to get a late mark</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {invalidRows.length > 0 && (
                                        <div className="border border-amber-200 rounded-xl overflow-hidden">
                                            <button type="button" onClick={() => setShowErrors((s) => !s)} className="w-full flex items-center justify-between px-4 py-2.5 bg-amber-50 text-xs font-semibold text-amber-700 cursor-pointer">
                                                <span className="flex items-center gap-1.5">
                                                    <AlertTriangle className="w-3.5 h-3.5" />
                                                    {invalidRows.length} row{invalidRows.length !== 1 ? 's' : ''} with issues will be skipped
                                                </span>
                                                {showErrors ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                            </button>
                                            {showErrors && (
                                                <div className="divide-y divide-line max-h-40 overflow-y-auto">
                                                    {invalidRows.map((r) => (
                                                        <div key={r.row} className="flex items-start gap-3 px-4 py-2 text-[11px]">
                                                            <span className="text-fg-subtle shrink-0 font-mono w-12">Row {r.row}</span>
                                                            <span className="text-fg-muted shrink-0 max-w-[110px] truncate">{r.email}</span>
                                                            <span className="text-red-600 flex-1">{r.issues.join('; ')}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {preview.validCount === 0 && (
                                        <p className="text-xs text-red-600 bg-red-50 rounded-lg px-4 py-3 border border-red-200">
                                            No valid rows to import. Fix the issues above and upload the file again.
                                        </p>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {stage === 'done' && result && (
                        <div className="py-6 space-y-5">
                            <div className="flex flex-col items-center text-center gap-2">
                                <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center">
                                    <Check className="w-7 h-7 text-emerald-600" />
                                </div>
                                <h3 className="text-[15px]  font-medium text-fg">Import complete</h3>
                                <p className="text-sm text-fg-2">{result.message}</p>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3"><p className="text-xl font-semibold text-emerald-700">{result.createdCount}</p><p className="text-[10px] text-fg-muted">New</p></div>
                                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3"><p className="text-xl font-semibold text-blue-700">{result.updatedCount}</p><p className="text-[10px] text-fg-muted">Updated</p></div>
                                <div className="bg-surface-2 border border-line rounded-xl p-3"><p className="text-xl font-semibold text-fg-2">{result.skippedCount}</p><p className="text-[10px] text-fg-muted">Skipped</p></div>
                            </div>
                            {result.errorCount > 0 && (
                                <div className="border border-red-200 rounded-xl divide-y divide-line max-h-36 overflow-y-auto">
                                    <p className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50">{result.errorCount} row(s) could not be saved</p>
                                    {result.errors.map((er: any) => (
                                        <div key={er.row} className="px-4 py-2 text-[11px] text-red-600">Row {er.row} ({er.email}): {er.message}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-3 px-5 py-4 border-t border-line">
                    {stage === 'done' ? (
                        <button type="button" onClick={handleClose} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md cursor-pointer">Done</button>
                    ) : (
                        <>
                            <button type="button" onClick={handleClose} disabled={busy} className="px-4 py-2 text-sm border border-line rounded-md hover:bg-surface-2 disabled:opacity-50 cursor-pointer">Cancel</button>
                            <button
                                type="button"
                                onClick={handleImport}
                                disabled={stage !== 'preview' || !preview || preview.validCount === 0}
                                className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md disabled:opacity-50 cursor-pointer"
                            >
                                {preview && preview.validCount > 0 ? `Import ${preview.validCount} record${preview.validCount === 1 ? '' : 's'}` : 'Import'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}