import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditEntry {
  orgId?:       string | null;
  userId:       string;
  userEmail:    string;
  userRole:     string;
  action:       AuditAction;
  entity:       AuditEntity;
  entityId?:    string;
  entityLabel?: string;
  oldValues?:   Record<string, any> | null;
  newValues?:   Record<string, any> | null;
  ipAddress?:   string;
  userAgent?:   string;
  metadata?:    Record<string, any>;
}

export type AuditAction =
  | 'CREATE' | 'UPDATE' | 'DELETE'
  | 'LOGIN' | 'LOGOUT' | 'LOGIN_FAILED'
  | 'APPROVE' | 'REJECT'
  | 'RUN_PAYROLL' | 'MARK_PAID' | 'MARK_UNPAID'
  | 'UPLOAD' | 'EXPORT' | 'JOB_CHANGE'
  | 'PLAN_CHANGED' | 'ORG_CREATED' | 'ORG_SUSPENDED';

export type AuditEntity =
  | 'Employee' | 'Department' | 'Designation'
  | 'Attendance' | 'AttendanceRegularization'
  | 'LeaveRequest' | 'LeavePolicy' | 'LeaveBalance'
  | 'SalaryStructure' | 'SalaryTemplate' | 'SalaryComponent' | 'PayrollRecord' | 'PayrollRun'
  | 'LateDeductionPolicy' | 'MinHoursPolicy' | 'StrictAttendancePolicy' | 'UnapprovedLeavePolicy'
  | 'Organization' | 'User' | 'Shift'
  | 'PfSettings' | 'CompanyProfile' | 'StatutoryConfig'
  | 'Course' | 'LearningPath' | 'AssignmentRule' | 'Enrollment' | 'Quiz' | 'LessonProgress'
  | 'AssignmentSubmission' | 'QuestionBank' | 'Certificate';

/** Strip sensitive fields before storing */
const SENSITIVE_FIELDS = ['password', 'passwordHash', 'token', 'refreshToken', 'secret'];

function sanitize(obj: Record<string, any> | null | undefined): Record<string, any> | null {
  if (!obj) return null;
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_FIELDS.some(f => k.toLowerCase().includes(f))) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      clean[k] = sanitize(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

/** Compute only changed fields between old and new */
function diffValues(oldObj: Record<string, any>, newObj: Record<string, any>) {
  const changed: Record<string, any> = {};
  const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
  for (const key of allKeys) {
    const oldVal = oldObj[key];
    const newVal = newObj[key];
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      changed[key] = newVal;
    }
  }
  return Object.keys(changed).length > 0 ? changed : null;
}

@Injectable()
export class AuditService implements OnModuleInit {
  private readonly logger = new Logger(AuditService.name);

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    try {
      await this.prisma.auditLog.count();
      this.logger.log('AuditLog table ready ✓');
    } catch (e) {
      this.logger.warn(`AuditLog table not ready: ${(e as any)?.message}. Run: make migrate`);
    }
  }

  /** Log an audit event — fire-and-forget, never throws */
  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          orgId:       entry.orgId ?? null,
          userId:      entry.userId,
          userEmail:   entry.userEmail,
          userRole:    entry.userRole,
          action:      entry.action,
          entity:      entry.entity,
          entityId:    entry.entityId ?? null,
          entityLabel: entry.entityLabel ?? null,
          oldValues:   sanitize(entry.oldValues) as any,
          newValues:   sanitize(entry.newValues) as any,
          ipAddress:   entry.ipAddress ?? null,
          userAgent:   entry.userAgent?.slice(0, 200) ?? null,
          metadata:    entry.metadata as any ?? null,
        },
      });
    } catch (e) {
      // Never let audit logging break the actual request
      console.error('[AuditService] Failed to log:', (e as any)?.message, (e as any)?.code);
    }
  }

  /** Fetch audit logs for an org with filters */
  async getOrgLogs(orgId: string, opts: {
    page?: number;
    limit?: number;
    action?: string;
    entity?: string;
    userId?: string;
    from?: string;
    to?: string;
  } = {}) {
    const { page = 1, limit = 50, action, entity, userId, from, to } = opts;
    const skip = (page - 1) * limit;

    const where: any = { orgId };
    if (action)  where.action = action;
    if (entity)  where.entity = entity;
    if (userId)  where.userId = userId;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to)   where.createdAt.lte = new Date(to);
    }

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where, skip, take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  /** Super Admin: all logs across all orgs */
  async getAllLogs(opts: {
    page?: number; limit?: number;
    action?: string; entity?: string; orgId?: string;
  } = {}) {
    const { page = 1, limit = 50, action, entity, orgId } = opts;
    const skip = (page - 1) * limit;
    const where: any = {};
    if (action) where.action = action;
    if (entity) where.entity = entity;
    if (orgId)  where.orgId  = orgId;

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where, skip, take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  /** Get log for a specific entity (e.g. all changes to employee X) */
  /** orgId undefined only for Super Admin; everyone else sees their own org's history. */
  async getEntityHistory(entity: string, entityId: string, orgId?: string) {
    return this.prisma.auditLog.findMany({
      where: { entity, entityId, ...(orgId !== undefined ? { orgId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
