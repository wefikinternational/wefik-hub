import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDesignationDto } from './dto/create-designation.dto';
import { UpdateDesignationDto } from './dto/update-designation.dto';

@Injectable()
export class DesignationsService {
  constructor(private prisma: PrismaService) {}

  async create(orgId: string, { departmentIds, ...dto }: CreateDesignationDto) {
    const existing = await this.prisma.designation.findUnique({
      where: { orgId_name: { orgId, name: dto.name } },
    });
    if (existing) throw new ConflictException('Designation already exists');

    return this.prisma.designation.create({ 
      data: { 
        ...dto, 
        orgId,
        departments: departmentIds?.length ? {
          create: departmentIds.map(id => ({ departmentId: id, orgId }))
        } : undefined
      } 
    });
  }

  async findAll(orgId: string) {
    return this.prisma.designation.findMany({
      where: { orgId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { 
        level: true,
        departments: true,
        _count: { select: { employees: true } } 
      },
    });
  }

  async findOne(id: string, orgId: string) {
    const d = await this.prisma.designation.findFirst({ 
      where: { id, orgId },
      include: { level: true }
    });
    if (!d) throw new NotFoundException('Designation not found');
    return d;
  }

  async update(id: string, orgId: string, { departmentIds, ...dto }: UpdateDesignationDto) {
    await this.findOne(id, orgId);
    const updated = await this.prisma.designation.update({ where: { id }, data: dto });

    if (departmentIds !== undefined) {
      await this.prisma.departmentDesignation.deleteMany({
        where: { designationId: id, orgId }
      });
      if (departmentIds.length > 0) {
        await this.prisma.departmentDesignation.createMany({
          data: departmentIds.map(dId => ({
            designationId: id,
            departmentId: dId,
            orgId
          }))
        });
      }
    }

    return updated;
  }

  async remove(id: string, orgId: string) {
    const d = await this.prisma.designation.findFirst({
      where: { id, orgId },
      include: { _count: { select: { employees: true } } },
    });
    if (!d) throw new NotFoundException('Designation not found');
    if ((d as any)._count.employees > 0) throw new ConflictException('Designation has employees assigned');
    await this.prisma.designation.delete({ where: { id } });
    return { message: 'Designation deleted' };
  }
}
