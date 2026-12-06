import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UpdateOvertimePolicyDto, ProcessOvertimeRequestDto } from './dto/overtime.dto';

@Injectable()
export class OvertimeService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService
  ) {}

  // ── HR Policy ─────────────────────────────────────────────────────────────

  async getPolicy(orgId: string) {
    let policy = await this.prisma.overtimePolicy.findUnique({ where: { orgId } });
    if (!policy) {
      policy = await this.prisma.overtimePolicy.create({ data: { orgId } });
    }
    return policy;
  }

  async updatePolicy(orgId: string, dto: UpdateOvertimePolicyDto) {
    return this.prisma.overtimePolicy.upsert({
      where: { orgId },
      update: dto,
      create: { orgId, ...dto },
    });
  }

  // ── Manager/HR Approvals ──────────────────────────────────────────────────

  async getRequests(orgId: string, managerId?: string, month?: number, year?: number) {
    const whereClause: any = { orgId };
    if (managerId) {
      whereClause.employee = { reportsToId: managerId };
    }
    
    if (month && year) {
      const startDate = new Date(Date.UTC(year, month - 1, 1));
      const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
      whereClause.date = { gte: startDate, lte: endDate };
    }

    return this.prisma.overtimeRequest.findMany({
      where: whereClause,
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true }
        },
        manager: {
          select: { id: true, firstName: true, lastName: true, user: { select: { role: true } } }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async processRequest(orgId: string, requestId: string, actionById: string | undefined, filterByManagerId: string | undefined, dto: ProcessOvertimeRequestDto) {
    const whereClause: any = { id: requestId, orgId };
    if (filterByManagerId) {
      whereClause.employee = { reportsToId: filterByManagerId };
    }

    const req = await this.prisma.overtimeRequest.findFirst({
      where: whereClause
    });

    if (!req) throw new NotFoundException('Overtime request not found or unauthorized');
    if (req.status === 'APPROVED' && req.payrollMonth) {
      throw new BadRequestException('Cannot change status: already processed in payroll');
    }

    const dataToUpdate: any = { 
      status: dto.status, 
      managerNotes: dto.reason || null 
    };
    if (actionById) {
      dataToUpdate.manager = { connect: { id: actionById } };
    } else {
      dataToUpdate.manager = { disconnect: true };
    }
    if (dto.overtimeHours !== undefined && dto.overtimeHours !== null) {
      if (dto.overtimeHours > req.overtimeHours) {
        throw new BadRequestException(`Cannot approve more hours than currently requested (${req.overtimeHours})`);
      }
      dataToUpdate.overtimeHours = dto.overtimeHours;
    }

    const updated = await this.prisma.overtimeRequest.update({
      where: { id: requestId },
      data: dataToUpdate,
      include: { employee: true }
    });

    if (updated.employee.userId) {
      // Notify employee
      await this.notifications.createNotification({
        orgId,
        recipientId: updated.employee.userId,
        title: `Overtime Request ${dto.status}`,
        message: `Your overtime request for ${updated.date.toLocaleDateString()} was ${dto.status.toLowerCase()}`,
        type: 'OVERTIME',
      });
    }

    return updated;
  }
}
