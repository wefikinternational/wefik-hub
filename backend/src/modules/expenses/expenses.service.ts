import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';
import { CreateExpenseDto, UpdateExpenseStatusDto } from './dto/expenses.dto';
import { Request } from 'express';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly emailService: EmailService
  ) {}

  async createCategory(orgId: string, name: string, description?: string) {
    return this.prisma.expenseCategory.create({
      data: { orgId, name, description }
    });
  }

  async getCategories(orgId: string) {
    return this.prisma.expenseCategory.findMany({ where: { orgId } });
  }

  async deleteCategory(orgId: string, categoryId: string) {
    const expensesCount = await this.prisma.expenseRequest.count({
      where: { categoryId, orgId }
    });
    if (expensesCount > 0) {
      throw new BadRequestException('Cannot delete category because it is being used by existing expenses.');
    }
    
    const result = await this.prisma.expenseCategory.deleteMany({
      where: { id: categoryId, orgId }
    });
    
    if (result.count === 0) throw new NotFoundException('Category not found');
    return { success: true };
  }

  async createExpense(req: Request, dto: CreateExpenseDto) {
    const user = req.user as any;
    if (!user.employeeId) throw new BadRequestException('User is not linked to an employee profile');

    const category = await this.prisma.expenseCategory.findFirst({ where: { id: dto.categoryId, orgId: user.orgId }, select: { id: true } });
    if (!category) throw new BadRequestException('Unknown expense category');

    // A receipt must be a file this org uploaded through /expenses/upload-receipt.
    let receiptUrl: string | undefined;
    if (dto.receiptUrl) {
      const key = receiptKeyFromUrl(dto.receiptUrl);
      if (!key || !key.startsWith(`orgs/${user.orgId}/expenses/`)) throw new BadRequestException('Invalid receipt');
      receiptUrl = receiptPath(key);
    }

    // Fetch employee's current department to snapshot it
    const employee = await this.prisma.employee.findUnique({
      where: { id: user.employeeId },
      select: { departmentId: true, firstName: true, lastName: true }
    });

    const expense = await this.prisma.expenseRequest.create({
      data: {
        orgId: user.orgId,
        employeeId: user.employeeId,
        departmentId: employee?.departmentId,
        categoryId: dto.categoryId,
        amount: dto.amount,
        date: new Date(dto.date),
        description: dto.description,
        receiptUrl,
        status: 'PENDING'
      }
    });

    // Notify HR/Admins
    const admins = await this.prisma.user.findMany({
      where: { orgId: user.orgId, role: { in: ['ORG_ADMIN', 'HR_MANAGER'] }, active: true }
    });
    
    for (const admin of admins) {
      await this.notifications.createNotification({
        orgId: user.orgId,
        recipientId: admin.id,
        title: 'New expense claim',
        message: `${employee?.firstName ?? 'Somebody'} ${employee?.lastName ?? ''} claims ₹${dto.amount}.`,
        ask: true,
        type: 'EXPENSE_REQUEST',
        link: '/expenses/approvals'
      }).catch(e => console.error(e));
    }

    return expense;
  }

  /**
   * Receipts are private: HR/Admin see any receipt in their org, others only the
   * receipts of their own claims or of claims by people who report to them.
   */
  async canViewReceipt(user: any, key: string): Promise<boolean> {
    if (!user?.orgId || !key.startsWith(`orgs/${user.orgId}/expenses/`)) return false;
    if (user.isApiKey) return false;
    if (user.role === 'SUPER_ADMIN' || user.role === 'ORG_ADMIN' || user.role === 'HR_MANAGER') return true;
    if (!user.employeeId) return false;
    const hit = await this.prisma.expenseRequest.findFirst({
      where: {
        orgId: user.orgId,
        receiptUrl: { contains: encodeURIComponent(key) },
        OR: [{ employeeId: user.employeeId }, { employee: { reportsToId: user.employeeId } }],
      },
      select: { id: true },
    });
    return !!hit;
  }

  async getMyExpenses(req: Request) {
    const user = req.user as any;
    if (!user.employeeId) throw new BadRequestException('User is not linked to an employee profile');

    return this.prisma.expenseRequest.findMany({
      where: { employeeId: user.employeeId },
      include: { category: true, department: true },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getAllExpenses(req: Request) {
    const user = req.user as any;
    
    const isHR = user.role === 'ORG_ADMIN' || user.role === 'HR_MANAGER';
    const whereClause: any = { orgId: user.orgId };

    if (!isHR) {
      if (user.role === 'REPORTING_MANAGER' && user.employeeId) {
        whereClause.employee = { reportsToId: user.employeeId };
      } else {
        throw new ForbiddenException("You don't have permission to view all expenses");
      }
    }

    return this.prisma.expenseRequest.findMany({
      where: whereClause,
      include: { 
        category: true,
        department: true,
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true, department: { select: { name: true } } } }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async updateExpenseStatus(id: string, req: Request, dto: UpdateExpenseStatusDto) {
    const user = req.user as any;

    const expense = await this.prisma.expenseRequest.findUnique({
      where: { id, orgId: user.orgId },
      include: { employee: { select: { userId: true, firstName: true, reportsToId: true, personalEmail: true, user: { select: { email: true, emailPreferences: true } } } } }
    });

    if (!expense) throw new NotFoundException('Expense request not found');

    const isHR = user.role === 'ORG_ADMIN' || user.role === 'HR_MANAGER';
    const isManager = user.employeeId && expense.employee.reportsToId === user.employeeId;

    if (!isHR && !isManager) {
      throw new ForbiddenException("Only HR, Admin, or the employee's manager can approve/reject expenses");
    }

    if (expense.status !== 'PENDING') throw new BadRequestException('Expense is not pending');

    const updated = await this.prisma.expenseRequest.update({
      where: { id },
      data: {
        status: dto.status,
        rejectionReason: dto.rejectionReason
      }
    });

    // Notify employee
    if (expense.employee.userId) {
      const verb = dto.status === 'APPROVED' ? 'approved' : 'rejected';
      await this.notifications.createNotification({
        orgId: user.orgId,
        recipientId: expense.employee.userId,
        title: `Expense Claim ${dto.status}`,
        message: `Your expense claim for ₹${expense.amount} has been ${verb}.`,
        type: 'EXPENSE_STATUS_UPDATE',
        link: '/expenses/my'
      }).catch(e => console.error(e));

      const prefs: any = expense.employee.user?.emailPreferences || {};
      const sendsExpense = String(prefs.expenses) !== 'false';
      if (sendsExpense) {
        let targetEmails: string[] = [];
        if (prefs.preferredEmail === 'PERSONAL' && expense.employee.personalEmail) {
          targetEmails.push(expense.employee.personalEmail);
        } else if (prefs.preferredEmail === 'BOTH') {
          if (expense.employee.user?.email) targetEmails.push(expense.employee.user.email);
          if (expense.employee.personalEmail) targetEmails.push(expense.employee.personalEmail);
        } else {
          if (expense.employee.user?.email) targetEmails.push(expense.employee.user.email);
        }
        
        targetEmails = [...new Set(targetEmails)];
        const org = await this.prisma.organization.findUnique({ where: { id: user.orgId }, select: { logoUrl: true, name: true } });
        for (const email of targetEmails) {
          this.emailService.sendExpenseEmail({
            to: email,
            employeeName: expense.employee.firstName,
            status: dto.status,
            amount: `₹${expense.amount}`,
            actionUrl: `${process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001'}/expenses/my`,
            logoUrl: org?.logoUrl ?? undefined,
            companyName: org?.name ?? undefined
          }).catch(e => console.error('Failed to send expense email:', e));
        }
      }
    }

    return updated;
  }
}

/** Relative API path for a receipt key (the frontend fetches it with the user's token). */
export function receiptPath(key: string) {
  return `/api/v1/expenses/receipt?key=${encodeURIComponent(key)}`;
}

/** Accepts a bare key or any URL carrying ?key=; returns the decoded key. */
export function receiptKeyFromUrl(url: string): string | null {
  if (!url) return null;
  const m = url.match(/[?&]key=([^&#]+)/);
  let key = url;
  if (m) { try { key = decodeURIComponent(m[1]); } catch { return null; } }
  return /^orgs\/[0-9a-zA-Z-]+\/expenses\/[0-9a-f]{24}\.(png|jpe?g|webp|pdf)$/.test(key) ? key : null;
}
