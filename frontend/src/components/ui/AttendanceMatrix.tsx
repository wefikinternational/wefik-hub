'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { ChevronLeft, ChevronRight, ChevronDown, Check, X as XIcon, Star, Plane, Download, AlertCircle, Upload } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import { format } from 'date-fns';
import AttendanceDetailsModal from './AttendanceDetailsModal';
import EditAttendanceModal from './EditAttendanceModal';
import BulkAttendanceModal from '../modal/BulkAttendanceModal';
import { ImportAttendanceModal } from '../modal/ImportAttendanceModal';
import Input from '@/components/ui/Input';
import Pagination from '@/components/ui/Pagination';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/Tooltip';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { Button } from '../common/Button';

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

function CircularProgress({ percent, size = 130, strokeWidth = 8, children }: any) {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;

    return (
        <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="transform -rotate-90 block" viewBox={`0 0 ${size} ${size}`}>
                {/* Background circle */}
                <circle
                    stroke="var(--line)"
                    strokeWidth={strokeWidth}
                    fill="transparent"
                    r={radius}
                    cx={size / 2}
                    cy={size / 2}
                />
                {/* Foreground circle */}
                <circle
                    className="transition-all duration-500 ease-out"
                    stroke={percent >= 70 ? '#28a1b5' : '#e39c36'}
                    strokeWidth={strokeWidth}
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    fill="transparent"
                    r={radius}
                    cx={size / 2}
                    cy={size / 2}
                />
            </svg>
            <div className="absolute flex flex-col items-center justify-center">
                {children}
            </div>
        </div>
    );
}

function DonutChart({ data, total }: { data: { label: string, value: number, color: string }[], total: number }) {
    return (
        <div className="w-32 h-32 relative shrink-0">
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                <span className="text-2xl font-semibold text-fg leading-none">{total}</span>
                <span className="text-2xs font-semibold text-fg-subtle tracking-wider mt-1">Total</span>
            </div>
            <ResponsiveContainer width="100%" height="100%" className="z-10">
                <PieChart>
                    <Pie
                        data={data.length > 0 && total > 0 ? data.filter((d: any) => d.value > 0) : [{ label: 'No Data', value: 1, color: 'var(--surface-3)' }]}
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={64}
                        dataKey="value"
                        nameKey="label"
                        stroke="none"
                    >
                        {(data.length > 0 && total > 0 ? data.filter((d: any) => d.value > 0) : [{ color: 'var(--surface-3)' }]).map((entry: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                    </Pie>
                    <RechartsTooltip contentStyle={{ background: 'var(--surface)', color: 'var(--fg)', fontSize: '12px', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} itemStyle={{ color: 'var(--fg)', fontWeight: 500 }} />
                </PieChart>
            </ResponsiveContainer>
        </div>
    );
}

const HalfDayIcon = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={className}>
        <path fill="currentColor" d="M12 2L8.91 8.26 2 9.27l5 4.87L5.82 21 12 17.77V2z" />
        <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
);

const LateIcon = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={className}>
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path d="M12 8v4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 16h.01" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

export default function AttendanceMatrix({ isHR, canViewAllAttendance, canEditAttendance, user, myEmployeeData }: any) {
    const queryClient = useQueryClient();
    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [isAttendanceExpanded, setIsAttendanceExpanded] = useState(false);
    const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);

    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [selectedRecord, setSelectedRecord] = useState<any>(null);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);

    const [employeeFilter, setEmployeeFilter] = useState<string | null>(null);

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isMouseDown, setIsMouseDown] = useState(false);
    const [startX, setStartX] = useState(0);
    const [scrollLeft, setScrollLeft] = useState(0);

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsMouseDown(true);
        setStartX(e.pageX - scrollContainerRef.current!.offsetLeft);
        setScrollLeft(scrollContainerRef.current!.scrollLeft);
    };

    const handleMouseLeave = () => {
        setIsMouseDown(false);
        setIsDragging(false);
    };

    const handleMouseUp = () => {
        setIsMouseDown(false);
        // Small delay so that cell click (onMouseUp) can see isDragging before it clears
        setTimeout(() => setIsDragging(false), 50);
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!isMouseDown || !scrollContainerRef.current) return;
        setIsDragging(true);
        e.preventDefault();
        const x = e.pageX - scrollContainerRef.current.offsetLeft;
        const walk = (x - startX) * 2;
        scrollContainerRef.current.scrollLeft = scrollLeft - walk;
    };

    const [activeDropdown, setActiveDropdown] = useState<'employee' | 'month' | 'year' | null>(null);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setActiveDropdown(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const { data: employeesData } = useQuery({
        queryKey: ['employees-list', canViewAllAttendance, user?.employeeId],
        queryFn: () => api.get('/employees', {
            params: {
                limit: 200,
                ...(!canViewAllAttendance && user?.employeeId ? { reportsToId: user.employeeId } : {})
            }
        }).then(r => (r.data.data || r.data).data || r.data.data || r.data || []),
        enabled: isHR,
    });
    const allEmployees = Array.isArray(employeesData) ? employeesData : [];

    const { data: myData, isLoading: myLoading } = useQuery({
        queryKey: ['attendance-monthly-my', month, year],
        queryFn: () => api.get('/attendance/my', { params: { month, year } }).then(r => r.data.data || r.data),
        enabled: !isHR && !!user?.employeeId,
    });

    const { data: matrixData, isLoading: matrixLoading } = useQuery({
        queryKey: ['attendance-matrix', month, year, page, limit, employeeFilter],
        queryFn: () => api.get('/attendance/matrix', { params: { month, year, page, limit, employeeId: employeeFilter || undefined } }).then(r => r.data.data || r.data),
        enabled: isHR,
    });

    const { data: statsData } = useQuery({
        queryKey: ['attendance-today-summary', canViewAllAttendance, user?.employeeId],
        queryFn: () => api.get('/attendance/today', {
            params: {
                ...(!canViewAllAttendance && user?.employeeId ? { reportsToId: user.employeeId } : {})
            }
        }).then(r => r.data.data || r.data),
        enabled: isHR,
    });

    const isLoading = isHR ? matrixLoading : myLoading;

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const weekdaysShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const { data: workPolicy } = useQuery({
        queryKey: ['work-policy'],
        queryFn: () => api.get('/organizations/current/work-policy').then(r => r.data.data || r.data),
    });

    const { data: specialWorkingDays = [] } = useQuery({
        queryKey: ['special-working-days'],
        queryFn: () => api.get('/organizations/current/special-working-days').then(r => r.data.data || r.data || []),
    });

    const specialDatesSet = useMemo(() => {
        const dates = Array.isArray(specialWorkingDays) ? specialWorkingDays : [];
        return new Set(dates.map((s: any) => format(new Date(s.date), 'yyyy-MM-dd')));
    }, [specialWorkingDays]);

    const workingDaysInMonth = useMemo(() => {
        if (matrixData?.days) {
            return matrixData.days.filter((d: any) => !d.isWeekend && !d.isHoliday).length;
        }
        let count = 0;
        for (let i = 1; i <= daysInMonth; i++) {
            const date = new Date(year, month - 1, i);
            if (checkIsWorkingDay(date, workPolicy, specialDatesSet)) count++;
        }
        return count;
    }, [matrixData, year, month, daysInMonth, workPolicy, specialDatesSet]);

    // Normalize data to a common `rows` format
    const rows = useMemo(() => {
        if (isHR) {
            return matrixData?.rows?.map((r: any) => ({
                employee: { ...r.employee, isMe: r.employee.id === user?.employeeId },
                totalPresent: r.summary?.present || 0,
                cells: r.cells || []
            })) || [];
        } else {
            if (!myData || !myEmployeeData) return [];
            const records = myData.records || [];
            const recordsMap = new Map();
            records.forEach((r: any) => recordsMap.set(new Date(r.date).getUTCDate(), r));

            const totalPresent = records.filter((r: any) => ['PRESENT', 'HALF_DAY'].includes(r.status)).length;

            const cells = daysArray.map(day => {
                const date = new Date(year, month - 1, day);
                const isWeekend = !checkIsWorkingDay(date, workPolicy, specialDatesSet);
                const r = recordsMap.get(day);

                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const isPast = date < today;

                let status = r?.status;
                if (!status) {
                    if (isWeekend) status = 'WEEKEND';
                    else if (isPast) status = 'ABSENT';
                    else status = null;
                }

                return {
                    status,
                    checkIn: r?.checkIn,
                    checkOut: r?.checkOut,
                    lateMark: r?.lateMark,
                    shiftName: r?.shift?.name || r?.shiftName,
                    originalRecord: r, // Keep the original record for the modal
                };
            });

            return [{
                employee: {
                    id: myEmployeeData.id,
                    firstName: user?.name?.split(' ')[0] || '',
                    lastName: user?.name?.split(' ').slice(1).join(' ') || '',
                    employeeCode: myEmployeeData.employeeCode,
                    profilePhoto: myEmployeeData.profilePhoto,
                    department: myEmployeeData.department,
                    shiftAssignments: myEmployeeData.shiftAssignments,
                    isMe: true,
                },
                totalPresent,
                cells
            }];
        }
    }, [isHR, matrixData, myData, myEmployeeData, month, year]);

    const IconWrapper = ({ children, className }: any) => (
        <div className={`flex items-center justify-center w-6 h-6 rounded-md ${className}`}>
            {children}
        </div>
    );

    const getStatusIcon = (status: string, lateMark: boolean) => {
        if (status === 'PRESENT_ON_LEAVE' || status === 'PL') return <IconWrapper className="bg-red-50 text-red-500"><AlertCircle className="w-3.5 h-3.5" /></IconWrapper>;
        if (status === 'PRESENT' && lateMark) return <IconWrapper className="bg-yellow-50 text-yellow-500"><LateIcon className="w-3.5 h-3.5" /></IconWrapper>;
        if (status === 'PRESENT') return <IconWrapper className="bg-emerald-50 text-emerald-500"><Check className="w-3.5 h-3.5" strokeWidth={3} /></IconWrapper>;
        if (status === 'PRESENT_ON_WEEKEND' || status === 'PW' || status === 'PRESENT_ON_HOLIDAY' || status === 'PH') return <IconWrapper className="bg-emerald-50 text-emerald-500"><Check className="w-3.5 h-3.5" strokeWidth={3} /></IconWrapper>;
        if (status === 'ABSENT' || status === 'A') return <IconWrapper className="bg-surface-2 text-fg-muted"><XIcon className="w-3.5 h-3.5" strokeWidth={3} /></IconWrapper>;
        if (status === 'HOLIDAY' || status === 'H') return <IconWrapper className="bg-yellow-50 text-yellow-500"><Star className="w-3.5 h-3.5 fill-yellow-500" /></IconWrapper>;
        if (status === 'ON_LEAVE' || status === 'L') return <IconWrapper className="bg-red-50 text-red-500"><Plane className="w-3.5 h-3.5 fill-red-500" /></IconWrapper>;
        if (status === 'HALF_DAY' || status === 'HD') return <IconWrapper className="bg-orange-50 text-orange-500"><HalfDayIcon className="w-3.5 h-3.5" /></IconWrapper>;
        if (status === 'LATE' || status === 'LT') return <IconWrapper className="bg-yellow-50 text-yellow-500"><LateIcon className="w-3.5 h-3.5" /></IconWrapper>;
        if (status === 'WEEKEND' || status === 'W') return <IconWrapper className="bg-yellow-50 text-yellow-500"><Star className="w-3.5 h-3.5 fill-yellow-500" /></IconWrapper>;
        return <span className="text-fg-subtle">-</span>;
    };

    const getTooltipText = (status: string) => {
        if (!status || status === '-') return 'No Record';
        if (status === 'W' || status === 'WEEKEND' || status === 'H' || status === 'HOLIDAY') return 'Holiday';
        if (status === 'L') return 'On Leave';
        if (status === 'PRESENT_ON_LEAVE' || status === 'PL') return 'Conflict: Present on Leave';
        if (status === 'PRESENT_ON_WEEKEND' || status === 'PW' || status === 'PRESENT_ON_HOLIDAY' || status === 'PH') return 'Present';
        if (status === 'A') return 'Absent';
        if (status === 'HD') return 'Half Day';
        if (status === 'LT') return 'Late';
        if (status === 'P') return 'Present';
        return status.replace('_', ' ');
    };

    const handleCellClick = (day: number, cell: any, employee?: any) => {
        const date = new Date(year, month - 1, day);
        const cellStatus = cell.status || cell.code;
        if (!cellStatus || cellStatus === 'WEEKEND' || cellStatus === 'W' || cellStatus === 'H' || cellStatus === '-') return;

        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const record = cell.originalRecord || cell;
        const normalizedRecord = {
            ...record,
            date: record.date || `${dateStr}T00:00:00.000Z`,
            employee: record.employee || employee || user,
        };

        setSelectedDate(date);
        setSelectedRecord(normalizedRecord);
    };

    const handleExport = () => {
        if (!rows || rows.length === 0) return;

        const headers = ['Employee Name', 'Department', 'Total Present'];
        for (let i = 1; i <= daysInMonth; i++) {
            headers.push(`${i} ${monthNames[month - 1].substring(0, 3)}`);
        }

        const csvRows = [headers.join(',')];

        rows.forEach((row: any) => {
            const rowData = [
                `"${row.employee.firstName} ${row.employee.lastName}"`,
                `"${row.employee.department?.name || ''}"`,
                row.totalPresent
            ];

            row.cells.forEach((cell: any) => {
                let statusStr = '-';
                if (cell.status === 'PRESENT' && cell.lateMark) statusStr = 'LT';
                else if (cell.status === 'PRESENT_ON_LEAVE' || cell.status === 'PL') statusStr = 'P/L';
                else if (cell.status === 'PRESENT') statusStr = 'P';
                else if (cell.status === 'ABSENT' || cell.status === 'A') statusStr = 'A';
                else if (cell.status === 'HOLIDAY' || cell.status === 'H') statusStr = 'H';
                else if (cell.status === 'ON_LEAVE' || cell.status === 'L') statusStr = 'L';
                else if (cell.status === 'HALF_DAY' || cell.status === 'HD') statusStr = 'HD';
                else if (cell.status === 'LATE') statusStr = 'LT';
                else if (cell.status === 'WEEKEND' || cell.status === 'W') statusStr = 'W';

                rowData.push(statusStr);
            });

            csvRows.push(rowData.join(','));
        });

        const csvContent = csvRows.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `Attendance_${monthNames[month - 1]}_${year}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const renderStats = () => {
        if (!isHR || !statsData) return null;
        const s = statsData.summary || {};

        const chartData = [
            { label: 'Present Today', value: s.checkedIn || 0, color: '#10b981' },
            { label: 'On Leave', value: s.onLeave || 0, color: '#a78bfa' },
            { label: 'Absent Today', value: s.absent || 0, color: '#ef4444' },
            { label: 'Not Marked', value: s.notMarked || 0, color: 'var(--line-strong)' },
        ];

        return (
            <div className="bg-surface border border-line rounded-2xl p-4 sm:p-6 mb-4 sm:mb-6 flex flex-col md:flex-row items-center md:items-center gap-6 md:gap-10">
                <div className="shrink-0 hidden md:flex items-center justify-center border-b md:border-b-0 md:border-r border-line pb-4 md:pb-0 md:pr-10 w-full md:w-auto">
                    <DonutChart data={chartData} total={s.totalActive || 0} />
                </div>
                <div className="flex-1 w-full flex flex-col justify-center py-2">
                    <h3 className="text-[19px] font-semibold tracking-[-0.012em] text-fg mb-4 sm:mb-5 text-center md:text-left">Today's Attendance Overview</h3>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {chartData.map((item, idx) => (
                            <div key={idx} className="flex flex-col gap-1.5 p-3.5 rounded-xl bg-surface-2/50 border border-line">
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                    <span className="text-2xs font-semibold text-fg-muted tracking-wider truncate">{item.label}</span>
                                </div>
                                <div className="text-2xl font-semibold text-fg mt-1">{item.value}</div>
                                <div className="text-xs text-fg-subtle font-medium">
                                    {s.totalActive ? Math.round((item.value / s.totalActive) * 100) : 0}% of team
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-4 sm:space-y-6">
            {renderStats()}
            <div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line space-y-4 sm:space-y-6">
                {/* Header section */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full border-b border-line pb-4 sm:pb-6">
                    <div className="flex flex-col sm:flex-row sm:items-center border border-line rounded-md px-3 sm:px-4 py-2 w-full lg:w-fit relative z-30 gap-3 sm:gap-6 bg-surface-2/50" ref={dropdownRef}>

                        {/* Employee Filter */}
                        <div className="flex items-center gap-3 relative border-b sm:border-b-0 sm:border-r border-line pb-2 sm:pb-0 sm:pr-6">
                            <span className="text-xs text-fg-muted font-semibold">Employee</span>
                            <div
                                className="flex items-center gap-1.5 cursor-pointer bg-surface px-3 py-1.5 rounded-lg border border-line transition-colors hover:border-line-strong"
                                onClick={() => setActiveDropdown(activeDropdown === 'employee' ? null : 'employee')}
                            >
                                {isHR ? (
                                    <>
                                        {employeeFilter ? (
                                            (() => {
                                                const emp = allEmployees.find(e => e.id === employeeFilter);
                                                return emp ? (
                                                    <span className="text-[13px] font-semibold text-fg">{emp.firstName} {emp.lastName} {emp.employeeCode ? `(${emp.employeeCode})` : ''}</span>
                                                ) : (
                                                    <span className="text-[13px] font-semibold text-fg">Selected</span>
                                                );
                                            })()
                                        ) : (
                                            <span className="text-[13px] font-semibold text-fg">All Employees</span>
                                        )}
                                    </>
                                ) : (
                                    <span className="text-[13px] font-semibold text-fg">{user?.firstName ? `${user.firstName} ${user.lastName}` : user?.name}</span>
                                )}
                                <ChevronDown className={`w-3.5 h-3.5 text-fg-muted transition-transform ${activeDropdown === 'employee' ? 'rotate-180' : ''}`} />
                            </div>

                            {/* Employee Dropdown */}
                            {activeDropdown === 'employee' && isHR && (
                                <div className="absolute top-full left-0 mt-2 w-72 bg-surface border border-line rounded-2xl shadow-xl z-[120] overflow-hidden">
                                    <div className="p-3 border-b border-line bg-surface-2/50">
                                        <Input
                                            type="text"
                                            placeholder="Search by name or code..."
                                            className="w-full px-3 py-2 text-[13px] bg-surface border border-line rounded-lg focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                                            value={employeeSearch}
                                            onChange={(e) => setEmployeeSearch(e.target.value)}
                                            autoFocus
                                        />
                                    </div>
                                    <div className="max-h-60 overflow-y-auto py-2">
                                        <div
                                            className={`flex items-center px-4 py-2.5 text-[13px] cursor-pointer transition-colors ${!employeeFilter ? 'bg-brand-50 text-brand-700 font-bold' : 'hover:bg-surface-2 text-fg-2 font-medium'}`}
                                            onClick={() => { setEmployeeFilter(null); setActiveDropdown(null); setEmployeeSearch(''); setPage(1); }}
                                        >
                                            All Employees
                                        </div>
                                        {allEmployees.filter(e => `${e.firstName} ${e.lastName} ${e.employeeCode || ''}`.toLowerCase().includes(employeeSearch.toLowerCase())).map(emp => (
                                            <div
                                                key={emp.id}
                                                className={`flex items-center gap-3 px-4 py-2 text-[13px] cursor-pointer transition-colors ${employeeFilter === emp.id ? 'bg-brand-50 text-brand-700 font-bold' : 'hover:bg-surface-2 text-fg-2 font-medium'}`}
                                                onClick={() => { setEmployeeFilter(emp.id); setActiveDropdown(null); setEmployeeSearch(''); setPage(1); }}
                                            >
                                                <img src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)} alt="" className="w-7 h-7 rounded-full bg-surface-3 object-cover shrink-0" />
                                                <div className="flex flex-col min-w-0">
                                                    <span className="truncate font-semibold text-xs leading-tight">{emp.firstName} {emp.lastName}</span>
                                                    <span className="text-2xs text-fg-subtle font-medium leading-tight mt-0.5">{emp.employeeCode || 'No ID'}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Month Pagination Filter */}
                        <div className="flex items-center justify-between sm:justify-start gap-2 sm:px-3 sm:border-r border-line relative pb-2 sm:pb-0 border-b sm:border-b-0">
                            <span className="text-xs text-fg-muted font-semibold">Month</span>
                            <button
                                onClick={() => {
                                    if (month === 1) { setMonth(12); setYear(year - 1); }
                                    else { setMonth(month - 1); }
                                    setPage(1);
                                }}
                                aria-label="Previous month" className="p-1 hover:bg-surface-3 rounded-md transition-colors text-fg-2"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            <span className="text-xs font-semibold text-fg w-16 text-center">
                                {monthNames[month - 1]}
                            </span>

                            <button
                                onClick={() => {
                                    if (month === 12) { setMonth(1); setYear(year + 1); }
                                    else { setMonth(month + 1); }
                                    setPage(1);
                                }}
                                aria-label="Next month" className="p-1 hover:bg-surface-3 rounded-md transition-colors text-fg-2"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Year Filter */}
                        <div className="flex items-center justify-between sm:justify-start gap-2 sm:px-3 relative">
                            <span className="text-xs text-fg-muted font-semibold">Year</span>
                            <div
                                className="flex items-center gap-1 cursor-pointer p-1.5 rounded-lg transition-colors"
                                onClick={() => setActiveDropdown(activeDropdown === 'year' ? null : 'year')}
                            >
                                <span className="text-xs font-semibold text-fg">{year}</span>
                                <ChevronDown className={`w-3.5 h-3.5 text-fg transition-transform ${activeDropdown === 'year' ? 'rotate-180' : ''}`} />
                            </div>

                            {activeDropdown === 'year' && (
                                <div className="absolute top-full right-0 mt-1 w-24 bg-surface border border-line rounded-2xl shadow-lg z-[120] py-1 max-h-60 overflow-y-auto">
                                    {Array.from({ length: 7 }, (_, i) => now.getFullYear() + 1 - i).map(y => (
                                        <div
                                            key={y}
                                            className={`px-3 py-2 text-sm cursor-pointer text-center ${year === y ? 'bg-blue-500 text-white' : 'hover:bg-surface-3 text-fg-2'}`}
                                            onClick={() => { setYear(y); setActiveDropdown(null); setPage(1); }}
                                        >
                                            {y}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {canEditAttendance && bulkSelectedIds.length > 0 && (
                            <Button
                                onClick={() => setIsBulkModalOpen(true)}
                                label="Bulk Edit"
                                
                            />
                        )}
                        {canEditAttendance && (
                            <Button
                                onClick={() => setIsImportOpen(true)}
                                icon={<Download className="w-4" />}
                                label="Import"
                                className="text-white"
                            />
                        )}
                        <Button
                            onClick={handleExport}
                            icon={<Upload className="w-4" />}
                            label="Export"
                            className="text-white"
                        />
                    </div>
                </div>

                <div className="w-full">
                    {/* Legend */}
                    <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-2 mb-6">
                        <span className="font-semibold text-fg mr-1">Note:</span>

                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><Star className="w-4 h-4 text-yellow-500 fill-yellow-500" /> <span className="text-fg-subtle">→</span> Holiday</span>
                            <span className="text-fg-subtle">|</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" strokeWidth={3} /> <span className="text-fg-subtle">→</span> Present</span>
                            <span className="text-fg-subtle">|</span>
                        </div>



                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><HalfDayIcon className="w-4 h-4 text-red-600" /> <span className="text-fg-subtle">→</span> Half Day</span>
                            <span className="text-fg-subtle">|</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><LateIcon className="w-4 h-4 text-yellow-500" /> <span className="text-fg-subtle">→</span> Late</span>
                            <span className="text-fg-subtle">|</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><XIcon className="w-4 h-4 text-fg-muted" strokeWidth={3} /> <span className="text-fg-subtle">→</span> Absent</span>
                            <span className="text-fg-subtle">|</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><Plane className="w-4 h-4 text-red-600 fill-red-600" /> <span className="text-fg-subtle">→</span> On Leave</span>
                            <span className="text-fg-subtle">|</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5"><AlertCircle className="w-4 h-4 text-red-500 fill-red-50" /> <span className="text-fg-subtle">→</span> Present on Leave</span>
                            <span className="text-fg-subtle">|</span>
                        </div>


                    </div>

                    {/* Matrix Table */}
                    {isLoading ? (
                        <div className="h-40 bg-surface-2 rounded-xl animate-pulse" />
                    ) : (
                        <div
                            ref={scrollContainerRef}
                            onMouseDown={handleMouseDown}
                            onMouseLeave={handleMouseLeave}
                            onMouseUp={handleMouseUp}
                            onMouseMove={handleMouseMove}
                            className={`overflow-x-auto scrollbar-none pb-4 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                        >
                            <div className="flex bg-surface-2 border-b border-line py-2 min-w-max">
                                <div className="w-[90px] sm:w-64 shrink-0 px-2 sm:px-4 flex items-center gap-2 sticky left-0 z-20 bg-surface-2 border-r border-line shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                                    {canEditAttendance && (
                                        <input
                                            type="checkbox"
                                            aria-label="Select" className="w-3.5 h-3.5 border-line-strong rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
                                            checked={
                                                (employeeFilter && bulkSelectedIds.includes(employeeFilter)) ||
                                                (!employeeFilter && allEmployees.length > 0 && bulkSelectedIds.length === allEmployees.length)
                                            }
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    if (employeeFilter) {
                                                        setBulkSelectedIds([employeeFilter]);
                                                    } else {
                                                        setBulkSelectedIds(allEmployees.map((emp: any) => emp.id));
                                                    }
                                                } else {
                                                    setBulkSelectedIds([]);
                                                }
                                            }}
                                        />
                                    )}
                                    <span className="text-2xs font-semibold text-fg-muted tracking-wider truncate">Employee</span>
                                </div>
                                <div className="flex-1 flex px-2 bg-surface-2">
                                    {daysArray.map(day => {
                                        const date = new Date(year, month - 1, day);
                                        return (
                                            <div key={day} className="flex-1 min-w-[28px] flex flex-col items-center justify-center gap-0.5">
                                                <span className="text-2xs font-semibold text-fg-subtle">{weekdaysShort[date.getDay()]}</span>
                                                <span className="text-xs font-semibold text-fg">{day}</span>
                                            </div>
                                        )
                                    })}
                                </div>
                                <div className={`shrink-0 flex items-center justify-between sticky right-0 z-20 bg-surface-2 border-l border-line shadow-[-2px_0_5px_-2px_rgba(0,0,0,0.05)] px-2 sm:px-4 transition-all duration-300 ${isAttendanceExpanded ? 'w-[140px] sm:w-[280px]' : 'w-[70px] sm:w-[110px]'}`}>
                                    <span className="text-2xs font-semibold text-fg-muted tracking-wider hidden sm:block">
                                        {isAttendanceExpanded ? 'Attendance' : 'Att.'}
                                    </span>
                                    <button
                                        onClick={() => setIsAttendanceExpanded(!isAttendanceExpanded)}
                                        aria-label="More or less detail" className="p-1 hover:bg-surface-4 rounded-md transition-colors"
                                    >
                                        {isAttendanceExpanded ? <ChevronRight className="w-4 h-4 text-fg-subtle" /> : <ChevronLeft className="w-4 h-4 text-fg-subtle" />}
                                    </button>
                                </div>
                            </div>

                            <div className="divide-y divide-line min-w-max">
                                <TooltipProvider delayDuration={100}>
                                    {rows.map((row: any) => {
                                        const presentPercentage = workingDaysInMonth > 0 ? Math.round((row.totalPresent / workingDaysInMonth) * 100) : 0;
                                        return (
                                            <div key={row.employee.id} className="flex py-3 bg-surface hover:bg-surface-2 transition-colors group/row">
                                                <div className="w-[90px] sm:w-64 shrink-0 px-2 sm:px-4 flex items-center gap-1.5 sm:gap-3 sticky left-0 z-10 bg-surface group-hover/row:bg-surface-2 border-r border-line shadow-[2px_0_5px_-2px_rgba(0,0,0,0.02)]">
                                                    {canEditAttendance && (
                                                        <input
                                                            type="checkbox"
                                                            aria-label="Select" className="w-3.5 h-3.5 border-line-strong rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
                                                            checked={bulkSelectedIds.includes(row.employee.id)}
                                                            onChange={(e) => {
                                                                if (e.target.checked) {
                                                                    setBulkSelectedIds(prev => [...prev, row.employee.id]);
                                                                } else {
                                                                    setBulkSelectedIds(prev => prev.filter(id => id !== row.employee.id));
                                                                }
                                                            }}
                                                        />
                                                    )}
                                                    <img src={row.employee.profilePhoto || getAvatarUrl(`${row.employee.firstName} ${row.employee.lastName}`)} alt="" className="w-8 h-8 rounded-full hidden sm:block shrink-0" />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                                                            <span className="text-2xs sm:text-xs font-semibold text-fg truncate flex-1">{row.employee.firstName} {row.employee.lastName}</span>
                                                            {row.employee.isMe && (
                                                                <span className="bg-gray-600 text-white text-2xs font-semibold px-1.5 py-0.5 rounded shrink-0">You</span>
                                                            )}
                                                        </div>
                                                        <p className="text-2xs sm:text-2xs text-fg-muted font-medium truncate">
                                                            {row.employee.employeeCode ? `${row.employee.employeeCode} · ` : ''}{row.employee.department?.name || 'Employee'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex-1 flex px-2 items-center bg-surface group-hover/row:bg-surface-2">
                                                    {row.cells.map((cell: any, idx: number) => {
                                                        const day = idx + 1;
                                                        return (
                                                            <div
                                                                key={day}
                                                                className="flex-1 min-w-[28px] flex justify-center group relative cursor-pointer"
                                                                onMouseUp={(e) => {
                                                                    if (isDragging) return;
                                                                    handleCellClick(day, cell, row.employee);
                                                                }}
                                                            >
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <div className="w-full h-full flex justify-center items-center">
                                                                            {getStatusIcon(cell.status || cell.code, cell.lateMark)}
                                                                        </div>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent side="top" sideOffset={8}>
                                                                        <div className="text-white font-medium mb-1">{getTooltipText(cell.status || cell.code)}</div>
                                                                        {!!(cell.status || cell.code) && !['A', 'ABSENT', 'W', 'WEEKEND', 'H', 'HOLIDAY', '-'].includes(cell.status || cell.code) && (
                                                                            <>
                                                                                {cell.checkIn && !isNaN(new Date(cell.checkIn).getTime()) && <div>In: {format(new Date(cell.checkIn), 'hh:mm a')}</div>}
                                                                                {cell.checkOut && !isNaN(new Date(cell.checkOut).getTime()) && <div>Out: {format(new Date(cell.checkOut), 'hh:mm a')}</div>}
                                                                                {cell.lateMark && <div className="text-yellow-500 mt-1">Late arrival</div>}
                                                                                <div className="text-2xs text-fg-muted mt-1.5 pt-1.5 border-t border-gray-700/50">
                                                                                    {cell.shiftName || 'Shift not assigned'}
                                                                                </div>
                                                                            </>
                                                                        )}
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                                <div className={`shrink-0 flex items-center gap-1 sm:gap-2 sticky right-0 z-10 bg-surface group-hover/row:bg-surface-2 border-l border-line shadow-[-2px_0_5px_-2px_rgba(0,0,0,0.02)] pl-2 sm:pl-4 pr-1 sm:pr-2 transition-all duration-300 ${isAttendanceExpanded ? 'w-[140px] sm:w-[280px]' : 'w-[70px] sm:w-[110px]'}`}>
                                                    <CircularProgress percent={presentPercentage} size={28} strokeWidth={4} />
                                                    <div className="flex flex-col justify-center w-10 shrink-0">
                                                        <span className="text-xs font-semibold text-fg leading-none">{presentPercentage}%</span>
                                                        <span className="text-2xs font-semibold text-fg-muted leading-none mt-1">{row.totalPresent}/{workingDaysInMonth}</span>
                                                    </div>
                                                    {isAttendanceExpanded && (
                                                        <div className="flex items-end pb-[4px] gap-[2px] flex-1 h-[24px]">
                                                            {row.cells.map((cell: any, idx: number) => {
                                                                const isPresent = cell.status === 'PRESENT' || cell.status === 'HALF_DAY' || cell.status === 'LATE' || cell.status === 'PRESENT_ON_LEAVE';
                                                                return (
                                                                    <div
                                                                        key={idx}
                                                                        className={`w-[3px] rounded-[1px] transition-all duration-300 ${isPresent ? 'h-[20px] bg-emerald-500' : 'h-[3px] bg-surface-4'}`}
                                                                    />
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )
                                    })}
                                </TooltipProvider>
                                {rows.length === 0 && (
                                    <div className="p-8 text-center text-fg-subtle text-sm">No attendance records found</div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Pagination controls for HR */}
                    {isHR && matrixData?.meta && (
                        <Pagination
                            page={page}
                            totalPages={matrixData.meta.totalPages || 1}
                            setPage={setPage}
                            limit={limit}
                            setLimit={setLimit}
                            limitOptions={[10, 20, 50, 100]}
                            totalItems={matrixData.meta.total}
                        />
                    )}
                </div>

                <AttendanceDetailsModal
                    isOpen={!!selectedDate && !isEditModalOpen}
                    onClose={() => {
                        setSelectedDate(null);
                        setSelectedRecord(null);
                    }}
                    record={selectedRecord}
                    user={selectedRecord?.employee || user}
                    myEmployeeData={myEmployeeData}
                    date={selectedDate!}
                    canEditAttendance={canEditAttendance}
                    onEdit={() => setIsEditModalOpen(true)}
                    onResolveConflict={async (action) => {
                        try {
                            if (action === 'MARK_PRESENT' && selectedRecord?.leaveId) {
                                await api.patch(`/leaves/${selectedRecord.leaveId}/withdraw`);
                            } else if (action === 'MARK_ABSENT' && selectedRecord?.employee?.id) {
                                await api.post('/attendance/manual', {
                                    employeeId: selectedRecord.employee.id,
                                    date: selectedRecord.date.split('T')[0],
                                    status: 'ABSENT',
                                    note: 'Rejected check-in on leave day',
                                });
                            }
                            queryClient.invalidateQueries({ queryKey: ['attendance-matrix'] });
                            setSelectedDate(null);
                            setSelectedRecord(null);
                        } catch (e: any) {
                            alert(e.response?.data?.message || 'Failed to resolve conflict');
                        }
                    }}
                />

                <EditAttendanceModal
                    isOpen={isEditModalOpen}
                    onClose={() => setIsEditModalOpen(false)}
                    record={selectedRecord}
                    onSave={() => {
                        setIsEditModalOpen(false);
                        setSelectedDate(null);
                        setSelectedRecord(null);
                        queryClient.invalidateQueries({ queryKey: ['attendance-matrix'] });
                        queryClient.invalidateQueries({ queryKey: ['attendance-monthly-my'] });
                    }}
                />
            </div>

            {canEditAttendance && (
                <ImportAttendanceModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
            )}

            {isBulkModalOpen && canEditAttendance && (
                <BulkAttendanceModal
                    selectedIds={bulkSelectedIds}
                    setSelectedIds={setBulkSelectedIds}
                    onClose={() => setIsBulkModalOpen(false)}
                />
            )}
        </div>
    );
}