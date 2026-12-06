import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class OvertimeCronService {
  private readonly logger = new Logger(OvertimeCronService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService
  ) {}

  @Cron('0 12 * * *') // Run daily at 12:00 PM
  async evaluateOvertime() {
    this.logger.log('Starting daily overtime evaluation...');

    // We evaluate for yesterday (handles night shifts that end in the morning)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const policies = await this.prisma.overtimePolicy.findMany({
      where: { enabled: true }
    });

    for (const policy of policies) {
      // Find tracker attendances for this org for yesterday
      const attendances = await this.prisma.trackerAttendance.findMany({
        where: {
          orgId: policy.orgId,
          date: yesterday,
        },
        include: {
          employee: {
            include: { user: true }
          }
        }
      });

      for (const att of attendances) {
        // Find the employee's shift for yesterday to know their minHours
        const shiftAssignment = await this.prisma.shiftAssignment.findFirst({
          where: {
            employeeId: att.employeeId,
            effectiveFrom: { lte: yesterday },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: yesterday } }
            ]
          },
          include: { shift: true },
          orderBy: { effectiveFrom: 'desc' }
        });

        const shiftMinHours = shiftAssignment?.shift?.minHours || 8; // Default 8 hrs
        const shiftMinMinutes = shiftMinHours * 60;
        const thresholdMinutes = policy.thresholdHours * 60;

        const totalExpected = shiftMinMinutes + thresholdMinutes;

        if (att.totalMinutes > totalExpected) {
          const overtimeMinutes = att.totalMinutes - shiftMinMinutes;
          const overtimeHours = Math.round((overtimeMinutes / 60) * 100) / 100;

          // Check if request already exists
          const existing = await this.prisma.overtimeRequest.findUnique({
            where: {
              employeeId_date: {
                employeeId: att.employeeId,
                date: yesterday
              }
            }
          });

          if (!existing) {
            const req = await this.prisma.overtimeRequest.create({
              data: {
                orgId: policy.orgId,
                employeeId: att.employeeId,
                managerId: att.employee.reportsToId,
                date: yesterday,
                overtimeHours: overtimeHours,
                status: 'PENDING',
              }
            });

            // Notify manager
            if (att.employee.reportsToId) {
              const manager = await this.prisma.employee.findUnique({
                where: { id: att.employee.reportsToId },
                include: { user: true }
              });

              if (manager?.user?.id) {
                await this.notifications.createNotification({
                  orgId: policy.orgId,
                  recipientId: manager.user.id,
                  title: 'New Overtime Request',
                  message: `${att.employee.firstName} ${att.employee.lastName} worked ${overtimeHours} overtime hours on ${yesterday.toLocaleDateString()}.`,
                  type: 'LEAVE', // Reuse LEAVE icon/type or add OVERTIME
                });
              }
            }
          }
        }
      }
    }

    this.logger.log('Finished overtime evaluation.');
  }
}
