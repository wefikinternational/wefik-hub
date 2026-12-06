import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(private prisma: PrismaService) {}

  async create(orgId: string, dto: CreateDepartmentDto) {
    const existing = await this.prisma.department.findUnique({ where: { orgId_name: { orgId, name: dto.name } } });
    if (existing) throw new ConflictException('Department name already exists');

    return this.prisma.department.create({
      data: { ...dto, orgId },
      include: { employees: { select: { id: true } } },
    });
  }

  async findAll(orgId: string) {
    return this.prisma.department.findMany({
      where: { orgId },
      orderBy: { name: 'asc' },
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
        employees: {
          where: { id: { not: undefined } },
          select: { id: true, firstName: true, lastName: true },
          take: 1,
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async findOne(id: string, orgId: string) {
    const dept = await this.prisma.department.findFirst({
      where: { id, orgId },
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
        employees: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true },
          where: { status: 'ACTIVE' },
          orderBy: { firstName: 'asc' },
        },
      },
    });
    if (!dept) throw new NotFoundException('Department not found');
    return dept;
  }

  async update(id: string, orgId: string, dto: UpdateDepartmentDto) {
    await this.findOne(id, orgId);
    return this.prisma.department.update({
      where: { id },
      data: dto,
      include: { _count: { select: { employees: true } } },
    });
  }

  async remove(id: string, orgId: string) {
    const dept = await this.findOne(id, orgId);
    if ((dept as any)._count.employees > 0) {
      throw new ConflictException('Cannot delete department with active employees');
    }
    await this.prisma.department.delete({ where: { id } });
    return { message: 'Department deleted' };
  }
}
