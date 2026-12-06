import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateLevelDto } from './dto/create-level.dto';
import { UpdateLevelDto } from './dto/update-level.dto';

@Injectable()
export class LevelsService {
  constructor(private prisma: PrismaService) {}

  async create(orgId: string, dto: CreateLevelDto) {
    const existing = await this.prisma.level.findFirst({
      where: { orgId, OR: [{ name: dto.name }, { code: dto.code }, { rank: dto.rank }] },
    });
    if (existing) throw new ConflictException('Level with this name, code, or rank already exists');

    return this.prisma.level.create({ data: { ...dto, orgId } });
  }

  async findAll(orgId: string) {
    return this.prisma.level.findMany({
      where: { orgId },
      orderBy: { rank: 'asc' },
    });
  }

  async findOne(id: string, orgId: string) {
    const l = await this.prisma.level.findFirst({ where: { id, orgId } });
    if (!l) throw new NotFoundException('Level not found');
    return l;
  }

  async update(id: string, orgId: string, dto: UpdateLevelDto) {
    await this.findOne(id, orgId);
    return this.prisma.level.update({ where: { id }, data: dto });
  }

  async remove(id: string, orgId: string) {
    const l = await this.prisma.level.findFirst({
      where: { id, orgId },
      include: { _count: { select: { designations: true } } },
    });
    if (!l) throw new NotFoundException('Level not found');
    if (l._count.designations > 0) throw new ConflictException('Cannot delete level with associated designations');

    return this.prisma.level.delete({ where: { id } });
  }
}
