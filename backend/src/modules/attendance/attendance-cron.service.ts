import { workedMinutes } from './attendance-time';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { AttendanceStatus } from '@prisma/client';
import { AttendanceService } from './attendance.service';

@Injectable()
export class AttendanceCronService {
  private readonly logger = new Logger(AttendanceCronService.name);

  constructor(
    private prisma: PrismaService,
    private attendanceService: AttendanceService,
  ) {}

  @Cron('*/10 * * * *')
  async handleAutoClockOut() {
    this.logger.log('Starting scheduled auto clock-out check...');

    // Find all attendance records with checkIn but no checkOut
    const activeAttendances = await this.prisma.attendance.findMany({
      where: {
        checkIn: { not: null },
        checkOut: null,
      },
      include: {
        shift: true,
      },
    });

    const now = new Date();

    // Load once instead of per record: shift assignments of records with no shift on them,
    // and per-org strict policy / working-day answers (cached for this run).
    const needShift = [...new Set(activeAttendances.filter((r) => r.checkIn && !r.shift).map((r) => r.employeeId))];
    const assignments = needShift.length
      ? await this.prisma.shiftAssignment.findMany({
          where: { employeeId: { in: needShift } },
          include: { shift: true },
          orderBy: { effectiveFrom: 'desc' },
        })
      : [];
    const shiftOn = (employeeId: string, date: Date) =>
      assignments.find(
        (a) => a.employeeId === employeeId && a.effectiveFrom <= date && (!a.effectiveTo || a.effectiveTo >= date),
      )?.shift;
    const strictByOrg = new Map<string, Promise<any>>();
    const workDayCache = new Map<string, Promise<boolean>>();
    const strictPolicyOf = (orgId: string) => {
      if (!strictByOrg.has(orgId)) {
        strictByOrg.set(orgId, this.prisma.strictAttendancePolicy.findUnique({ where: { orgId } }).catch(() => null));
      }
      return strictByOrg.get(orgId)!;
    };
    const isWorkDay = (orgId: string, date: Date) => {
      const key = `${orgId}:${date.toISOString()}`;
      if (!workDayCache.has(key)) workDayCache.set(key, this.attendanceService.isWorkingDay(orgId, date));
      return workDayCache.get(key)!;
    };

    for (const record of activeAttendances) {
      if (!record.checkIn) continue;

      try {
        let shift = record.shift as any;
        if (!shift) shift = shiftOn(record.employeeId, record.date);

        let autoClockOutTime: Date;
        let checkoutTime: Date;
        let breakMinutes = 30;
        let minHours = 8;

        if (shift) {
          breakMinutes = shift.breakMinutes ?? 30;
          minHours = shift.minHours ?? 8;

          // Parse shift's startTime (e.g. "09:00")
          const [sh, sm] = shift.startTime.split(':').map(Number);
          
          // Construct shiftStart using checkIn date context in local server time
          const shiftStart = new Date(record.checkIn);
          shiftStart.setHours(sh, sm, 0, 0);

          // If shiftStart is calculated as >12 hours in the future, it means checkIn happened 
          // after midnight for a shift that started the previous evening.
          if (shiftStart.getTime() - record.checkIn.getTime() > 12 * 60 * 60 * 1000) {
            shiftStart.setDate(shiftStart.getDate() - 1);
          }

          // Construct shiftEnd
          const [eh, em] = shift.endTime.split(':').map(Number);
          const shiftEnd = new Date(shiftStart);
          shiftEnd.setHours(eh, em, 0, 0);

          // If shift crosses midnight, add 1 day to shiftEnd
          if (shift.isNight || eh < sh) {
            shiftEnd.setDate(shiftEnd.getDate() + 1);
          }
          
          // Auto clock-out trigger is next day, 1 hour before shift start
          // Effectively shiftStart + 23 hours
          autoClockOutTime = new Date(shiftStart.getTime() + 23 * 60 * 60 * 1000);
          
          // Record checkout as the scheduled shift end time
          checkoutTime = shiftEnd;
        } else {
          // Fallback if no shift is assigned
          autoClockOutTime = new Date(record.checkIn.getTime() + 16 * 60 * 60 * 1000);
          checkoutTime = new Date(record.checkIn.getTime() + 16 * 60 * 60 * 1000); // 16 hours default work day
        }

        // Trigger auto clock out if current time is past limit
        if (now > autoClockOutTime) {
          const totalMinutes = workedMinutes(record, checkoutTime);
          const workMinutes = Math.max(0, totalMinutes);
          const overtimeMinutes = Math.max(0, workMinutes - minHours * 60);

          let status: AttendanceStatus = AttendanceStatus.PRESENT;
          let halfDay = false;

          try {
            const strictPolicy = await strictPolicyOf(record.orgId);
            // Working-day check only matters when the strict policy is on.
            if (strictPolicy?.enabled && (await isWorkDay(record.orgId, record.date))) {
              const workHours = workMinutes / 60;
              if (workHours <= strictPolicy.absentThreshold) {
                status = AttendanceStatus.ABSENT;
                halfDay = false;
              } else if (workHours < strictPolicy.halfDayThreshold) {
                status = AttendanceStatus.HALF_DAY;
                halfDay = true;
              }
            }
          } catch (e) {
            // Ignore if policy table doesn't exist yet
          }

          await this.prisma.attendance.update({
            where: { id: record.id },
            data: {
              checkOut: checkoutTime,
              totalMinutes: workMinutes,
              overtimeMinutes,
              status,
              halfDay,
              note: shift 
                ? `Auto clock-out: Triggered next day, recorded as shift end (${shift.name}).`
                : 'Auto clock-out: Exceeded 16h limit from check-in (no shift assigned).',
            },
          });

          this.logger.log(`Automatically clocked out employee ID ${record.employeeId} (Attendance ID: ${record.id}) at ${checkoutTime.toISOString()}`);
        }
      } catch (err: any) {
        this.logger.error(`Error performing auto clock-out for record ID ${record.id}: ${err.message}`, err.stack);
      }
    }
  }
}
