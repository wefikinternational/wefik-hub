import { monthDateBounds } from '../../common/work-calendar';
import { assertEmployeesInOrg } from '../../common/tenant/tenant.util';
import { Injectable, NotFoundException } from '@nestjs/common';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdatePfSettingsDto } from './dto/pf-settings.dto';
import { UpdateLateDeductionPolicyDto } from './dto/late-deduction.dto';
import { UpdateMinHoursPolicyDto } from './dto/min-hours.dto';
import { UpdateStrictAttendancePolicyDto } from './dto/strict-attendance.dto';
import { UpdateUnapprovedLeavePolicyDto } from './dto/unapproved-leave-policy.dto';
import { RunPayrollDto } from './dto/run-payroll.dto';


@Injectable()
export class PayrollService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
  ) { }

  private roundFinal(n: number) { return Math.round(n * 100) / 100; }

  /** Throws 404 unless every id is an employee of this org. */
  assertEmployeesInOrg(orgId: string, ids: (string | null | undefined)[]) {
    return assertEmployeesInOrg(this.prisma, orgId, ids);
  }

  // ── PF Settings ─────────────────────────────────────────────────────────────

  async getPfSettings(employeeId: string) {
    const s = await this.prisma.employeePfSettings.findUnique({ where: { employeeId } });
    if (s) return s;

    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        salaryStructure: {
          select: { pfEmployee: true, esiEmployee: true, template: { select: { pfEnabled: true, esiEnabled: true } } },
        },
      },
    });

    const hasPf = (emp?.salaryStructure?.pfEmployee ?? 0) > 0 || (emp?.salaryStructure?.template?.pfEnabled ?? false);
    const hasEsi = (emp?.salaryStructure?.esiEmployee ?? 0) > 0 || (emp?.salaryStructure?.template?.esiEnabled ?? false);

    return { employeeId, pfOptIn: hasPf, esiOptIn: hasEsi, vpfAmount: 0, pfAccountNumber: null, uanNumber: null, esiNumber: null };
  }

  async updatePfSettings(employeeId: string, orgId: string, dto: UpdatePfSettingsDto) {
    return this.prisma.employeePfSettings.upsert({
      where: { employeeId },
      update: dto,
      create: { employeeId, orgId, ...dto },
    });
  }

  async getBulkPfSettings(orgId: string) {
    const employees = await this.prisma.employee.findMany({
      where: { orgId, status: { in: ['ACTIVE', 'ON_NOTICE', 'ON_LEAVE'] } },
      select: {
        id: true, firstName: true, lastName: true, employeeCode: true,
        profilePhoto: true,
        department: { select: { name: true } },
        pfSettings: true,
        salaryStructure: {
          select: {
            grossSalary: true,
            pfEmployee: true,
            esiEmployee: true,
            template: { select: { pfEnabled: true, esiEnabled: true } },
          },
        },
      },
      orderBy: { firstName: 'asc' },
    });

    return employees.map(e => {
      const hasPfInStructure = (e.salaryStructure?.pfEmployee ?? 0) > 0 || (e.salaryStructure?.template?.pfEnabled ?? false);
      const hasEsiInStructure = (e.salaryStructure?.esiEmployee ?? 0) > 0 || (e.salaryStructure?.template?.esiEnabled ?? false);

      const pfOptIn = e.pfSettings ? e.pfSettings.pfOptIn : hasPfInStructure;
      const esiOptIn = e.pfSettings ? e.pfSettings.esiOptIn : hasEsiInStructure;

      return {
        ...e,
        grossSalary: e.salaryStructure?.grossSalary ?? 0,
        pfSettings: {
          pfOptIn,
          esiOptIn,
          vpfAmount: e.pfSettings?.vpfAmount ?? 0,
          pfAccountNumber: e.pfSettings?.pfAccountNumber ?? null,
          uanNumber: e.pfSettings?.uanNumber ?? null,
          esiNumber: e.pfSettings?.esiNumber ?? null,
        },
        pfMandatory: false,
      };
    });
  }

  // ── Salary Structure ─────────────────────────────────────────────────────────

  async removeSalaryStructure(employeeId: string, orgId: string) {
    const [existingV1, existingV2] = await Promise.all([
      this.prisma.salaryStructure.findUnique({ where: { employeeId } }),
      this.prisma.employeeSalaryAssignment.findUnique({ where: { employeeId } }),
    ]);
    if (!existingV1 && !existingV2) throw new NotFoundException('Salary structure not found');

    // Ensure they belong to same org
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (emp?.orgId !== orgId) throw new NotFoundException('Employee not found in this org');

    if (existingV1) {
      await this.prisma.salaryStructure.delete({ where: { employeeId } });
    }
    if (existingV2) {
      await this.prisma.employeeSalaryAssignment.delete({ where: { employeeId } });
    }
    return { success: true, message: 'Salary structure removed' };
  }

  async getSalaryStructure(employeeId: string) {
    return this.prisma.salaryStructure.findUnique({
      where: { employeeId },
      include: {
        revisions: { orderBy: { createdAt: 'desc' }, take: 10 },
        template: { include: { components: { orderBy: { sortOrder: 'asc' } } } },
        employee: { select: { firstName: true, lastName: true, employeeCode: true } },
      },
    });
  }

  // ── Late Deduction Policy ──────────────────────────────────────────────────

  async getLateDeductionPolicy(orgId: string) {
    try {
      const policy = await this.prisma.lateDeductionPolicy.findUnique({ where: { orgId } });
      return policy ?? {
        orgId, enabled: false,
        graceLateCount: 3, deductionMethod: 'PERCENT_BASIC',
        ratePercent: 1, fixedAmount: 0, halfDayAfterN: 2, maxDeductionPercent: 0,
      };
    } catch {
      return { orgId, enabled: false, graceLateCount: 3, deductionMethod: 'PERCENT_BASIC', ratePercent: 1, fixedAmount: 0, halfDayAfterN: 2, maxDeductionPercent: 0 };
    }
  }

  async upsertLateDeductionPolicy(orgId: string, dto: UpdateLateDeductionPolicyDto) {
    try {
      return await this.prisma.lateDeductionPolicy.upsert({
        where: { orgId },
        update: dto,
        create: { orgId, ...dto },
      });
    } catch {
      throw new Error('Migration not applied yet. Run: npx prisma migrate deploy');
    }
  }

  /** Calculate late deduction amount for one employee in a month */
  calcLateDeduction(lateCount: number, basicSalary: number, policy: any, workingDays?: number): number {
    if (!policy?.enabled || lateCount <= 0) return 0;
    const deductible = Math.max(0, lateCount - (policy.graceLateCount ?? 3));
    if (deductible === 0) return 0;

    let amount = 0;
    if (policy.deductionMethod === 'PERCENT_BASIC') {
      amount = basicSalary * deductible * (policy.ratePercent ?? 1) / 100;
    } else if (policy.deductionMethod === 'PER_LATE_FIXED') {
      amount = deductible * (policy.fixedAmount ?? 0);
    } else if (policy.deductionMethod === 'HALF_DAY_AFTER') {
      // Every N lates beyond grace = 0.5 LOP day
      const halfDays = Math.floor(deductible / (policy.halfDayAfterN ?? 2)) * 0.5;
      // Convert half days to ₹ using per-day rate based on working days (default 26)
      const divisor = (workingDays && workingDays > 0) ? workingDays : 26;
      amount = halfDays * (basicSalary / divisor);
    }

    // Apply cap
    if (policy.maxDeductionPercent > 0) {
      const cap = basicSalary * policy.maxDeductionPercent / 100;
      amount = Math.min(amount, cap);
    }
    return amount;
  }

  // ── Min Hours Policy ──────────────────────────────────────────────────────

  async getMinHoursPolicy(orgId: string) {
    try {
      const policy = await this.prisma.minHoursPolicy.findUnique({ where: { orgId } });
      return policy ?? { orgId, enabled: false, graceHours: 5, useShiftMinHours: true, fixedMonthlyHours: 0 };
    } catch {
      // Table not yet migrated — return safe defaults
      return { orgId, enabled: false, graceHours: 5, useShiftMinHours: true, fixedMonthlyHours: 0 };
    }
  }

  async upsertMinHoursPolicy(orgId: string, dto: UpdateMinHoursPolicyDto) {
    try {
      return await this.prisma.minHoursPolicy.upsert({
        where: { orgId },
        update: dto,
        create: { orgId, ...dto },
      });
    } catch {
      throw new Error('Migration not applied yet. Run: npx prisma migrate deploy');
    }
  }

  // ── Strict Attendance Policy ────────────────────────────────────────────────

  async getStrictAttendancePolicy(orgId: string) {
    try {
      const policy = await this.prisma.strictAttendancePolicy.findUnique({ where: { orgId } });
      return policy ?? { orgId, enabled: false, absentThreshold: 3.5, halfDayThreshold: 7.0 };
    } catch {
      return { orgId, enabled: false, absentThreshold: 3.5, halfDayThreshold: 7.0 };
    }
  }

  async upsertStrictAttendancePolicy(orgId: string, dto: UpdateStrictAttendancePolicyDto) {
    return this.prisma.strictAttendancePolicy.upsert({
      where: { orgId },
      create: { orgId, ...dto },
      update: { ...dto },
    });
  }

  async getUnapprovedLeavePolicy(orgId: string) {
    let policy = await this.prisma.unapprovedLeavePolicy.findUnique({ where: { orgId } });
    if (!policy) {
      policy = await this.prisma.unapprovedLeavePolicy.create({ data: { orgId } });
    }
    return policy;
  }

  async upsertUnapprovedLeavePolicy(orgId: string, dto: UpdateUnapprovedLeavePolicyDto) {
    return this.prisma.unapprovedLeavePolicy.upsert({
      where: { orgId },
      create: { orgId, ...dto },
      update: { ...dto },
    });
  }

  /**
   * Calculate min hours deduction.
   * deductionAmount = shortfallHours × hourlyRate
   * hourlyRate = basic / (workingDays × shiftMinHours)
   */

  async getSalaryRevisions(employeeId: string) {
    const structure = await this.prisma.salaryStructure.findUnique({ where: { employeeId } });
    if (!structure) return [];
    return this.prisma.salaryRevision.findMany({
      where: { structureId: structure.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOrgSalaryList(orgId: string, page = 1, limit = 1000) {
    const skip = (page - 1) * limit;

    const [v2Assignments, v1Structures] = await Promise.all([
      this.prisma.employeeSalaryAssignment.findMany({
        where: { employee: { orgId } },
        include: {
          template: { select: { id: true, name: true, templateType: true } },
          currentRevision: {
            include: {
              items: { orderBy: { sortOrder: 'asc' } },
            },
          },
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true, status: true,
              profilePhoto: true,
              department: { select: { name: true } },
              designation: { select: { name: true } },
              pfSettings: true,
            },
          },
        },
      }),
      this.prisma.salaryStructure.findMany({
        where: { orgId },
        include: {
          template: { select: { name: true, templateType: true } },
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true, status: true,
              profilePhoto: true,
              department: { select: { name: true } },
              designation: { select: { name: true } },
              pfSettings: true,
            },
          },
        },
      }),
    ]);

    const v2EmployeeIds = new Set(v2Assignments.filter(a => a.currentRevision).map(a => a.employeeId));

    const formattedV2 = v2Assignments
      .filter(a => a.currentRevision)
      .map(a => {
        const rev = a.currentRevision!;
        const items = rev.items || [];
        const earnings = items.filter(i => (i.type as string).toUpperCase() === 'EARNING');
        const grossSalary = earnings.reduce((sum, i) => sum + Number(i.monthlyAmount || 0), 0);

        const basicItem = earnings.find(i => i.code?.toLowerCase().includes('basic') || i.name?.toLowerCase().includes('basic'));
        const basic = basicItem ? Number(basicItem.monthlyAmount) : 0;

        const hraItem = earnings.find(i => i.code?.toLowerCase() === 'hra' || i.name?.toLowerCase().includes('house rent'));
        const hra = hraItem ? Number(hraItem.monthlyAmount) : 0;

        const convItem = earnings.find(i => i.code?.toLowerCase().includes('conveyance') || i.code?.toLowerCase() === 'ca');
        const conveyance = convItem ? Number(convItem.monthlyAmount) : 0;

        const medItem = earnings.find(i => i.code?.toLowerCase().includes('medical') || i.code?.toLowerCase() === 'ma');
        const medicalAllow = medItem ? Number(medItem.monthlyAmount) : 0;

        const specialItem = earnings.find(i => i.code?.toLowerCase().includes('special') || i.code?.toLowerCase() === 'sa');
        const specialAllow = specialItem ? Number(specialItem.monthlyAmount) : 0;

        const otherItem = earnings.find(i => i.code?.toLowerCase().includes('other'));
        const otherAllow = otherItem ? Number(otherItem.monthlyAmount) : 0;

        const pfItem = items.find(i =>
          ((i.type as string).toUpperCase() === 'EMPLOYEE_DEDUCTION' || (i.type as string).toUpperCase() === 'STATUTORY' || (i.type as string).toUpperCase() === 'DEDUCTION') &&
          (i.code?.toLowerCase().includes('pf') || i.name?.toLowerCase().includes('pf')) &&
          !i.code?.toLowerCase().includes('employer') && !i.name?.toLowerCase().includes('employer')
        );
        const pfEmployee = pfItem ? Number(pfItem.monthlyAmount) : 0;

        const esiItem = items.find(i =>
          ((i.type as string).toUpperCase() === 'EMPLOYEE_DEDUCTION' || (i.type as string).toUpperCase() === 'STATUTORY' || (i.type as string).toUpperCase() === 'DEDUCTION') &&
          (i.code?.toLowerCase().includes('esi') || i.name?.toLowerCase().includes('esi')) &&
          !i.code?.toLowerCase().includes('employer') && !i.name?.toLowerCase().includes('employer')
        );
        const esiEmployee = esiItem ? Number(esiItem.monthlyAmount) : 0;

        const ptItem = items.find(i =>
          (i.code?.toLowerCase().includes('prof') || i.code?.toLowerCase().includes('pt') || i.name?.toLowerCase().includes('professional'))
        );
        const profTax = ptItem ? Number(ptItem.monthlyAmount) : 0;

        const tdsItem = items.find(i =>
          (i.code?.toLowerCase().includes('tds') || i.name?.toLowerCase().includes('tax deducted'))
        );
        const tds = tdsItem ? Number(tdsItem.monthlyAmount) : 0;

        return {
          id: a.id,
          employeeId: a.employeeId,
          templateId: a.templateId,
          basic,
          hra,
          conveyance,
          medicalAllow,
          specialAllow,
          otherAllow,
          grossSalary,
          pfEmployee,
          esiEmployee,
          profTax,
          tds,
          ctcAnnual: Number(rev.annualCtc || 0),
          effectiveFrom: rev.effectiveFrom || a.effectiveFrom,
          template: a.template ? { name: a.template.name } : null,
          employee: a.employee,
          isV2: true,
        };
      });

    // Only include V1 records for employees who don't have a V2 assignment yet
    const remainingV1 = v1Structures.filter(s => !v2EmployeeIds.has(s.employeeId));

    const combined = [...formattedV2, ...remainingV1].sort((a, b) =>
      (a.employee?.firstName || '').localeCompare(b.employee?.firstName || '')
    );

    const paginated = combined.slice(skip, skip + limit);
    return {
      data: paginated,
      meta: {
        total: combined.length,
        page,
        limit,
        totalPages: Math.ceil(combined.length / limit) || 1,
      },
    };
  }

  // ── Payroll Run ──────────────────────────────────────────────────────────────

  async preCheckPayroll(orgId: string, dto: RunPayrollDto) {
    const { month, year, employeeIds } = dto;
    const { from, to } = monthDateBounds(year, month);

    const whereIds = employeeIds?.length ? { in: employeeIds } : undefined;

    // 1. Attendance Check (Pending Regularizations & Anomalies)
    const pendingRegularizations = await this.prisma.regularizationRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', attendance: { date: { gte: from, lte: to } } }
    });

    const attendances = await this.prisma.attendance.findMany({
      where: { orgId, employeeId: whereIds, date: { gte: from, lte: to } },
      select: { employeeId: true, date: true, lateMark: true, status: true }
    });

    const approvedLeaves = await this.prisma.leaveRequest.findMany({
      where: { orgId, employeeId: whereIds, status: 'APPROVED', fromDate: { lte: to }, toDate: { gte: from } }
    });

    let lateCount = 0;
    let presentOnLeaveCount = 0;

    attendances.forEach(a => {
      if (a.lateMark) lateCount++;
      if (a.status === 'PRESENT' || a.status === 'HALF_DAY') {
        const hasLeave = approvedLeaves.some(l => 
          l.employeeId === a.employeeId && 
          a.date.getTime() >= l.fromDate.getTime() && 
          a.date.getTime() <= l.toDate.getTime()
        );
        if (hasLeave) presentOnLeaveCount++;
      }
    });

    const totalAttendanceAnomalies = pendingRegularizations + presentOnLeaveCount;

    // 2. Leaves Check
    const pendingLeaves = await this.prisma.leaveRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', fromDate: { lte: to }, toDate: { gte: from } }
    });

    // 3. Expense Check
    const pendingExpenses = await this.prisma.expenseRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', date: { gte: from, lte: to } }
    });

    // 4. Overtime Check
    const pendingOvertime = await this.prisma.overtimeRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', date: { gte: from, lte: to } }
    });

    let attendanceMessage = 'Attendance synced';
    if (totalAttendanceAnomalies > 0) {
       const parts = [];
       if (pendingRegularizations > 0) parts.push(`${pendingRegularizations} pending regularizations`);
       if (presentOnLeaveCount > 0) parts.push(`${presentOnLeaveCount} present-on-leave`);
       attendanceMessage = `${parts.join(', ')} conflicts`;
    } else if (lateCount > 0) {
       attendanceMessage = `${lateCount} late marks found (Warning)`;
    }

    return {
      attendance: {
        pending: totalAttendanceAnomalies,
        status: totalAttendanceAnomalies > 0 ? 'ERROR' : lateCount > 0 ? 'WARNING' : 'SUCCESS',
        message: attendanceMessage
      },
      leaves: {
        pending: pendingLeaves,
        status: pendingLeaves > 0 ? 'ERROR' : 'SUCCESS',
        message: pendingLeaves > 0 ? `${pendingLeaves} pending leave requests` : 'Leaves approved'
      },
      expenses: {
        pending: pendingExpenses,
        status: pendingExpenses > 0 ? 'ERROR' : 'SUCCESS', // User requested blocking behavior
        message: pendingExpenses > 0 ? `${pendingExpenses} pending expense claims` : 'Expenses verified'
      },
      overtime: {
        pending: pendingOvertime,
        status: pendingOvertime > 0 ? 'WARNING' : 'SUCCESS', // Warning allows bypass
        message: pendingOvertime > 0 ? `${pendingOvertime} pending overtime requests` : 'Overtime verified'
      }
    };
  }

  async getPayrollRecords(orgId: string, month: number, year: number, page = 1, limit = 30) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.payrollRecord.findMany({
        where: { orgId, month, year }, skip, take: limit,
        include: {
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true,
              profilePhoto: true, department: { select: { name: true } },
            },
          },
        },
        orderBy: { employee: { firstName: 'asc' } },
      }),
      this.prisma.payrollRecord.count({ where: { orgId, month, year } }),
    ]);
    const summary = await this.prisma.payrollRecord.aggregate({
      where: { orgId, month, year },
      _sum: { grossEarnings: true, totalDeductions: true, netPay: true },
    });
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      summary: {
        totalGross: this.roundFinal(summary._sum.grossEarnings ?? 0),
        totalDeductions: this.roundFinal(summary._sum.totalDeductions ?? 0),
        totalNet: this.roundFinal(summary._sum.netPay ?? 0),
      },
    };
  }

  async getEmployeePayslip(employeeId: string, month: number, year: number) {
    const record = await this.prisma.payrollRecord.findUnique({
      where: { employeeId_year_month: { employeeId, year, month } },
      include: {
        employee: {
          select: {
            firstName: true, lastName: true, employeeCode: true, email: true, joiningDate: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            org: {
              select: {
                name: true, logoUrl: true, address: true, city: true, state: true,
                country: true, pincode: true, phone: true, email: true, website: true,
                cinNumber: true, gstNumber: true, panNumber: true, epfNumber: true, esiNumber: true,
              },
            },
            pfSettings: true,
          },
        },
      },
    });
    if (!record) throw new NotFoundException('Payslip not found for this period');
    return record;
  }

  async markAsPaid(orgId: string, month: number, year: number, employeeIds?: string[]) {
    const where: any = { orgId, month, year, status: { in: ['CALCULATED', 'APPROVED'] } };
    if (employeeIds?.length) where.employeeId = { in: employeeIds };
    const result = await this.prisma.payrollRecord.updateMany({ where, data: { status: 'PAID', processedAt: new Date() } });

    // Send payslip emails
    try {
      const affectedRecords = await this.prisma.payrollRecord.findMany({
        where: { orgId, month, year, status: 'PAID', processedAt: { not: null } },
        select: { employeeId: true }
      });
      const affectedEmployeeIds = affectedRecords.map(r => r.employeeId);
      
      const employees = await this.prisma.employee.findMany({
        where: { id: { in: affectedEmployeeIds } },
        select: { id: true, firstName: true, personalEmail: true, user: { select: { email: true, emailPreferences: true } } }
      });

      const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { logoUrl: true, name: true } });
      const monthName = new Date(year, month - 1).toLocaleString('default', { month: 'long' });
      const monthStr = `${monthName} ${year}`;
      
      for (const emp of employees) {
        const prefs: any = emp.user?.emailPreferences || {};
        const sendsPayslip = String(prefs.payslips) !== 'false';
        
        if (sendsPayslip) {
          let targetEmails: string[] = [];
          if (prefs.preferredEmail === 'PERSONAL' && emp.personalEmail) {
            targetEmails.push(emp.personalEmail);
          } else if (prefs.preferredEmail === 'BOTH') {
            if (emp.user?.email) targetEmails.push(emp.user.email);
            if (emp.personalEmail) targetEmails.push(emp.personalEmail);
          } else {
            if (emp.user?.email) targetEmails.push(emp.user.email);
          }
          
          targetEmails = [...new Set(targetEmails)];
          
          for (const email of targetEmails) {
            this.emailService.sendPayslipEmail({
              to: email,
              employeeName: emp.firstName,
              month: monthStr,
              actionUrl: `${process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001'}/payroll/my`,
              logoUrl: org?.logoUrl ?? undefined,
              companyName: org?.name ?? undefined
            }).catch(e => console.error('Failed to send payslip email:', e));
          }
        }
      }
    } catch (error) {
      console.error('Error sending payslip emails:', error);
    }

    return { message: `${result.count} payroll${result.count !== 1 ? 's' : ''} marked as paid` };
  }

  async markAsUnpaid(orgId: string, month: number, year: number, employeeIds?: string[]) {
    const where: any = { orgId, month, year, status: 'PAID' };
    if (employeeIds?.length) where.employeeId = { in: employeeIds };
    const result = await this.prisma.payrollRecord.updateMany({ where, data: { status: 'CALCULATED', processedAt: null } });
    return { message: `${result.count} payroll${result.count !== 1 ? 's' : ''} reverted to Calculated` };
  }

  async getMyPayslips(employeeId: string) {
    return this.prisma.payrollRecord.findMany({
      where: { employeeId, status: { in: ['CALCULATED', 'APPROVED', 'PAID'] } },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      take: 24,
    });
  }

  async getPayrollStats(orgId: string, month?: number, year?: number) {
    const now = new Date();
    const y = year || now.getFullYear();
    const m = month || now.getMonth() + 1;

    const [current, ytd, headcount, totalActive] = await Promise.all([
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: y, month: m },
        _sum: { netPay: true, grossEarnings: true, totalDeductions: true },
        _count: { id: true },
      }),
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: y },
        _sum: { netPay: true },
      }),
      // Current employees with a salary: a V2 assignment with a revision, or a not-yet-migrated V1 structure.
      this.prisma.employee.count({
        where: {
          orgId,
          status: { in: ['ACTIVE', 'ON_NOTICE', 'ON_LEAVE'] },
          OR: [{ salaryAssignment: { currentRevisionId: { not: null } } }, { salaryStructure: { isNot: null } }],
        },
      }),
      this.prisma.employee.count({ where: { orgId, status: { in: ['ACTIVE', 'ON_NOTICE', 'ON_LEAVE'] } } }),
    ]);

    return {
      // Current selected month stats
      totalNet: this.roundFinal(current._sum.netPay ?? 0),
      totalGross: this.roundFinal(current._sum.grossEarnings ?? 0),
      totalDeductions: this.roundFinal(current._sum.totalDeductions ?? 0),
      employeesOnPayroll: current._count.id,
      // Year context
      ytdTotal: this.roundFinal(ytd._sum.netPay ?? 0),
      structuresConfigured: headcount,
      activeEmployees: totalActive,
      // Coverage %
      coveragePct: totalActive > 0 ? Math.round((current._count.id / totalActive) * 100) : 0,
    };
  }

}
