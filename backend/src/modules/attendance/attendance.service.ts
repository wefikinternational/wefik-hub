import { breakSeconds, dayStatus, movedStart, workedMinutes, workedSeconds } from './attendance-time';
import { dayKey, eachDayKey, isWorkDayKey } from '../../common/work-calendar';
import { assertShiftsInOrg } from '../../common/tenant/tenant.util';
import {
	Injectable, BadRequestException, NotFoundException, ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CheckInDto } from './dto/checkin.dto';
import { RegularizeDto, ReviewRegularizeDto } from './dto/regularize.dto';
import { AttendanceStatus } from '@prisma/client';
import { TrackerIntegrationService } from './tracker-integration.service';
import { NotificationsService } from '../notifications/notifications.service';
import { checkFix } from './clock/fix-time';

@Injectable()
export class AttendanceService {
	constructor(
		private prisma: PrismaService,
		private trackerIntegrationService: TrackerIntegrationService,
		private notifications: NotificationsService,
	) { }

	private async getEmployeeShift(employeeId: string) {
		const now = new Date();
		const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

		return this.prisma.shiftAssignment.findFirst({
			where: {
				employeeId,
				effectiveFrom: { lte: date },
				OR: [
					{ effectiveTo: null },
					{ effectiveTo: { gte: date } }
				]
			},
			include: { shift: true },
			orderBy: { effectiveFrom: 'desc' },
		});
	}

	private async getOrgSettings(orgId: string) {
		const org = await this.prisma.organization.findUnique({
			where: { id: orgId },
			select: { settings: true },
		});
		return (org?.settings as any) || {};
	}

	async isWorkingDay(orgId: string, date: Date): Promise<boolean> {
		const y = date.getUTCFullYear !== undefined ? date.getUTCFullYear() : date.getFullYear();
		const m = date.getUTCMonth !== undefined ? date.getUTCMonth() : date.getMonth();
		const d = date.getUTCDate !== undefined ? date.getUTCDate() : date.getDate();
		const dateOnly = new Date(Date.UTC(y, m, d));

		// 1. Check if HR declared this date as a Special Working Day (override non-working day / holiday)
		const special = await this.prisma.specialWorkingDay.findUnique({
			where: { orgId_date: { orgId, date: dateOnly } },
		}).catch(() => null);
		if (special) return true;

		// 2. Check if date is a public Holiday
		const holiday = await this.prisma.holiday.findFirst({
			where: { orgId, date: dateOnly, restricted: false },
		}).catch(() => null);
		if (holiday) return false;

		// 3. Evaluate WorkPolicy
		const policy = await this.prisma.workPolicy.findUnique({
			where: { orgId },
		});

		if (!policy) return true; // Default to true if no custom policy exists

		const daysMap: Record<number, string> = {
			0: 'SUNDAY',
			1: 'MONDAY',
			2: 'TUESDAY',
			3: 'WEDNESDAY',
			4: 'THURSDAY',
			5: 'FRIDAY',
			6: 'SATURDAY',
		};

		const dow = date.getUTCDay !== undefined ? date.getUTCDay() : date.getDay();
		const dayName = daysMap[dow];
		if (!policy.workingDays.includes(dayName)) {
			return false;
		}

		if (dayName === 'SATURDAY' && policy.weekendType === 'ALTERNATE_SATURDAY') {
			const dayOfMonth = date.getUTCDate ? date.getUTCDate() : date.getDate();
			const satIndex = Math.ceil(dayOfMonth / 7);
			if (policy.offSaturdays.includes(satIndex)) {
				return false;
			}
		}

		return true;
	}

	async checkIn(employeeId: string | null, orgId: string, dto: CheckInDto) {
		let targetEmpId = dto.employeeId || employeeId;
		if (dto.email) {
			const emp = await this.prisma.employee.findFirst({
				where: { email: dto.email, orgId }
			});
			if (emp) {
				targetEmpId = emp.id;
			} else {
				throw new NotFoundException(`No employee found with email: ${dto.email}`);
			}
		}

		if (!targetEmpId) {
			throw new BadRequestException(
				'No employee profile linked to this account. Contact HR to link your profile.',
			);
		}

		const employee = await this.prisma.employee.findFirst({
			where: { id: targetEmpId, orgId },
			select: { status: true, firstName: true, lastName: true, joiningDate: true },
		});
		if (!employee) throw new NotFoundException('Employee profile not found');
		if (employee.status === 'INACTIVE' || employee.status === 'SEPARATED') {
			throw new BadRequestException('Inactive or separated employees cannot perform attendance operations.');
		}
		if (employee.joiningDate && new Date() < employee.joiningDate) {
			throw new BadRequestException('You cannot perform attendance operations before your joining date.');
		}

		const assignment = await this.getEmployeeShift(targetEmpId);
		const orgSettings = await this.getOrgSettings(orgId);

		if (!assignment) {
			throw new BadRequestException(
				'No shift assigned to your account. Contact your HR manager to assign a shift before checking in.',
			);
		}

		const now = new Date();
		const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

		const existing = await this.prisma.attendance.findUnique({
			where: { employeeId_date: { employeeId: targetEmpId, date } },
		});

		// Check if there's an active session without checkout from previous days
		const activeSession = await this.prisma.attendance.findFirst({
			where: { employeeId: targetEmpId, checkOut: null, checkIn: { not: null } },
			orderBy: { checkIn: 'desc' }
		});

		if (activeSession && activeSession.id !== existing?.id) {
			throw new BadRequestException('Already checked in. Please check out before checking in again.');
		}

		// Allow check-in if no previous check-in, or if they already checked out (for re-check-in after accidental checkout)
		if (existing?.checkIn && !existing?.checkOut) {
			throw new BadRequestException('Already checked in for today. Please check out before checking in again.');
		}

		// The local date: early in the morning the UTC date is still yesterday.
		const isWorkDay = await this.isWorkingDay(orgId, date);
		if (!isWorkDay) {
			throw new BadRequestException('Today is a designated weekend off. Clock in is not allowed on non-working days.');
		}

		let lateMark = false;
		if (assignment?.shift) {
			const [sh, sm] = assignment.shift.startTime.split(':').map(Number);
			const graceMs = (assignment.shift.graceMinutes ?? 0) * 60000;
			const shiftStart = new Date();
			shiftStart.setHours(sh, sm, 0, 0);
			lateMark = new Date() > new Date(shiftStart.getTime() + graceMs);
		}

		if (existing) {
			// Re-check-in after a checkout: keep the first check-in time, late mark and
			// the minutes already worked; a new session starts now and is added at checkout.
			// After a checkout totalMinutes already holds the whole day so far.
			const workedSoFar = existing.totalMinutes ?? (existing.checkIn && existing.checkOut ? workedMinutes({ checkIn: existing.checkIn }, existing.checkOut) : 0);
			return this.prisma.attendance.update({
				where: { id: existing.id },
				data: {
					...(existing.checkIn ? {} : { checkIn: now, lateMark }),
					sessionStart: now,
					totalMinutes: workedSoFar,
					workedSec: existing.workedSec ?? workedSoFar * 60,
					pausedAt: null,
					needsReview: false,
					remindedAt: null,
					checkOut: null,
					source: dto.source || 'web',
					...(dto.note ? { note: dto.note } : {}),
					status: AttendanceStatus.PRESENT,
					checkInIp: dto.ipAddress,
					workingFrom: dto.workingFrom || 'Office',
					location: dto.location,
					shiftId: assignment?.shiftId || null,
				},
			});
		}

		// Two taps at once: the second one finds the day already there.
		return this.prisma.attendance.create({
			data: {
				employeeId: targetEmpId, orgId, date,
				checkIn: now, lateMark,
				status: AttendanceStatus.PRESENT,
				source: dto.source || 'web',
				note: dto.note,
				checkInIp: dto.ipAddress,
				workingFrom: dto.workingFrom || 'Office',
				location: dto.location,
				shiftId: assignment?.shiftId || null,
			},
		}).catch((e) => {
			if (e?.code === 'P2002') throw new BadRequestException('Already checked in for today. Please check out before checking in again.');
			throw e;
		});
	}

	async checkOut(employeeId: string | null, orgId: string, dto: CheckInDto) {
		let targetEmpId = dto.employeeId || employeeId;
		if (dto.email) {
			const emp = await this.prisma.employee.findFirst({
				where: { email: dto.email, orgId }
			});
			if (emp) {
				targetEmpId = emp.id;
			} else {
				throw new NotFoundException(`No employee found with email: ${dto.email}`);
			}
		}

		if (!targetEmpId) throw new BadRequestException('No employee profile linked to this account.');

		const employee = await this.prisma.employee.findUnique({
			where: { id: targetEmpId },
			select: { status: true, joiningDate: true },
		});
		if (!employee) throw new NotFoundException('Employee profile not found');
		if (employee.status === 'INACTIVE' || employee.status === 'SEPARATED') {
			throw new BadRequestException('Inactive or separated employees cannot perform attendance operations.');
		}
		if (employee.joiningDate && new Date() < employee.joiningDate) {
			throw new BadRequestException('You cannot perform attendance operations before your joining date.');
		}

		const assignment = await this.getEmployeeShift(targetEmpId);
		if (!assignment) {
			throw new BadRequestException('No shift assigned to your account. Contact your HR manager to assign a shift before checking out.');
		}

		const now = new Date();

		let record = await this.prisma.attendance.findFirst({
			where: { employeeId: targetEmpId, checkOut: null, checkIn: { not: null } },
			orderBy: { checkIn: 'desc' }
		});

		if (!record) {
			const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
			record = await this.prisma.attendance.findUnique({
				where: { employeeId_date: { employeeId: targetEmpId, date } },
			});
			if (!record) throw new BadRequestException('No check-in found. Please check in first.');
			if (record.checkOut) {
				throw new BadRequestException('Already checked out.');
			}
			if (!record.checkIn) throw new BadRequestException('Check-in required before check-out');
		}

		// Evaluate work day based on session start date (supports night shifts spanning into next day)
		const isWorkDay = await this.isWorkingDay(orgId, record.checkIn || record.date);

		const totalMinutes = workedMinutes(record, now);

		const breakMinutes = assignment?.shift?.breakMinutes ?? 30;
		const minHours = assignment?.shift?.minHours ?? 8;
		const workMinutes = Math.max(0, totalMinutes);
		const overtimeMinutes = isWorkDay ? Math.max(0, workMinutes - minHours * 60) : workMinutes;

		const policy = isWorkDay ? await this.prisma.strictAttendancePolicy.findUnique({ where: { orgId } }) : null;
		const { status, halfDay } = dayStatus(policy, workMinutes);

		const updatedRecord = await this.prisma.attendance.update({
			where: { id: record.id },
			data: {
				checkOut: now,
				totalMinutes: workMinutes,
				workedSec: workedSeconds(record, now),
				breakSec: breakSeconds(record, now),
				pausedAt: null,
				overtimeMinutes,
				status,
				halfDay,
				checkOutIp: dto.ipAddress,
			},
		});

		// Trigger background job (fire-and-forget, does not block the checkout API response)
		if (record.checkIn) {
			this.trackerIntegrationService.syncTrackerAttendance(
				targetEmpId,
				orgId,
				record.date, // Logical date of the shift
				record.checkIn,
				now // checkOut time
			).catch(err => console.error("Failed to sync tracker data", err));
		}

		return updatedRecord;
	}


	async getEmployeeShiftInfo(employeeId: string | null) {
		if (!employeeId) return null;
		let assignment = await this.getEmployeeShift(employeeId);
		if (!assignment) {
			const now = new Date();
			const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
			assignment = await this.prisma.shiftAssignment.findFirst({
				where: { employeeId, effectiveFrom: { gt: today } },
				include: { shift: true },
				orderBy: { effectiveFrom: 'asc' },
			});
		}
		if (!assignment?.shift) return null;
		const s = assignment.shift;
		return {
			name: s.name,
			startTime: s.startTime,
			endTime: s.endTime,
			graceMinutes: s.graceMinutes,
			breakMinutes: s.breakMinutes,
			minHours: s.minHours,
			workDays: (s as any).workDays ?? ['MON', 'TUE', 'WED', 'THU', 'FRI'],
		};
	}

	async getRecentAttendance(employeeId: string | null, days: number) {
		if (!employeeId) return [];
		const now = new Date();
		const from = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - days));
		return this.prisma.attendance.findMany({
			where: { employeeId, date: { gte: from } },
			orderBy: { date: 'desc' },
			select: {
				date: true, checkIn: true, checkOut: true,
				totalMinutes: true, status: true, lateMark: true, note: true,
			},
		});
	}

	async getMyTodayRecord(employeeId: string | null) {
		if (!employeeId) return null;

		const activeSession = await this.prisma.attendance.findFirst({
			where: { employeeId, checkOut: null, checkIn: { not: null } },
			orderBy: { checkIn: 'desc' }
		});

		if (activeSession) {
			return activeSession;
		}

		const now = new Date();
		const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
		return this.prisma.attendance.findUnique({
			where: { employeeId_date: { employeeId, date: today } },
		});
	}

	async getMyShiftInfo(employeeId: string | null) {
		if (!employeeId) {
			return null;
		}
		let assignment = await this.getEmployeeShift(employeeId);
		if (!assignment) {
			const now = new Date();
			const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
			assignment = await this.prisma.shiftAssignment.findFirst({
				where: { employeeId, effectiveFrom: { gt: today } },
				include: { shift: true },
				orderBy: { effectiveFrom: 'asc' },
			});
		}
		return assignment;
	}

	async getTodaySummary(orgId: string, managerId?: string) {
		const now = new Date();
		const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

		const isWorking = await this.isWorkingDay(orgId, today);

		const employeeFilter = managerId ? { OR: [{ reportsToId: managerId }, { id: managerId }] } : {};
		const attendanceFilter = managerId ? { employee: { OR: [{ reportsToId: managerId }, { id: managerId }] } } : {};

		const [totalActive, checkedIn, onLeave, absent] = await Promise.all([
			this.prisma.employee.count({ where: { orgId, status: 'ACTIVE', ...employeeFilter } }),
			this.prisma.attendance.count({ where: { orgId, date: today, checkIn: { not: null }, ...attendanceFilter } }),
			this.prisma.leaveRequest.count({ where: { orgId, status: 'APPROVED', fromDate: { lte: today }, toDate: { gte: today }, ...attendanceFilter } }),
			this.prisma.attendance.count({ where: { orgId, date: today, status: AttendanceStatus.ABSENT, ...attendanceFilter } }),
		]);
		const recentActivity = await this.prisma.attendance.findMany({
			where: { orgId, date: today, ...attendanceFilter },
			include: {
				employee: {
					select: {
						id: true, firstName: true, lastName: true, profilePhoto: true,
						department: { select: { name: true } },
					},
				},
			},
			orderBy: { updatedAt: 'desc' },
			take: 20,
		});
		return {
			summary: {
				totalActive, checkedIn, onLeave, absent,
				isWorkingDay: isWorking,
				notMarked: isWorking ? Math.max(0, totalActive - checkedIn - onLeave - absent) : 0,
			},
			recentActivity,
		};
	}

	async getEmployeeAttendance(employeeId: string, orgId: string, month: number, year: number) {
		const from = new Date(Date.UTC(year, month - 1, 1));
		const to = new Date(Date.UTC(year, month, 0));
		const records = await this.prisma.attendance.findMany({
			where: { employeeId, orgId, date: { gte: from, lte: to } },
			orderBy: { date: 'asc' },
			include: { shift: { select: { name: true } } }
		});
		const stats = {
			present: records.filter(r => r.status === 'PRESENT').length,
			absent: records.filter(r => r.status === 'ABSENT').length,
			halfDay: records.filter(r => r.halfDay).length,
			late: records.filter(r => r.lateMark).length,
			onLeave: records.filter(r => r.status === 'ON_LEAVE').length,
			totalOT: records.reduce((s, r) => s + r.overtimeMinutes, 0),
		};
		return { records: records.map(({ checkInPhoto, checkOutPhoto, ...r }) => ({ ...r, photoIn: !!checkInPhoto, photoOut: !!checkOutPhoto })), stats };
	}

	async getOrgAttendance(orgId: string, date: string, page = 1, limit = 30, managerId?: string) {
		const d = new Date(`${date}T00:00:00.000Z`);
		const skip = (page - 1) * limit;

		const whereClause: any = { orgId, date: d };
		if (managerId) {
			whereClause.employee = { OR: [{ reportsToId: managerId }, { id: managerId }] };
		}

		const [records, total] = await Promise.all([
			this.prisma.attendance.findMany({
				where: whereClause,
				skip, take: limit,
				include: {
					employee: {
						select: {
							id: true, firstName: true, lastName: true,
							employeeCode: true, profilePhoto: true,
							department: { select: { name: true } },
						},
					},
				},
				orderBy: { checkIn: 'asc' },
			}),
			this.prisma.attendance.count({ where: whereClause }),
		]);
		return { data: records, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
	}

	/** 'yyyy-mm-dd' of the joining date (stored at UTC midnight), or null when none is set. */
	private joinDay(joiningDate?: Date | null): string | null {
		return joiningDate ? new Date(joiningDate).toISOString().slice(0, 10) : null;
	}

	async markManual(orgId: string, employeeId: string, date: string, status: AttendanceStatus, note?: string, checkIn?: string | null, checkOut?: string | null, shiftId?: string | null) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || isNaN(new Date(`${date}T00:00:00.000Z`).getTime())) {
			throw new BadRequestException('date must be a valid yyyy-mm-dd date');
		}
		// The employee must belong to this organization, and attendance cannot exist before the joining date.
		const target = await this.prisma.employee.findFirst({
			where: { id: employeeId, orgId },
			select: { firstName: true, lastName: true, joiningDate: true },
		});
		if (!target) throw new NotFoundException('Employee not found');
		await assertShiftsInOrg(this.prisma, orgId, [shiftId]);
		const joined = this.joinDay(target.joiningDate);
		if (joined && date < joined) {
			throw new BadRequestException(
				`${target.firstName} ${target.lastName} joined on ${joined}. Attendance cannot be marked or edited for ${date}, which is before the joining date.`,
			);
		}
		const d = new Date(`${date}T00:00:00.000Z`);
		let cIn: Date | null | undefined = checkIn === null ? null : (checkIn ? new Date(checkIn) : undefined);
		let cOut: Date | null | undefined = checkOut === null ? null : (checkOut ? new Date(checkOut) : undefined);
		let totalMinutes: number | null | undefined = undefined;

		const before = await this.prisma.attendance.findUnique({ where: { employeeId_date: { employeeId, date: d } } });
		if (cIn && cOut) {
			// Breaks the person took stay out of the working time.
			totalMinutes = Math.max(0, Math.floor((cOut.getTime() - cIn.getTime()) / 60000 - (before?.breakSec ?? 0) / 60));
		} else if (cIn === null || cOut === null) {
			totalMinutes = null;
		}

		let lateMark = false;
		if (cIn) {
			const assignment = await this.getEmployeeShift(employeeId);
			if (assignment?.shift) {
				const [sh, sm] = assignment.shift.startTime.split(':').map(Number);
				const graceMs = (assignment.shift.graceMinutes ?? 0) * 60000;
				const shiftStart = new Date(cIn);
				shiftStart.setHours(sh, sm, 0, 0);
				lateMark = cIn > new Date(shiftStart.getTime() + graceMs);
			}
		} else {
			// If there's an existing record, we shouldn't implicitly clear lateMark if we're not providing a new checkIn
			if (before) lateMark = before.lateMark;
		}

		// The person is working right now: the timer, with its breaks, goes on.
		const running = before?.checkIn && !before.checkOut && cIn && !cOut ? { ...movedStart(before, cIn), pausedAt: before.pausedAt } : {};
		return this.prisma.attendance.upsert({
			where: { employeeId_date: { employeeId, date: d } },
			update: { status, note, checkIn: cIn, checkOut: cOut, sessionStart: null, workedSec: null, pausedAt: null, needsReview: false, totalMinutes, lateMark, ...running, ...(shiftId !== undefined && { shiftId }) },
			create: { employeeId, orgId, date: d, status, note, checkIn: cIn, checkOut: cOut, totalMinutes, lateMark, shiftId: shiftId || null },
		});
	}

	async bulkMarkManual(orgId: string, employeeIds: string[], startDate: string, endDate: string, status: AttendanceStatus, note?: string, checkIn?: string | null, checkOut?: string | null, shiftId?: string | null) {
		const start = new Date(`${startDate}T00:00:00.000Z`);
		const end = new Date(`${endDate}T00:00:00.000Z`);
		const dates: string[] = [];

		for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
			dates.push(d.toISOString().split('T')[0]);
		}

		let shiftCheckIn = checkIn;
		let shiftCheckOut = checkOut;

		await assertShiftsInOrg(this.prisma, orgId, [shiftId]);
		if (shiftId) {
			const shift = await this.prisma.shiftMaster.findUnique({ where: { id: shiftId } });
			if (shift) {
				shiftCheckIn = shift.startTime;
				shiftCheckOut = shift.endTime;
			}
		}

		// Dates before an employee's joining date are skipped (not an error for the whole batch).
		const people = await this.prisma.employee.findMany({
			where: { orgId, id: { in: employeeIds } },
			select: { id: true, firstName: true, lastName: true, joiningDate: true },
		});
		if (people.length !== new Set(employeeIds).size) throw new NotFoundException('One or more employees were not found');
		const joinOf = new Map(people.map((p) => [p.id, this.joinDay(p.joiningDate)]));

		let totalUpdates = 0;
		let skipped = 0;
		for (const date of dates) {
			let cInStr = null;
			let cOutStr = null;

			if (shiftCheckIn) cInStr = `${date}T${shiftCheckIn}:00`;
			if (shiftCheckOut) {
				const isOvernight = shiftCheckIn && shiftCheckOut < shiftCheckIn;
				if (isOvernight) {
					const nextDay = new Date(`${date}T00:00:00`);
					nextDay.setDate(nextDay.getDate() + 1);
					// YYYY-MM-DD
					const nextDayStr = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;
					cOutStr = `${nextDayStr}T${shiftCheckOut}:00`;
				} else {
					cOutStr = `${date}T${shiftCheckOut}:00`;
				}
			}

			const eligible = employeeIds.filter((empId) => {
				const j = joinOf.get(empId);
				if (j && date < j) { skipped++; return false; }
				return true;
			});
			const results = await Promise.all(
				eligible.map(empId =>
					this.markManual(orgId, empId, date, status, note, cInStr, cOutStr, shiftId)
				)
			);
			totalUpdates += results.length;
		}

		if (totalUpdates === 0 && skipped > 0) {
			throw new BadRequestException('The selected dates are before the joining date of every selected employee, so nothing was updated.');
		}
		return { count: totalUpdates, skipped };
	}

	async requestRegularization(employeeId: string | null, orgId: string, dto: RegularizeDto) {
		if (!employeeId) throw new BadRequestException('No employee profile linked');

		const employee = await this.prisma.employee.findUnique({
			where: { id: employeeId },
			select: { status: true, firstName: true, joiningDate: true },
		});
		if (!employee) throw new NotFoundException('Employee profile not found');
		if (employee.status === 'INACTIVE' || employee.status === 'SEPARATED') {
			throw new BadRequestException('Inactive or separated employees cannot perform attendance operations.');
		}

		let record = dto.attendanceId
			? await this.prisma.attendance.findUnique({ where: { id: dto.attendanceId } })
			: dto.date ? await this.prisma.attendance.findUnique({ where: { employeeId_date: { employeeId, date: new Date(`${dto.date}T00:00:00.000Z`) } } }) : null;
		if (record ? record.employeeId !== employeeId : !dto.date) throw new NotFoundException('Attendance record not found');
		const date = record ? dayKey(record.date) : dto.date!;
		const wrong = checkFix({ date, requestedIn: dto.requestedIn, requestedOut: dto.requestedOut });
		if (wrong) throw new BadRequestException(wrong);
		const joined = this.joinDay(employee.joiningDate);
		if (joined && date < joined) throw new BadRequestException('That day is before you joined');
		// A day nobody recorded: it stays absent until HR approves.
		record ??= await this.prisma.attendance.create({ data: { employeeId, orgId, date: new Date(`${date}T00:00:00.000Z`), status: AttendanceStatus.ABSENT, source: 'request' } });
		const wish = {
			requestedIn: dto.requestedIn ? new Date(dto.requestedIn) : null,
			requestedOut: dto.requestedOut ? new Date(dto.requestedOut) : null,
			reason: dto.reason, status: 'PENDING' as const, reviewedBy: null, reviewNote: null,
		};
		const saved = await this.prisma.regularizationRequest.upsert({
			where: { attendanceId: record.id },
			update: wish,
			create: { attendanceId: record.id, employeeId, orgId, ...wish },
		});
		await this.tell(orgId, { hr: true }, `${employee.firstName} asks to fix ${date.split('-').reverse().join('.')}`, dto.reason);
		return saved;
	}

	/** Notices about corrections. A notice that fails must not undo the work. */
	private async tell(orgId: string, to: { hr?: boolean; userId?: string | null }, title: string, message: string) {
		const ids = to.hr ? (await this.prisma.user.findMany({ where: { orgId, active: true, role: { in: ['ORG_ADMIN', 'HR_MANAGER'] } }, select: { id: true } })).map((u) => u.id) : to.userId ? [to.userId] : [];
		for (const recipientId of ids) await this.notifications.createNotification({ orgId, recipientId, title, message, type: 'CLOCK', link: to.hr ? '/dashboard' : '/attendance?view=mine', ask: to.hr }).catch(() => null);
	}

	async reviewRegularization(id: string, reviewerId: string, orgId: string, dto: ReviewRegularizeDto, actor?: any, perms: string[] = []) {
		const req = await this.prisma.regularizationRequest.findFirst({
			where: { id, orgId },
			include: { attendance: true, employee: { select: { reportsToId: true, userId: true } } },
		});
		if (!req) throw new NotFoundException('Request not found');
		if (req.status !== 'PENDING') throw new BadRequestException('This request has already been reviewed');
		if (actor && !actor.isApiKey) {
			const role = String(actor.role || '');
			if (actor.employeeId && req.employeeId === actor.employeeId && role !== 'ORG_ADMIN' && role !== 'SUPER_ADMIN') {
				throw new ForbiddenException('You cannot review your own regularization request');
			}
			const orgWide = ['SUPER_ADMIN', 'ORG_ADMIN', 'HR_MANAGER'].includes(role) || perms.includes('ADMIN_OVERRIDE') || perms.includes('attendance:view');
			if (!orgWide && (!actor.employeeId || req.employee?.reportsToId !== actor.employeeId)) {
				throw new ForbiddenException('You can only review requests of people who report to you');
			}
		}
		// Only the first reviewer wins.
		const claimed = await this.prisma.regularizationRequest.updateMany({
			where: { id, orgId, status: 'PENDING' },
			data: { status: dto.status, reviewedBy: reviewerId, reviewNote: dto.reviewNote },
		});
		if (claimed.count === 0) throw new BadRequestException('This request has already been reviewed');
		const updated = await this.prisma.regularizationRequest.findUnique({ where: { id } });
		if (dto.status === 'APPROVED') {
			// What was not asked for stays as it was recorded. One rule for all corrections: markManual.
			const from = req.requestedIn ?? req.attendance.checkIn, to = req.requestedOut ?? req.attendance.checkOut;
			const minutes = from && to ? Math.max(0, (to.getTime() - from.getTime()) / 60000 - (req.attendance.breakSec ?? 0) / 60) : null;
			const policy = minutes !== null && (await this.isWorkingDay(orgId, req.attendance.date)) ? await this.prisma.strictAttendancePolicy.findUnique({ where: { orgId } }) : null;
			const { status, halfDay } = dayStatus(policy, minutes ?? 0);
			const day = await this.markManual(orgId, req.employeeId, dayKey(req.attendance.date), status, req.attendance.note ?? undefined, from?.toISOString(), to?.toISOString());
			await this.prisma.attendance.update({ where: { id: day.id }, data: { halfDay } });
		}
		await this.tell(orgId, { userId: req.employee?.userId }, dto.status === 'APPROVED' ? 'Your time is fixed' : 'Your time was not changed', dto.reviewNote || (dto.status === 'APPROVED' ? 'HR approved your correction.' : 'HR declined your correction.'));
		return updated;
	}

	async getPendingRegularizations(orgId: string, managerId?: string) {
		const whereClause: any = { orgId, status: 'PENDING' };
		if (managerId) {
			whereClause.employee = { OR: [{ reportsToId: managerId }, { id: managerId }] };
		}
		return this.prisma.regularizationRequest.findMany({
			where: whereClause,
			include: {
				employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true } },
				attendance: true,
			},
			orderBy: { createdAt: 'desc' },
		});
	}

	async getMonthlyMatrix(orgId: string, month: number, year: number, departmentId?: string, page: number = 1, limit: number = 20, employeeId?: string, managerId?: string) {
		const from = new Date(Date.UTC(year, month - 1, 1));
		const to = new Date(Date.UTC(year, month, 0));
		const daysInMonth = to.getUTCDate();

		const skip = (page - 1) * limit;

		const where: any = {
			orgId,
			status: 'ACTIVE',
			...(departmentId ? { departmentId } : {}),
			...(employeeId ? { id: employeeId } : {}),
			...(managerId ? { OR: [{ reportsToId: managerId }, { id: managerId }] } : {}),
		};

		const [employees, total] = await Promise.all([
			this.prisma.employee.findMany({
				where,
				select: {
					id: true, firstName: true, lastName: true,
					employeeCode: true, profilePhoto: true, joiningDate: true,
					department: { select: { name: true } },
					// We no longer need shiftAssignments since shift is attached directly to the Attendance record
				},
				orderBy: [{ department: { name: 'asc' } }, { firstName: 'asc' }],
				skip,
				take: limit,
			}),
			this.prisma.employee.count({ where }),
		]);

		// Only this page's employees; everything else is loaded once (no per-day queries).
		const empIds = employees.map(e => e.id);
		const [records, leaves, holidays, specialDays, policy] = await Promise.all([
			this.prisma.attendance.findMany({
				where: { orgId, employeeId: { in: empIds }, date: { gte: from, lte: to } },
				select: {
					id: true, employeeId: true, date: true, status: true,
					breakSec: true, dayNote: true, needsReview: true, checkInPhoto: true, checkOutPhoto: true, workingFrom: true,
					checkIn: true, checkOut: true, lateMark: true, halfDay: true,
					checkInIp: true, checkOutIp: true, totalMinutes: true, note: true,
					isOfflineSync: true, shiftId: true, shift: { select: { name: true } }
				},
			}),
			this.prisma.leaveRequest.findMany({
				where: {
					orgId, status: 'APPROVED', employeeId: { in: empIds },
					fromDate: { lte: to },
					toDate: { gte: from },
				},
				select: { id: true, employeeId: true, fromDate: true, toDate: true, leaveType: true, status: true },
			}),
			this.prisma.holiday.findMany({
				where: { orgId, date: { gte: from, lte: to } },
				select: { date: true, name: true },
			}),
			this.prisma.specialWorkingDay.findMany({
				where: { orgId, date: { gte: from, lte: to } },
				select: { date: true },
			}).catch(() => []),
			this.prisma.workPolicy.findUnique({ where: { orgId } }),
		]);
		const holidayNames = new Map(holidays.map(h => [dayKey(h.date), h.name]));
		const specialDates = new Set(specialDays.map(s => dayKey(s.date)));

		const attMap = new Map<string, Map<string, any>>();
		for (const r of records) {
			if (!attMap.has(r.employeeId)) attMap.set(r.employeeId, new Map());
			attMap.get(r.employeeId)!.set(dayKey(r.date), r);
		}

		const monthKeys = eachDayKey(dayKey(from), dayKey(to));
		const leaveMap = new Map<string, Map<string, any>>();
		for (const l of leaves) {
			if (!leaveMap.has(l.employeeId)) leaveMap.set(l.employeeId, new Map());
			const fromKey = dayKey(l.fromDate), toKey = dayKey(l.toDate);
			for (const k of monthKeys) {
				if (k >= fromKey && k <= toKey) {
					leaveMap.get(l.employeeId)!.set(k, { id: l.id, leaveType: l.leaveType, status: l.status });
				}
			}
		}

		const days = monthKeys.map((dateStr, i) => {
			const dow = new Date(Date.UTC(year, month - 1, i + 1)).getUTCDay();
			const isHoliday = holidayNames.has(dateStr) && !specialDates.has(dateStr);
			return {
				date: dateStr,
				day: i + 1,
				weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dow],
				// Weekly off by the work policy (holidays are flagged separately, so they show as H, not W).
				isWeekend: !isWorkDayKey(dateStr, policy, undefined, specialDates),
				isHoliday,
				holidayName: isHoliday ? holidayNames.get(dateStr) : undefined,
			};
		});

		const now = new Date();
		const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

		const rows = employees.map(emp => {
			const empAtt = attMap.get(emp.id);
			const empLeaves = leaveMap.get(emp.id);
			const joinedOn = this.joinDay(emp.joiningDate);

			const cells = days.map(day => {
				const leaveData = empLeaves?.get(day.date);
				const att = empAtt?.get(day.date);
				const more = att && { recordId: att.id, breakSec: att.breakSec, dayNote: att.dayNote, needsReview: att.needsReview, photoIn: !!att.checkInPhoto, photoOut: !!att.checkOutPhoto, workingFrom: att.workingFrom };

				if (leaveData && att && (att.status === 'PRESENT' || att.status === 'HALF_DAY')) {
					if (leaveData.status === 'REJECTED') {
						return {
							...more,
							status: 'PRESENT_ON_REJECTED_LEAVE',
							code: 'PRL',
							leaveType: leaveData.leaveType,
							leaveId: leaveData.id,
							checkIn: att.checkIn,
							checkOut: att.checkOut,
							lateMark: att.lateMark,
							checkInIp: att.checkInIp,
							checkOutIp: att.checkOutIp,
							totalMinutes: att.totalMinutes,
							isOfflineSync: att.isOfflineSync,
							note: att.note,
						};
					}
					return {
						...more,
						status: 'PRESENT_ON_LEAVE',
						code: 'PL',
						leaveType: leaveData.leaveType,
						leaveId: leaveData.id,
						checkIn: att.checkIn,
						checkOut: att.checkOut,
						lateMark: att.lateMark,
						checkInIp: att.checkInIp,
						checkOutIp: att.checkOutIp,
						totalMinutes: att.totalMinutes,
						isOfflineSync: att.isOfflineSync,
						shiftName: att.shift?.name,
						note: att.note,
					};
				}

				if (leaveData && leaveData.status === 'APPROVED') return { status: 'L', code: 'L', leaveType: leaveData.leaveType, leaveId: leaveData.id, checkIn: null, checkOut: null, lateMark: false };

				if (att && att.status !== 'ABSENT') {
					let code = att.halfDay
						? 'HD'
						: att.status === 'PRESENT'
							? (att.lateMark ? 'LT' : 'P')
							: att.status.charAt(0);

					let status = att.status;

					return {
						...more, status, code,
						checkIn: att.checkIn,
						checkOut: att.checkOut,
						lateMark: att.lateMark,
						halfDay: att.halfDay,
						checkInIp: att.checkInIp,
						checkOutIp: att.checkOutIp,
						totalMinutes: att.totalMinutes,
						isOfflineSync: att.isOfflineSync,
						shiftName: att.shift?.name,
						note: att.note,
					};
				}

				// Before the joining date there is nothing to show: not absent, not editable.
				if (joinedOn && day.date < joinedOn) return { status: '-', code: '-', checkIn: null, checkOut: null, lateMark: false, beforeJoining: true };

				if (day.isWeekend) return { status: 'W', code: 'W', checkIn: null, checkOut: null, lateMark: false };
				if (day.isHoliday) return { status: 'H', code: 'H', checkIn: null, checkOut: null, lateMark: false };

				if (!att) {
					const cellDate = new Date(day.date);
					return {
						status: cellDate > today ? '-' : 'A',
						code: cellDate > today ? '-' : 'A',
						checkIn: null,
						checkOut: null,
						lateMark: false,
					};
				}

				return {
					...more, status: att.status, code: 'A',
					checkIn: att.checkIn,
					checkOut: att.checkOut,
					lateMark: att.lateMark,
					halfDay: att.halfDay,
					checkInIp: att.checkInIp,
					checkOutIp: att.checkOutIp,
					totalMinutes: att.totalMinutes,
					isOfflineSync: att.isOfflineSync,
					shiftName: att.shift?.name,
					note: att.note,
				};
			});

			const summary = {
				present: cells.filter(c => c.status === 'PRESENT').length,
				absent: cells.filter(c => c.code === 'A').length,
				late: cells.filter(c => c.lateMark).length,
				leave: cells.filter(c => c.status === 'L').length,
				halfDay: cells.filter(c => c.code === 'HD').length,
			};

			return { employee: emp, cells, summary };
		});

		return {
			days,
			rows,
			meta: {
				month, year, daysInMonth, totalEmployees: total,
				total, page, limit, totalPages: Math.ceil(total / limit)
			}
		};
	}

	// ── Watchme Tracker Integrations ──────────────────────────────────────────

	async startTrackerSession(dto: { email: string; timestamp?: string }, orgId: string) {
		if (!orgId) throw new BadRequestException('No organization context');
		const emp = await this.prisma.employee.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' }, orgId } });
		if (!emp) throw new NotFoundException('Employee not found with provided email');

		// A client-sent start time may only be slightly in the past, never in the future.
		const serverNow = new Date();
		let now = dto.timestamp ? new Date(dto.timestamp) : serverNow;
		if (isNaN(now.getTime()) || now > serverNow || serverNow.getTime() - now.getTime() > 15 * 60_000) now = serverNow;
		const assignment = await this.prisma.shiftAssignment.findFirst({
			where: { employeeId: emp.id, effectiveFrom: { lte: now } },
			orderBy: { effectiveFrom: 'desc' },
			include: { shift: true },
		});

		let logicalDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

		if (assignment?.shift) {
			const shift = assignment.shift;
			const [sh] = shift.startTime.split(':').map(Number);
			const [eh] = shift.endTime.split(':').map(Number);
			const isNight = shift.isNight || eh < sh;

			if (isNight && now.getHours() <= eh + 2) {
				logicalDate.setDate(logicalDate.getDate() - 1);
			}
		}

		const record = await this.prisma.trackerAttendance.upsert({
			where: { employeeId_date: { employeeId: emp.id, date: logicalDate } },
			update: {},
			create: {
				employeeId: emp.id,
				orgId: emp.orgId,
				date: logicalDate,
				firstPunchIn: now,
			},
		});

		return { message: 'Tracker session started/resumed', data: record };
	}

	async updateTrackerSession(dto: { email: string; totalMinutes: number }, orgId: string) {
		if (!orgId) throw new BadRequestException('No organization context');
		const emp = await this.prisma.employee.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' }, orgId } });
		if (!emp) throw new NotFoundException('Employee not found with provided email');

		const now = new Date();
		const assignment = await this.prisma.shiftAssignment.findFirst({
			where: { employeeId: emp.id, effectiveFrom: { lte: now } },
			orderBy: { effectiveFrom: 'desc' },
			include: { shift: true },
		});

		let logicalDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

		if (assignment?.shift) {
			const shift = assignment.shift;
			const [sh] = shift.startTime.split(':').map(Number);
			const [eh] = shift.endTime.split(':').map(Number);
			const isNight = shift.isNight || eh < sh;

			if (isNight && now.getHours() <= eh + 2) {
				logicalDate.setDate(logicalDate.getDate() - 1);
			}
		}

		const existing = await this.prisma.trackerAttendance.findUnique({
			where: { employeeId_date: { employeeId: emp.id, date: logicalDate } },
		});

		if (!existing) {
			throw new NotFoundException('No active tracker session found for today. Call /start first.');
		}

		// The tracker reports cumulative minutes; it can never claim more time than has
		// passed since the session started (payroll reads this when source = TRACKER),
		// and it never goes backwards.
		const elapsed = existing.firstPunchIn
			? Math.max(0, Math.floor((now.getTime() - existing.firstPunchIn.getTime()) / 60000)) + 1
			: 0;
		const claimed = Math.max(0, Math.min(Math.floor(Number(dto.totalMinutes) || 0), elapsed, 1440));
		const record = await this.prisma.trackerAttendance.update({
			where: { id: existing.id },
			data: {
				totalMinutes: Math.max(existing.totalMinutes ?? 0, claimed),
				lastPunchOut: now,
			},
		});

		return { message: 'Tracker session updated', data: record };
	}
}