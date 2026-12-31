'use client';
import { format } from 'date-fns';
import DayPhoto from '@/components/clock/DayPhoto';
import { spanText } from '@/components/clock/useClock';
import { KINDS, kindOf, minutesOf } from '@/components/attendance/days';
import { Btn } from '@/components/ui/primitives';
import Sheet from '@/components/ui/Sheet';
import { cn } from '@/lib/utils';
import { useEffectiveRole } from '@/lib/useEffectiveRole';

interface Props {
	isOpen: boolean;
	onClose: () => void;
	record: any;
	user: any;
	myEmployeeData?: any;
	date: Date;
	canEditAttendance?: boolean;
	onEdit?: () => void;
	onFix?: () => void;
	onResolveConflict?: (action: 'MARK_PRESENT' | 'MARK_ABSENT') => void;
}
const time = (v: any) => { const d = v ? new Date(v) : null; return d && !isNaN(+d) ? format(d, 'h:mm a') : null; };

/** One day of one person: times, break, photos, note, and for HR the way to correct it. */
export default function AttendanceDetailsModal({ isOpen, onClose, record: r, user, date, canEditAttendance, onEdit, onFix, onResolveConflict }: Props) {
	const { systemRole } = useEffectiveRole();
	const hr = canEditAttendance || ['HR_MANAGER', 'ORG_ADMIN'].includes(systemRole);
	const seesIp = hr || systemRole === 'REPORTING_MANAGER';
	if (!isOpen) return null;
	const id = r?.recordId ?? r?.id, kind = kindOf(r), from = time(r?.checkIn), to = time(r?.checkOut);
	const worked = r?.workedSec ?? minutesOf(r) * 60;
	const forgot = r?.needsReview || String(r?.note ?? '').includes('Auto clock-out');
	const rows: [string, React.ReactNode][] = [
		['Clocked in', from && <>{from}{r.lateMark && <span className="area area-time ml-2 rounded-full px-2.5 py-0.5 text-[13px] font-medium">Late</span>}</>],
		['Clocked out', forgot ? <>{to}<span className="ml-2 rounded-full bg-red-50 px-2.5 py-0.5 text-[13px] font-medium text-red-700">Forgotten, closed by the system</span></> : to ?? (from ? 'Still working' : null)],
		['Worked', worked > 0 && spanText(worked)],
		['Break', r?.breakSec > 0 && spanText(r.breakSec)],
		['Worked from', r?.workingFrom],
		['Shift', r?.shiftName ?? r?.shift?.name],
		['Internet address', seesIp && r?.checkInIp && <span className="break-all">{r.checkInIp}{r.checkOutIp && r.checkOutIp !== r.checkInIp ? `, out: ${r.checkOutIp}` : ''}</span>],
	];
	const conflict = (r?.status === 'PRESENT_ON_LEAVE' || r?.status === 'PRESENT_ON_REJECTED_LEAVE') && hr && onResolveConflict;
	return (
		<Sheet title={user?.firstName ? `${user.firstName} ${user.lastName ?? ''}` : user?.name ?? 'Your day'} text={format(date, 'EEEE, d MMMM yyyy')} onClose={onClose}
			footer={hr && onEdit ? <Btn size="lg" onClick={onEdit}>Change this day</Btn> : onFix ? <Btn size="lg" variant="secondary" onClick={onFix}>Ask to fix this day</Btn> : undefined}>
			<div className="space-y-5">
				<p><span className={cn('inline-flex h-8 items-center rounded-full px-3.5 text-[14px] font-medium', KINDS[kind].soft)}>{r?.leaveType && kind === 'leave' ? `On leave, ${String(r.leaveType).toLowerCase()}` : KINDS[kind].label}</span></p>
				{(r?.photoIn || r?.photoOut) && id && <div className="flex gap-3">{r.photoIn && <DayPhoto id={id} which="in" label={`In${from ? `, ${from}` : ''}`} />}{r.photoOut && <DayPhoto id={id} which="out" label={`Out${to ? `, ${to}` : ''}`} />}{!(r.photoIn && r.photoOut) && <span className="flex-1" />}</div>}
				<dl className="divide-y divide-line">{rows.filter(x => x[1]).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-6 py-3 text-[16px]"><dt className="shrink-0 text-fg-muted">{k}</dt><dd className="text-right font-medium text-fg">{v}</dd></div>)}</dl>
				{r?.dayNote && <div className="rounded-2xl bg-surface-2 px-4 py-3.5"><p className="text-[13px] text-fg-muted">What was done</p><p className="mt-0.5 whitespace-pre-line text-[16px] text-fg">{r.dayNote}</p></div>}
				{r?.note && !forgot && <p className="text-[15px] text-fg-muted">Note: {r.note}</p>}
				{conflict && (
					<div className="rounded-2xl bg-red-50 p-4">
						<p className="text-[15px] text-red-700">{r.status === 'PRESENT_ON_LEAVE' ? 'Clocked in on an approved leave day. What counts?' : 'Clocked in although the leave was declined. Check the internet address, then decide.'}</p>
						<div className="mt-3 flex flex-wrap gap-2">{r.status === 'PRESENT_ON_LEAVE' && <Btn variant="secondary" onClick={() => onResolveConflict('MARK_PRESENT')}>Working, cancel the leave</Btn>}<Btn variant="outline-danger" onClick={() => onResolveConflict('MARK_ABSENT')}>{r.status === 'PRESENT_ON_LEAVE' ? 'On leave, ignore the clock-in' : 'Mark as absent'}</Btn></div>
					</div>
				)}
			</div>
		</Sheet>
	);
}
