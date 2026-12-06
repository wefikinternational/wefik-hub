import { assertEmployeesInOrg, assertShiftsInOrg } from '../../common/tenant/tenant.util';
import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateShiftDto } from './dto/create-shift.dto';
import { AssignShiftDto } from './dto/assign-shift.dto';

@Injectable()
export class ShiftsService {
  constructor(private prisma: PrismaService) {}

  async create(orgId: string, dto: CreateShiftDto) {
    const exists = await this.prisma.shiftMaster.findUnique({
      where: { orgId_name: { orgId, name: dto.name } },
    });
    if (exists) throw new ConflictException('Shift name already exists');
    return this.prisma.shiftMaster.create({ data: { ...dto, orgId } });
  }

  async findAll(orgId: string) {
    return this.prisma.shiftMaster.findMany({
      where: { orgId, isActive: true },
      orderBy: { startTime: 'asc' },
      include: { _count: { select: { shiftAssignments: true } } },
    });
  }

  async findOne(id: string, orgId: string) {
    const shift = await this.prisma.shiftMaster.findFirst({
      where: { id, orgId },
      include: {
        shiftAssignments: {
          where: { effectiveTo: null },
          include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
          take: 20,
        },
      },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    return shift;
  }

  async update(id: string, orgId: string, dto: Partial<CreateShiftDto>) {
    const shift = await this.prisma.shiftMaster.findFirst({ where: { id, orgId } });
    if (!shift) throw new NotFoundException('Shift not found');
    return this.prisma.shiftMaster.update({ where: { id }, data: dto });
  }

  async remove(id: string, orgId: string) {
    const shift = await this.prisma.shiftMaster.findFirst({ where: { id, orgId } });
    if (!shift) throw new NotFoundException('Shift not found');
    await this.prisma.shiftMaster.update({ where: { id }, data: { isActive: false } });
    return { message: 'Shift deactivated' };
  }

  async getShiftForDate(employeeId: string, date: Date) {
    const assignment = await this.prisma.shiftAssignment.findFirst({
      where: {
        employeeId,
        effectiveFrom: { lte: date },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gte: date } }
        ]
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' }
    });
    return assignment || null;
  }

  /** 404 unless every employee and shift id belongs to this org. */
  async assertInOrg(orgId: string, employeeIds: (string | null | undefined)[], shiftIds: (string | null | undefined)[] = []) {
    await assertEmployeesInOrg(this.prisma, orgId, employeeIds);
    await assertShiftsInOrg(this.prisma, orgId, shiftIds);
  }

  async assignShift(orgId: string, dto: AssignShiftDto) {
    const fromDate = new Date(dto.effectiveFrom);
    const toDate = dto.effectiveTo ? new Date(dto.effectiveTo) : null;

    // Fetch all assignments for this employee to properly handle overlaps
    const assignments = await this.prisma.shiftAssignment.findMany({
      where: { employeeId: dto.employeeId },
    });

    for (const a of assignments) {
      const aFrom = a.effectiveFrom;
      const aTo = a.effectiveTo;

      // Check if `a` intersects with [fromDate, toDate]
      const intersects = (toDate === null || aFrom <= toDate) && (aTo === null || aTo >= fromDate);

      if (intersects) {
        // Case 1: `a` is completely enveloped by [fromDate, toDate]
        const startsInside = aFrom >= fromDate;
        const endsInside = toDate === null ? (aTo !== null) : (aTo !== null && aTo <= toDate);

        if (startsInside && endsInside) {
          await this.prisma.shiftAssignment.delete({ where: { id: a.id } });
        }
        // Case 2: `a` starts before and ends after (needs split)
        else if (!startsInside && !endsInside) {
          const dayBefore = new Date(fromDate);
          dayBefore.setDate(dayBefore.getDate() - 1);
          await this.prisma.shiftAssignment.update({
            where: { id: a.id },
            data: { effectiveTo: dayBefore },
          });

          if (toDate) {
            const dayAfter = new Date(toDate);
            dayAfter.setDate(dayAfter.getDate() + 1);
            await this.prisma.shiftAssignment.create({
              data: {
                employeeId: dto.employeeId,
                shiftId: a.shiftId,
                effectiveFrom: dayAfter,
                effectiveTo: aTo,
              }
            });
          }
        }
        // Case 3: `a` starts before and ends inside [fromDate, toDate]
        else if (!startsInside && endsInside) {
          const dayBefore = new Date(fromDate);
          dayBefore.setDate(dayBefore.getDate() - 1);
          await this.prisma.shiftAssignment.update({
            where: { id: a.id },
            data: { effectiveTo: dayBefore },
          });
        }
        // Case 4: `a` starts inside [fromDate, toDate] and ends after
        else if (startsInside && !endsInside) {
          if (toDate) {
            const dayAfter = new Date(toDate);
            dayAfter.setDate(dayAfter.getDate() + 1);
            await this.prisma.shiftAssignment.update({
              where: { id: a.id },
              data: { effectiveFrom: dayAfter },
            });
          } else {
            await this.prisma.shiftAssignment.delete({ where: { id: a.id } });
          }
        }
      }
    }

    return this.prisma.shiftAssignment.create({
      data: {
        employeeId: dto.employeeId,
        shiftId: dto.shiftId,
        effectiveFrom: fromDate,
        effectiveTo: toDate,
      },
      include: {
        shift: true,
        employee: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async assignShiftBulk(
    orgId: string,
    dto: { employeeIds: string[]; shiftId: string; effectiveFrom: string; effectiveTo?: string }
  ) {
    const results = await Promise.all(
      dto.employeeIds.map(empId =>
        this.assignShift(orgId, {
          employeeId: empId,
          shiftId: dto.shiftId,
          effectiveFrom: dto.effectiveFrom,
          effectiveTo: dto.effectiveTo,
        })
      )
    );
    return { message: `Successfully assigned shift to ${results.length} employees`, count: results.length };
  }

  async getEmployeeCurrentShift(employeeId: string) {
    return this.prisma.shiftAssignment.findFirst({
      where: { employeeId, effectiveTo: null },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  async getWeekRoster(orgId: string, from: string, to: string) {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toDate = new Date(`${to}T23:59:59.999Z`);

    // Get all active assignments that overlap with the week
    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        employee: { orgId },
        effectiveFrom: { lte: toDate },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gte: fromDate } },
        ],
      },
      orderBy: [
        { effectiveFrom: 'asc' },
        { id: 'asc' }
      ],
      include: {
        shift: { select: { id: true, name: true, startTime: true, endTime: true } },
        employee: { select: { id: true } },
      },
    });

    // Return flat list: employeeId + date (for each day in range) + shift info
    const result: any[] = [];
    assignments.forEach(a => {
      const cur = new Date(Math.max(a.effectiveFrom.getTime(), fromDate.getTime()));
      const end = a.effectiveTo
        ? new Date(Math.min(a.effectiveTo.getTime(), toDate.getTime()))
        : toDate;

      while (cur <= end) {
        const dateStr = cur.toISOString().split('T')[0];
        result.push({
          employeeId: a.employee.id,
          date: dateStr,
          shiftId: a.shift.id,
          shiftName: a.shift.name,
          startTime: a.shift.startTime,
          endTime: a.shift.endTime,
          assignmentId: a.id,
        });
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
    });

    return result;
  }

  async removeShiftForDate(employeeId: string, date: string, toDate?: string) {
    const fDate = new Date(`${date}T00:00:00.000Z`);
    const tDate = new Date(`${toDate || date}T23:59:59.999Z`);

    // Find all assignments that overlap with the target date / range
    const activeAssignments = await this.prisma.shiftAssignment.findMany({
      where: {
        employeeId,
        effectiveFrom: { lte: tDate },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gte: fDate } },
        ],
      },
    });

    for (const a of activeAssignments) {
      const aFrom = a.effectiveFrom;
      const aTo = a.effectiveTo;

      const startsBefore = aFrom < fDate;
      const endsAfter = aTo === null || aTo > tDate;

      if (startsBefore && endsAfter) {
        // Case 1: Assignment starts before range and ends after range -> Split into two
        const dayBefore = new Date(fDate.getTime() - 24 * 60 * 60 * 1000);
        const dayAfter = new Date(tDate.getTime() + 24 * 60 * 60 * 1000);

        await this.prisma.shiftAssignment.update({
          where: { id: a.id },
          data: { effectiveTo: dayBefore },
        });

        await this.prisma.shiftAssignment.create({
          data: {
            employeeId,
            shiftId: a.shiftId,
            effectiveFrom: dayAfter,
            effectiveTo: aTo,
          },
        });
      } else if (startsBefore && !endsAfter) {
        // Case 2: Starts before range and ends within range -> Truncate end date
        const dayBefore = new Date(fDate.getTime() - 24 * 60 * 60 * 1000);
        await this.prisma.shiftAssignment.update({
          where: { id: a.id },
          data: { effectiveTo: dayBefore },
        });
      } else if (!startsBefore && endsAfter) {
        // Case 3: Starts within range and ends after range -> Truncate start date
        const dayAfter = new Date(tDate.getTime() + 24 * 60 * 60 * 1000);
        await this.prisma.shiftAssignment.update({
          where: { id: a.id },
          data: { effectiveFrom: dayAfter },
        });
      } else {
        // Case 4: Completely enclosed within range -> Delete
        await this.prisma.shiftAssignment.delete({ where: { id: a.id } });
      }
    }

    return { message: 'Shift removed' };
  }
}
