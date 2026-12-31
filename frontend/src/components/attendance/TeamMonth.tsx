'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardPen, Download, Upload } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Btn, Skeleton } from '@/components/ui/primitives';
import AttendanceDetailsModal from '@/components/ui/AttendanceDetailsModal';
import EditAttendanceModal from '@/components/ui/EditAttendanceModal';
import BulkAttendanceModal from '@/components/modal/BulkAttendanceModal';
import { ImportAttendanceModal } from '@/components/modal/ImportAttendanceModal';
import Pagination from '@/components/ui/Pagination';
import Select from '@/components/ui/Select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/Tooltip';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';
import { cn, getAvatarUrl } from '@/lib/utils';
import MonthPicker, { thisMonth } from './MonthPicker';
import { Legend } from './MyMonth';
import { inOut, kindOf, KINDS, settle, totals, type Kind } from './days';

const CSV: Record<Kind, string> = { present: 'P', late: 'LT', half: 'HD', absent: 'A', leave: 'L', holiday: 'H', off: 'W', conflict: 'P/L', none: '-' };

/** The team's month: a row per person, a block per day. Click a block for the details. */
export default function TeamMonth({ canEdit, viewAll, me }: { canEdit: boolean; viewAll: boolean; me: any }) {
	const { user } = useAuth();
	const qc = useQueryClient();
	const [m, setM] = useState(thisMonth);
	const [page, setPage] = useState(1);
	const [limit, setLimit] = useState(20);
	const [person, setPerson] = useState('');
	const [picked, setPicked] = useState<string[]>([]);
	const [bulk, setBulk] = useState(false);
	const [importing, setImporting] = useState(false);
	const [open, setOpen] = useState<{ date: Date; record: any } | null>(null);
	const [editing, setEditing] = useState(false);
	const scroller = useRef<HTMLDivElement>(null);

	const people = useQuery({
		queryKey: ['employees-list', viewAll, user?.employeeId],
		queryFn: () => api.get('/employees', { params: { limit: 200, ...(!viewAll && user?.employeeId ? { reportsToId: user.employeeId } : {}) } }).then(r => { const d = r.data.data?.data ?? r.data.data ?? r.data; return Array.isArray(d) ? d : []; }),
	});
	const q = useQuery({
		queryKey: ['attendance-matrix', m.month, m.year, page, limit, person],
		queryFn: () => api.get('/attendance/matrix', { params: { ...m, page, limit, employeeId: person || undefined } }).then(r => r.data.data || r.data),
	});
	const todayKey = format(new Date(), 'yyyy-MM-dd');
	const days: any[] = q.data?.days ?? [];
	const rows: any[] = useMemo(() => (q.data?.rows ?? []).map((r: any) => ({ ...r, cells: settle(r.cells ?? [], i => q.data.days[i]?.date === todayKey) })), [q.data, todayKey]);

	// Open on today, not on the 1st, when the month is wider than the screen.
	useEffect(() => {
		const el = scroller.current, cell = el?.querySelector<HTMLElement>('[data-today]');
		if (el && cell) el.scrollLeft = Math.max(0, cell.offsetLeft - el.clientWidth * 0.6);
	}, [q.data]);

	const allPicked = rows.length > 0 && rows.every(r => picked.includes(r.employee.id));
	const team = useMemo(() => totals(rows.flatMap(r => r.cells ?? [])), [rows]);

	const show = (i: number, cell: any, employee: any) => {
		const k = kindOf(cell);
		if (k === 'none' || (k === 'off' && !cell.checkIn) || k === 'holiday') return;
		setOpen({ date: new Date(m.year, m.month - 1, i + 1), record: { ...cell, date: `${days[i].date}T00:00:00.000Z`, employee: { ...employee, isMe: employee.id === user?.employeeId } } });
	};
	const refresh = () => { qc.invalidateQueries({ queryKey: ['attendance-matrix'] }); qc.invalidateQueries({ queryKey: ['attendance-monthly-my'] }); };
	const close = () => { setOpen(null); setEditing(false); };

	const exportCsv = async () => {
		// Everybody, not only the page on screen.
		const all: any[] = [];
		try {
			for (let p = 1; ; p++) {
				const d = await api.get('/attendance/matrix', { params: { ...m, page: p, limit: 100, employeeId: person || undefined } }).then(r => r.data.data || r.data);
				all.push(...(d.rows ?? []));
				if (p >= (d.meta?.totalPages ?? 1)) break;
			}
		} catch { return; }
		if (!all.length) return void toast.info('There is nothing to export for this month');
		// A cell that starts with = + - @ would run as a formula in Excel.
		const safe = (v: any) => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) && s !== '-' ? `'${s}` : s).replace(/"/g, '""')}"`; };
		const lines = [['Code', 'Name', 'Department', 'Days worked', 'Attendance %', ...days.map(d => d.day)].map(safe).join(',')];
		for (const r of all) { const t = totals(r.cells); lines.push([r.employee.employeeCode, `${r.employee.firstName} ${r.employee.lastName ?? ''}`, r.employee.department?.name, t.came, t.pct ?? '', ...r.cells.map((c: any) => CSV[kindOf(c)])].map(safe).join(',')); }
		const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
		Object.assign(document.createElement('a'), { href: url, download: `attendance-${m.year}-${String(m.month).padStart(2, '0')}.csv` }).click();
		URL.revokeObjectURL(url);
	};

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center gap-3">
				<MonthPicker value={m} onChange={v => { setM(v); setPage(1); }} />
				<div className="w-full sm:w-64"><Select value={person} onChange={v => { setPerson(v); setPage(1); }} placeholder="Everyone" options={[{ value: '', label: 'Everyone' }, ...(people.data ?? []).map((e: any) => ({ value: e.id, label: `${e.firstName} ${e.lastName ?? ''}` }))]} /></div>
				<span className="flex-1" />
				{canEdit && picked.length > 0 && <Btn onClick={() => setBulk(true)}><ClipboardPen className="h-[18px] w-[18px]" />Mark {picked.length} {picked.length === 1 ? 'person' : 'people'}</Btn>}
				{canEdit && <Btn variant="secondary" onClick={() => setImporting(true)}><Upload className="h-[18px] w-[18px]" />Import</Btn>}
				<Btn variant="secondary" onClick={exportCsv}><Download className="h-[18px] w-[18px]" />Export</Btn>
			</div>

			<section className="overflow-hidden rounded-2xl bg-surface">
				<div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4 sm:px-6">
					<Legend kinds={['present', 'late', 'half', 'leave', 'absent', 'holiday', 'off']} />
					{team.pct !== null && <p className="text-[14px] text-fg-muted"><b className="text-[17px] font-semibold text-fg">{team.pct}%</b> attendance, {team.late} late</p>}
				</div>
				{q.isLoading ? <div className="p-5"><Skeleton className="h-64" /></div> : rows.length === 0 ? <p className="px-6 py-14 text-center text-[15px] text-fg-muted">No one to show for this month.</p> : (
					<div ref={scroller} className="relative overflow-x-auto">
						<TooltipProvider delayDuration={80}>
							<table data-keep className="w-full border-separate border-spacing-0">
								<thead>
									<tr>
										<th scope="col" className="sticky left-0 z-20 bg-surface py-2 pl-4 pr-3 text-left sm:pl-6">
											<span className="flex items-center gap-3">{canEdit && <input type="checkbox" aria-label="Choose everyone on this page" checked={allPicked} onChange={() => setPicked(allPicked ? [] : rows.map(r => r.employee.id))} className="h-[18px] w-[18px] accent-[#5d9110]" />}Name</span>
										</th>
										{days.map(d => (
											<th key={d.date} scope="col" data-today={d.date === todayKey ? '' : undefined} className={cn('min-w-9 px-0 py-2 text-center', d.date === todayKey && 'rounded-t-xl bg-focus !text-fg')} title={d.holidayName}>
												<span className="block text-2xs font-normal">{d.weekday.slice(0, 2)}</span><span className={cn('block text-[14px]', d.isWeekend || d.isHoliday ? 'text-fg-subtle' : 'font-semibold text-fg')}>{d.day}</span>
											</th>
										))}
										<th scope="col" className="sticky right-0 z-20 bg-surface py-2 pl-4 pr-4 text-right sm:pr-6">Month</th>
									</tr>
								</thead>
								<tbody>
									{rows.map((r, n) => {
										const t = totals(r.cells ?? []), e = r.employee, name = `${e.firstName} ${e.lastName ?? ''}`.trim();
										return (
											<tr key={e.id} className="group">
												<th scope="row" className="sticky left-0 z-10 max-w-[150px] border-t border-line bg-surface py-2 pl-4 pr-3 text-left font-normal group-hover:bg-surface-2 sm:max-w-none sm:pl-6">
													<span className="flex items-center gap-3">
														{canEdit && <input type="checkbox" aria-label={`Choose ${name}`} checked={picked.includes(e.id)} onChange={() => setPicked(p => (p.includes(e.id) ? p.filter(x => x !== e.id) : [...p, e.id]))} className="h-[18px] w-[18px] accent-[#5d9110]" />}
														<img src={e.profilePhoto || getAvatarUrl(name)} alt="" className="hidden h-9 w-9 rounded-full object-cover sm:block" />
														<span className="min-w-0 sm:w-40"><span className="block truncate text-[15px] font-medium text-fg">{name}{e.id === user?.employeeId && <span className="font-normal text-fg-muted">, you</span>}</span><span className="block truncate text-[13px] text-fg-muted">{e.department?.name ?? e.employeeCode}</span></span>
													</span>
												</th>
												{(r.cells ?? []).map((c: any, i: number) => {
													const k = kindOf(c), meta = KINDS[k], io = inOut(c), isToday = days[i]?.date === todayKey;
													const label = `${name}, ${days[i]?.weekday} ${days[i]?.day}: ${days[i]?.holidayName && k === 'holiday' ? days[i].holidayName : meta.label}${io ? `, ${io}` : ''}`;
													return (
														<td key={i} className={cn('border-t border-line p-0 text-center', isToday ? 'bg-focus' : 'group-hover:bg-surface-2', isToday && n === rows.length - 1 && 'rounded-b-xl')}>
															{k === 'none' ? <span className="sr-only">{label}</span> : (
																<Tooltip>
																	<TooltipTrigger asChild>
																		<button type="button" onClick={() => show(i, c, e)} aria-label={label} className="grid h-11 w-full min-w-9 place-items-center rounded-lg focus-visible:outline-offset-[-3px]">
																			<span className={cn('block transition-transform hover:scale-110', k === 'off' ? '' : 'h-[22px] w-[22px] rounded-[7px]', meta.block)} />
																		</button>
																	</TooltipTrigger>
																	<TooltipContent side="top" className="rounded-xl px-3.5 py-2.5 text-[14px]">
																		<b className="block font-semibold">{days[i]?.holidayName && k === 'holiday' ? days[i].holidayName : meta.label}</b>
																		{io && <span className="block opacity-80">{io}</span>}
																		{c.leaveType && <span className="block opacity-80">{String(c.leaveType).replace(/_/g, ' ').toLowerCase()}</span>}
																	</TooltipContent>
																</Tooltip>
															)}
														</td>
													);
												})}
												<td className="sticky right-0 z-10 border-t border-line bg-surface py-2 pl-4 pr-4 text-right group-hover:bg-surface-2 sm:pr-6">
													<span className={cn('block text-[16px] font-semibold tabular-nums', t.pct !== null && t.pct < 75 ? 'text-red-600' : 'text-fg')}>{t.pct === null ? '—' : `${t.pct}%`}</span>
													<span className="block whitespace-nowrap text-[13px] text-fg-muted">{t.came} of {t.due}</span>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</TooltipProvider>
					</div>
				)}
				{(q.data?.meta?.total ?? 0) > 10 && <Pagination page={page} totalPages={q.data.meta.totalPages || 1} setPage={setPage} limit={limit} setLimit={v => { setLimit(v); setPage(1); }} limitOptions={[10, 20, 50, 100]} totalItems={q.data.meta.total} />}
			</section>

			{open && !editing && (
				<AttendanceDetailsModal isOpen onClose={close} record={open.record} user={open.record.employee} myEmployeeData={me} date={open.date} canEditAttendance={canEdit} onEdit={() => setEditing(true)}
					onResolveConflict={async action => {
						try {
							if (action === 'MARK_PRESENT' && open.record.leaveId) await api.patch(`/leaves/${open.record.leaveId}/withdraw`);
							else if (action === 'MARK_ABSENT') await api.post('/attendance/manual', { employeeId: open.record.employee.id, date: open.record.date.split('T')[0], status: 'ABSENT', note: 'Rejected check-in on leave day' });
							refresh(); close();
						} catch { /* the message is shown by the API layer */ }
					}} />
			)}
			<EditAttendanceModal isOpen={editing} onClose={() => setEditing(false)} record={open?.record} onSave={() => { refresh(); close(); }} />
			{canEdit && <ImportAttendanceModal isOpen={importing} onClose={() => setImporting(false)} />}
			{bulk && canEdit && <BulkAttendanceModal selectedIds={picked} setSelectedIds={setPicked} onClose={() => setBulk(false)} />}
		</div>
	);
}
