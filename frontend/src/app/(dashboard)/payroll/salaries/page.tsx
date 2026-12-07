'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import {
    ArrowLeft, X, Search, AlertTriangle, Zap,
    History, TrendingUp, TrendingDown, Minus, Info,
    Wallet, CheckCircle2, Lock, Shield, ShieldCheck, Home, Briefcase, Plane, Activity, FileText, CalendarDays, Calendar, Trash2,
    Sliders, Plus, Trash, Calculator
} from 'lucide-react';
import { getAvatarUrl, formatDate } from '@/lib/utils';
import { format } from 'date-fns';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Pagination from '@/components/ui/Pagination';
import { Button } from '@/components/common/Button';
import BulkAssignModal from '@/components/payroll/BulkAssignModal';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ── Revision History Drawer ───────────────────────────────────────────────────
function RevisionDrawer({ employee, onClose }: { employee: any; onClose: () => void }) {
    const { data: salaryData, isLoading } = useQuery({
        queryKey: ['salary-assignment-v2', employee.id],
        queryFn: () => api.get(`/salary/employees/${employee.id}`).then(r => r.data.data || r.data),
    });

    const assignment = salaryData?.assignment;
    const currentRev = assignment?.currentRevision;
    const revList: any[] = assignment?.revisions || [];

    console.log("salaryData", salaryData)

    const extractEarnings = (rev: any) => {
        if (rev?.items && rev.items.length > 0) {
            return rev.items.filter((i: any) => (i.type || '').toUpperCase() === 'EARNING')
                .map((i: any) => ({ name: i.name, code: i.code, amount: Number(i.monthlyAmount) }));
        }
        const snapItems = rev?.componentSnapshot?.items || salaryData?.structure?.componentSnapshot?.items || [];
        return snapItems.filter((i: any) => (i.type || '').toUpperCase() === 'EARNING')
            .map((i: any) => ({ name: i.name, code: i.code, amount: Number(i.fullMonthlyAmount || i.monthlyAmount || 0) }));
    };

    const extractDeductions = (rev: any) => {
        if (rev?.items && rev.items.length > 0) {
            return rev.items.filter((i: any) => {
                const t = (i.type || '').toUpperCase();
                return t === 'EMPLOYEE_DEDUCTION' || t === 'DEDUCTION' || (t !== 'EARNING' && t !== 'REIMBURSEMENT' && t !== 'CTC_DEDUCTION' && t !== 'EMPLOYER_CONTRIBUTION');
            }).map((i: any) => ({ name: i.name, code: i.code, amount: Number(i.monthlyAmount) }));
        }
        const snapItems = rev?.componentSnapshot?.items || salaryData?.structure?.componentSnapshot?.items || [];
        return snapItems.filter((i: any) => {
            const t = (i.type || '').toUpperCase();
            return t === 'EMPLOYEE_DEDUCTION' || t === 'DEDUCTION' || (t !== 'EARNING' && t !== 'REIMBURSEMENT' && t !== 'CTC_DEDUCTION' && t !== 'EMPLOYER_CONTRIBUTION');
        }).map((i: any) => ({ name: i.name, code: i.code, amount: Number(i.fullMonthlyAmount || i.monthlyAmount || 0) }));
    };

    const currentEarnings = extractEarnings(currentRev);
    const currentDeductions = extractDeductions(currentRev);

    const DiffIcon = ({ old: o, nw }: { old: number; nw: number }) => {
        if (nw > o) return <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />;
        if (nw < o) return <TrendingDown className="w-3.5 h-3.5 text-red-400" />;
        return <Minus className="w-3.5 h-3.5 text-gray-300" />;
    };

    return (
        <div className="fixed inset-0 z-50 flex">
            {/* Overlay */}
            <div className="flex-1 bg-black/30" onClick={onClose} />

            {/* Drawer */}
            <div className="w-full sm:w-[480px] max-w-[100vw] shrink-0 bg-white shadow-2xl flex flex-col h-full overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <img src={employee.profilePhoto || getAvatarUrl(`${employee.firstName} ${employee.lastName}`)} alt=""
                            className="w-8 h-8 rounded-full object-cover" />
                        <div>
                            <p className="text-sm font-semibold text-gray-900">{employee.firstName} {employee.lastName}</p>
                            <p className="text-xs text-gray-400">{employee.employeeCode} · Salary History</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    {/* Current revision structure */}
                    {currentRev && (
                        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4">
                            <div className="flex items-center justify-between mb-3">
                                <p className="text-xs font-semibold text-indigo-900 uppercase tracking-wide">
                                    Current Revision (v{currentRev.versionNumber})
                                </p>
                                <span className="text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-full font-medium">
                                    Approved & Active
                                </span>
                            </div>
                            <div className="flex justify-between items-baseline mb-3">
                                <span className="text-xs text-indigo-700">Annual CTC Target</span>
                                <span className="text-base font-bold text-indigo-950">{INR(Number(currentRev.annualCtc))}</span>
                            </div>
                            <div className="space-y-3 text-xs mb-3 border-t border-indigo-100 pt-2.5">
                                {/* Earnings */}
                                {currentEarnings.length > 0 && (
                                    <div>
                                        <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider mb-1">Earnings</p>
                                        <div className="space-y-1 pl-1">
                                            {currentEarnings.map((item: any) => (
                                                <div key={item.code || item.name} className="flex justify-between items-center">
                                                    <span className="text-indigo-900 font-medium">{item.name}</span>
                                                    <span className="font-semibold text-indigo-950">{INR(item.amount)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {/* Deductions */}
                                {currentDeductions.length > 0 && (
                                    <div className="border-t border-indigo-100/60 pt-2">
                                        <p className="text-[10px] font-bold text-red-600 uppercase tracking-wider mb-1">Deductions</p>
                                        <div className="space-y-1 pl-1">
                                            {currentDeductions.map((item: any) => (
                                                <div key={item.code || item.name} className="flex justify-between items-center">
                                                    <span className="text-red-900 font-medium">{item.name}</span>
                                                    <span className="font-semibold text-red-700">-{INR(item.amount)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                            {currentRev.effectiveFrom && (
                                <p className="text-[10px] text-indigo-600 mt-2">
                                    Effective from {formatDate(currentRev.effectiveFrom)} {currentRev.reason ? `· ${currentRev.reason}` : ''}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Revision timeline */}
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <History className="w-4 h-4 text-gray-400" />
                            <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Revision History</p>
                            {revList.length > 0 && (
                                <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">{revList.length} revision{revList.length > 1 ? 's' : ''}</span>
                            )}
                        </div>

                        {isLoading ? (
                            <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-gray-100 rounded-lg animate-pulse" />)}</div>
                        ) : revList.length === 0 ? (
                            <div className="text-center py-8 text-gray-400">
                                <History className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                <p className="text-sm">No revisions yet</p>
                                <p className="text-xs mt-1">Revision history will appear here after the first salary update</p>
                            </div>
                        ) : (
                            <div className="relative">
                                {/* Timeline line */}
                                <div className="absolute left-3 top-0 bottom-0 w-px bg-gray-200" />

                                <div className="space-y-4">
                                    {revList.map((rev: any) => {
                                        const ctcVal = Number(rev.annualCtc) || Number(rev.newGross) * 12 || 0;
                                        const revEarnings = extractEarnings(rev);
                                        const revDeductions = extractDeductions(rev);

                                        return (
                                            <div key={rev.id} className="relative pl-8">
                                                {/* Timeline dot */}
                                                <div className="absolute left-1.5 top-3 w-3 h-3 rounded-full border-2 border-white bg-indigo-500" />

                                                <div className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition-shadow">
                                                    {/* Rev header */}
                                                    <div className="flex items-center justify-between mb-2">
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <p className="text-xs font-bold text-gray-900">Revision v{rev.versionNumber || 1}</p>
                                                                <span className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-medium border border-indigo-100">
                                                                    {rev.status || 'APPROVED'}
                                                                </span>
                                                            </div>
                                                            <p className="text-[10px] text-gray-400 mt-0.5">
                                                                Effective {formatDate(rev.effectiveFrom)} {rev.reason ? `· ${rev.reason}` : ''}
                                                            </p>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-xs font-bold text-indigo-600">{INR(ctcVal)}</p>
                                                            <p className="text-[10px] text-gray-400">Annual CTC</p>
                                                        </div>
                                                    </div>

                                                    {/* Items Snapshot */}
                                                    {(revEarnings.length > 0 || revDeductions.length > 0) && (
                                                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 mt-2 space-y-2 text-xs">
                                                            {revEarnings.length > 0 && (
                                                                <div>
                                                                    <p className="text-[9px] font-bold text-emerald-700 uppercase tracking-wider mb-0.5">Earnings</p>
                                                                    {revEarnings.map((it: any) => (
                                                                        <div key={it.code || it.name} className="flex justify-between text-[11px]">
                                                                            <span className="text-slate-700">{it.name}</span>
                                                                            <span className="font-semibold text-slate-900">{INR(it.amount)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                            {revDeductions.length > 0 && (
                                                                <div className="border-t border-slate-200/60 pt-1.5">
                                                                    <p className="text-[9px] font-bold text-red-600 uppercase tracking-wider mb-0.5">Deductions</p>
                                                                    {revDeductions.map((it: any) => (
                                                                        <div key={it.code || it.name} className="flex justify-between text-[11px]">
                                                                            <span className="text-red-900">{it.name}</span>
                                                                            <span className="font-semibold text-red-700">-{INR(it.amount)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── Assign Template & Manual Salary Modal (V2 Engine) ─────────────────────────
function AssignTemplateModal({ employeeId, existing, employee, onClose }: { employeeId: string; existing?: any; employee: any; onClose: () => void }) {
    const qc = useQueryClient();
    const today = new Date().toISOString().split('T')[0];

    // Determine initial mode: if existing had templateId -> template; if existing has manual -> manual; otherwise default template
    const [mode, setMode] = useState<'template' | 'manual'>(
        existing?.templateId ? 'template' : (existing && !existing?.templateId ? 'manual' : 'template')
    );

    // Common fields
    const [effectiveFrom, setEffectiveFrom] = useState(existing?.effectiveFrom?.split('T')[0] || today);
    const [pfOptIn, setPfOptIn] = useState(Boolean(employee?.pfSettings?.pfOptIn));
    const [esiOptIn, setEsiOptIn] = useState(Boolean(employee?.pfSettings?.esiOptIn));
    const [reason, setReason] = useState(existing ? 'Salary Revision' : 'Salary Assignment');
    const [error, setError] = useState('');

    // Mode 1: Template Assignment state
    const [selectedTemplateId, setSelectedTemplateId] = useState(existing?.templateId || '');
    const [ctcAnnual, setCtcAnnual] = useState(existing?.ctcAnnual ? String(existing.ctcAnnual) : '');
    const [calculated, setCalculated] = useState<any>(null);

    // Mode 2: Manual Structure state
    const [manual, setManual] = useState({
        basic: existing?.basic ? String(existing.basic) : '',
        hra: existing?.hra ? String(existing.hra) : '',
        conveyance: existing?.conveyance ? String(existing.conveyance) : '',
        medicalAllow: existing?.medicalAllow ? String(existing.medicalAllow) : '',
        specialAllow: existing?.specialAllow ? String(existing.specialAllow) : '',
        otherAllow: existing?.otherAllow ? String(existing.otherAllow) : '',
        profTax: existing?.profTax !== undefined ? String(existing.profTax) : '200',
        tds: existing?.tds ? String(existing.tds) : '0',
    });
    
    const [customEarnings, setCustomEarnings] = useState<Array<{ name: string; amount: string }>>([]);
    const [customDeductions, setCustomDeductions] = useState<Array<{ name: string; amount: string }>>([]);

    // Fetch V2 templates
    const { data: v2Templates, isLoading: isTemplatesLoading } = useQuery({
        queryKey: ['salary-templates-v2'],
        queryFn: () => api.get('/salary/templates').then(r => r.data.data || r.data),
    });

    // Fetch V2 master components
    const { data: v2Components } = useQuery({
        queryKey: ['salary-components-v2'],
        queryFn: () => api.get('/salary/components').then(r => r.data.data || r.data),
    });

    // Fetch existing employee salary assignment & revisions
    const { data: empSalaryData } = useQuery({
        queryKey: ['salary-assignment-v2', employeeId],
        queryFn: () => api.get(`/salary/employees/${employeeId}`).then(r => r.data.data || r.data),
        enabled: !!employeeId,
    });

    // Prepopulate from existing revision items & statutory settings if available
    useEffect(() => {
        if (empSalaryData?.employee) {
            setPfOptIn(Boolean(empSalaryData.employee.pfSettings?.pfOptIn));
            setEsiOptIn(Boolean(empSalaryData.employee.pfSettings?.esiOptIn));
        }

        if (empSalaryData?.assignment) {
            const assignment = empSalaryData.assignment;
            if (assignment.templateId && !selectedTemplateId) {
                setSelectedTemplateId(assignment.templateId);
            }
            if (assignment.currentRevision) {
                const rev = assignment.currentRevision;
                if (rev.annualCtc && !ctcAnnual) {
                    setCtcAnnual(String(rev.annualCtc));
                }
                if (rev.items && rev.items.length > 0) {
                    const getItemAmt = (match: (item: any) => boolean) => {
                        const it = rev.items.find(match);
                        return it ? String(it.monthlyAmount || '') : '';
                    };
                    const b = getItemAmt((i: any) => i.code?.toLowerCase().includes('basic') || i.name?.toLowerCase().includes('basic'));
                    const h = getItemAmt((i: any) => i.code?.toLowerCase() === 'hra' || i.name?.toLowerCase().includes('house rent'));
                    const c = getItemAmt((i: any) => i.code?.toLowerCase().includes('conveyance') || i.code?.toLowerCase() === 'ca');
                    const m = getItemAmt((i: any) => i.code?.toLowerCase().includes('medical') || i.code?.toLowerCase() === 'ma');
                    const s = getItemAmt((i: any) => i.code?.toLowerCase().includes('special') || i.code?.toLowerCase() === 'sa');
                    const o = getItemAmt((i: any) => i.code?.toLowerCase().includes('other'));
                    const pt = getItemAmt((i: any) => i.code?.toLowerCase().includes('prof') || i.code?.toLowerCase().includes('pt') || i.name?.toLowerCase().includes('professional'));
                    const t = getItemAmt((i: any) => i.code?.toLowerCase().includes('tds') || i.name?.toLowerCase().includes('tax deducted'));

                    setManual(prev => ({
                        basic: prev.basic || b,
                        hra: prev.hra || h,
                        conveyance: prev.conveyance || c,
                        medicalAllow: prev.medicalAllow || m,
                        specialAllow: prev.specialAllow || s,
                        otherAllow: prev.otherAllow || o,
                        profTax: prev.profTax || pt || '200',
                        tds: prev.tds || t || '0',
                    }));

                    if (!assignment.templateId && !existing?.templateId) {
                        setMode('manual');
                    }
                }
            }
        }
    }, [empSalaryData]);

    const selectedTpl = (v2Templates || []).find((t: any) => t.id === selectedTemplateId);
    const selectedTplItems: any[] = selectedTpl?.versions?.[0]?.items || selectedTpl?.components || [];

    // Pure derived statutory eligibility from employee profile (no pfSettings record = NOT opted in)
    const effectivePfSettings = empSalaryData?.employee?.pfSettings ?? employee?.pfSettings;
    const employeePfOptIn = Boolean(effectivePfSettings?.pfOptIn);
    const employeeEsiOptIn = Boolean(effectivePfSettings?.esiOptIn);
    const templateRequiresPf = selectedTpl?.pfEnabled || selectedTplItems.some((i: any) => i.statutoryType === 'PF' || i.code?.toUpperCase().includes('PF'));
    const templateRequiresEsi = selectedTpl?.esiEnabled || selectedTplItems.some((i: any) => i.statutoryType === 'ESI' || i.code?.toUpperCase().includes('ESI'));

    const isPfMismatch = selectedTemplateId && templateRequiresPf && !employeePfOptIn;
    const isEsiMismatch = selectedTemplateId && templateRequiresEsi && !employeeEsiOptIn;
    // Template calculation preview mutation
    const calcMutation = useMutation({
        mutationFn: () => api.post('/salary/calculate-preview', {
            templateId: selectedTemplateId,
            annualCtc: parseFloat(ctcAnnual),
        }).then(r => r.data.data || r.data),
        onSuccess: (d) => {
            setCalculated(d);
            setError('');
        },
        onError: (e: any) => {
            setError(e.response?.data?.message || 'Failed to calculate preview');
        },
    });

    useEffect(() => {
        if (existing?.templateId && existing?.ctcAnnual && mode === 'template') {
            calcMutation.mutate();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [existing?.templateId, existing?.ctcAnnual]);

    // Template assign mutation
    const assignMutation = useMutation({
        mutationFn: () => api.post(`/salary/employees/${employeeId}/assign-template`, {
            templateId: selectedTemplateId,
            annualCtc: parseFloat(ctcAnnual),
            effectiveFrom,
            reason: reason || 'Salary Template Assignment',
        }),
        onSuccess: () => {
            toast.success(existing ? 'Salary structure revised successfully!' : 'Salary template assigned successfully!');
            qc.invalidateQueries({ queryKey: ['salary-list'] });
            qc.invalidateQueries({ queryKey: ['employees-all'] });
            qc.invalidateQueries({ queryKey: ['salary-assignment-v2', employeeId] });
            onClose();
        },
        onError: (e: any) => {
            const msg = e.response?.data?.message || 'Failed to assign template';
            setError(msg);
            toast.error(msg);
        },
    });

    // ── Manual Calculations Live In Memory ────────────────────────────────────
    const basicNum = parseFloat(manual.basic) || 0;
    const hraNum = parseFloat(manual.hra) || 0;
    const conveyanceNum = parseFloat(manual.conveyance) || 0;
    const medicalNum = parseFloat(manual.medicalAllow) || 0;
    const specialNum = parseFloat(manual.specialAllow) || 0;
    const otherNum = parseFloat(manual.otherAllow) || 0;
    const customEarningsTotal = customEarnings.reduce((acc, curr) => acc + (parseFloat(curr.amount) || 0), 0);

    const manualGrossMonthly = basicNum + hraNum + conveyanceNum + medicalNum + specialNum + otherNum + customEarningsTotal;

    // PF Statutory calculation: 12% of basic (capped at ₹25,000 wage ceiling standard)
    const cappedPfWage = Math.min(basicNum, 25000);
    const pfEmployee = pfOptIn ? Math.round((cappedPfWage * 12) / 100) : 0;
    const pfEmployer = pfOptIn ? Math.round((cappedPfWage * 12) / 100) : 0;

    // ESI Statutory calculation: eligible if gross <= ₹21,000
    const esiEligible = manualGrossMonthly > 0 && manualGrossMonthly <= 21000;
    const esiEmployee = (esiOptIn && esiEligible) ? Math.round(manualGrossMonthly * 0.0075) : 0;
    const esiEmployer = (esiOptIn && esiEligible) ? Math.round(manualGrossMonthly * 0.0325) : 0;

    // Professional Tax & TDS
    const profTaxNum = parseFloat(manual.profTax) || 0;
    const tdsNum = parseFloat(manual.tds) || 0;
    const customDeductionsTotal = customDeductions.reduce((acc, curr) => acc + (parseFloat(curr.amount) || 0), 0);

    // Total deductions (In Case B: employer pf + esi are included in deduction breakdown as confirmed by user)
    const manualTotalDeductions = pfEmployee + esiEmployee + profTaxNum + tdsNum + customDeductionsTotal + pfEmployer + esiEmployer;
    const manualNetTakeHome = Math.max(0, manualGrossMonthly - manualTotalDeductions);
    const manualMonthlyCtc = manualGrossMonthly + pfEmployer + esiEmployer;
    const manualAnnualCtc = Math.round(manualMonthlyCtc * 12);

    // Manual Save Mutation (calls V2 Revisions endpoint)
    const manualSaveMutation = useMutation({
        mutationFn: () => {
            const findMaster = (code: string) => (v2Components || []).find((c: any) => c.code?.toLowerCase() === code.toLowerCase());
            const revisionItems: any[] = [];
            let sortOrder = 10;

            if (basicNum > 0) {
                const m = findMaster('basic');
                revisionItems.push({
                    componentMasterId: m?.id,
                    code: 'basic',
                    name: m?.name || 'Basic Salary',
                    type: 'EARNING',
                    calcType: 'FIXED',
                    monthlyAmount: basicNum,
                    annualAmount: basicNum * 12,
                    taxable: true,
                    includeInPFWage: true,
                    includeInESIWage: true,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }
            if (hraNum > 0) {
                const m = findMaster('hra');
                revisionItems.push({
                    componentMasterId: m?.id,
                    code: 'hra',
                    name: m?.name || 'House Rent Allowance',
                    type: 'EARNING',
                    calcType: 'FIXED',
                    monthlyAmount: hraNum,
                    annualAmount: hraNum * 12,
                    taxable: true,
                    includeInPFWage: false,
                    includeInESIWage: true,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }
            if (conveyanceNum > 0) {
                const m = findMaster('conveyance');
                revisionItems.push({
                    componentMasterId: m?.id,
                    code: 'conveyance',
                    name: m?.name || 'Conveyance Allowance',
                    type: 'EARNING',
                    calcType: 'FIXED',
                    monthlyAmount: conveyanceNum,
                    annualAmount: conveyanceNum * 12,
                    taxable: true,
                    includeInPFWage: false,
                    includeInESIWage: true,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }
            if (medicalNum > 0) {
                const m = findMaster('medical');
                revisionItems.push({
                    componentMasterId: m?.id,
                    code: 'medical',
                    name: m?.name || 'Medical Allowance',
                    type: 'EARNING',
                    calcType: 'FIXED',
                    monthlyAmount: medicalNum,
                    annualAmount: medicalNum * 12,
                    taxable: true,
                    includeInPFWage: false,
                    includeInESIWage: true,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }
            if (specialNum > 0) {
                const m = findMaster('special');
                revisionItems.push({
                    componentMasterId: m?.id,
                    code: 'special',
                    name: m?.name || 'Special Allowance',
                    type: 'EARNING',
                    calcType: 'FIXED',
                    monthlyAmount: specialNum,
                    annualAmount: specialNum * 12,
                    taxable: true,
                    includeInPFWage: false,
                    includeInESIWage: true,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }
            if (otherNum > 0) {
                revisionItems.push({
                    code: 'other',
                    name: 'Other Allowance',
                    type: 'EARNING',
                    calcType: 'FIXED',
                    monthlyAmount: otherNum,
                    annualAmount: otherNum * 12,
                    taxable: true,
                    includeInPFWage: false,
                    includeInESIWage: true,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }
            customEarnings.forEach((ce, idx) => {
                const amt = parseFloat(ce.amount) || 0;
                if (amt > 0 && ce.name.trim()) {
                    revisionItems.push({
                        code: `custom_earn_${idx + 1}`,
                        name: ce.name.trim(),
                        type: 'EARNING',
                        calcType: 'FIXED',
                        monthlyAmount: amt,
                        annualAmount: amt * 12,
                        taxable: true,
                        includeInPFWage: false,
                        includeInESIWage: true,
                        showInPayslip: true,
                        sortOrder: sortOrder++,
                    });
                }
            });

            // Statutory PF items
            if (pfOptIn && pfEmployee > 0) {
                const pfEmpMaster = findMaster('pf_employee');
                const pfEmplrMaster = findMaster('pf_employer');
                revisionItems.push({
                    componentMasterId: pfEmpMaster?.id,
                    code: 'pf_employee',
                    name: pfEmpMaster?.name || 'Provident Fund (Employee)',
                    type: 'EMPLOYEE_DEDUCTION',
                    calcType: 'STATUTORY',
                    statutoryType: 'PF',
                    monthlyAmount: pfEmployee,
                    annualAmount: pfEmployee * 12,
                    taxable: false,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
                revisionItems.push({
                    componentMasterId: pfEmplrMaster?.id,
                    code: 'pf_employer',
                    name: pfEmplrMaster?.name || 'Provident Fund (Employer)',
                    type: 'EMPLOYER_CONTRIBUTION',
                    calcType: 'STATUTORY',
                    statutoryType: 'PF',
                    monthlyAmount: pfEmployer,
                    annualAmount: pfEmployer * 12,
                    taxable: false,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }

            // Statutory ESI items
            if (esiOptIn && esiEmployee > 0) {
                const esiEmpMaster = findMaster('esi_employee');
                const esiEmplrMaster = findMaster('esi_employer');
                revisionItems.push({
                    componentMasterId: esiEmpMaster?.id,
                    code: 'esi_employee',
                    name: esiEmpMaster?.name || 'ESI (Employee)',
                    type: 'EMPLOYEE_DEDUCTION',
                    calcType: 'STATUTORY',
                    statutoryType: 'ESI',
                    monthlyAmount: esiEmployee,
                    annualAmount: esiEmployee * 12,
                    taxable: false,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
                revisionItems.push({
                    componentMasterId: esiEmplrMaster?.id,
                    code: 'esi_employer',
                    name: esiEmplrMaster?.name || 'ESI (Employer)',
                    type: 'EMPLOYER_CONTRIBUTION',
                    calcType: 'STATUTORY',
                    statutoryType: 'ESI',
                    monthlyAmount: esiEmployer,
                    annualAmount: esiEmployer * 12,
                    taxable: false,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }

            // Professional Tax
            if (profTaxNum > 0) {
                const ptMaster = findMaster('prof_tax');
                revisionItems.push({
                    componentMasterId: ptMaster?.id,
                    code: 'prof_tax',
                    name: ptMaster?.name || 'Professional Tax',
                    type: 'EMPLOYEE_DEDUCTION',
                    calcType: 'STATUTORY',
                    statutoryType: 'PROF_TAX',
                    monthlyAmount: profTaxNum,
                    annualAmount: profTaxNum * 12,
                    taxable: false,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }

            // TDS
            if (tdsNum > 0) {
                const tdsMaster = findMaster('tds');
                revisionItems.push({
                    componentMasterId: tdsMaster?.id,
                    code: 'tds',
                    name: tdsMaster?.name || 'TDS (Income Tax)',
                    type: 'EMPLOYEE_DEDUCTION',
                    calcType: 'FIXED',
                    monthlyAmount: tdsNum,
                    annualAmount: tdsNum * 12,
                    taxable: false,
                    showInPayslip: true,
                    sortOrder: sortOrder++,
                });
            }

            // Custom deductions
            customDeductions.forEach((cd, idx) => {
                const amt = parseFloat(cd.amount) || 0;
                if (amt > 0 && cd.name.trim()) {
                    revisionItems.push({
                        code: `custom_ded_${idx + 1}`,
                        name: cd.name.trim(),
                        type: 'EMPLOYEE_DEDUCTION',
                        calcType: 'FIXED',
                        monthlyAmount: amt,
                        annualAmount: amt * 12,
                        taxable: false,
                        showInPayslip: true,
                        sortOrder: sortOrder++,
                    });
                }
            });

            return api.post(`/salary/employees/${employeeId}/revisions`, {
                annualCtc: manualAnnualCtc,
                effectiveFrom,
                reason: reason || (existing ? 'Manual Salary Revision' : 'Manual Salary Assignment'),
                pfOptIn,
                items: revisionItems,
            });
        },
        onSuccess: () => {
            toast.success(existing ? 'Salary structure revised successfully!' : 'Salary structure created successfully!');
            qc.invalidateQueries({ queryKey: ['salary-list'] });
            qc.invalidateQueries({ queryKey: ['employees-all'] });
            qc.invalidateQueries({ queryKey: ['salary-assignment-v2', employeeId] });
            onClose();
        },
        onError: (e: any) => {
            const msg = e.response?.data?.message || 'Failed to save salary revision';
            setError(msg);
            toast.error(msg);
        },
    });

    const handleCalculate = () => {
        if (!selectedTemplateId) {
            const msg = 'Please select a salary template';
            setError(msg);
            toast.error(msg);
            return;
        }
        if (!ctcAnnual || parseFloat(ctcAnnual) <= 0) {
            const msg = 'Please enter a valid Annual CTC';
            setError(msg);
            toast.error(msg);
            return;
        }
        calcMutation.mutate();
    };

    const handleSave = () => {
        if (mode === 'template') {
            if (!selectedTemplateId) {
                const msg = 'Please select a salary template';
                setError(msg);
                toast.error(msg);
                return;
            }
            if (!ctcAnnual || parseFloat(ctcAnnual) <= 0) {
                const msg = 'Please enter a valid Annual CTC';
                setError(msg);
                toast.error(msg);
                return;
            }
            if (!effectiveFrom) {
                const msg = 'Please select an effective date';
                setError(msg);
                toast.error(msg);
                return;
            }
            assignMutation.mutate();
        } else {
            if (!basicNum || basicNum <= 0) {
                const msg = 'Basic salary is required and must be greater than 0';
                setError(msg);
                toast.error(msg);
                return;
            }
            if (!effectiveFrom) {
                const msg = 'Please select an effective date';
                setError(msg);
                toast.error(msg);
                return;
            }
            manualSaveMutation.mutate();
        }
    };

    const isPending = assignMutation.isPending || manualSaveMutation.isPending;

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-gray-100">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-slate-50/50 shrink-0">
                    <div>
                        <h2 className="text-base font-bold text-gray-900">{existing ? 'Revise / Edit Salary Structure' : 'Set Salary Structure'}</h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            {existing ? 'Updating' : 'Defining'} salary structure for <span className="font-semibold text-gray-700">{employee?.firstName} {employee?.lastName}</span> ({employee?.employeeCode || 'Emp'})
                        </p>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-gray-200/60 rounded-lg text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                    {/* Mode Segmented Switcher */}
                    <div className="flex gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200/60">
                        <button
                            type="button"
                            onClick={() => { setMode('template'); setError(''); }}
                            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-all ${mode === 'template' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            <Zap className="w-3.5 h-3.5" /> Template Assignment (CTC)
                        </button>
                        <button
                            type="button"
                            onClick={() => { setMode('manual'); setError(''); }}
                            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-all ${mode === 'manual' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            <Sliders className="w-3.5 h-3.5" /> Manual / Custom Structure
                        </button>
                    </div>

                    {/* Common Parameters: Effective Date & Assignment Reason */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Effective Date *</label>
                            <Input
                                type="date"
                                value={effectiveFrom}
                                onChange={(e) => setEffectiveFrom(e.target.value)}
                                className="text-xs"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Revision / Assignment Reason</label>
                            <Input
                                type="text"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="e.g. Initial Structure, Annual Increment"
                                className="text-xs"
                            />
                        </div>
                    </div>

                    {/* ─────────────────── MODE 1: TEMPLATE FLOW ─────────────────── */}
                    {mode === 'template' && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-indigo-50/30 p-4 rounded-xl border border-indigo-100">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Salary Template *</label>
                                    <Select
                                        value={selectedTemplateId}
                                        onChange={(val) => {
                                            setSelectedTemplateId(val);
                                            setCalculated(null);
                                            setError('');
                                        }}
                                        placeholder={isTemplatesLoading ? "Loading templates..." : "Select template"}
                                        options={(v2Templates || []).map((t: any) => ({ value: t.id, label: t.name }))}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Annual CTC (₹) *</label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-semibold">₹</span>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={50000}
                                            value={ctcAnnual}
                                            onChange={(e) => {
                                                setCtcAnnual(e.target.value);
                                                setCalculated(null);
                                                setError('');
                                            }}
                                            placeholder="600000"
                                            className="pl-7 pr-3 text-xs"
                                        />
                                    </div>
                                    {ctcAnnual && parseFloat(ctcAnnual) > 0 && (
                                        <p className="text-[10px] text-gray-500 mt-1">
                                            Monthly CTC: <span className="font-semibold text-gray-700">{INR(parseFloat(ctcAnnual) / 12)}</span>
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center justify-between pt-1">
                                <div className="flex items-center gap-2">
                                    {selectedTpl ? (
                                        <>
                                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${templateRequiresPf ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                                {templateRequiresPf ? '✓ PF Included' : '✕ No PF'}
                                            </span>
                                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${templateRequiresEsi ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                                {templateRequiresEsi ? '✓ ESI Included' : '✕ No ESI'}
                                            </span>
                                        </>
                                    ) : (
                                        <span className="text-xs text-slate-400">Select a template to view statutory rules</span>
                                    )}
                                </div>

                                <Button
                                    type="button"
                                    onClick={handleCalculate}
                                    disabled={!selectedTemplateId || !ctcAnnual || isPfMismatch || isEsiMismatch}
                                    loading={calcMutation.isPending}
                                    label="Preview Calculation"
                                    icon={<Zap className="w-3.5 h-3.5" />}
                                    className="text-xs py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg"
                                />
                            </div>

                            {/* Statutory Mismatch Warning if employee opted out in profile but template requires it */}
                            {(isPfMismatch || isEsiMismatch) && (
                                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 text-xs flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                                    <span>
                                        {isPfMismatch && isEsiMismatch
                                            ? 'This employee has not opted into PF & ESI (no statutory registration found), but this template requires both.'
                                            : isPfMismatch
                                                ? 'This employee has not opted into PF (no statutory PF registration found), but this template requires PF.'
                                                : 'This employee has not opted into ESI (no statutory ESI registration found), but this template requires ESI.'}
                                    </span>
                                </div>
                            )}

                            {/* Template Preview Breakdown */}
                            {calculated && (
                                <div className="border border-emerald-200 bg-emerald-50/30 rounded-xl p-4 space-y-3">
                                    <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                                        <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide flex items-center gap-1.5">
                                            <Zap className="w-3.5 h-3.5 text-emerald-600" /> Live Calculated Breakdown
                                        </span>
                                        <span className="text-xs font-semibold text-emerald-700">
                                            Monthly CTC: {INR(calculated.monthlyCtc)}
                                        </span>
                                    </div>

                                    {(() => {
                                        const earningItems = calculated.items?.filter((i: any) => i.type === 'EARNING') || [];
                                        const employeeDeductions = calculated.items?.filter((i: any) => 
                                            i.type === 'EMPLOYEE_DEDUCTION' || 
                                            (i.type === 'DEDUCTION' && !i.code?.toLowerCase().includes('employer') && !i.name?.toLowerCase().includes('employer')) ||
                                            (i.type === 'STATUTORY' && !i.code?.toLowerCase().includes('employer') && !i.name?.toLowerCase().includes('employer') && i.type !== 'CTC_DEDUCTION')
                                        ) || [];
                                        const companyCosts = calculated.items?.filter((i: any) => 
                                            i.type === 'CTC_DEDUCTION' || 
                                            i.type === 'EMPLOYER_CONTRIBUTION' ||
                                            ((i.code?.toLowerCase().includes('employer') || i.name?.toLowerCase().includes('employer')) && i.type !== 'EARNING')
                                        ) || [];
                                        const totalCompanyCosts = companyCosts.reduce((sum: number, i: any) => sum + (Number(i.fullMonthlyAmount) || 0), 0);
                                        
                                        return (
                                            <>
                                                <div className={`grid grid-cols-1 ${companyCosts.length > 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 text-xs`}>
                                                    {/* Column 1: Earnings (Gross) */}
                                                    <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5 flex flex-col justify-between">
                                                        <div>
                                                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Earnings (Gross)</p>
                                                            <div className="space-y-1">
                                                                {earningItems.map((item: any) => (
                                                                    <div key={item.code} className="flex justify-between items-center text-slate-700 py-0.5 border-b border-slate-50 last:border-0">
                                                                        <span className="truncate pr-2">{item.name}</span>
                                                                        <span className="font-semibold text-slate-900 shrink-0">{INR(item.fullMonthlyAmount)}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-between items-center font-bold text-emerald-700 pt-2 border-t border-slate-100 mt-2">
                                                            <span>Gross Monthly</span>
                                                            <span>{INR(calculated.grossEarnings)}</span>
                                                        </div>
                                                    </div>

                                                    {/* Column 2: Employee Deductions */}
                                                    <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5 flex flex-col justify-between">
                                                        <div>
                                                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Employee Deductions</p>
                                                            {employeeDeductions.length === 0 ? (
                                                                <p className="text-slate-400 italic py-1">No employee deductions</p>
                                                            ) : (
                                                                <div className="space-y-1">
                                                                    {employeeDeductions.map((item: any) => (
                                                                        <div key={item.code} className="flex justify-between items-center text-slate-700 py-0.5 border-b border-slate-50 last:border-0">
                                                                            <span className="truncate pr-2">{item.name}</span>
                                                                            <span className="font-semibold text-slate-900 shrink-0">{INR(item.fullMonthlyAmount)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex justify-between items-center font-bold text-red-600 pt-2 border-t border-slate-100 mt-2">
                                                            <span>Total Deductions</span>
                                                            <span>-{INR(calculated.totalDeductions)}</span>
                                                        </div>
                                                    </div>

                                                    {/* Column 3: Company Costs & CTC Deductions (if any) */}
                                                    {companyCosts.length > 0 && (
                                                        <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5 flex flex-col justify-between">
                                                            <div>
                                                                <div className="flex items-center justify-between mb-2">
                                                                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Company CTC Costs</p>
                                                                    <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">CTC part</span>
                                                                </div>
                                                                <div className="space-y-1">
                                                                    {companyCosts.map((item: any) => (
                                                                        <div key={item.code} className="flex justify-between items-center text-slate-700 py-0.5 border-b border-slate-50 last:border-0">
                                                                            <span className="truncate pr-2">{item.name}</span>
                                                                            <span className="font-semibold text-slate-900 shrink-0">{INR(item.fullMonthlyAmount)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                            <div className="flex justify-between items-center font-bold text-slate-700 pt-2 border-t border-slate-100 mt-2">
                                                                <span>Total Company Costs</span>
                                                                <span>{INR(totalCompanyCosts)}</span>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="bg-emerald-600 text-white p-3 rounded-lg flex items-center justify-between shadow-sm">
                                                    <span className="text-xs font-semibold uppercase tracking-wider">Estimated Monthly Net Pay</span>
                                                    <span className="text-base font-extrabold">{INR(calculated.netPay)}</span>
                                                </div>
                                            </>
                                        );
                                    })()}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ─────────────────── MODE 2: MANUAL FLOW ─────────────────── */}
                    {mode === 'manual' && (
                        <div className="space-y-4">
                            {/* Statutory Toggles */}
                            <div className="flex items-center gap-6 bg-slate-50 p-3 rounded-xl border border-slate-200/60 text-xs">
                                <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={pfOptIn}
                                        onChange={(e) => setPfOptIn(e.target.checked)}
                                        className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                                    />
                                    <span>Opt-in for PF (12% of Basic)</span>
                                </label>

                                <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={esiOptIn}
                                        onChange={(e) => setEsiOptIn(e.target.checked)}
                                        className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                                    />
                                    <span>Opt-in for ESI (if Gross ≤ ₹21,000)</span>
                                </label>
                            </div>

                            {/* Earnings & Deductions Sections */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {/* Earnings Box */}
                                <div className="border border-emerald-200/80 rounded-xl overflow-hidden bg-white">
                                    <div className="bg-emerald-50/70 px-4 py-2.5 border-b border-emerald-100 flex items-center justify-between">
                                        <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Monthly Earnings</span>
                                        <span className="text-xs font-extrabold text-emerald-700">{INR(manualGrossMonthly)}</span>
                                    </div>

                                    <div className="p-4 space-y-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 mb-1">Basic Salary *</label>
                                            <Input
                                                type="number"
                                                min={0}
                                                step={500}
                                                value={manual.basic}
                                                onChange={(e) => setManual(m => ({ ...m, basic: e.target.value }))}
                                                placeholder="e.g. 25000"
                                                className="text-xs"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 mb-1">House Rent Allowance (HRA)</label>
                                            <Input
                                                type="number"
                                                min={0}
                                                step={500}
                                                value={manual.hra}
                                                onChange={(e) => setManual(m => ({ ...m, hra: e.target.value }))}
                                                placeholder="e.g. 12500"
                                                className="text-xs"
                                            />
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Conveyance / TA</label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={100}
                                                    value={manual.conveyance}
                                                    onChange={(e) => setManual(m => ({ ...m, conveyance: e.target.value }))}
                                                    placeholder="0"
                                                    className="text-xs"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Medical Allow.</label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={100}
                                                    value={manual.medicalAllow}
                                                    onChange={(e) => setManual(m => ({ ...m, medicalAllow: e.target.value }))}
                                                    placeholder="0"
                                                    className="text-xs"
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Special Allowance</label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={500}
                                                    value={manual.specialAllow}
                                                    onChange={(e) => setManual(m => ({ ...m, specialAllow: e.target.value }))}
                                                    placeholder="0"
                                                    className="text-xs"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Other Allowance</label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={100}
                                                    value={manual.otherAllow}
                                                    onChange={(e) => setManual(m => ({ ...m, otherAllow: e.target.value }))}
                                                    placeholder="0"
                                                    className="text-xs"
                                                />
                                            </div>
                                        </div>

                                        {/* Dynamic Custom Earnings */}
                                        {customEarnings.map((ce, idx) => (
                                            <div key={idx} className="flex items-center gap-2 pt-1 border-t border-slate-100">
                                                <Input
                                                    type="text"
                                                    value={ce.name}
                                                    onChange={(e) => {
                                                        const arr = [...customEarnings];
                                                        arr[idx].name = e.target.value;
                                                        setCustomEarnings(arr);
                                                    }}
                                                    placeholder="Component name"
                                                    className="text-xs flex-1"
                                                />
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    value={ce.amount}
                                                    onChange={(e) => {
                                                        const arr = [...customEarnings];
                                                        arr[idx].amount = e.target.value;
                                                        setCustomEarnings(arr);
                                                    }}
                                                    placeholder="₹ Monthly"
                                                    className="text-xs w-28"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setCustomEarnings(customEarnings.filter((_, i) => i !== idx))}
                                                    className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                                                >
                                                    <Trash className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}

                                        <button
                                            type="button"
                                            onClick={() => setCustomEarnings([...customEarnings, { name: '', amount: '' }])}
                                            className="text-[11px] font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1 pt-1"
                                        >
                                            <Plus className="w-3 h-3" /> Add Custom Earning
                                        </button>
                                    </div>
                                </div>

                                {/* Deductions Box */}
                                <div className="border border-red-200/80 rounded-xl overflow-hidden bg-white">
                                    <div className="bg-red-50/70 px-4 py-2.5 border-b border-red-100 flex items-center justify-between">
                                        <span className="text-xs font-bold text-red-800 uppercase tracking-wide">Monthly Deductions</span>
                                        <span className="text-xs font-extrabold text-red-700">-{INR(manualTotalDeductions)}</span>
                                    </div>

                                    <div className="p-4 space-y-3">
                                        {/* Statutory PF preview */}
                                        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/60 flex items-center justify-between text-xs">
                                            <div>
                                                <p className="font-semibold text-slate-800">Provident Fund (PF)</p>
                                                <p className="text-[10px] text-slate-400">
                                                    {pfOptIn ? `12% of basic (Capped: ₹${cappedPfWage})` : 'Opted out'}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-red-600">{pfOptIn ? `-${INR(pfEmployee)}` : '₹0'}</p>
                                                {pfOptIn && <p className="text-[10px] text-slate-400">Emplr: {INR(pfEmployer)}</p>}
                                            </div>
                                        </div>

                                        {/* Statutory ESI preview */}
                                        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/60 flex items-center justify-between text-xs">
                                            <div>
                                                <p className="font-semibold text-slate-800">Employee State Insurance (ESI)</p>
                                                <p className="text-[10px] text-slate-400">
                                                    {esiOptIn ? (esiEligible ? '0.75% of Gross' : 'Not eligible (> ₹21k)') : 'Opted out'}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-red-600">{esiEmployee > 0 ? `-${INR(esiEmployee)}` : '₹0'}</p>
                                                {esiEmployer > 0 && <p className="text-[10px] text-slate-400">Emplr: {INR(esiEmployer)}</p>}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Professional Tax (PT)</label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={50}
                                                    value={manual.profTax}
                                                    onChange={(e) => setManual(m => ({ ...m, profTax: e.target.value }))}
                                                    placeholder="200"
                                                    className="text-xs"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">TDS (Income Tax)</label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={500}
                                                    value={manual.tds}
                                                    onChange={(e) => setManual(m => ({ ...m, tds: e.target.value }))}
                                                    placeholder="0"
                                                    className="text-xs"
                                                />
                                            </div>
                                        </div>

                                        {/* Dynamic Custom Deductions */}
                                        {customDeductions.map((cd, idx) => (
                                            <div key={idx} className="flex items-center gap-2 pt-1 border-t border-slate-100">
                                                <Input
                                                    type="text"
                                                    value={cd.name}
                                                    onChange={(e) => {
                                                        const arr = [...customDeductions];
                                                        arr[idx].name = e.target.value;
                                                        setCustomDeductions(arr);
                                                    }}
                                                    placeholder="Deduction name"
                                                    className="text-xs flex-1"
                                                />
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    value={cd.amount}
                                                    onChange={(e) => {
                                                        const arr = [...customDeductions];
                                                        arr[idx].amount = e.target.value;
                                                        setCustomDeductions(arr);
                                                    }}
                                                    placeholder="₹ Monthly"
                                                    className="text-xs w-28"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setCustomDeductions(customDeductions.filter((_, i) => i !== idx))}
                                                    className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                                                >
                                                    <Trash className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}

                                        <button
                                            type="button"
                                            onClick={() => setCustomDeductions([...customDeductions, { name: '', amount: '' }])}
                                            className="text-[11px] font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1 pt-1"
                                        >
                                            <Plus className="w-3 h-3" /> Add Custom Deduction
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Live Calculations Summary Box */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                                    <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                                        <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Gross Monthly</p>
                                        <p className="text-sm font-bold text-gray-900 mt-0.5">{INR(manualGrossMonthly)}</p>
                                    </div>
                                    <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                                        <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Total Deductions</p>
                                        <p className="text-sm font-bold text-red-600 mt-0.5">-{INR(manualTotalDeductions)}</p>
                                    </div>
                                    <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                                        <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Monthly CTC</p>
                                        <p className="text-sm font-bold text-indigo-700 mt-0.5">{INR(manualMonthlyCtc)}</p>
                                    </div>
                                    <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                                        <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Annual CTC</p>
                                        <p className="text-sm font-bold text-emerald-700 mt-0.5">{INR(manualAnnualCtc)}</p>
                                    </div>
                                </div>

                                <div className="bg-emerald-600 text-white p-3 rounded-lg flex items-center justify-between shadow-sm">
                                    <div>
                                        <span className="text-xs font-semibold uppercase tracking-wider block">Estimated Monthly Net Take-Home</span>
                                        <span className="text-[10px] text-emerald-100">Calculated: Gross Monthly − All Employee & Statutory Deductions</span>
                                    </div>
                                    <span className="text-lg font-extrabold">{INR(manualNetTakeHome)}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-xs flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
                            <span>{error}</span>
                        </div>
                    )}
                </div>

                {/* Footer Buttons */}
                <div className="px-6 py-4 bg-slate-50 border-t border-gray-100 flex items-center justify-between shrink-0">
                    <p className="text-[11px] text-gray-400">
                        {mode === 'template' ? 'Using V2 Template Assignment' : 'Using V2 Versioned Revision Engine'}
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={onClose}
                            className="px-4 py-2 border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-semibold rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <Button
                            onClick={handleSave}
                            disabled={isPending || (mode === 'template' && (!selectedTemplateId || !ctcAnnual || isPfMismatch || isEsiMismatch)) || (mode === 'manual' && (!basicNum || basicNum <= 0))}
                            loading={isPending}
                            label={mode === 'template' ? 'Assign Template' : 'Save Salary Structure'}
                            className="text-xs py-2 px-5 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-lg shadow-sm"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SalaryStructuresPage() {
    const qc = useQueryClient();
    const [search, setSearch] = useState('');
    const [assignTemplateModal, setAssignTemplateModal] = useState<any>(null);
    const [bulkOpen, setBulkOpen] = useState(false);
    const [historyEmp, setHistoryEmp] = useState<any>(null);
    const [removeId, setRemoveId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'all' | 'missing'>('all');
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(10);

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/payroll/salaries/${id}`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['salary-list'] });
            setRemoveId(null);
        },
    });

    const { data: empData } = useQuery({
        queryKey: ['employees-all', search],
        queryFn: () => api.get('/employees', { params: { search: search || undefined, limit: 1000 } })
            .then(r => r.data.data?.data || r.data?.data || []),
    });

    const { data: salaryData, isLoading } = useQuery({
        queryKey: ['salary-list'],
        queryFn: () => api.get('/payroll/salaries', { params: { limit: 1000 } }).then(r => r.data.data || r.data),
    });

    const salaries: any[] = salaryData?.data || salaryData || [];
    const employees: any[] = empData || [];
    const salaryMap = new Map(salaries.map((s: any) => [s.employeeId, s]));
    const withoutSalary = employees.filter(e => !salaryMap.has(e.id));

    const activeData = activeTab === 'all' ? salaries : withoutSalary;
    const totalPages = Math.max(1, Math.ceil(activeData.length / limit));
    const paginatedSalaries = salaries.slice((page - 1) * limit, page * limit);
    const paginatedWithoutSalary = withoutSalary.slice((page - 1) * limit, page * limit);

    const handleTabChange = (tab: 'all' | 'missing') => {
        setActiveTab(tab);
        setPage(1);
    };

    return (
        <div>
            <Topbar title="Salary Structures" breadcrumb={['Finance', 'Payroll']} />
            <div className="px-5 py-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link href="/payroll" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700">
                            <ArrowLeft className="w-4 h-4" /> Back
                        </Link>
                        <Link href="/payroll/settings" className="ml-2 text-xs text-brand-600 hover:underline">
                            → Manage Templates
                        </Link>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto ml-auto sm:ml-0">
                    <button onClick={() => setBulkOpen(true)}
                        className="shrink-0 px-3 py-2 text-sm font-semibold rounded-lg bg-brand-600 text-white hover:bg-brand-700">
                        Assign to many
                    </button>
                    <div className="relative w-full sm:w-auto">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employees…"
                            className="pl-8 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 w-full sm:w-64" />
                    </div>
                    </div>
                </div>

                {/* UI Proposal Option 1: Filter Tabs instead of Yellow Banner */}
                <div className="flex border-b border-gray-200">
                    <button
                        onClick={() => handleTabChange('all')}
                        className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${activeTab === 'all' ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                    >
                        Assigned ({salaries.length})
                    </button>
                    {withoutSalary.length > 0 && (
                        <button
                            onClick={() => handleTabChange('missing')}
                            className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 transition-colors ${activeTab === 'missing' ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                        >
                            Missing Structure
                            <span className="bg-red-100 text-red-600 py-0.5 px-2 rounded-full text-xs">{withoutSalary.length}</span>
                        </button>
                    )}
                </div>

                <div className="bg-white rounded-md border border-gray-200 overflow-hidden ">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white">
                                    {['Employee', 'Template', 'Basic', 'Gross', 'PF', 'Net Est.', 'Effective', 'Actions'].map(h => (
                                        <th key={h} className="text-left px-6 py-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {isLoading ? [...Array(5)].map((_, i) => (
                                    <tr key={i}><td colSpan={8}><div className="h-7 bg-gray-100 rounded m-3 animate-pulse" /></td></tr>
                                )) : activeTab === 'missing' ? paginatedWithoutSalary.map((e: any) => (
                                    <tr key={e.id} className="hover:bg-gray-50/80 transition-colors group">
                                        <td className="px-6 py-3">
                                            <div className="flex items-center gap-2">
                                                <img src={e.profilePhoto || getAvatarUrl(`${e.firstName} ${e.lastName}`)} alt=""
                                                    className="w-6 h-6 rounded-full object-cover shrink-0" />
                                                <div>
                                                    <p className="text-[13px] font-semibold text-gray-900 leading-tight">{e.firstName} {e.lastName}</p>
                                                    <p className="text-[10px] text-gray-400">{e.designation?.name}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3"><span className="text-xs text-gray-400">—</span></td>
                                        <td className="px-6 py-3"><span className="text-xs text-gray-400">—</span></td>
                                        <td className="px-6 py-3"><span className="text-xs text-gray-400">—</span></td>
                                        <td className="px-6 py-3"><span className="text-xs text-gray-400">—</span></td>
                                        <td className="px-6 py-3"><span className="text-xs text-gray-400">—</span></td>
                                        <td className="px-6 py-3"><span className="text-xs text-gray-400">—</span></td>
                                        <td className="px-6 py-3">
                                            <button onClick={() => setAssignTemplateModal({ employeeId: e.id, existing: null, employee: e })}
                                                className="text-[11px] font-semibold text-brand-600 hover:text-brand-800 bg-brand-50 hover:bg-brand-100 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap">
                                                + Assign Template
                                            </button>
                                        </td>
                                    </tr>
                                )) : paginatedSalaries.map((s: any) => {
                                    const net = s.grossSalary - s.pfEmployee - s.esiEmployee - s.profTax - s.tds;
                                    return (
                                        <tr key={s.id} className="hover:bg-gray-50/80 transition-colors group">
                                            <td className="px-6 py-3">
                                                <div className="flex items-center gap-2">
                                                    <img src={s.employee?.profilePhoto || getAvatarUrl(`${s.employee?.firstName} ${s.employee?.lastName}`)} alt=""
                                                        className="w-6 h-6 rounded-full object-cover shrink-0" />
                                                    <div>
                                                        <p className="text-[13px] font-semibold text-gray-900 leading-tight">{s.employee?.firstName} {s.employee?.lastName}</p>
                                                        <p className="text-[10px] text-gray-400">{s.employee?.designation?.name}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-3">
                                                {s.template
                                                    ? <span className="text-xs bg-brand-50 text-brand-700 px-1.5 py-0.5 rounded font-medium">{s.template.name}</span>
                                                    : <span className="text-xs text-gray-400">Manual</span>}
                                            </td>
                                            <td className="px-6 py-3 text-xs text-gray-700">{INR(s.basic)}</td>
                                            <td className="px-6 py-3 text-xs font-semibold text-gray-800">{INR(s.grossSalary)}</td>
                                            <td className="px-6 py-3">
                                                <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-medium ${s.pfEmployee > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                                                    {s.pfEmployee > 0 ? INR(s.pfEmployee) : 'Opted out'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-3 text-xs font-bold text-emerald-700">{INR(net)}</td>
                                            <td className="px-6 py-3 text-xs text-gray-400">{formatDate(s.effectiveFrom)}</td>
                                            <td className="px-6 py-3">
                                                <div className="flex items-center gap-1">
                                                    <button onClick={() => setAssignTemplateModal({ employeeId: s.employeeId, existing: s, employee: s.employee })}
                                                        className="text-xs text-brand-600 hover:text-brand-700 font-medium px-2 py-1 hover:bg-brand-50 rounded transition-colors">
                                                        Edit
                                                    </button>
                                                    <button
                                                        onClick={() => setHistoryEmp(s.employee)}
                                                        className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 font-medium px-2 py-1 hover:bg-gray-100 rounded transition-colors"
                                                        title="View salary history">
                                                        <History className="w-3 h-3" /> History
                                                    </button>
                                                    <button onClick={() => setRemoveId(s.employeeId)}
                                                        className="text-xs text-red-500 hover:text-red-600 font-medium px-2 py-1 hover:bg-red-50 rounded transition-colors"
                                                        title="Remove salary structure">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {!isLoading && activeTab === 'all' && salaries.length === 0 && (
                                    <tr><td colSpan={8} className="px-3 py-10 text-center text-sm text-gray-400">No salary structures yet</td></tr>
                                )}
                                {!isLoading && activeTab === 'missing' && withoutSalary.length === 0 && (
                                    <tr><td colSpan={8} className="px-3 py-10 text-center text-sm text-emerald-600">All employees have a salary structure! 🎉</td></tr>
                                )}
                            </tbody>
                        </table>

                        {/* Pagination */}
                        {!isLoading && activeData.length > 0 && (
                            <Pagination
                                page={page}
                                totalPages={totalPages}
                                setPage={setPage}
                                limit={limit}
                                setLimit={setLimit}
                                totalItems={activeData.length}
                            />
                        )}
                    </div>
                </div>
            </div>

            {assignTemplateModal && <AssignTemplateModal employeeId={assignTemplateModal.employeeId} existing={assignTemplateModal.existing} employee={assignTemplateModal.employee} onClose={() => setAssignTemplateModal(null)} />}
            {historyEmp && <RevisionDrawer employee={historyEmp} onClose={() => setHistoryEmp(null)} />}
            {bulkOpen && <BulkAssignModal salaries={salaries} onClose={() => setBulkOpen(false)} />}
            {!!removeId && (
                <ConfirmDialog
                    title="Remove Salary Structure"
                    message="Are you sure you want to remove the salary structure for this employee? They will not be able to receive payroll until a new one is set."
                    confirmLabel="Remove"
                    confirmColor="bg-red-600 hover:bg-red-700"
                    type="danger"
                    loading={deleteMutation.isPending}
                    onConfirm={() => removeId && deleteMutation.mutate(removeId)}
                    onCancel={() => setRemoveId(null)}
                />
            )}
        </div>
    );
}
