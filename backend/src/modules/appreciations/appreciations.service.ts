import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAppreciationDto } from './dto/create-appreciation.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class AppreciationsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService
  ) {}

  async create(orgId: string, userId: string, dto: CreateAppreciationDto) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { user: true }
    });

    if (!employee || employee.orgId !== orgId) {
      throw new NotFoundException('Employee not found');
    }

    const appreciation = await this.prisma.appreciation.create({
      data: {
        orgId,
        employeeId: dto.employeeId,
        awardName: dto.awardName,
        date: new Date(dto.date),
        createdBy: userId,
      },
      include: {
        employee: {
          select: {
            firstName: true,
            lastName: true,
            profilePhoto: true,
            designation: { select: { name: true } }
          }
        }
      }
    });

    if (employee.userId) {
      await this.notificationsService.createNotification({
        orgId,
        recipientId: employee.userId,
        senderId: userId,
        title: 'New Appreciation!',
        message: `You have received the ${dto.awardName} award!`,
        type: 'APPRECIATION',
      });
    }

    return appreciation;
  }

  async findAll(orgId: string) {
    return this.prisma.appreciation.findMany({
      where: { orgId },
      orderBy: { date: 'desc' },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profilePhoto: true,
            designation: { select: { name: true } }
          }
        }
      },
      take: 10
    });
  }

  async remove(orgId: string, id: string) {
    await this.prisma.appreciation.deleteMany({
      where: { id, orgId }
    });
    return { success: true };
  }
}
