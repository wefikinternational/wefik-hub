import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const DEFAULT_CHECKLIST = {
  company_profile:   { label: 'Set up company profile',         done: false },
  departments:       { label: 'Create departments',             done: false },
  designations:      { label: 'Add designations',               done: false },
  shifts:            { label: 'Configure at least one shift',   done: false },
  employees:         { label: 'Add your first employee',        done: false },
  leave_policies:    { label: 'Configure leave policies',       done: false },
  salary_template:   { label: 'Set up a salary template',       done: false },
  first_payroll:     { label: 'Run your first payroll',         done: false },
};

export type ChecklistKey = keyof typeof DEFAULT_CHECKLIST;

@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(private prisma: PrismaService) {}

  /** Seed default data for a new org */
  async seedDefaults(orgId: string): Promise<void> {
    try {
      await Promise.all([
        this.seedDepartments(orgId),
        this.seedDesignations(orgId),
        this.seedShift(orgId),
        this.seedLeavePolicies(orgId),
        this.seedHolidays(orgId),
        this.seedWorkPolicy(orgId),
      ]);

      // Initialize checklist
      await this.prisma.organization.update({
        where: { id: orgId },
        data: { setupChecklist: DEFAULT_CHECKLIST as any },
      });

      this.logger.log(`Default data seeded for org ${orgId}`);
    } catch (e) {
      this.logger.error(`Failed to seed defaults for ${orgId}: ${(e as any).message}`);
    }
  }

  private async seedDepartments(orgId: string) {
    const existing = await this.prisma.department.count({ where: { orgId } });
    if (existing > 0) return;

    await this.prisma.department.createMany({
      data: [
        { name: 'Human Resources', orgId },
        { name: 'Engineering',     orgId },
        { name: 'Finance',         orgId },
        { name: 'Operations',      orgId },
        { name: 'Sales',           orgId },
      ],
    });
  }

  private async seedDesignations(orgId: string) {
    const existing = await this.prisma.designation.count({ where: { orgId } });
    if (existing > 0) return;

    await this.prisma.designation.createMany({
      data: [
        { name: 'Manager',         orgId },
        { name: 'Senior Executive',orgId },
        { name: 'Executive',       orgId },
        { name: 'Team Lead',       orgId },
        { name: 'Intern',          orgId },
      ],
    });
  }

  private async seedShift(orgId: string) {
    const existing = await this.prisma.shiftMaster.count({ where: { orgId } });
    if (existing > 0) return;

    await this.prisma.shiftMaster.create({
      data: {
        orgId,
        name:         'General Shift',
        startTime:    '09:00',
        endTime:      '18:00',
        graceMinutes: 15,
        minHours:     8.5,
        isNight:      false,
        breakMinutes: 30,
      },
    });
  }

  private async seedLeavePolicies(orgId: string) {
    const existing = await this.prisma.leavePolicy.findMany({ where: { orgId } });
    const existingTypes = new Set(existing.map(p => p.leaveType));

    const defaults = [
      { orgId, leaveType: 'Casual Leave',   annualDays: 12, isPaid: true,  carryForward: false, encashable: false },
      { orgId, leaveType: 'Sick Leave',      annualDays: 12, isPaid: true,  carryForward: false, encashable: false },
      { orgId, leaveType: 'Earned Leave',    annualDays: 18, isPaid: true,  carryForward: true,  encashable: true  },
      { orgId, leaveType: 'Maternity Leave', annualDays: 90, isPaid: true,  carryForward: false, encashable: false },
      { orgId, leaveType: 'Paternity Leave', annualDays: 15, isPaid: true,  carryForward: false, encashable: false },
      { orgId, leaveType: 'Unpaid Leave',    annualDays: 365, isPaid: false, carryForward: false, encashable: false },
    ];

    const missing = defaults.filter(d => !existingTypes.has(d.leaveType));
    if (missing.length > 0) {
      await this.prisma.leavePolicy.createMany({ data: missing });
    }
  }

  private async seedHolidays(orgId: string) {
    const existing = await this.prisma.holiday.count({ where: { orgId } });
    if (existing > 0) return;

    const year = new Date().getFullYear();
    await this.prisma.holiday.createMany({
      data: [
        { orgId, name: "New Year's Day",       date: new Date(`${year}-01-01`), restricted: false },
        { orgId, name: 'Republic Day',          date: new Date(`${year}-01-26`), restricted: false },
        { orgId, name: 'Holi',                  date: new Date(`${year}-03-14`), restricted: true  },
        { orgId, name: 'Good Friday',           date: new Date(`${year}-04-18`), restricted: true  },
        { orgId, name: 'Independence Day',      date: new Date(`${year}-08-15`), restricted: false },
        { orgId, name: 'Gandhi Jayanti',        date: new Date(`${year}-10-02`), restricted: false },
        { orgId, name: 'Diwali',                date: new Date(`${year}-10-20`), restricted: false },
        { orgId, name: 'Christmas',             date: new Date(`${year}-12-25`), restricted: false },
      ],
    });
  }

  private async seedWorkPolicy(orgId: string) {
    const existing = await this.prisma.workPolicy.findUnique({ where: { orgId } });
    if (existing) return;

    await this.prisma.workPolicy.create({
      data: {
        orgId,
        preset: 'FIVE_DAY',
        workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        weekendType: 'SATURDAY_SUNDAY',
        offSaturdays: [1, 2, 3, 4, 5],
      },
    });
  }

  /** Mark a checklist step as done */
  async completeStep(orgId: string, step: ChecklistKey): Promise<void> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { setupChecklist: true, setupCompleted: true },
    });
    if (!org || org.setupCompleted) return;

    const checklist = (org.setupChecklist as any) ?? { ...DEFAULT_CHECKLIST };
    if (checklist[step]) checklist[step].done = true;

    const allDone = Object.values(checklist).every((s: any) => s.done);

    await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        setupChecklist: checklist,
        setupCompleted: allDone,
      },
    });
  }

  /** Get checklist progress for an org */
  async getChecklist(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { setupChecklist: true, setupCompleted: true },
    });

    const checklist = (org?.setupChecklist as any) ?? { ...DEFAULT_CHECKLIST };
    const steps = Object.entries(checklist).map(([key, val]: any) => ({
      key, label: val.label, done: val.done,
    }));
    const completed = steps.filter(s => s.done).length;

    return {
      steps,
      completed,
      total: steps.length,
      pct: Math.round(completed / steps.length * 100),
      isComplete: org?.setupCompleted ?? false,
    };
  }
}
