import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';

export const API_SCOPES = [
  { key: 'employees:read',    label: 'Read Employees',       desc: 'List and view employee profiles' },
  { key: 'employees:write',   label: 'Write Employees',      desc: 'Create and update employees' },
  { key: 'attendance:read',   label: 'Read Attendance',      desc: 'View attendance records' },
  { key: 'attendance:write',  label: 'Write Attendance',     desc: 'Mark, bulk-mark and import attendance' },
  { key: 'leaves:read',       label: 'Read Leaves',          desc: 'View leave requests and balances' },
  { key: 'leaves:write',      label: 'Write Leaves',         desc: 'Apply and approve leaves' },
  { key: 'payroll:read',      label: 'Read Payroll',         desc: 'View payroll records and payslips' },
  { key: 'departments:read',  label: 'Read Departments',     desc: 'List departments and designations' },
  { key: 'reports:read',      label: 'Read Reports',         desc: 'Access reports and analytics' },
];

@Injectable()
export class ApiKeysService {
  constructor(private prisma: PrismaService) {}

  async listKeys(orgId: string) {
    const keys = await this.prisma.apiKey.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, name: true, keyPrefix: true, scopes: true,
        lastUsedAt: true, expiresAt: true, isActive: true, createdAt: true,
      },
    });
    return keys.map(k => ({ ...k, scopes: k.scopes as string[] }));
  }

  async createKey(orgId: string, userId: string, dto: {
    name: string;
    scopes: string[];
    expiresAt?: string;
  }) {
    // Generate: wfk_live_<32 random hex chars>
    const rawKey = `wfk_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawKey.substring(0, 12); // "wfk_live_xxx"
    const keyHash   = await bcrypt.hash(rawKey, 10);

    await this.prisma.apiKey.create({
      data: {
        orgId,
        name:      dto.name,
        keyHash,
        keyPrefix,
        scopes:    dto.scopes as any,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        createdBy: userId,
      },
    });

    // Return the raw key ONCE — never stored again
    return {
      key: rawKey,
      keyPrefix,
      message: 'Copy this key now — it will not be shown again.',
    };
  }

  async revokeKey(id: string, orgId: string) {
    const key = await this.prisma.apiKey.findFirst({ where: { id, orgId } });
    if (!key) throw new NotFoundException('API key not found');
    await this.prisma.apiKey.update({ where: { id }, data: { isActive: false } });
    return { message: `Key "${key.name}" revoked` };
  }

  async deleteKey(id: string, orgId: string) {
    const key = await this.prisma.apiKey.findFirst({ where: { id, orgId } });
    if (!key) throw new NotFoundException('API key not found');
    await this.prisma.apiKey.delete({ where: { id } });
    return { message: `Key "${key.name}" deleted` };
  }

  async validateKey(rawKey: string): Promise<{ orgId: string; scopes: string[] } | null> {
    // Find by prefix for efficiency, then verify hash
    const prefix = rawKey.substring(0, 12);
    const keys = await this.prisma.apiKey.findMany({
      where: { keyPrefix: prefix, isActive: true },
    });

    for (const key of keys) {
      // Check expiry
      if (key.expiresAt && key.expiresAt < new Date()) continue;

      const valid = await bcrypt.compare(rawKey, key.keyHash);
      if (valid) {
        // Update last used
        await this.prisma.apiKey.update({
          where: { id: key.id },
          data: { lastUsedAt: new Date() },
        }).catch(() => {});
        return { orgId: key.orgId, scopes: key.scopes as string[] };
      }
    }
    return null;
  }

  getScopes() {
    return API_SCOPES;
  }
}
