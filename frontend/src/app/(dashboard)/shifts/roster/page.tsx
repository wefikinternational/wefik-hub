'use client';
import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import {
    ChevronLeft, ChevronRight, Plus, X, Check,
    Star, Search, Filter, Download, Users, Loader2,
} from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import { format, startOfWeek, addDays, addWeeks, subWeeks } from 'date-fns';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import Pagination from '@/components/ui/Pagination';
import { Button } from '@/components/common/Button';
import { toast } from 'sonner';

function checkIsWorkingDay(date: Date, policy: any, specialDatesSet?: Set<string>): boolean {
    const dateStr = format(date, 'yyyy-MM-dd');
    if (specialDatesSet?.has(dateStr)) return true;

    if (!policy) {
        const dow = date.getDay();
        return dow !== 0 && dow !== 6;
    }

    const daysMap: Record<number, string> = {
        0: 'SUNDAY',
        1: 'MONDAY',
        2: 'TUESDAY',
        3: 'WEDNESDAY',
        4: 'THURSDAY',
        5: 'FRIDAY',
        6: 'SATURDAY',
    };

    const dayName = daysMap[date.getDay()];
    const workingDays: string[] = policy.workingDays || ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
    if (!workingDays.includes(dayName)) {
        return false;
    }

    if (dayName === 'SATURDAY' && policy.weekendType === 'ALTERNATE_SATURDAY') {
        const dayOfMonth = date.getDate();
        const satIndex = Math.ceil(dayOfMonth / 7);
        const offSaturdays: number[] = policy.offSaturdays || [2, 4];
        if (offSaturdays.includes(satIndex)) {
            return false;
        }
    }

    return true;
}

// ── Shift colour palette (cycles) ────────────────────────────────────────────
const SHIFT_COLORS = [
    { bg: 'bg-red-700', border: 'border-red-800', text: 'text-white', dot: 'bg-red-400' },
    { bg: 'bg-blue-600', border: 'border-blue-700', text: 'text-white', dot: 'bg-blue-300' },
    { bg: 'bg-emerald-600', border: 'border-emerald-700', text: 'text-white', dot: 'bg-emerald-300' },
    { bg: 'bg-violet-600', border: 'border-violet-700', text: 'text-white', dot: 'bg-violet-300' },
    { bg: 'bg-amber-500', border: 'border-amber-600', text: 'text-white', dot: 'bg-amber-300' },
    { bg: 'bg-cyan-600', border: 'border-cyan-700', text: 'text-white', dot: 'bg-cyan-300' },
];

// ── Assign shift popover ──────────────────────────────────────────────────────
function AssignPopover({
    employeeId, date, shifts, currentShiftId, colorMap, onClose, weekStart, anchorRect, popoverRef
}: {
    employeeId: string; date: string; shifts: any[];
    currentShiftId?: string; colorMap: Record<string, number>; onClose: () => void;
    weekStart: Date;
    anchorRect: DOMRect | null;
    popoverRef: React.RefObject<HTMLDivElement | null>;
}) {
    const qc = useQueryClient();
    const [wholeWeek, setWholeWeek] = useState(false);

    const assignMutation = useMutation({
        mutationFn: (shiftId: string | null): Promise<unknown> => {
            if (!shiftId) {
                return api.post('/shifts/assign/remove', {
                    employeeId,
                    date: wholeWeek ? format(weekStart, 'yyyy-MM-dd') : date,
                    toDate: wholeWeek ? format(addDays(weekStart, 6), 'yyyy-MM-dd') : date
                });
            }

            return api.post('/shifts/assign', {
                employeeId,
                shiftId,
                effectiveFrom: wholeWeek ? format(weekStart, 'yyyy-MM-dd') : date,
                effectiveTo: wholeWeek ? format(addDays(weekStart, 6), 'yyyy-MM-dd') : date
            });
        },
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['roster'] }); onClose(); },
        onError: (e: any) => alert(e.response?.data?.message || 'Failed'),
    });

    if (!anchorRect) return null;

    const spaceBelow = window.innerHeight - anchorRect.bottom;
    const shouldOpenUp = spaceBelow < 280;

    const style: React.CSSProperties = {
        position: 'fixed',
        left: anchorRect.left,
        top: shouldOpenUp ? 'auto' : anchorRect.bottom + 4,
        bottom: shouldOpenUp ? window.innerHeight - anchorRect.top + 4 : 'auto',
        zIndex: 9999,
    };

    return createPortal(
        <div ref={popoverRef} className="bg-surface border border-line rounded-md w-52 overflow-hidden shadow-xl" style={style}>
            <div className="px-3 py-2 border-b border-line flex items-center justify-between">
                <span className="text-xs font-semibold text-fg-2">Assign Shift</span>
                <button onClick={onClose} className="p-0.5 hover:bg-surface-3 rounded"><X className="w-3 h-3" /></button>
            </div>
            <div className="">
                <label className="flex items-center gap-2 px-1 py-1 cursor-pointer hover:bg-surface-2 rounded mb-1 border-b border-line pb-2">
                    <Input
                        type="checkbox"
                        checked={wholeWeek}
                        onChange={(e) => setWholeWeek(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-brand-600 border-line-strong focus:ring-brand-500"
                    />
                    <span className="text-[11px] font-semibold text-fg-2">Apply to whole week</span>
                </label>
                {shifts.map(s => {
                    const colorIdx = colorMap[s.id] ?? 0;
                    const color = SHIFT_COLORS[colorIdx % SHIFT_COLORS.length];
                    const isActive = s.id === currentShiftId;
                    return (
                        <button key={s.id}
                            onClick={() => assignMutation.mutate(s.id)}
                            disabled={assignMutation.isPending}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-left transition-colors ${isActive ? `${color.bg} ${color.text}` : 'hover:bg-surface-2'
                                }`}>
                            <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${isActive ? 'bg-surface/60' : color.dot.replace('bg-', 'bg-')}`} />
                            <div className="flex-1 min-w-0">
                                <p className={`text-xs font-semibold truncate ${isActive ? 'text-white' : 'text-fg'}`}>{s.name}</p>
                                <p className={`text-[10px] ${isActive ? 'text-white/70' : 'text-fg-subtle'}`}>{s.startTime} – {s.endTime}</p>
                            </div>
                            {isActive && <Check className="w-3 h-3 text-white shrink-0" />}
                        </button>
                    );
                })}
                {currentShiftId && (
                    <button onClick={() => assignMutation.mutate(null)} disabled={assignMutation.isPending}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-red-50 text-red-500 transition-colors mt-1 border-t border-line pt-1">
                        <X className="w-3 h-3" /> <span className="text-xs font-medium">Remove Shift</span>
                    </button>
                )}
            </div>
        </div>,
        document.body
    );
}

// ── Day cell ──────────────────────────────────────────────────────────────────
function DayCell({
    shift, isWeekend, isToday, employeeId, date, shifts, colorMap, canEdit, rowIndex, totalRows, weekStart
}: any) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLTableCellElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);

    const handleOpen = () => {
        if (!canEdit) return;
        if (ref.current) setAnchorRect(ref.current.getBoundingClientRect());
        setOpen(o => !o);
    };

    // Close on scroll so popover doesn't float away
    useEffect(() => {
        const handleScroll = () => {
            if (open) setOpen(false);
        };
        if (open) {
            window.addEventListener('scroll', handleScroll, true);
            return () => window.removeEventListener('scroll', handleScroll, true);
        }
    }, [open]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (ref.current && ref.current.contains(e.target as Node)) return;
            if (popoverRef.current && popoverRef.current.contains(e.target as Node)) return;
            setOpen(false);
        };
        if (open) {
            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }
    }, [open]);

    if (isWeekend) {
        return (
            <td className="border-l border-line bg-surface-2/60 align-middle" style={{ width: 130, minWidth: 110 }}>
                <div className="flex items-center justify-center gap-1 py-3">
                    <Star className="w-3 h-3 text-fg-subtle" />
                    <span className="text-[10px] text-fg-subtle font-medium">Weekend</span>
                </div>
            </td>
        );
    }

    const colorIdx = shift ? (colorMap[shift.shiftId] ?? 0) : 0;
    const color = SHIFT_COLORS[colorIdx % SHIFT_COLORS.length];

    return (
        <td ref={ref} className={`border-l border-line align-top p-1 relative ${isToday ? 'bg-brand-50/40' : ''}`}
            style={{ width: 130, minWidth: 110 }}>
            {shift ? (
                <div
                    onClick={handleOpen}
                    className={`rounded-lg px-2.5 py-2 ${color.bg} ${canEdit ? 'cursor-pointer hover:opacity-90' : ''} transition-opacity`}>
                    <p className="text-[11px] font-semibold text-white leading-tight">{shift.shiftName}</p>
                    <p className="text-[10px] text-white/70 mt-0.5">{shift.startTime} – {shift.endTime}</p>
                </div>
            ) : (
                canEdit ? (
                    <button
                        onClick={handleOpen}
                        className="w-full h-full min-h-[44px] flex items-center justify-center rounded-lg border-2 border-dashed border-line hover:border-brand-400 hover:bg-brand-50 transition-all group">
                        <Plus className="w-3.5 h-3.5 text-fg-subtle group-hover:text-brand-500 transition-colors" />
                    </button>
                ) : (
                    <div className="min-h-[44px]" />
                )
            )}

            {open && canEdit && (
                <AssignPopover
                    employeeId={employeeId} date={date} shifts={shifts}
                    currentShiftId={shift?.shiftId} colorMap={colorMap}
                    onClose={() => setOpen(false)}
                    weekStart={weekStart}
                    anchorRect={anchorRect}
                    popoverRef={popoverRef}
                />
            )}
        </td>
    );
}

interface BulkAssignModalProps {
    isOpen: boolean;
    onClose: () => void;
    selectedIds: string[];
    employees: any[];
    shifts: any[];
    weekStart: Date;
}

function BulkAssignModal({ isOpen, onClose, selectedIds, employees, shifts, weekStart }: BulkAssignModalProps) {
    const qc = useQueryClient();
    const [shiftId, setShiftId] = useState('');
    const [effectiveFrom, setEffectiveFrom] = useState(() => format(weekStart, 'yyyy-MM-dd'));
    const [effectiveTo, setEffectiveTo] = useState('');

    // Update date if weekStart changes
    useEffect(() => {
        setEffectiveFrom(format(weekStart, 'yyyy-MM-dd'));
    }, [weekStart]);

    const bulkAssignMutation = useMutation({
        mutationFn: (payload: { employeeIds: string[]; shiftId: string; effectiveFrom: string; effectiveTo?: string }) =>
            api.post('/shifts/assign-bulk', payload),
        onSuccess: (data) => {
            qc.invalidateQueries({ queryKey: ['roster'] });
            onClose();
            toast.success(data.data?.message || 'Successfully assigned shifts');
        },
        onError: (e: any) => {
            toast.error(e.response?.data?.message || 'Failed to assign shifts');
        },
    });

    if (!isOpen) return null;

    const selectedEmployees = employees.filter(e => selectedIds.includes(e.id));
    const employeeNames = selectedEmployees.map(e => `${e.firstName} ${e.lastName}`).join(', ');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!shiftId) {
            alert('Please select a shift');
            return;
        }
        bulkAssignMutation.mutate({
            employeeIds: selectedIds,
            shiftId,
            effectiveFrom,
            effectiveTo: effectiveTo || undefined,
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Backdrop */}
            <div className="fixed inset-0 bg-black/50" onClick={onClose} />

            {/* Modal Content */}
            <div className="bg-surface rounded-md border border-line w-full max-w-md relative z-10 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-6 py-4 border-b border-line flex items-center justify-between">
                    <h3 className="text-[15px]  font-medium text-fg">Bulk Assign Shift</h3>
                    <button onClick={onClose} className="p-1 hover:bg-surface-3 rounded-lg transition-colors text-fg-subtle">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-4">
                        <div>
                            <p className="text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1">Selected Employees ({selectedIds.length})</p>
                            <div className="max-h-20 overflow-y-auto bg-surface-2 rounded-lg p-2.5 text-xs text-fg-2 border border-line">
                                {employeeNames || 'None selected'}
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Select Shift *</label>
                            <Select
                                value={shiftId}
                                onChange={setShiftId}
                                required
                                placeholder="Choose a shift..."
                                options={shifts.map((s: any) => ({
                                    value: s.id,
                                    label: `${s.name} (${s.startTime} - ${s.endTime})`
                                }))}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Effective From *</label>
                                <Input
                                    type="date"
                                    value={effectiveFrom}
                                    onChange={e => setEffectiveFrom(e.target.value)}
                                    required
                                    className="w-full text-sm border border-line-strong rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Effective To (Optional)</label>
                                <Input
                                    type="date"
                                    value={effectiveTo}
                                    onChange={e => setEffectiveTo(e.target.value)}
                                    className="w-full text-sm border border-line-strong rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-500"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 px-6 py-4 bg-surface-2 border-t border-line">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 border border-line-strong text-fg-2 rounded-lg text-sm font-semibold hover:bg-surface-3 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={bulkAssignMutation.isPending}
                            className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
                        >
                            {bulkAssignMutation.isPending ? 'Assigning...' : 'Assign Shift'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ShiftRosterPage() {
    const { canManageShifts, loading } = useEffectiveRole();
    const { user } = useAuth();
    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
    const [search, setSearch] = useState('');
    const [deptFilter, setDeptFilter] = useState('');
    const [employmentTypeFilter, setEmploymentTypeFilter] = useState('');
    const [noShiftFilter, setNoShiftFilter] = useState(false);
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(20);
    const canEdit = ['ORG_ADMIN', 'HR_MANAGER'].includes(user?.role ?? '');
    const [selectedShiftFilter, setSelectedShiftFilter] = useState<string | null>(null);
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
    const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const weekLabel = `${format(weekStart, 'dd MMM')} – ${format(weekDays[6], 'dd MMM yyyy')}`;
    const today = format(new Date(), 'yyyy-MM-dd');

    // Fetch work policy
    const { data: workPolicy } = useQuery({
        queryKey: ['work-policy'],
        queryFn: () => api.get('/organizations/current/work-policy').then(r => r.data.data || r.data),
        enabled: !loading && !!canManageShifts,
    });

    // Fetch special working days
    const { data: specialWorkingDays = [] } = useQuery({
        queryKey: ['special-working-days'],
        queryFn: () => api.get('/organizations/current/special-working-days').then(r => r.data.data || r.data || []),
        enabled: !loading && !!canManageShifts,
    });

    const specialDatesSet = useMemo(() => {
        const dates = Array.isArray(specialWorkingDays) ? specialWorkingDays : [];
        return new Set(dates.map((s: any) => format(new Date(s.date), 'yyyy-MM-dd')));
    }, [specialWorkingDays]);

    // Fetch shifts
    const { data: shiftsData } = useQuery({
        queryKey: ['shifts'],
        queryFn: () => api.get('/shifts').then(r => r.data.data || r.data),
        enabled: !loading && !!canManageShifts,
    });

    // Fetch departments
    const { data: depts } = useQuery({
        queryKey: ['departments'],
        queryFn: () => api.get('/departments').then(r => r.data.data || r.data),
        enabled: !loading && !!canManageShifts,
    });

    // Fetch employees with pagination
    const { data: employeesResponse, isFetching: isFetchingEmployees } = useQuery({
        queryKey: ['roster-employees', search, deptFilter, employmentTypeFilter, noShiftFilter, selectedShiftFilter, format(weekStart, 'yyyy-MM-dd'), page, limit],
        queryFn: () => api.get('/employees', {
            params: {
                search: search || undefined,
                departmentId: deptFilter || undefined,
                employmentType: employmentTypeFilter || undefined,
                unassignedOnly: noShiftFilter ? 'true' : undefined,
                shiftId: selectedShiftFilter || undefined,
                from: format(weekStart, 'yyyy-MM-dd'),
                to: format(weekDays[6], 'yyyy-MM-dd'),
                page,
                limit
            },
        }).then(r => r.data),
        enabled: !loading && !!canManageShifts,
        placeholderData: (prev: any) => prev,
    });

    const employeesData = employeesResponse?.data?.data || employeesResponse?.data || [];
    const meta = employeesResponse?.data?.meta || employeesResponse?.meta;
    const totalPages = meta?.totalPages || 1;

    // Fetch shift assignments for the week
    const { data: rosterData, isFetching: isFetchingRoster } = useQuery({
        queryKey: ['roster', format(weekStart, 'yyyy-MM-dd')],
        queryFn: () => api.get('/shifts/roster/week', {
            params: {
                from: format(weekStart, 'yyyy-MM-dd'),
                to: format(weekDays[6], 'yyyy-MM-dd'),
            },
        }).then(r => r.data.data || r.data),
        enabled: !loading && !!canManageShifts,
    });

    const isFilteringOrFetching = isFetchingEmployees || isFetchingRoster;

    if (!loading && !canManageShifts) return (
        <div><Topbar title="Shift Roster" /><NoPermission action="manage shift roster" /></div>
    );

    const shifts: any[] = shiftsData || [];
    const employees: any[] = employeesData || [];

    // Map shift → color index
    const shiftColorMap: Record<string, number> = {};
    shifts.forEach((s, i) => { shiftColorMap[s.id] = i; });

    // Build lookup: employeeId + date → assignment
    const assignmentMap: Record<string, any> = {};
    if (Array.isArray(rosterData)) {
        rosterData.forEach((a: any) => {
            const key = `${a.employeeId}__${a.date}`;
            assignmentMap[key] = a;
        });
    }

    const getCellShift = (empId: string, date: string) => {
        return assignmentMap[`${empId}__${date}`] || null;
    };

    const displayEmployees = employees;

    return (
        <div>
            <Topbar title="Shift Roster" breadcrumb={['Attendance']} />
            <div className="px-5 py-3 space-y-3 ">

                {/* Toolbar */}
                <div className="flex flex-col xl:flex-row justify-between gap-4 mb-3">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative w-full sm:w-56">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-fg-subtle" />
                            <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
                                placeholder="Search employee…"
                                className="pl-8 pr-3 py-1.5 text-sm  focus:outline-none focus:ring-2 focus:ring-brand-500 w-full" />
                        </div>

                        <div className="w-full sm:w-48">
                            <Select
                                value={deptFilter}
                                onChange={val => { setDeptFilter(val); setPage(1); }}
                                placeholder="All Departments"
                                options={(depts || []).map((d: any) => ({ value: d.id, label: d.name }))}
                                usePortal={false}
                            />
                        </div>

                        <div className="w-full sm:w-40">
                            <Select
                                value={employmentTypeFilter}
                                onChange={val => { setEmploymentTypeFilter(val); setPage(1); }}
                                placeholder="All Types"
                                options={[
                                    { value: 'FULL_TIME', label: 'Full Time' },
                                    { value: 'PART_TIME', label: 'Part Time' },
                                    { value: 'CONTRACT', label: 'Contract' },
                                    { value: 'INTERN', label: 'Intern' },
                                ]}
                                usePortal={false}
                            />
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer bg-surface border border-line px-3 py-1.5 rounded-md hover:bg-surface-2 transition-colors whitespace-nowrap">
                            <Input
                                type="checkbox"
                                checked={noShiftFilter}
                                onChange={(e: any) => {
                                    setNoShiftFilter(e.target.checked);
                                    setPage(1);
                                    if (e.target.checked) setSelectedShiftFilter(null);
                                }}
                                className="w-4 h-4 text-brand-600 rounded border-line-strong focus:ring-brand-500 bg-surface-2"
                            />
                            <span className="font-semibold text-[11px] text-fg-muted uppercase tracking-wider mt-0.5">Unassigned Only</span>
                        </label>

                        {canEdit && selectedEmployeeIds.length > 0 && (
                            <Button
                                onClick={() => setIsBulkModalOpen(true)}
                                className='text-white border-1'
                                label={`Bulk Assign ${selectedEmployeeIds.length}`}
                            />
                        )}
                    </div>

                    <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
                        <button onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                            className="text-xs font-medium text-brand-600 hover:text-brand-700 border border-brand-300 hover:bg-brand-50 px-3 py-2 sm:py-1.5 rounded-lg transition-colors whitespace-nowrap">
                            Today
                        </button>
                        <div className="flex items-center bg-surface border border-line rounded-lg overflow-hidden flex-1 sm:flex-none">
                            <button onClick={() => setWeekStart(w => subWeeks(w, 1))}
                                className="p-2 hover:bg-surface-2 text-fg-subtle transition-colors">
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="px-3 text-sm font-semibold text-fg-2 whitespace-nowrap flex-1 text-center min-w-[140px]">{weekLabel}</span>
                            <button onClick={() => setWeekStart(w => addWeeks(w, 1))}
                                className="p-2 hover:bg-surface-2 text-fg-subtle transition-colors">
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Shift legend with interactive click-to-filter */}
                <div className="flex items-center gap-2 flex-wrap mb-2">
                    <span className="text-xs font-semibold text-fg-muted mr-2 uppercase tracking-wider">Legend:</span>
                    {shifts.map((s, i) => {
                        const color = SHIFT_COLORS[i % SHIFT_COLORS.length];
                        const isSelected = selectedShiftFilter === s.id;
                        return (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                    setNoShiftFilter(false);
                                    setPage(1);
                                    setSelectedShiftFilter(prev => prev === s.id ? null : s.id);
                                }}
                                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold ${color.bg} ${color.text} transition-all cursor-pointer shadow-sm ${
                                    isSelected 
                                        ? 'ring-2 ring-offset-1 ring-brand-500 scale-105 font-bold shadow-md' 
                                        : selectedShiftFilter ? 'opacity-40 hover:opacity-100' : 'hover:scale-105 hover:shadow-md'
                                }`}
                                title={`Click to filter employees assigned to ${s.name} today`}
                            >
                                <div className="w-1.5 h-1.5 rounded-full bg-surface/80 shrink-0" />
                                <span>{s.name}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-white ml-0.5 shrink-0" />}
                            </button>
                        );
                    })}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-3 text-fg-2 border border-line shadow-sm">
                        <Star className="w-3 h-3 text-fg-subtle" /> Weekend
                    </div>
                    {selectedShiftFilter && (
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedShiftFilter(null);
                                setPage(1);
                            }}
                            className="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline ml-2 flex items-center gap-1 cursor-pointer bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200"
                        >
                            <X className="w-3.5 h-3.5" /> Clear Shift Filter
                        </button>
                    )}
                </div>

                {/* Roster grid */}
                <div className="bg-surface rounded-md border border-line overflow-hidden relative">
                    {isFilteringOrFetching && (
                        <div className="absolute inset-0 bg-surface/50 backdrop-blur-[1px] z-30 flex items-center justify-center transition-opacity pointer-events-none">
                            <div className="flex items-center gap-2 bg-fg text-surface text-xs font-semibold px-4 py-2 rounded-full shadow-xl">
                                <Loader2 className="w-4 h-4 animate-spin text-brand-400" />
                                <span>Updating roster…</span>
                            </div>
                        </div>
                    )}
                    <div className="overflow-auto scrollbar-none min-h-[300px]">
                        <table className="w-full border-collapse text-sm" style={{ minWidth: 900 }}>
                            <thead>
                                <tr className="bg-surface-2 border-b border-line">
                                    {/* Employee column header */}
                                    <th className="text-left px-2 sm:px-4 py-3 text-xs font-semibold text-fg-muted sticky left-0 bg-surface-2 z-10 w-[150px] sm:w-[240px] min-w-[150px] sm:min-w-[220px] max-w-[150px] sm:max-w-none">
                                        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                                            {canEdit && (
                                                <Input
                                                    type="checkbox"
                                                    checked={displayEmployees.length > 0 && selectedEmployeeIds.length === displayEmployees.length}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setSelectedEmployeeIds(displayEmployees.map((emp: any) => emp.id));
                                                        } else {
                                                            setSelectedEmployeeIds([]);
                                                        }
                                                    }}
                                                    className="w-4 h-4 rounded border-line-strong text-brand-600 focus:ring-brand-500 cursor-pointer"
                                                />
                                            )}
                                            <Users className="w-3.5 h-3.5 ml-0 sm:ml-1 shrink-0" />
                                            <span className="truncate">Employee ({displayEmployees.length})</span>
                                        </div>
                                    </th>
                                    {weekDays.map(day => {
                                        const isWknd = !checkIsWorkingDay(day, workPolicy, specialDatesSet);
                                        const isToday = format(day, 'yyyy-MM-dd') === today;
                                        return (
                                            <th key={day.toISOString()}
                                                className={`text-center py-2 border-l border-line ${isWknd ? 'bg-surface-3' : isToday ? 'bg-brand-600' : 'bg-surface-2'}`}
                                                style={{ width: 130, minWidth: 110 }}>
                                                <p className={`text-lg font-light leading-none ${isToday ? 'text-white' : isWknd ? 'text-fg-subtle' : 'text-fg'}`}>
                                                    {format(day, 'd')}
                                                </p>
                                                <p className={`text-[10px] uppercase tracking-wider mt-0.5 ${isWknd ? 'text-fg-subtle' : isToday ? 'text-white/80' : 'text-fg-muted'}`}>
                                                    {format(day, 'EEE')} · {format(day, 'MMM')}
                                                </p>
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody>
                                {displayEmployees.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="text-center py-16 text-sm text-fg-subtle">
                                            No employees found
                                        </td>
                                    </tr>
                                ) : displayEmployees.map((emp: any, ri: number) => {
                                    const isYou = emp.id === user?.employeeId;
                                    return (
                                        <tr key={emp.id} className={`border-b border-line last:border-0 ${ri % 2 === 0 ? 'bg-surface' : 'bg-surface-2'}`}>
                                            {/* Employee cell - sticky */}
                                            <td className="sticky left-0 z-10 bg-inherit border-r border-line px-2 sm:px-3 py-2.5 w-[150px] sm:w-[240px] min-w-[150px] sm:min-w-[220px] max-w-[150px] sm:max-w-none">
                                                <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                                                    {canEdit && (
                                                        <Input
                                                            type="checkbox"
                                                            checked={selectedEmployeeIds.includes(emp.id)}
                                                            onChange={(e) => {
                                                                if (e.target.checked) {
                                                                    setSelectedEmployeeIds(prev => [...prev, emp.id]);
                                                                } else {
                                                                    setSelectedEmployeeIds(prev => prev.filter(id => id !== emp.id));
                                                                }
                                                            }}
                                                            className="w-4 h-4 rounded border-line-strong text-brand-600 focus:ring-brand-500 cursor-pointer"
                                                        />
                                                    )}
                                                    <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 ml-0 sm:ml-1">
                                                        <img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt=""
                                                            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover shrink-0 hidden sm:block" />
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                                                                <p className="text-[11px] sm:text-xs font-semibold text-fg truncate leading-tight flex-1">{emp.firstName} {emp.lastName}</p>
                                                                {isYou && (
                                                                    <span className="text-[9px] bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full font-semibold shrink-0">You</span>
                                                                )}
                                                            </div>
                                                            <p className="text-[10px] text-fg-subtle truncate leading-tight">
                                                                {emp.designation?.name || emp.department?.name || emp.employeeCode}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Day cells */}
                                            {weekDays.map(day => {
                                                const dateStr = format(day, 'yyyy-MM-dd');
                                                const isWknd = !checkIsWorkingDay(day, workPolicy, specialDatesSet);
                                                const isToday = dateStr === today;
                                                const cellShift = getCellShift(emp.id, dateStr);

                                                const shiftCell = cellShift ? {
                                                    shiftId: cellShift.shiftId || cellShift.shift?.id,
                                                    shiftName: cellShift.shiftName || cellShift.shift?.name,
                                                    startTime: cellShift.startTime || cellShift.shift?.startTime,
                                                    endTime: cellShift.endTime || cellShift.shift?.endTime,
                                                } : null;

                                                return (
                                                    <DayCell key={dateStr}
                                                        shift={shiftCell}
                                                        isWeekend={isWknd}
                                                        isToday={isToday}
                                                        employeeId={emp.id}
                                                        date={dateStr}
                                                        weekStart={weekStart}
                                                        shifts={shifts}
                                                        colorMap={shiftColorMap}
                                                        canEdit={canEdit}
                                                        rowIndex={ri}
                                                        totalRows={displayEmployees.length}
                                                    />
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <Pagination
                        page={page}
                        totalPages={totalPages}
                        setPage={setPage}
                        limit={limit}
                        setLimit={setLimit}
                        totalItems={meta?.total || displayEmployees.length}
                    />
                </div>

                {!canEdit && (
                    <p className="text-xs text-fg-subtle text-center">View only — contact HR to modify shift assignments</p>
                )}
            </div>
            <BulkAssignModal
                isOpen={isBulkModalOpen}
                onClose={() => {
                    setIsBulkModalOpen(false);
                    setSelectedEmployeeIds([]);
                }}
                selectedIds={selectedEmployeeIds}
                employees={employees}
                shifts={shifts}
                weekStart={weekStart}
            />
        </div>
    );
}
