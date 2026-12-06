import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export type FieldType = 'text' | 'number' | 'date' | 'dropdown' | 'multiselect' | 'boolean' | 'url';
export type Resource  = 'Employee' | 'Department' | 'LeaveRequest';

export interface CreateCustomFieldDto {
  resource:    Resource;
  label:       string;
  fieldType:   FieldType;
  options?:    string[];
  placeholder?: string;
  isRequired?: boolean;
  showInList?: boolean;
  showInExport?: boolean;
  sortOrder?:  number;
}

@Injectable()
export class CustomFieldsService {
  constructor(private prisma: PrismaService) {}

  private toKey(label: string): string {
    return 'cf_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  // ── Field Definitions ─────────────────────────────────────────────────────

  async getFields(orgId: string, resource?: Resource) {
    return this.prisma.customField.findMany({
      where: { orgId, ...(resource ? { resource } : {}), isActive: true },
      orderBy: [{ resource: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async createField(orgId: string, dto: CreateCustomFieldDto) {
    const fieldKey = this.toKey(dto.label);

    const existing = await this.prisma.customField.findUnique({
      where: { orgId_resource_fieldKey: { orgId, resource: dto.resource, fieldKey } },
    });
    if (existing) throw new ConflictException(`A field with key "${fieldKey}" already exists for ${dto.resource}`);

    if (['dropdown','multiselect'].includes(dto.fieldType) && (!dto.options?.length)) {
      throw new BadRequestException('Dropdown and multiselect fields require at least one option');
    }

    const count = await this.prisma.customField.count({ where: { orgId, resource: dto.resource } });

    return this.prisma.customField.create({
      data: {
        orgId,
        resource:    dto.resource,
        label:       dto.label,
        fieldKey,
        fieldType:   dto.fieldType,
        options:     dto.options ?? null,
        placeholder: dto.placeholder,
        isRequired:  dto.isRequired ?? false,
        showInList:  dto.showInList ?? false,
        showInExport:dto.showInExport ?? true,
        sortOrder:   dto.sortOrder ?? count,
      },
    });
  }

  async updateField(id: string, orgId: string, dto: Partial<CreateCustomFieldDto> & { isActive?: boolean }) {
    const field = await this.prisma.customField.findFirst({ where: { id, orgId } });
    if (!field) throw new NotFoundException('Custom field not found');

    return this.prisma.customField.update({
      where: { id },
      data: {
        label:       dto.label,
        options:     dto.options,
        placeholder: dto.placeholder,
        isRequired:  dto.isRequired,
        showInList:  dto.showInList,
        showInExport:dto.showInExport,
        sortOrder:   dto.sortOrder,
        isActive:    dto.isActive,
      },
    });
  }

  async deleteField(id: string, orgId: string) {
    const field = await this.prisma.customField.findFirst({ where: { id, orgId } });
    if (!field) throw new NotFoundException('Custom field not found');
    await this.prisma.customField.delete({ where: { id } });
    return { message: `Field "${field.label}" deleted` };
  }

  async reorderFields(orgId: string, resource: Resource, orderedIds: string[]) {
    await Promise.all(
      orderedIds.map((id, idx) =>
        this.prisma.customField.updateMany({
          where: { id, orgId, resource },
          data: { sortOrder: idx },
        })
      )
    );
    return this.getFields(orgId, resource);
  }

  // ── Value Management ──────────────────────────────────────────────────────

  async getEmployeeCustomValues(employeeId: string, orgId: string) {
    const [employee, fields] = await Promise.all([
      this.prisma.employee.findFirst({
        where: { id: employeeId, orgId },
        select: { metadata: true },
      }),
      this.getFields(orgId, 'Employee'),
    ]);
    if (!employee) throw new NotFoundException('Employee not found');

    const metadata = (employee.metadata as Record<string, any>) ?? {};
    return fields.map(f => ({
      ...f,
      value: metadata[f.fieldKey] ?? null,
    }));
  }

  async validateValues(orgId: string, resource: Resource, values: Record<string, any>) {
    const fields = await this.getFields(orgId, resource);
    const fieldKeys = new Set(fields.map(f => f.fieldKey));
    
    const validated: Record<string, any> = {};
    for (const [k, v] of Object.entries(values || {})) {
      if (fieldKeys.has(k)) validated[k] = v;
    }

    // Validate required fields
    for (const f of fields.filter(f => f.isRequired)) {
      const v = validated[f.fieldKey];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) {
        throw new BadRequestException(`Field "${f.label}" is required`);
      }
    }

    // Validate URLs
    for (const f of fields.filter(f => f.fieldType === 'url')) {
      const v = validated[f.fieldKey];
      if (v && typeof v === 'string') {
        const urlRegex = /^(https?:\/\/)?([\w\-]+(\.[\w\-]+)+)([\w.,@?^=%&:\/~+#-]*[\w@?^=%&\/~+#-])?$/;
        if (!urlRegex.test(v)) {
          throw new BadRequestException(`Field "${f.label}" must be a valid URL`);
        }
      }
    }
    return validated;
  }

  async setEmployeeCustomValues(employeeId: string, orgId: string, values: Record<string, any>) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, orgId },
      select: { metadata: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const validated = await this.validateValues(orgId, 'Employee', values);
    const existing = (employee.metadata as Record<string, any>) ?? {};
    const updated  = { ...existing, ...validated };

    return this.prisma.employee.update({
      where: { id: employeeId },
      data: { metadata: updated },
    });
  }
}
