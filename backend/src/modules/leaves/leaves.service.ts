import { monthDateBounds } from "../../common/work-calendar";
import { assertEmployeesInOrg, assertLeavePoliciesInOrg, isHrSide } from "../../common/tenant/tenant.util";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { CreateLeavePolicyDto } from "./dto/leave-policy.dto";
import { ApplyLeaveDto } from "./dto/apply-leave.dto";
import { NotificationsService } from "../notifications/notifications.service";
import { EmailService } from "../email/email.service";
import * as XLSX from "xlsx";
import { ApprovalStatus, Prisma } from "@prisma/client";

export interface LeaveImportRow {
  row: number;
  email: string;
  employeeName: string;
  employeeId?: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
  session: string | null;
  status: string;
  days: number;
  reason: string;
  approvedBy?: string;
  reviewerUserId?: string;
  rejectNote?: string;
  isValid: boolean;
  issues: string[];
  warnings: string[];
  action: "CREATE" | "UPDATE" | "UNCHANGED" | null;
  existingId?: string;
  existingStatus?: string;
  changes: string[];
  keepBalance: boolean;
}

@Injectable()
export class LeavesService {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private notifications: NotificationsService,
    private emailService: EmailService,
  ) {}

  // ── Policies ──────────────────────────────────────────────────────────────

  async createPolicy(orgId: string, dto: CreateLeavePolicyDto) {
    const exists = await this.prisma.leavePolicy.findUnique({
      where: { orgId_leaveType: { orgId, leaveType: dto.leaveType } },
    });
    if (exists) throw new ConflictException("Leave type already exists");
    return this.prisma.leavePolicy.create({ data: { ...dto, orgId } });
  }

  async getPolicies(orgId: string) {
    const defaults = [
      {
        orgId,
        leaveType: "Casual Leave",
        annualDays: 12,
        isPaid: true,
        carryForward: false,
        encashable: false,
      },
      {
        orgId,
        leaveType: "Sick Leave",
        annualDays: 12,
        isPaid: true,
        carryForward: false,
        encashable: false,
      },
      {
        orgId,
        leaveType: "Earned Leave",
        annualDays: 18,
        isPaid: true,
        carryForward: true,
        encashable: true,
      },
      {
        orgId,
        leaveType: "Maternity Leave",
        annualDays: 90,
        isPaid: true,
        carryForward: false,
        encashable: false,
      },
      {
        orgId,
        leaveType: "Paternity Leave",
        annualDays: 15,
        isPaid: true,
        carryForward: false,
        encashable: false,
      },
      {
        orgId,
        leaveType: "Unpaid Leave",
        annualDays: 365,
        isPaid: false,
        carryForward: false,
        encashable: false,
      },
    ];

    const existing = await this.prisma.leavePolicy.findMany({
      where: { orgId },
    });
    if (existing.length === 0) {
      await this.prisma.leavePolicy.createMany({ data: defaults });
    }

    const policies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
      orderBy: { leaveType: "asc" },
    });

    const balancesGrouped = await this.prisma.leaveBalance.groupBy({
      by: ["leaveType"],
      where: { employee: { orgId } },
      _count: { employeeId: true },
    });

    const countMap: Record<string, number> = {};
    balancesGrouped.forEach((b) => {
      countMap[b.leaveType] = b._count.employeeId;
    });

    return policies.map((p) => ({
      ...p,
      allocatedCount: countMap[p.leaveType] || 0,
    }));
  }

  async updatePolicy(
    id: string,
    orgId: string,
    dto: Partial<CreateLeavePolicyDto>,
  ) {
    const p = await this.prisma.leavePolicy.findFirst({ where: { id, orgId } });
    if (!p) throw new NotFoundException("Policy not found");
    return this.prisma.leavePolicy.update({ where: { id }, data: dto });
  }

  async deletePolicy(id: string, orgId: string) {
    const p = await this.prisma.leavePolicy.findFirst({ where: { id, orgId } });
    if (!p) throw new NotFoundException("Policy not found");

    const allocationCount = await this.prisma.leaveBalance.count({
      where: { policyId: id },
    });
    if (allocationCount > 0) {
      throw new BadRequestException(
        "Cannot delete this policy because it is already allocated to one or more employees.",
      );
    }

    return this.prisma.leavePolicy.delete({ where: { id } });
  }

  // ── Balances ──────────────────────────────────────────────────────────────

  async getBalances(employeeIdOrEmail: string, year?: number, scopeOrgId?: string) {
    const y = year || new Date().getFullYear();
    if (!employeeIdOrEmail) return [];

    // 1. Resolve employee by Employee ID, User ID, or Email (inside the caller's org)
    const emp = await this.prisma.employee.findFirst({
      where: {
        ...(scopeOrgId ? { orgId: scopeOrgId } : {}),
        OR: [
          { id: employeeIdOrEmail },
          { userId: employeeIdOrEmail },
          { email: { equals: employeeIdOrEmail, mode: "insensitive" } },
          { personalEmail: { equals: employeeIdOrEmail, mode: "insensitive" } },
        ],
      },
      select: { id: true, orgId: true },
    });

    if (scopeOrgId && !emp) throw new NotFoundException("Employee not found");
    const targetEmpId = emp ? emp.id : employeeIdOrEmail;
    const orgId = emp ? emp.orgId : undefined;

    let balances = await this.prisma.leaveBalance.findMany({
      where: { employeeId: targetEmpId, year: y },
      include: {
        policy: {
          select: {
            leaveType: true,
            annualDays: true,
            isPaid: true,
            encashable: true,
          },
        },
      },
    });

    // 2. If no balances exist for the current year, auto-initialize from org policies.
    // Never for other years: viewing a future year must not grant a full new allowance.
    if (balances.length === 0 && orgId && y === new Date().getFullYear()) {
      const policies = await this.prisma.leavePolicy.findMany({
        where: { orgId },
      });
      for (const policy of policies) {
        if (
          policy.leaveType === "Compensatory Leave" ||
          policy.leaveType === "COMP_OFF"
        )
          continue;
        await this.prisma.leaveBalance
          .upsert({
            where: {
              employeeId_leaveType_year: {
                employeeId: targetEmpId,
                leaveType: policy.leaveType,
                year: y,
              },
            },
            update: {},
            create: {
              employeeId: targetEmpId,
              policyId: policy.id,
              leaveType: policy.leaveType,
              entitled: policy.annualDays,
              used: 0,
              balance: policy.annualDays,
              year: y,
            },
          })
          .catch(() => null);
      }

      balances = await this.prisma.leaveBalance.findMany({
        where: { employeeId: targetEmpId, year: y },
        include: {
          policy: {
            select: {
              leaveType: true,
              annualDays: true,
              isPaid: true,
              encashable: true,
            },
          },
        },
      });
    }

    return balances;
  }

  async allocateBalances(orgId: string, year: number) {
    const policies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
    });
    const employees = await this.prisma.employee.findMany({
      where: { orgId, status: "ACTIVE" },
      select: { id: true },
    });

    let count = 0;
    for (const emp of employees) {
      for (const policy of policies) {
        if (
          policy.leaveType === "Compensatory Leave" ||
          policy.leaveType === "COMP_OFF"
        )
          continue;
        await this.prisma.leaveBalance.upsert({
          where: {
            employeeId_leaveType_year: {
              employeeId: emp.id,
              leaveType: policy.leaveType,
              year,
            },
          },
          update: {},
          create: {
            employeeId: emp.id,
            policyId: policy.id,
            leaveType: policy.leaveType,
            entitled: policy.annualDays,
            used: 0,
            balance: policy.annualDays,
            year,
          },
        });
        count++;
      }
    }

    // Automatically apply carry forward for policies with carryForward enabled
    await this.processCarryForwardForOrg(orgId, year);

    return { message: `Allocated ${count} leave balances for ${year}` };
  }

  async processCarryForwardForOrg(orgId: string, targetYear?: number) {
    const year = targetYear || new Date().getFullYear();
    const prevYear = year - 1;

    const policies = await this.prisma.leavePolicy.findMany({
      where: { orgId, carryForward: true },
    });

    if (policies.length === 0) {
      return {
        message: "No leave policies have carry forward enabled",
        processedCount: 0,
      };
    }

    let processedCount = 0;

    for (const policy of policies) {
      const prevBalances = await this.prisma.leaveBalance.findMany({
        where: { policyId: policy.id, year: prevYear },
      });

      for (const prevBal of prevBalances) {
        const unused = Math.max(0, prevBal.balance);
        if (unused <= 0) continue;

        let carryAmount = unused;
        if (policy.maxCarry && policy.maxCarry > 0) {
          carryAmount = Math.min(unused, policy.maxCarry);
        }

        if (carryAmount <= 0) continue;

        const existingTargetBal = await this.prisma.leaveBalance.findUnique({
          where: {
            employeeId_leaveType_year: {
              employeeId: prevBal.employeeId,
              leaveType: policy.leaveType,
              year,
            },
          },
        });

        // HR set this year's figure by hand: keep it (re-running must not overwrite it).
        if (existingTargetBal?.isManualHRAllocation) continue;

        if (existingTargetBal) {
          const newEntitled = policy.annualDays + carryAmount;
          const newBalance = newEntitled - existingTargetBal.used;
          await this.prisma.leaveBalance.update({
            where: { id: existingTargetBal.id },
            data: { entitled: newEntitled, balance: newBalance },
          });
        } else {
          const newEntitled = policy.annualDays + carryAmount;
          await this.prisma.leaveBalance.create({
            data: {
              employeeId: prevBal.employeeId,
              policyId: policy.id,
              leaveType: policy.leaveType,
              entitled: newEntitled,
              used: 0,
              balance: newEntitled,
              year,
            },
          });
        }
        processedCount++;
      }
    }

    return {
      message: `Successfully processed carry forward for ${processedCount} leave balance(s) for year ${year}`,
      processedCount,
    };
  }

  async processCarryForwardForAllOrgs(targetYear?: number) {
    const orgs = await this.prisma.organization.findMany({
      select: { id: true },
    });
    let totalProcessed = 0;
    for (const org of orgs) {
      const res = await this.processCarryForwardForOrg(org.id, targetYear);
      totalProcessed += res.processedCount;
    }
    return {
      message: `Completed carry forward process across ${orgs.length} organizations`,
      totalProcessed,
    };
  }

  // ── Leave Requests ────────────────────────────────────────────────────────

  private async countWorkingDays(
    from: Date,
    to: Date,
    orgId: string,
  ): Promise<number> {
    const [policy, holidays, specialDays] = await Promise.all([
      this.prisma.workPolicy.findUnique({ where: { orgId } }),
      this.prisma.holiday.findMany({
        where: { orgId, date: { gte: from, lte: to } },
        select: { date: true },
      }),
      this.prisma.specialWorkingDay
        .findMany({
          where: { orgId, date: { gte: from, lte: to } },
          select: { date: true },
        })
        .catch(() => []),
    ]);
    const holidayDates = new Set(
      holidays.map((h) => h.date.toISOString().split("T")[0]),
    );
    const specialDates = new Set(
      specialDays.map((s) => s.date.toISOString().split("T")[0]),
    );

    const daysMap: Record<number, string> = {
      0: "SUNDAY",
      1: "MONDAY",
      2: "TUESDAY",
      3: "WEDNESDAY",
      4: "THURSDAY",
      5: "FRIDAY",
      6: "SATURDAY",
    };

    let count = 0;
    const curr = new Date(from);
    while (curr <= to) {
      const dateStr = curr.toISOString().split("T")[0];
      const dayName = daysMap[curr.getDay()];

      let isWorking = true;
      if (specialDates.has(dateStr)) {
        isWorking = true;
      } else if (holidayDates.has(dateStr)) {
        isWorking = false;
      } else if (policy) {
        if (!policy.workingDays.includes(dayName)) {
          isWorking = false;
        } else if (
          dayName === "SATURDAY" &&
          policy.weekendType === "ALTERNATE_SATURDAY"
        ) {
          const satIndex = Math.ceil(curr.getDate() / 7);
          if (policy.offSaturdays.includes(satIndex)) {
            isWorking = false;
          }
        }
      } else if (curr.getDay() === 0 || curr.getDay() === 6) {
        isWorking = false;
      }

      if (isWorking) count++;
      curr.setDate(curr.getDate() + 1);
    }

    return count;
  }

  async findEmployeeIdByEmail(orgId: string, email: string) {
    const emp = await this.prisma.employee.findFirst({
      where: { orgId, email: { equals: email.trim(), mode: "insensitive" } },
      select: { id: true },
    });
    if (!emp)
      throw new NotFoundException(`Employee with email "${email}" not found`);
    return emp;
  }

  async applyLeave(
    employeeId: string,
    orgId: string,
    dto: ApplyLeaveDto,
    files?: Express.Multer.File[],
  ) {
    await assertEmployeesInOrg(this.prisma, orgId, [employeeId]);
    const from = new Date(dto.fromDate);
    const to = new Date(dto.toDate || dto.fromDate);

    if (isNaN(from.getTime())) {
      throw new BadRequestException(
        "Invalid fromDate format. Expected YYYY-MM-DD",
      );
    }
    if (isNaN(to.getTime())) {
      throw new BadRequestException(
        "Invalid toDate format. Expected YYYY-MM-DD",
      );
    }

    from.setUTCHours(0, 0, 0, 0);
    to.setUTCHours(0, 0, 0, 0);

    if (to < from) {
      throw new BadRequestException("toDate cannot be earlier than fromDate");
    }

    const workingDaysCount = await this.countWorkingDays(from, to, orgId);
    if (workingDaysCount === 0) {
      throw new BadRequestException(
        "The selected date range contains no working days (weekend off or holiday). Leave cannot be requested on non-working days.",
      );
    }

    const isHalfDay = String(dto.isHalfDay) === "true";
    const days = isHalfDay ? 0.5 : workingDaysCount;
    const year = from.getFullYear();

    // Validate if leaveType policy exists in organization
    const orgPolicies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
      select: { leaveType: true },
    });
    const validLeaveTypes = orgPolicies.map((p) => p.leaveType);

    if (
      !validLeaveTypes.includes(dto.leaveType) &&
      dto.leaveType !== "Compensatory Leave" &&
      dto.leaveType !== "COMP_OFF"
    ) {
      const typeList =
        validLeaveTypes.length > 0
          ? validLeaveTypes.join(", ")
          : "None configured";
      throw new BadRequestException(
        `Invalid leaveType "${dto.leaveType}". Available leave types in your organization: ${typeList}`,
      );
    }

    // Check balance
    if (
      dto.leaveType !== "Compensatory Leave" &&
      dto.leaveType !== "COMP_OFF"
    ) {
      const balance = await this.prisma.leaveBalance.findUnique({
        where: {
          employeeId_leaveType_year: {
            employeeId,
            leaveType: dto.leaveType,
            year,
          },
        },
      });
      if (!balance)
        throw new BadRequestException(
          `No leave balance for ${dto.leaveType} in ${year}. Ask HR to allocate.`,
        );
      if (balance.balance < days)
        throw new BadRequestException(
          `Insufficient balance for ${dto.leaveType}. Available: ${balance.balance} days`,
        );
    }

    // Check overlap
    const overlap = await this.prisma.leaveRequest.findFirst({
      where: {
        employeeId,
        status: { in: ["PENDING", "APPROVED"] },
        OR: [
          {
            fromDate: { lte: to },
            toDate: { gte: from },
            // If applying half day, only conflict if same day + same session (or full day exists)
            ...(dto.isHalfDay
              ? {
                  OR: [
                    { isHalfDay: false }, // full day leave on same date = conflict
                    { session: dto.session ?? "FIRST_HALF" }, // same session = conflict
                  ],
                }
              : {}),
          },
        ],
      },
    });
    if (overlap)
      throw new ConflictException(
        "You already have a leave request overlapping these dates",
      );
    let uploadedFiles: any[] | undefined = undefined;
    if (files && files.length > 0) {
      const uploadPromises = files.map((file) =>
        this.uploadFile(file, orgId, employeeId),
      );
      uploadedFiles = await Promise.all(uploadPromises);
    } else if (dto.files) {
      let parsedFiles = dto.files;
      if (typeof parsedFiles === "string") {
        try {
          parsedFiles = JSON.parse(parsedFiles);
        } catch {}
      }
      if (
        typeof parsedFiles === "string" &&
        (parsedFiles as string).trim().length > 0
      ) {
        parsedFiles = [(parsedFiles as string).trim()];
      }
      if (Array.isArray(parsedFiles) && parsedFiles.length > 0) {
        uploadedFiles = parsedFiles.map((f: any, idx: number) => {
          if (typeof f === "string") {
            return { name: `Attachment ${idx + 1}`, url: f };
          }
          if (typeof f === "object" && f !== null) {
            const url =
              f.url ||
              f.path ||
              f.link ||
              f.uri ||
              f.fileUrl ||
              f.location ||
              f.src ||
              f.href ||
              "";
            const name =
              f.name ||
              f.fileName ||
              f.originalname ||
              f.title ||
              `Attachment ${idx + 1}`;
            return { name, url, size: f.size };
          }
          return f;
        });
      }
    }

    // Attachment links from the client: keep only https links and our own download
    // route for this org. Anything else (e.g. "//host/x", "javascript:") is dropped,
    // because the HR app fetches relative links with the viewer's token.
    if (uploadedFiles) {
      uploadedFiles = uploadedFiles
        .filter((f: any) => f && typeof f.url === "string" && isSafeLeaveAttachmentUrl(f.url, orgId))
        .map((f: any) => ({ name: String(f.name ?? "Attachment").slice(0, 200), url: f.url, size: typeof f.size === "number" ? f.size : undefined }));
      if (!uploadedFiles.length) uploadedFiles = undefined;
    }

    const request = await this.prisma.leaveRequest.create({
      data: {
        employeeId,
        orgId,
        leaveType: dto.leaveType,
        fromDate: from,
        toDate: to,
        days,
        isHalfDay: isHalfDay,
        session: isHalfDay ? (dto.session ?? "FIRST_HALF") : null,
        reason: dto.reason,
        files: uploadedFiles ? (uploadedFiles as any) : undefined,
      },
    });

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        reportsTo: { select: { userId: true } },
        user: { select: { email: true, emailPreferences: true } },
      },
    });

    if (employee) {
      const hrUsers = await this.prisma.user.findMany({
        where: { orgId, role: { in: ["HR_MANAGER", "ORG_ADMIN"] as any } },
        select: { id: true },
      });

      const customRoles = await this.prisma.customRole.findMany({
        where: { orgId },
        include: { userRoles: { select: { userId: true } } },
      });

      const hrCustomUserIds = customRoles
        .filter((cr) => {
          const perms = (cr.permissions as string[]) || [];
          return (
            perms.includes("leaves:manage") ||
            perms.includes("leaves:approve") ||
            cr.name === "HR Manager"
          );
        })
        .flatMap((cr) => cr.userRoles.map((ur) => ur.userId));
      const org = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { logoUrl: true, name: true },
      });

      const notifyUserIds = new Set<string>();
      if (employee.reportsTo?.userId)
        notifyUserIds.add(employee.reportsTo.userId);
      hrUsers.forEach((hr) => notifyUserIds.add(hr.id));
      hrCustomUserIds.forEach((id) => notifyUserIds.add(id));

      const notifyPromises = Array.from(notifyUserIds).map(async (userId) => {
        // Send in-app notification
        await this.notifications
          .createNotification({
            orgId,
            recipientId: userId,
            title: "Leave Application",
            message: `${employee.firstName} ${employee.lastName} has applied for ${days} day(s) leave.`,
            type: "LEAVE_APPLIED",
            link: "/leaves/all-requests",
            ask: true,
            senderId: employee.userId,
          })
          .catch((e) => console.error("Failed to send notification", e));

        // Send email notification to Work Email
        try {
          const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, emailPreferences: true },
          });
          const prefs: any = user?.emailPreferences || {};
          if (user?.email && prefs.leaves !== false) {
            await this.emailService.sendLeaveNotification({
              to: user.email,
              employeeName: `${employee.firstName} ${employee.lastName}`,
              dateStr: `${new Date(from).toLocaleDateString()} to ${new Date(to).toLocaleDateString()}`,
              status: "pending",
              reason: dto.reason || "N/A",
              actionUrl: `${process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3001"}/leaves/all-requests`,
              logoUrl: org?.logoUrl ?? undefined,
              companyName: org?.name ?? undefined,
            });
          }
        } catch (e) {
          console.error("Failed to send leave email notification", e);
        }
      });

      await Promise.all(notifyPromises);

      try {
        const prefs: any = employee.user?.emailPreferences || {};
        let targetEmails: string[] = [];
        if (prefs.preferredEmail === "PERSONAL" && employee.personalEmail) {
          targetEmails.push(employee.personalEmail);
        } else if (prefs.preferredEmail === "BOTH") {
          if (employee.user?.email) targetEmails.push(employee.user.email);
          if (employee.personalEmail) targetEmails.push(employee.personalEmail);
        } else {
          if (employee.user?.email) targetEmails.push(employee.user.email);
        }
        const targetEmail = targetEmails.join(",");

        if (targetEmail && prefs.leaves !== false) {
          await this.emailService.sendLeaveAppliedToEmployee({
            to: targetEmail,
            employeeName: `${employee.firstName} ${employee.lastName}`,
            dateStr: `${new Date(from).toLocaleDateString()} to ${new Date(to).toLocaleDateString()}`,
            status: "pending",
            reason: dto.reason || "N/A",
            actionUrl: `${process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3001"}/leaves/my`,
            logoUrl: org?.logoUrl ?? undefined,
            companyName: org?.name ?? undefined,
          });
        }
      } catch (e) {
        console.error("Failed to send leave applied email to employee", e);
      }
    }

    return request;
  }

  async uploadFile(
    file: Express.Multer.File,
    orgId: string,
    employeeId: string,
  ) {
    if (!file) throw new BadRequestException("No file provided");
    const folder = `leaves/${orgId}/${employeeId}`;
    const stored = await this.storage.upload({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      folder,
    });
    return {
      name: file.originalname,
      url: stored.url || `/api/v1/leaves/download?key=${stored.key}`,
      size: file.size,
    };
  }

  private async enrichLeaveRequestsWithReviewer(requests: any[]) {
    if (!requests || requests.length === 0) return requests;

    const approvedByIds = Array.from(
      new Set(requests.map((r) => r.approvedBy).filter(Boolean) as string[]),
    );

    if (approvedByIds.length === 0) return requests;

    const [users, employees] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          OR: [{ id: { in: approvedByIds } }, { email: { in: approvedByIds } }],
        },
        select: {
          id: true,
          email: true,
          employee: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.employee.findMany({
        where: {
          OR: [
            { id: { in: approvedByIds } },
            { email: { in: approvedByIds } },
            { userId: { in: approvedByIds } },
          ],
        },
        select: {
          id: true,
          userId: true,
          email: true,
          firstName: true,
          lastName: true,
        },
      }),
    ]);

    const reviewerMap = new Map<string, { name: string; email: string }>();

    users.forEach((u) => {
      const name = u.employee
        ? `${u.employee.firstName} ${u.employee.lastName}`
        : u.email;
      reviewerMap.set(u.id, { name, email: u.email });
      if (u.email)
        reviewerMap.set(u.email.toLowerCase(), { name, email: u.email });
    });

    employees.forEach((e) => {
      const name = `${e.firstName} ${e.lastName}`;
      const email = e.email;
      if (e.id) reviewerMap.set(e.id, { name, email });
      if (e.userId) reviewerMap.set(e.userId, { name, email });
      if (email) reviewerMap.set(email.toLowerCase(), { name, email });
    });

    return requests.map((r) => {
      if (!r.approvedBy) return r;
      const key = r.approvedBy;
      const reviewerInfo =
        reviewerMap.get(key) || reviewerMap.get(key.toLowerCase());

      const reviewerName = reviewerInfo
        ? reviewerInfo.name
        : r.approvedBy.includes("@")
          ? r.approvedBy
          : r.approvedBy;
      const reviewerEmail = reviewerInfo
        ? reviewerInfo.email
        : r.approvedBy.includes("@")
          ? r.approvedBy
          : undefined;

      return {
        ...r,
        reviewerName,
        reviewerEmail,
        approvedByUser: reviewerInfo || {
          name: reviewerName,
          email: reviewerEmail,
        },
      };
    });
  }

  async getLeaveRequests(
    orgId: string,
    status?: string,
    employeeId?: string,
    reportsToId?: string,
    page = 1,
    limit = 20,
  ) {
    const skip = (page - 1) * limit;
    const where: any = { orgId };
    if (status) where.status = status;
    if (employeeId) where.employeeId = employeeId;
    if (reportsToId) where.employee = { reportsToId };

    const [data, total] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              profilePhoto: true,
              department: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.leaveRequest.count({ where }),
    ]);

    const enrichedData = await this.enrichLeaveRequestsWithReviewer(data);
    return {
      data: enrichedData,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getMyLeaves(employeeIdOrEmail: string, orgId?: string, year?: number) {
    const y = year || new Date().getFullYear();
    const start = new Date(y, 0, 1);
    const end = new Date(y, 11, 31);

    // Resolve employee by ID, User ID, or Email (inside the caller's org)
    const emp = await this.prisma.employee.findFirst({
      where: {
        ...(orgId ? { orgId } : {}),
        OR: [
          { id: employeeIdOrEmail },
          { userId: employeeIdOrEmail },
          { email: { equals: employeeIdOrEmail, mode: "insensitive" } },
          { personalEmail: { equals: employeeIdOrEmail, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        orgId: true,
        email: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
      },
    });

    if (orgId && !emp) throw new NotFoundException("Employee not found");
    const targetEmpId = emp ? emp.id : employeeIdOrEmail;
    const targetOrgId = orgId || emp?.orgId;

    const [requests, balances, policies, holidays] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where: {
          employeeId: targetEmpId,
          // Also a leave that runs over New Year, in both years.
          fromDate: { lte: end },
          toDate: { gte: start },
        },
        include: { employee: true },
        orderBy: { createdAt: "desc" },
      }),
      this.getBalances(targetEmpId, y),
      targetOrgId
        ? this.prisma.leavePolicy.findMany({ where: { orgId: targetOrgId } })
        : this.prisma.leavePolicy.findMany(),
      targetOrgId
        ? this.prisma.holiday.findMany({
            where: { orgId: targetOrgId, date: { gte: start, lte: end } },
            orderBy: { date: "asc" },
          })
        : this.prisma.holiday.findMany({
            where: { date: { gte: start, lte: end } },
            orderBy: { date: "asc" },
          }),
    ]);

    const enrichedRequests =
      await this.enrichLeaveRequestsWithReviewer(requests);
    return {
      employeeId: targetEmpId,
      employee: emp,
      requests: enrichedRequests,
      balances,
      policies,
      holidays,
    };
  }

  async resolveLeaveRequestId(
    idOrEmail: string,
    orgId: string,
    emailInput?: string,
    fromDateInput?: string,
  ): Promise<string> {
    const targetEmail =
      emailInput ||
      (idOrEmail && idOrEmail.includes("@") ? idOrEmail : undefined);
    const targetDate = fromDateInput;

    // 1. If it's a UUID, check if leaveRequest exists
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrEmail,
      );
    if (isUuid) {
      const req = await this.prisma.leaveRequest.findFirst({
        where: { id: idOrEmail, orgId },
        select: { id: true },
      });
      if (req) return req.id;
    }

    // 2. Lookup by email and date
    if (targetEmail) {
      const emp = await this.prisma.employee.findFirst({
        where: {
          orgId,
          OR: [
            { user: { email: { equals: targetEmail, mode: "insensitive" } } },
            { email: { equals: targetEmail, mode: "insensitive" } },
            { personalEmail: { equals: targetEmail, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });

      if (!emp) {
        throw new NotFoundException(
          `Employee with email "${targetEmail}" not found in organization`,
        );
      }

      const whereClause: any = {
        employeeId: emp.id,
        orgId,
      };

      if (targetDate) {
        const d = new Date(targetDate);
        if (!isNaN(d.getTime())) {
          const startOfDay = new Date(d);
          startOfDay.setHours(0, 0, 0, 0);
          const endOfDay = new Date(d);
          endOfDay.setHours(23, 59, 59, 999);
          whereClause.fromDate = { gte: startOfDay, lte: endOfDay };
        }
      }

      // Find pending or latest leave request
      const req = await this.prisma.leaveRequest.findFirst({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });

      if (!req) {
        throw new NotFoundException(
          `No leave request found for employee "${targetEmail}"${targetDate ? ` on date ${targetDate}` : ""}`,
        );
      }

      return req.id;
    }

    throw new BadRequestException(
      "Valid leave application ID or employee email (and optional fromDate) required",
    );
  }

  /**
   * Who may act on a leave request: org-wide approvers (Admin/HR, API keys, roles
   * with org-wide leave access) for anyone; team approvers only for their direct
   * reports. Nobody but an Org Admin reviews their own request.
   */
  async assertCanReview(id: string, orgId: string, user: any, perms: string[] = []) {
    const req = await this.prisma.leaveRequest.findFirst({
      where: { id, orgId },
      select: { employeeId: true, employee: { select: { reportsToId: true } } },
    });
    if (!req) throw new NotFoundException("Leave request not found");
    if (user?.isApiKey) return;
    const role = String(user?.role || "");
    if (user?.employeeId && req.employeeId === user.employeeId && role !== "ORG_ADMIN" && role !== "SUPER_ADMIN") {
      throw new ForbiddenException("You cannot review your own leave request");
    }
    const orgWide =
      isHrSide(user) ||
      perms.includes("ADMIN_OVERRIDE") ||
      perms.includes("leaves:view") ||
      perms.includes("leaves:manage");
    if (orgWide) return;
    if (!user?.employeeId || req.employee?.reportsToId !== user.employeeId) {
      throw new ForbiddenException("You can only review leave requests of people who report to you");
    }
  }

  async reviewLeave(
    id: string,
    reviewerId: string,
    orgId: string,
    status: "APPROVED" | "REJECTED",
    rejectNote?: string,
  ) {
    const req = await this.prisma.leaveRequest.findFirst({
      where: { id, orgId },
    });
    if (!req) throw new NotFoundException("Leave request not found");
    if (req.status === "CANCELLED")
      throw new BadRequestException("Request is cancelled");
    if (req.status === status)
      throw new BadRequestException(`Request already ${status.toLowerCase()}`);
    if (!["PENDING", "APPROVED", "REJECTED"].includes(req.status))
      throw new BadRequestException(`A ${req.status.toLowerCase()} request cannot be reviewed`);

    // Approving must not take the balance below zero (comp-off has no balance).
    if (status === "APPROVED" && req.leaveType !== "Compensatory Leave" && req.leaveType !== "COMP_OFF") {
      const bal = await this.prisma.leaveBalance.findFirst({
        where: { employeeId: req.employeeId, leaveType: req.leaveType, year: req.fromDate.getFullYear() },
        select: { balance: true },
      });
      if (!bal || bal.balance < req.days) {
        throw new BadRequestException(
          `Insufficient ${req.leaveType} balance (available: ${bal?.balance ?? 0} day(s), requested: ${req.days}).`,
        );
      }
    }

    // Only one reviewer wins if two act at the same time (no double balance change).
    const claimed = await this.prisma.leaveRequest.updateMany({
      where: { id, orgId, status: req.status },
      data: { status, approvedBy: reviewerId, rejectNote },
    });
    if (claimed.count === 0) throw new BadRequestException("This request was just changed by someone else. Refresh and try again.");
    const updated = await this.prisma.leaveRequest.findUnique({ where: { id } });

    // Handle balance changes
    const year = req.fromDate.getFullYear();
    if (status === "APPROVED" && req.status !== "APPROVED") {
      await this.prisma.leaveBalance.updateMany({
        where: { employeeId: req.employeeId, leaveType: req.leaveType, year },
        data: {
          used: { increment: req.days },
          balance: { decrement: req.days },
        },
      });
    } else if (status === "REJECTED" && req.status === "APPROVED") {
      await this.prisma.leaveBalance.updateMany({
        where: { employeeId: req.employeeId, leaveType: req.leaveType, year },
        data: {
          used: { decrement: req.days },
          balance: { increment: req.days },
        },
      });
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { logoUrl: true, name: true },
    });
    const emp = await this.prisma.employee.findUnique({
      where: { id: req.employeeId },
      select: {
        userId: true,
        profilePhoto: true,
        firstName: true,
        lastName: true,
        personalEmail: true,
        user: { select: { email: true, emailPreferences: true } },
      },
    });
    if (emp?.userId) {
      await this.notifications
        .createNotification({
          orgId,
          recipientId: emp.userId,
          senderId: reviewerId,
          title: `Leave ${status === "APPROVED" ? "Approved" : "Rejected"}`,
          message: `Your leave application for ${req.days} day(s) has been ${status.toLowerCase()}.`,
          type: `LEAVE_${status}`,
          link: "/leaves",
        })
        .catch((e) => console.error("Notification error", e));

      try {
        const prefs: any = emp.user?.emailPreferences || {};
        let targetEmails: string[] = [];
        if (prefs.preferredEmail === "PERSONAL" && emp.personalEmail) {
          targetEmails.push(emp.personalEmail);
        } else if (prefs.preferredEmail === "BOTH") {
          if (emp.user?.email) targetEmails.push(emp.user.email);
          if (emp.personalEmail) targetEmails.push(emp.personalEmail);
        } else {
          if (emp.user?.email) targetEmails.push(emp.user.email);
        }
        const targetEmail = targetEmails.join(",");

        if (targetEmail && prefs.leaves !== false) {
          await this.emailService.sendLeaveReviewedToEmployee({
            to: targetEmail,
            employeeName: `${emp.firstName} ${emp.lastName}`,
            dateStr: `${new Date(req.fromDate).toLocaleDateString()} to ${new Date(req.toDate).toLocaleDateString()}`,
            status,
            reason: req.reason || "N/A",
            actionUrl: `${process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3001"}/leaves`,
            logoUrl: org?.logoUrl ?? undefined,
            companyName: org?.name ?? undefined,
          });
        }
      } catch (e) {
        console.error("Failed to send review email to employee", e);
      }
    }

    return updated;
  }

  async reviewLeavePartial(
    id: string,
    reviewerId: string,
    orgId: string,
    dayStatuses: Record<string, "APPROVED" | "REJECTED" | "PENDING">,
    rejectNote?: string,
  ) {
    const req = await this.prisma.leaveRequest.findFirst({
      where: { id, orgId },
    });
    if (!req) throw new NotFoundException("Leave request not found");
    if (req.status !== "PENDING")
      throw new BadRequestException("Request already reviewed");

    // Calculate approved days
    let approvedDays = 0;
    const start = new Date(req.fromDate);
    const end = new Date(req.toDate);
    const totalDays =
      Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    for (let i = 0; i < totalDays; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dateStr = d.toISOString().split("T")[0];
      if (dayStatuses[dateStr] === "APPROVED") {
        approvedDays += req.isHalfDay ? 0.5 : 1;
      }
    }

    const allStatuses = Object.values(dayStatuses);
    const hasApproved = allStatuses.includes("APPROVED");
    const overallStatus = hasApproved ? "APPROVED" : "REJECTED";

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: overallStatus,
        approvedBy: reviewerId,
        rejectNote,
        dayStatuses: dayStatuses as any,
        days: approvedDays, // Update days so balance logic and cancellation works correctly
      },
    });

    if (overallStatus === "APPROVED" && approvedDays > 0) {
      const year = req.fromDate.getFullYear();
      await this.prisma.leaveBalance.updateMany({
        where: { employeeId: req.employeeId, leaveType: req.leaveType, year },
        data: {
          used: { increment: approvedDays },
          balance: { decrement: approvedDays },
        },
      });
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { logoUrl: true, name: true },
    });
    const emp = await this.prisma.employee.findUnique({
      where: { id: req.employeeId },
      select: {
        userId: true,
        profilePhoto: true,
        firstName: true,
        lastName: true,
        personalEmail: true,
        user: { select: { email: true, emailPreferences: true } },
      },
    });
    if (emp?.userId) {
      await this.notifications
        .createNotification({
          orgId,
          recipientId: emp.userId,
          senderId: reviewerId,
          title: `Leave Partially ${overallStatus === "APPROVED" ? "Approved" : "Rejected"}`,
          message: `Your leave application has been reviewed.`,
          type: `LEAVE_${overallStatus}`,
          link: "/leaves",
        })
        .catch((e) => console.error("Notification error", e));

      try {
        const prefs: any = emp.user?.emailPreferences || {};
        let targetEmails: string[] = [];
        if (prefs.preferredEmail === "PERSONAL" && emp.personalEmail) {
          targetEmails.push(emp.personalEmail);
        } else if (prefs.preferredEmail === "BOTH") {
          if (emp.user?.email) targetEmails.push(emp.user.email);
          if (emp.personalEmail) targetEmails.push(emp.personalEmail);
        } else {
          if (emp.user?.email) targetEmails.push(emp.user.email);
        }
        const targetEmail = targetEmails.join(",");

        if (targetEmail && prefs.leaves !== false) {
          await this.emailService.sendLeaveReviewedToEmployee({
            to: targetEmail,
            employeeName: `${emp.firstName} ${emp.lastName}`,
            dateStr: `${new Date(req.fromDate).toLocaleDateString()} to ${new Date(req.toDate).toLocaleDateString()}`,
            status: overallStatus,
            reason: req.reason || "N/A",
            actionUrl: `${process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3001"}/leaves`,
            logoUrl: org?.logoUrl ?? undefined,
            companyName: org?.name ?? undefined,
          });
        }
      } catch (e) {
        console.error("Failed to send partial review email to employee", e);
      }
    }

    return updated;
  }

  async cancelLeave(id: string, employeeId: string, orgId: string) {
    const req = await this.prisma.leaveRequest.findFirst({
      where: { id, orgId },
    });
    if (!req) throw new NotFoundException("Leave request not found");
    if (req.employeeId !== employeeId)
      throw new BadRequestException("Not your leave request");
    if (!["PENDING", "APPROVED"].includes(req.status))
      throw new BadRequestException("Cannot cancel this request");

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: { status: "CANCELLED" },
    });

    // Restore balance if was approved
    if (req.status === "APPROVED") {
      const year = req.fromDate.getFullYear();
      await this.prisma.leaveBalance.updateMany({
        where: { employeeId: req.employeeId, leaveType: req.leaveType, year },
        data: {
          used: { decrement: req.days },
          balance: { increment: req.days },
        },
      });
    }

    return updated;
  }

  async withdrawLeave(id: string, reviewerId: string, orgId: string) {
    const req = await this.prisma.leaveRequest.findFirst({
      where: { id, orgId },
    });
    if (!req) throw new NotFoundException("Leave request not found");
    if (req.status === "PENDING")
      throw new BadRequestException(
        "Request is still pending; approve or reject it instead",
      );
    if (req.status === "CANCELLED")
      throw new BadRequestException("Request is already cancelled");

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: { status: "CANCELLED", approvedBy: reviewerId },
    });

    // Restore balance if was approved
    if (req.status === "APPROVED") {
      const year = req.fromDate.getFullYear();
      await this.prisma.leaveBalance.updateMany({
        where: { employeeId: req.employeeId, leaveType: req.leaveType, year },
        data: {
          used: { decrement: req.days },
          balance: { increment: req.days },
        },
      });
    }

    return updated;
  }

  // ── Holidays ──────────────────────────────────────────────────────────────

  async getHolidays(orgId: string, year?: number) {
    const y = year || new Date().getFullYear();
    const start = new Date(Date.UTC(y, 0, 1));
    const end = new Date(Date.UTC(y, 11, 31));
    return this.prisma.holiday.findMany({
      where: { orgId, date: { gte: start, lte: end } },
      orderBy: { date: "asc" },
    });
  }

  async addHoliday(
    orgId: string,
    name: string,
    date: string,
    restricted = false,
  ) {
    const d = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);
    name = String(name ?? "").trim().slice(0, 100);
    if (!name || Number.isNaN(+d)) throw new BadRequestException("Give the holiday a name and a date");
    restricted = restricted === true;
    // A day that is now off for everybody no longer uses up somebody's optional holiday.
    if (!restricted) await this.dropOptionalHoliday(orgId, d);
    return this.prisma.holiday.upsert({
      where: { orgId_date: { orgId, date: d } },
      update: { name, restricted },
      create: { orgId, name, date: d, restricted },
    });
  }

  async removeHoliday(id: string, orgId: string) {
    const h = await this.prisma.holiday.findFirst({ where: { id, orgId } });
    if (!h) throw new NotFoundException("Holiday not found");
    await this.dropOptionalHoliday(orgId, h.date);
    await this.prisma.holiday.delete({ where: { id } });
    return { message: "Holiday removed" };
  }

  private dropOptionalHoliday(orgId: string, date: Date) {
    return this.prisma.leaveRequest.deleteMany({ where: { orgId, leaveType: "OPTIONAL_HOLIDAY", fromDate: date, toDate: { gte: new Date(Date.now() - 86_400_000) } } });
  }

  // ── Team Calendar ─────────────────────────────────────────────────────────

  async getTeamCalendar(
    orgId: string,
    month: number,
    year: number,
    reportsToId?: string,
  ) {
    const { from, to } = monthDateBounds(year, month);

    const where: any = {
      orgId,
      status: "APPROVED",
      fromDate: { lte: to },
      toDate: { gte: from },
    };

    if (reportsToId) {
      where.employee = { reportsToId };
    }

    return this.prisma.leaveRequest.findMany({
      where,
      // Everyone can open the calendar: no reasons, files or notes of colleagues.
      select: {
        id: true, employeeId: true, leaveType: true, fromDate: true, toDate: true, days: true, isHalfDay: true, session: true, status: true,
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profilePhoto: true,
          },
        },
      },
      orderBy: { fromDate: "asc" },
    });
  }

  async allocateEmployeeBalances(
    employeeId: string,
    year: number,
    allocations: Array<{
      policyId: string;
      leaveType: string;
      days: number;
      isManualHRAllocation?: boolean;
    }>,
    orgId?: string,
  ) {
    if (orgId) {
      await assertEmployeesInOrg(this.prisma, orgId, [employeeId]);
      await assertLeavePoliciesInOrg(this.prisma, orgId, (allocations || []).map((a) => a.policyId));
    }
    const policyRows = await this.prisma.leavePolicy.findMany({
      where: { id: { in: (allocations || []).map((a) => a.policyId) }, ...(orgId ? { orgId } : {}) },
      select: { id: true, leaveType: true },
    });
    const policyType = new Map(policyRows.map((p) => [p.id, p.leaveType]));
    const results = [];
    for (const a of allocations) {
      if (!Number.isFinite(a.days) || a.days < 0 || a.days > 366) {
        throw new BadRequestException(`Invalid number of days for ${a.leaveType}`);
      }
      // The leave type always comes from the policy, never from the client.
      if (policyType.has(a.policyId)) a.leaveType = policyType.get(a.policyId)!;
      if (a.days === 0) {
        // Removing an allocation must not erase days already taken.
        const existing = await this.prisma.leaveBalance.findUnique({
          where: { employeeId_leaveType_year: { employeeId, leaveType: a.leaveType, year } },
          select: { id: true, used: true },
        });
        if (existing && existing.used > 0) {
          await this.prisma.leaveBalance.update({ where: { id: existing.id }, data: { entitled: 0, balance: 0 } });
        } else if (existing) {
          await this.prisma.leaveBalance.delete({ where: { id: existing.id } });
        }
      } else {
        const b = await this.prisma.leaveBalance.upsert({
          where: {
            employeeId_leaveType_year: {
              employeeId,
              leaveType: a.leaveType,
              year,
            },
          },
          update: {
            entitled: a.days,
            balance: { increment: a.days - 0 }, // will recalc below
          },
          create: {
            employeeId,
            policyId: a.policyId,
            leaveType: a.leaveType,
            entitled: a.days,
            used: 0,
            balance: a.days,
            year,
            isManualHRAllocation: a.isManualHRAllocation || false,
          },
        });
        results.push(b);
      }
    }

    // For upsert updates, recalculate balance = entitled - used
    await Promise.all(
      results.map((b) =>
        this.prisma.leaveBalance.update({
          where: { id: b.id },
          data: {
            balance: Math.max(0, b.entitled - b.used),
            isManualHRAllocation:
              allocations.find((a) => a.policyId === b.policyId)
                ?.isManualHRAllocation || false,
          },
        }),
      ),
    );

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { firstName: true, lastName: true },
    });

    return {
      message: `Leave balances allocated for ${employee?.firstName} ${employee?.lastName}`,
      allocated: results.length,
    };
  }

  async allocateBulkBalances(
    employeeIds: string[],
    year: number,
    allocations: Array<{
      policyId: string;
      leaveType: string;
      days?: number;
      isManualHRAllocation?: boolean;
      allocated?: boolean;
    }>,
    orgId?: string,
  ) {
    if (orgId) {
      await assertEmployeesInOrg(this.prisma, orgId, employeeIds || []);
      await assertLeavePoliciesInOrg(this.prisma, orgId, (allocations || []).map((a) => a.policyId));
    }
    const policies = await this.prisma.leavePolicy.findMany({
      where: { id: { in: allocations.map((a) => a.policyId) } },
    });

    const employees = await this.prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: { id: true, joiningDate: true, firstName: true, lastName: true },
    });

    const results = [];

    for (const emp of employees) {
      for (const alloc of allocations) {
        if (alloc.allocated === false || alloc.days === 0) {
          await this.prisma.leaveBalance.deleteMany({
            where: { employeeId: emp.id, leaveType: alloc.leaveType, year },
          });
          continue;
        }

        let days = alloc.days;

        // Auto pro-rate if days is undefined
        if (days === undefined) {
          const p = policies.find((x) => x.id === alloc.policyId);
          if (!p) continue;

          if (emp.joiningDate) {
            const joined = new Date(emp.joiningDate);
            const joinYear = joined.getFullYear();
            if (joinYear < year) {
              days = p.annualDays;
            } else if (joinYear > year) {
              days = 0;
            } else {
              const yearStart = new Date(year, 0, 1).getTime();
              const yearEnd = new Date(year, 11, 31).getTime();
              const daysInYear =
                Math.round((yearEnd - yearStart) / (1000 * 60 * 60 * 24)) + 1;
              const daysRemaining =
                Math.round(
                  (yearEnd - joined.getTime()) / (1000 * 60 * 60 * 24),
                ) + 1;
              days = Number(
                (
                  (p.annualDays / daysInYear) *
                  Math.max(0, daysRemaining)
                ).toFixed(1),
              );
            }
          } else {
            days = p.annualDays;
          }
        }

        if (days === 0) {
          await this.prisma.leaveBalance.deleteMany({
            where: { employeeId: emp.id, leaveType: alloc.leaveType, year },
          });
          continue;
        }

        const b = await this.prisma.leaveBalance.upsert({
          where: {
            employeeId_leaveType_year: {
              employeeId: emp.id,
              leaveType: alloc.leaveType,
              year,
            },
          },
          update: { entitled: days },
          create: {
            employeeId: emp.id,
            policyId: alloc.policyId,
            leaveType: alloc.leaveType,
            entitled: days,
            used: 0,
            balance: days,
            year,
            isManualHRAllocation: alloc.isManualHRAllocation || false,
          },
        });

        await this.prisma.leaveBalance.update({
          where: { id: b.id },
          data: {
            balance: Math.max(0, b.entitled - b.used),
            isManualHRAllocation: alloc.isManualHRAllocation || false,
          },
        });
        results.push(b);
      }
    }

    return {
      message: `Leave balances allocated for ${employees.length} employee(s)`,
      allocated: results.length,
    };
  }

  private extractPolicyValues(
    row: Record<string, any>,
    headers: string[],
    leaveType: string,
  ) {
    const pName = leaveType.toLowerCase().trim();

    const entitledHeader = headers.find((h) => {
      const l = h.toLowerCase().trim();
      return (
        l === pName ||
        l === `${pName} (entitled)` ||
        l === `${pName} entitled` ||
        l === `${pName} total` ||
        l === `${pName} (total)`
      );
    });

    const usedHeader = headers.find((h) => {
      const l = h.toLowerCase().trim();
      return (
        l === `${pName} (used)` ||
        l === `${pName} used` ||
        l === `${pName} taken` ||
        l === `${pName} (taken)`
      );
    });

    const availableHeader = headers.find((h) => {
      const l = h.toLowerCase().trim();
      return (
        l === `${pName} (available)` ||
        l === `${pName} available` ||
        l === `${pName} (balance)` ||
        l === `${pName} balance` ||
        l === `${pName} remaining` ||
        l === `${pName} (remaining)`
      );
    });

    const rawEntitled =
      entitledHeader !== undefined ? row[entitledHeader] : undefined;
    const rawUsed = usedHeader !== undefined ? row[usedHeader] : undefined;
    const rawAvailable =
      availableHeader !== undefined ? row[availableHeader] : undefined;

    const hasEntitled =
      rawEntitled !== undefined &&
      rawEntitled !== null &&
      String(rawEntitled).trim() !== "";
    const hasUsed =
      rawUsed !== undefined &&
      rawUsed !== null &&
      String(rawUsed).trim() !== "";
    const hasAvailable =
      rawAvailable !== undefined &&
      rawAvailable !== null &&
      String(rawAvailable).trim() !== "";

    if (!hasEntitled && !hasUsed && !hasAvailable) {
      return null;
    }

    const parseRaw = (v: any): number => {
      if (v === undefined || v === null || String(v).trim() === "") return 0;
      const str = String(v).trim();
      const num = Number(str);
      return isNaN(num) ? NaN : num;
    };

    const entitledVal = hasEntitled ? parseRaw(rawEntitled) : undefined;
    const usedVal = hasUsed ? parseRaw(rawUsed) : undefined;
    const availVal = hasAvailable ? parseRaw(rawAvailable) : undefined;

    if (
      (entitledVal !== undefined && isNaN(entitledVal)) ||
      (usedVal !== undefined && isNaN(usedVal)) ||
      (availVal !== undefined && isNaN(availVal))
    ) {
      return { entitled: NaN, used: NaN, balance: NaN, invalidRaw: true };
    }

    if (
      (entitledVal !== undefined && entitledVal < 0) ||
      (usedVal !== undefined && usedVal < 0) ||
      (availVal !== undefined && availVal < 0)
    ) {
      return { entitled: NaN, used: NaN, balance: NaN, negativeVal: true };
    }

    let entitled = 0;
    let used = 0;
    let balance = 0;

    if (hasEntitled && hasUsed) {
      entitled = entitledVal || 0;
      used = usedVal || 0;
      balance = hasAvailable ? availVal || 0 : Math.max(0, entitled - used);
    } else if (hasEntitled && hasAvailable) {
      entitled = entitledVal || 0;
      balance = availVal || 0;
      used = Math.max(0, entitled - balance);
    } else if (hasUsed && hasAvailable) {
      used = usedVal || 0;
      balance = availVal || 0;
      entitled = used + balance;
    } else if (hasEntitled) {
      entitled = entitledVal || 0;
      used = 0;
      balance = entitled;
    } else if (hasAvailable) {
      balance = availVal || 0;
      entitled = balance;
      used = 0;
    }

    return { entitled, used, balance, invalidRaw: false };
  }

  // ── Import Balances from Excel ─────────────────────────────────────────────

  async generateLeaveImportTemplate(orgId: string): Promise<Buffer> {
    const rawPolicies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
      orderBy: { leaveType: "asc" },
    });

    const policies = rawPolicies.filter(
      (p) => !p.leaveType.toLowerCase().includes("compensatory"),
    );

    const leaveTypes = policies.map((p) => p.leaveType);
    const headers = ["Employee Email", "Year", ...leaveTypes];

    const sampleEmployees = await this.prisma.employee.findMany({
      where: { orgId, status: "ACTIVE" },
      take: 2,
      select: { user: { select: { email: true } }, email: true },
    });

    const sampleYear = new Date().getFullYear();
    const rows: any[][] = [headers];

    if (sampleEmployees.length > 0) {
      sampleEmployees.forEach((emp, idx) => {
        const email =
          emp.user?.email || emp.email || `employee${idx + 1}@company.com`;
        const sampleRow = [
          email,
          sampleYear,
          ...policies.map((p) => p.annualDays),
        ];
        rows.push(sampleRow);
      });
    } else {
      rows.push([
        "employee@company.com",
        sampleYear,
        ...policies.map((p) => p.annualDays || 12),
      ]);
    }

    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Leave Allocations");

    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  }

  async previewLeavesFromExcel(
    file: Express.Multer.File,
    orgId: string,
    targetYear?: number,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException("Excel file is required");
    }

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(file.buffer, { type: "buffer" });
    } catch (e) {
      throw new BadRequestException("Invalid Excel file format");
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BadRequestException("Excel sheet is empty");
    }

    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
      defval: "",
    });

    if (!rawRows || rawRows.length === 0) {
      throw new BadRequestException("No data rows found in Excel sheet");
    }

    const rawPolicies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
    });

    const policies = rawPolicies.filter(
      (p) => !p.leaveType.toLowerCase().includes("compensatory"),
    );

    if (policies.length === 0) {
      throw new BadRequestException(
        "No leave policies configured for this organization. Please add leave policies first.",
      );
    }

    const defaultYear = targetYear || new Date().getFullYear();

    const firstRow = rawRows[0];
    const headers = Object.keys(firstRow);

    const emailHeader =
      headers.find((h) => {
        const lower = h.toLowerCase().trim();
        return (
          lower === "email" ||
          lower === "employee email" ||
          lower === "work email" ||
          lower === "workemail" ||
          lower === "employee_email"
        );
      }) || headers.find((h) => h.toLowerCase().includes("email"));

    if (!emailHeader) {
      throw new BadRequestException(
        'Excel file must contain an "Employee Email" column header.',
      );
    }

    const yearHeader = headers.find((h) => h.toLowerCase().trim() === "year");

    const matchedPolicies = policies.filter((p) => {
      const pName = p.leaveType.toLowerCase().trim();
      return headers.some((h) => {
        const lower = h.toLowerCase().trim();
        return lower === pName || lower.startsWith(pName);
      });
    });

    if (matchedPolicies.length === 0) {
      const availableTypes = policies.map((p) => p.leaveType).join(", ");
      throw new BadRequestException(
        `No matching leave type columns found in Excel. Configured leave types: ${availableTypes}`,
      );
    }

    const rowPreviews: Array<{
      row: number;
      email: string;
      employeeId: string | null;
      employeeName: string | null;
      year: number;
      allocations: Array<{
        leaveType: string;
        entitled: number;
        used: number;
        balance: number;
      }>;
      isValid: boolean;
      errors: string[];
    }> = [];

    const seenEmails = new Map<string, number>();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    let validRowsCount = 0;
    let invalidRowsCount = 0;

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = i + 2;
      const rawEmail = String(row[emailHeader] || "")
        .trim()
        .toLowerCase();

      if (!rawEmail) {
        rowPreviews.push({
          row: rowNum,
          email: "(empty)",
          employeeId: null,
          employeeName: null,
          year: defaultYear,
          allocations: [],
          isValid: false,
          errors: ["Employee email is missing or empty"],
        });
        invalidRowsCount++;
        continue;
      }

      const rowErrors: string[] = [];

      if (!emailRegex.test(rawEmail)) {
        rowErrors.push(`Invalid email format "${rawEmail}"`);
      }

      if (seenEmails.has(rawEmail)) {
        rowErrors.push(
          `Duplicate email in Excel sheet (first seen on row ${seenEmails.get(rawEmail)})`,
        );
      } else {
        seenEmails.set(rawEmail, rowNum);
      }

      const employee = await this.prisma.employee.findFirst({
        where: {
          orgId,
          OR: [
            { user: { email: { equals: rawEmail, mode: "insensitive" } } },
            { email: { equals: rawEmail, mode: "insensitive" } },
            { personalEmail: { equals: rawEmail, mode: "insensitive" } },
          ],
        },
        select: { id: true, firstName: true, lastName: true, status: true },
      });

      if (!employee) {
        rowErrors.push(
          `Employee with email "${rawEmail}" not found in organization`,
        );
      } else if (employee.status !== "ACTIVE") {
        rowErrors.push(
          `Employee "${rawEmail}" is marked as ${employee.status}`,
        );
      }

      const rowYear =
        yearHeader && row[yearHeader]
          ? parseInt(String(row[yearHeader]), 10)
          : defaultYear;
      const validYear = isNaN(rowYear) ? defaultYear : rowYear;

      const allocations: Array<{
        leaveType: string;
        entitled: number;
        used: number;
        balance: number;
      }> = [];

      for (const policy of matchedPolicies) {
        const vals = this.extractPolicyValues(row, headers, policy.leaveType);
        if (!vals) continue;

        if (vals.invalidRaw || isNaN(vals.entitled)) {
          rowErrors.push(`Invalid numeric value for ${policy.leaveType}`);
          continue;
        }

        if (vals.negativeVal) {
          rowErrors.push(
            `Negative allocation not allowed for ${policy.leaveType}`,
          );
          continue;
        }

        allocations.push({
          leaveType: policy.leaveType,
          entitled: vals.entitled,
          used: vals.used,
          balance: vals.balance,
        });
      }

      const isValid = rowErrors.length === 0 && !!employee;

      if (isValid) {
        validRowsCount++;
      } else {
        invalidRowsCount++;
      }

      rowPreviews.push({
        row: rowNum,
        email: rawEmail,
        employeeId: employee?.id || null,
        employeeName: employee
          ? `${employee.firstName} ${employee.lastName}`
          : null,
        year: validYear,
        allocations,
        isValid,
        errors: rowErrors,
      });
    }

    const errorList = rowPreviews
      .filter((r) => !r.isValid)
      .map((r) => ({
        row: r.row,
        email: r.email,
        reason:
          r.errors.join("; ") ||
          `Employee with email "${r.email}" not found or invalid`,
      }));

    return {
      success: true,
      total: rowPreviews.length,
      totalRows: rowPreviews.length,
      successCount: validRowsCount,
      validRowsCount,
      invalidRowsCount,
      skipped: invalidRowsCount,
      errors: errorList,
      rows: rowPreviews,
    };
  }

  async importLeavesFromExcel(
    file: Express.Multer.File,
    orgId: string,
    targetYear?: number,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException("Excel file is required");
    }

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(file.buffer, { type: "buffer" });
    } catch (e) {
      throw new BadRequestException("Invalid Excel file format");
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BadRequestException("Excel sheet is empty");
    }

    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
      defval: "",
    });

    if (!rawRows || rawRows.length === 0) {
      throw new BadRequestException("No data rows found in Excel sheet");
    }

    const rawPolicies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
    });

    const policies = rawPolicies.filter(
      (p) => !p.leaveType.toLowerCase().includes("compensatory"),
    );

    if (policies.length === 0) {
      throw new BadRequestException(
        "No leave policies configured for this organization. Please add leave policies first.",
      );
    }

    const defaultYear = targetYear || new Date().getFullYear();

    const firstRow = rawRows[0];
    const headers = Object.keys(firstRow);

    const emailHeader =
      headers.find((h) => {
        const lower = h.toLowerCase().trim();
        return (
          lower === "email" ||
          lower === "employee email" ||
          lower === "work email" ||
          lower === "workemail" ||
          lower === "employee_email"
        );
      }) || headers.find((h) => h.toLowerCase().includes("email"));

    if (!emailHeader) {
      throw new BadRequestException(
        'Excel file must contain an "Employee Email" column header.',
      );
    }

    const yearHeader = headers.find((h) => h.toLowerCase().trim() === "year");

    const matchedPolicies = policies.filter((p) => {
      const pName = p.leaveType.toLowerCase().trim();
      return headers.some((h) => {
        const lower = h.toLowerCase().trim();
        return lower === pName || lower.startsWith(pName);
      });
    });

    if (matchedPolicies.length === 0) {
      const availableTypes = policies.map((p) => p.leaveType).join(", ");
      throw new BadRequestException(
        `No matching leave type columns found in Excel. Configured leave types: ${availableTypes}`,
      );
    }

    const errors: Array<{ row: number; email: string; message: string }> = [];
    let updatedEmployeesCount = 0;
    let totalProcessedRows = 0;

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = i + 2; // Row 1 is header
      const rawEmail = String(row[emailHeader] || "")
        .trim()
        .toLowerCase();

      if (!rawEmail) {
        continue;
      }

      totalProcessedRows++;

      const employee = await this.prisma.employee.findFirst({
        where: {
          orgId,
          OR: [
            { user: { email: { equals: rawEmail, mode: "insensitive" } } },
            { email: { equals: rawEmail, mode: "insensitive" } },
            { personalEmail: { equals: rawEmail, mode: "insensitive" } },
          ],
        },
        select: { id: true, firstName: true, lastName: true },
      });

      if (!employee) {
        errors.push({
          row: rowNum,
          email: rawEmail,
          message: `Employee with email "${rawEmail}" not found in organization`,
        });
        continue;
      }

      const rowYear =
        yearHeader && row[yearHeader]
          ? parseInt(String(row[yearHeader]), 10)
          : defaultYear;
      const validYear = isNaN(rowYear) ? defaultYear : rowYear;

      let updatedForEmp = false;

      for (const policy of matchedPolicies) {
        const vals = this.extractPolicyValues(row, headers, policy.leaveType);
        if (!vals) continue;

        if (isNaN(vals.entitled) || isNaN(vals.used) || isNaN(vals.balance)) {
          errors.push({
            row: rowNum,
            email: rawEmail,
            message: `Invalid numbers for ${policy.leaveType}`,
          });
          continue;
        }

        await this.prisma.leaveBalance.upsert({
          where: {
            employeeId_leaveType_year: {
              employeeId: employee.id,
              leaveType: policy.leaveType,
              year: validYear,
            },
          },
          update: {
            entitled: vals.entitled,
            used: vals.used,
            balance: vals.balance,
            isManualHRAllocation: true,
          },
          create: {
            employeeId: employee.id,
            policyId: policy.id,
            leaveType: policy.leaveType,
            entitled: vals.entitled,
            used: vals.used,
            balance: vals.balance,
            year: validYear,
            isManualHRAllocation: true,
          },
        });

        updatedForEmp = true;
      }

      if (updatedForEmp) {
        updatedEmployeesCount++;
      }
    }

    return {
      success: true,
      processedRows: totalProcessedRows,
      successCount: updatedEmployeesCount,
      errorCount: errors.length,
      errors,
    };
  }

  // ── Import Leave Requests from Excel ────────────────────────────────────────

  private parseExcelDate(val: any): Date | null {
    if (val === null || val === undefined || val === "") return null;
    if (val instanceof Date && !isNaN(val.getTime())) {
      return new Date(
        Date.UTC(val.getFullYear(), val.getMonth(), val.getDate()),
      );
    }
    if (typeof val === "number") {
      const jsDate = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (isNaN(jsDate.getTime())) return null;
      return new Date(
        Date.UTC(
          jsDate.getUTCFullYear(),
          jsDate.getUTCMonth(),
          jsDate.getUTCDate(),
        ),
      );
    }
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (!trimmed) return null;

      const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (isoMatch) {
        const y = parseInt(isoMatch[1], 10);
        const m = parseInt(isoMatch[2], 10);
        const d = parseInt(isoMatch[3], 10);
        const date = new Date(Date.UTC(y, m - 1, d));
        return isNaN(date.getTime()) ? null : date;
      }

      const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
      if (dmyMatch) {
        const d = parseInt(dmyMatch[1], 10);
        const m = parseInt(dmyMatch[2], 10);
        const y = parseInt(dmyMatch[3], 10);
        const date = new Date(Date.UTC(y, m - 1, d));
        return isNaN(date.getTime()) ? null : date;
      }

      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        return new Date(
          Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
        );
      }
    }
    return null;
  }

  private parseExcelBoolean(val: any): boolean {
    if (val === null || val === undefined) return false;
    if (typeof val === "boolean") return val;
    if (typeof val === "number") return val === 1;
    if (typeof val === "string") {
      const s = val.trim().toLowerCase();
      return ["yes", "true", "1", "y", "half", "halfday", "half-day"].includes(
        s,
      );
    }
    return false;
  }

  private parseExcelStatus(val: any): {
    status: ApprovalStatus;
    error?: string;
  } {
    if (val === null || val === undefined || val === "") {
      return { status: ApprovalStatus.PENDING };
    }
    const raw = String(val).trim();
    if (!raw) {
      return { status: ApprovalStatus.PENDING };
    }
    const upper = raw.toUpperCase();
    if (upper === "PENDING") return { status: ApprovalStatus.PENDING };
    if (upper === "APPROVED") return { status: ApprovalStatus.APPROVED };
    if (upper === "REJECTED") return { status: ApprovalStatus.REJECTED };
    if (upper === "CANCELLED" || upper === "CANCELED")
      return { status: ApprovalStatus.CANCELLED };

    return {
      status: ApprovalStatus.PENDING,
      error: `Invalid Status "${raw}". Allowed values are: PENDING, APPROVED, REJECTED, CANCELLED`,
    };
  }

  private parseExcelHalfDayAndSession(
    halfDayVal: any,
    sessionVal: any,
  ): { isHalfDay: boolean; session?: string } {
    const isHalfDay = this.parseExcelBoolean(halfDayVal);
    let session: string | undefined = undefined;
    if (sessionVal) {
      const s = String(sessionVal).trim().toUpperCase();
      if (
        s.includes("FIRST") ||
        s === "FN" ||
        s === "SESSION_1" ||
        s === "S1" ||
        s === "MORNING"
      ) {
        session = "FIRST_HALF";
      } else if (
        s.includes("SECOND") ||
        s === "AN" ||
        s === "SESSION_2" ||
        s === "S2" ||
        s === "AFTERNOON"
      ) {
        session = "SECOND_HALF";
      }
    }
    return { isHalfDay, session };
  }

  async generateLeaveRequestsImportTemplate(orgId: string): Promise<Buffer> {
    const rawPolicies = await this.prisma.leavePolicy.findMany({
      where: { orgId },
      orderBy: { leaveType: "asc" },
    });

    const policies = rawPolicies.filter(
      (p) => !p.leaveType.toLowerCase().includes("compensatory"),
    );

    const sampleEmployees = await this.prisma.employee.findMany({
      where: { orgId, status: "ACTIVE" },
      take: 2,
      select: { user: { select: { email: true } }, email: true },
    });

    const headers = [
      "Employee Email",
      "Leave Type",
      "From Date",
      "To Date",
      "Half Day",
      "Session",
      "Status",
      "Reason",
      "approvedBy/rejectedBy",
      "Reject Note",
    ];

    const todayStr = new Date().toISOString().split("T")[0];
    const leaveTypeSample =
      policies.length > 0 ? policies[0].leaveType : "Casual Leave";

    const rows: any[][] = [headers];

    if (sampleEmployees.length > 0) {
      sampleEmployees.forEach((emp, idx) => {
        const email =
          emp.user?.email || emp.email || `employee${idx + 1}@company.com`;
        const reviewerEmail =
          sampleEmployees[(idx + 1) % sampleEmployees.length]?.user?.email ||
          sampleEmployees[(idx + 1) % sampleEmployees.length]?.email ||
          email;
        const isHalfSample = idx === 1 ? "Yes" : "No";
        const sessionSample = idx === 1 ? "Second Half" : "";
        const statusSample = idx === 0 ? "PENDING" : "APPROVED";
        rows.push([
          email,
          policies[idx % policies.length]?.leaveType || leaveTypeSample,
          todayStr,
          todayStr,
          isHalfSample,
          sessionSample,
          statusSample,
          idx === 0 ? "Personal work" : "Medical appointment",
          reviewerEmail,
          "",
        ]);
      });
    } else {
      rows.push([
        "employee@company.com",
        leaveTypeSample,
        todayStr,
        todayStr,
        "No",
        "",
        "Pending",
        "Family function",
        "manager@company.com",
        "",
      ]);
    }

    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Leave Requests");

    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  }

  /**
   * Same rules as countWorkingDays(), but loads the work policy / holidays /
   * special working days once for the whole file range instead of 3 queries per row.
   */
  private async buildWorkingDayCounter(
    orgId: string,
    rangeFrom: Date,
    rangeTo: Date,
  ) {
    const [policy, holidays, specialDays] = await Promise.all([
      this.prisma.workPolicy.findUnique({ where: { orgId } }),
      this.prisma.holiday.findMany({
        where: { orgId, date: { gte: rangeFrom, lte: rangeTo } },
        select: { date: true },
      }),
      this.prisma.specialWorkingDay
        .findMany({
          where: { orgId, date: { gte: rangeFrom, lte: rangeTo } },
          select: { date: true },
        })
        .catch(() => []),
    ]);
    const holidayDates = new Set(
      holidays.map((h) => h.date.toISOString().split("T")[0]),
    );
    const specialDates = new Set(
      specialDays.map((s) => s.date.toISOString().split("T")[0]),
    );
    const daysMap: Record<number, string> = {
      0: "SUNDAY",
      1: "MONDAY",
      2: "TUESDAY",
      3: "WEDNESDAY",
      4: "THURSDAY",
      5: "FRIDAY",
      6: "SATURDAY",
    };

    return (from: Date, to: Date): number => {
      let count = 0;
      const curr = new Date(from);
      while (curr <= to) {
        const dateStr = curr.toISOString().split("T")[0];
        const dayName = daysMap[curr.getDay()];

        let isWorking = true;
        if (specialDates.has(dateStr)) {
          isWorking = true;
        } else if (holidayDates.has(dateStr)) {
          isWorking = false;
        } else if (policy) {
          if (!policy.workingDays.includes(dayName)) {
            isWorking = false;
          } else if (
            dayName === "SATURDAY" &&
            policy.weekendType === "ALTERNATE_SATURDAY"
          ) {
            const satIndex = Math.ceil(curr.getDate() / 7);
            if (policy.offSaturdays.includes(satIndex)) {
              isWorking = false;
            }
          }
        } else if (curr.getDay() === 0 || curr.getDay() === 6) {
          isWorking = false;
        }

        if (isWorking) count++;
        curr.setDate(curr.getDate() + 1);
      }
      return count;
    };
  }

  /**
   * Parses + validates the leave-requests workbook. Rows that match an existing
   * request (same employee + From + To date) become UPDATE (or UNCHANGED when
   * nothing differs); everything else is CREATE.
   */
  private async analyzeLeaveRequestsExcel(
    file: Express.Multer.File,
    orgId: string,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException("Excel file is required");
    }

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(file.buffer, { type: "buffer" });
    } catch (e) {
      throw new BadRequestException("Invalid Excel file format");
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BadRequestException("Excel sheet is empty");
    }

    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
      defval: "",
    });

    if (!rawRows || rawRows.length === 0) {
      throw new BadRequestException("No data rows found in Excel sheet");
    }
    if (rawRows.length > 5000) {
      throw new BadRequestException(
        "Too many rows. A maximum of 5,000 rows can be imported at once - please split the file.",
      );
    }

    const firstRow = rawRows[0];
    const headers = Object.keys(firstRow);

    const normHeader = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const findHeader = (...candidates: string[]) => {
      // 1) exact name match, in the order of the candidates
      for (const c of candidates) {
        const nc = normHeader(c);
        const exact = headers.find((h) => normHeader(h) === nc);
        if (exact) return exact;
      }
      // 2) loose match (kept for files with slightly different header names)
      return headers.find((h) => {
        const clean = normHeader(h);
        return candidates.some((c) => {
          const cleanCand = normHeader(c);
          return (
            clean === cleanCand ||
            clean.startsWith(cleanCand) ||
            cleanCand.startsWith(clean) ||
            clean.includes(cleanCand)
          );
        });
      });
    };

    const emailHeader = findHeader(
      "email",
      "employeeemail",
      "workemail",
      "useremail",
    );
    const leaveTypeHeader = findHeader(
      "leavetype",
      "leavepolicy",
      "type",
      "policy",
      "leave",
    );
    const fromDateHeader = findHeader("fromdate", "startdate", "from", "start");
    const toDateHeader = findHeader("todate", "enddate", "to", "end");
    const halfDayHeader = findHeader(
      "ishalfday",
      "halfday",
      "halfdayyesno",
      "half",
    );
    const sessionHeader = findHeader(
      "session",
      "halfdaysession",
      "halfsession",
      "halfdaytype",
    );
    const statusHeader = findHeader(
      "status",
      "leavestatus",
      "approvalstatus",
      "requeststatus",
    );
    const reasonHeader = findHeader("reason", "remarks", "note", "comments");
    const approvedByHeader = findHeader(
      "approvedby/rejectedby",
      "approvedbyrejectedby",
      "approvedby",
      "rejectedby",
      "actionby",
      "reviewedby",
      "approved_by",
      "rejected_by",
    );
    const rejectNoteHeader = findHeader(
      "rejectnote",
      "rejectionnote",
      "rejectionreason",
      "reject_note",
      "rejectreason",
    );

    if (!emailHeader || !leaveTypeHeader || !fromDateHeader) {
      throw new BadRequestException(
        'Excel file must contain "Employee Email", "Leave Type", and "From Date" columns.',
      );
    }

    const [employees, users, policies, balances] = await Promise.all([
      this.prisma.employee.findMany({
        where: { orgId },
        select: {
          id: true,
          userId: true,
          email: true,
          firstName: true,
          lastName: true,
          joiningDate: true,
          user: { select: { id: true, email: true } },
        },
      }),
      this.prisma.user.findMany({
        where: { orgId },
        select: { id: true, email: true },
      }),
      this.prisma.leavePolicy.findMany({
        where: { orgId },
      }),
      this.prisma.leaveBalance.findMany({
        where: { employee: { orgId } },
      }),
    ]);

    const employeesMap = new Map<string, any>();
    const usersByEmailMap = new Map<string, string>();

    users.forEach((u) => {
      if (u.email) {
        usersByEmailMap.set(u.email.toLowerCase().trim(), u.id);
      }
    });

    employees.forEach((e) => {
      const email1 = e.email?.toLowerCase().trim();
      const email2 = e.user?.email?.toLowerCase().trim();
      if (email1) {
        employeesMap.set(email1, e);
        if (e.user?.id || e.userId)
          usersByEmailMap.set(email1, e.user?.id || e.userId);
      }
      if (email2) {
        employeesMap.set(email2, e);
        if (e.user?.id || e.userId)
          usersByEmailMap.set(email2, e.user?.id || e.userId);
      }
    });

    const policiesMap = new Map<string, any>();
    policies.forEach((p) => {
      policiesMap.set(p.leaveType.toLowerCase().trim(), p);
    });

    const balancesMap = new Map<string, any>();
    balances.forEach((b) => {
      balancesMap.set(
        `${b.employeeId}_${b.leaveType.toLowerCase().trim()}_${b.year}`,
        b,
      );
    });

    // ── Pass 1: resolve employees and dates so existing requests can be loaded in one query
    const pre = rawRows.map((rowData, idx) => {
      const emailVal = String(rowData[emailHeader] || "").trim();
      const emp: any = emailVal
        ? (employeesMap.get(emailVal.toLowerCase()) ?? null)
        : null;
      const fromDateVal = rowData[fromDateHeader];
      const toDateVal = toDateHeader ? rowData[toDateHeader] : fromDateVal;
      const from = this.parseExcelDate(fromDateVal);
      const to = this.parseExcelDate(toDateVal || fromDateVal);
      return {
        rowData,
        rowNum: idx + 2,
        emailVal,
        emp,
        fromDateVal,
        toDateVal,
        from,
        to,
      };
    });

    const empIds = new Set<string>();
    let minFrom: Date | null = null;
    let maxTo: Date | null = null;
    for (const p of pre) {
      if (p.emp) empIds.add(p.emp.id);
      if (p.from && p.to && p.from <= p.to) {
        if (!minFrom || p.from < minFrom) minFrom = p.from;
        if (!maxTo || p.to > maxTo) maxTo = p.to;
      }
    }

    const existingRequests: any[] =
      empIds.size > 0 && minFrom && maxTo
        ? await this.prisma.leaveRequest.findMany({
            where: {
              orgId,
              employeeId: { in: Array.from(empIds) },
              status: {
                in: [
                  ApprovalStatus.PENDING,
                  ApprovalStatus.APPROVED,
                  ApprovalStatus.REJECTED,
                  ApprovalStatus.CANCELLED,
                ],
              },
              fromDate: { lte: maxTo },
              toDate: { gte: minFrom },
            },
            select: {
              id: true,
              employeeId: true,
              leaveType: true,
              fromDate: true,
              toDate: true,
              days: true,
              isHalfDay: true,
              session: true,
              status: true,
              approvedBy: true,
              reason: true,
              rejectNote: true,
              createdAt: true,
            },
          })
        : [];

    const countWorkingDaysFast =
      minFrom && maxTo
        ? await this.buildWorkingDayCounter(orgId, minFrom, maxTo)
        : null;

    const existingByEmp = new Map<string, any[]>();
    existingRequests.forEach((r) => {
      const list = existingByEmp.get(r.employeeId) || [];
      list.push(r);
      existingByEmp.set(r.employeeId, list);
    });

    const isCompOff = (t: string) =>
      t === "Compensatory Leave" || t === "COMP_OFF";
    const fmtDay = (d: Date) => d.toISOString().split("T")[0];
    const activeStatus = (s: string) => s === "PENDING" || s === "APPROVED";
    const sessionOf = (r: { isHalfDay: boolean; session: string | null }) =>
      r.isHalfDay ? r.session || "FIRST_HALF" : null;
    // two half-day requests on the same date for different sessions do not clash
    const clashes = (
      a: { isHalfDay: boolean; session: string | null },
      b: { isHalfDay: boolean; session: string | null },
    ) => !(a.isHalfDay && b.isHalfDay && sessionOf(a) !== sessionOf(b));

    const claimedExisting = new Set<string>();
    const seenKeys = new Map<string, number>();
    const fileRanges = new Map<
      string,
      Array<{
        from: Date;
        to: Date;
        isHalfDay: boolean;
        session: string | null;
        row: number;
      }>
    >();
    const consumed = new Map<string, number>(); // running balance usage by earlier rows of this file

    const previews: LeaveImportRow[] = [];
    let validCount = 0;
    let invalidCount = 0;
    let createCount = 0;
    let updateCount = 0;
    let unchangedCount = 0;
    let warningCount = 0;

    for (const p of pre) {
      const {
        rowData,
        rowNum,
        emailVal,
        emp,
        fromDateVal,
        toDateVal,
        from,
        to,
      } = p;

      const leaveTypeVal = String(rowData[leaveTypeHeader] || "").trim();
      const halfDayVal = halfDayHeader ? rowData[halfDayHeader] : false;
      const sessionVal = sessionHeader ? rowData[sessionHeader] : "";
      const statusVal = statusHeader ? rowData[statusHeader] : "";
      const reasonVal = reasonHeader
        ? String(rowData[reasonHeader] || "").trim()
        : "";
      const approvedByVal = approvedByHeader
        ? String(rowData[approvedByHeader] || "").trim()
        : "";
      const rejectNoteVal = rejectNoteHeader
        ? String(rowData[rejectNoteHeader] || "").trim()
        : "";

      const issues: string[] = [];
      const warnings: string[] = [];

      if (!emailVal) {
        issues.push("Employee email is required");
      } else if (!emp) {
        issues.push(
          `Employee with email "${emailVal}" not found in organization`,
        );
      }

      let reviewerUserId: string | undefined = undefined;
      if (approvedByVal) {
        reviewerUserId = usersByEmailMap.get(approvedByVal.toLowerCase());
        if (!reviewerUserId) {
          issues.push(
            `Reviewer user with email "${approvedByVal}" not found in organization`,
          );
        }
      }

      let policy: any = null;
      if (!leaveTypeVal) {
        issues.push("Leave type is required");
      } else {
        policy = policiesMap.get(leaveTypeVal.toLowerCase());
        if (
          !policy &&
          leaveTypeVal !== "Compensatory Leave" &&
          leaveTypeVal !== "COMP_OFF"
        ) {
          issues.push(
            `Leave type "${leaveTypeVal}" is not configured for your organization`,
          );
        }
      }
      const leaveTypeName: string = policy ? policy.leaveType : leaveTypeVal;

      const statusResult = this.parseExcelStatus(statusVal);
      if (statusResult.error) {
        issues.push(statusResult.error);
      }
      const status: string = statusResult.status || "PENDING";
      const isActive = activeStatus(status);

      if (!from) {
        issues.push("Invalid From Date format");
      }
      if (!to) {
        issues.push("Invalid To Date format");
      }
      if (from && to && to < from) {
        issues.push("To Date cannot be earlier than From Date");
      }

      const { isHalfDay, session: parsedSession } =
        this.parseExcelHalfDayAndSession(halfDayVal, sessionVal);
      const rawSession = sessionHeader ? String(sessionVal ?? "").trim() : "";
      if (isHalfDay) {
        if (rawSession && !parsedSession) {
          issues.push(
            `Invalid Session "${rawSession}". Use "First Half" or "Second Half"`,
          );
        } else if (!rawSession) {
          warnings.push("Session not given - First Half will be used");
        }
        if (from && to && from.getTime() !== to.getTime()) {
          issues.push(
            "Half day leave must be for a single date (From Date and To Date must be the same)",
          );
        }
      } else if (rawSession) {
        warnings.push('Session is ignored because Half Day is not "Yes"');
      }
      const effSession: string | null = isHalfDay
        ? parsedSession || "FIRST_HALF"
        : null;

      if (approvedByVal && status === "PENDING") {
        warnings.push("Reviewer is ignored for a PENDING request");
      }

      let days = 0;
      let matched: any = null;
      let changes: string[] = [];
      let keepBalance = false;
      const rangeOk = !!(from && to && from <= to);

      // joining-date rule
      if (emp && from && emp.joiningDate && from < emp.joiningDate) {
        issues.push(
          `Leave starts before the employee's joining date (${fmtDay(emp.joiningDate)})`,
        );
      }

      // duplicate rows inside the file
      let duplicateInFile = false;
      if (emp && rangeOk) {
        const key = `${emp.id}|${from!.getTime()}|${to!.getTime()}|${isHalfDay ? effSession : "FULL"}`;
        const firstRow = seenKeys.get(key);
        if (firstRow !== undefined) {
          duplicateInFile = true;
          issues.push(
            `Duplicate of row ${firstRow} in this file (same employee, dates and session)`,
          );
        } else {
          seenKeys.set(key, rowNum);
        }
      }

      if (rangeOk && countWorkingDaysFast) {
        const workingDaysCount = countWorkingDaysFast(from!, to!);
        if (workingDaysCount === 0) {
          issues.push(
            "Selected date range contains no working days (weekends/holidays)",
          );
        } else {
          days = isHalfDay ? 0.5 : workingDaysCount;
        }

        if (from!.getFullYear() !== to!.getFullYear()) {
          warnings.push(
            `Leave spans two years - all ${days} day(s) are counted against ${from!.getFullYear()}`,
          );
        }

        // ── match an existing request (same employee + From + To) → update instead of creating
        if (emp && !duplicateInFile) {
          const same = (existingByEmp.get(emp.id) || []).filter(
            (r) =>
              r.fromDate.getTime() === from!.getTime() &&
              r.toDate.getTime() === to!.getTime() &&
              !claimedExisting.has(r.id),
          );
          const strict = same.filter(
            (r) =>
              r.isHalfDay === isHalfDay &&
              (!isHalfDay || (r.session || "FIRST_HALF") === effSession),
          );
          // only fall back to a lone record of a different shape (full day <-> half day = a correction);
          // never to the other half of the same day
          const pool =
            strict.length > 0
              ? strict
              : same.length === 1 && same[0].isHalfDay !== isHalfDay
                ? same
                : [];
          if (pool.length > 0) {
            const rank = (r: any) =>
              (activeStatus(r.status) ? 2 : 0) +
              (r.leaveType.toLowerCase() === leaveTypeName.toLowerCase()
                ? 1
                : 0);
            matched = [...pool].sort(
              (a, b) =>
                rank(b) - rank(a) ||
                new Date(b.createdAt).getTime() -
                  new Date(a.createdAt).getTime(),
            )[0];
            claimedExisting.add(matched.id);

            // Already approved and staying approved (same type / half-day shape): the leave quota
            // was settled when it was approved - keep its days and do not touch the balance.
            if (
              matched.status === "APPROVED" &&
              status === "APPROVED" &&
              matched.leaveType.toLowerCase() === leaveTypeName.toLowerCase() &&
              matched.isHalfDay === isHalfDay &&
              (!isHalfDay || (matched.session || "FIRST_HALF") === effSession)
            ) {
              keepBalance = true;
              days = matched.days;
            }
          }
        }

        // ── overlap with other requests (only for rows that would be PENDING/APPROVED)
        if (emp && isActive) {
          const mine = { isHalfDay, session: effSession };
          const clash = (existingByEmp.get(emp.id) || []).find(
            (r) =>
              activeStatus(r.status) &&
              (!matched || r.id !== matched.id) &&
              r.fromDate <= to! &&
              r.toDate >= from! &&
              clashes(mine, r),
          );
          if (clash) {
            issues.push(
              `Overlaps an existing ${String(clash.status).toLowerCase()} ${clash.leaveType} request (${fmtDay(clash.fromDate)} to ${fmtDay(clash.toDate)})`,
            );
          } else {
            const inFile = (fileRanges.get(emp.id) || []).find(
              (r) => r.from <= to! && r.to >= from! && clashes(mine, r),
            );
            if (inFile) {
              issues.push(`Overlaps row ${inFile.row} in this file`);
            }
          }
        }

        // ── balance (not needed for REJECTED / CANCELLED rows or compensatory leave)
        const year = from!.getFullYear();
        const balKey = policy
          ? `${emp?.id}_${policy.leaveType.toLowerCase()}_${year}`
          : "";
        if (
          emp &&
          policy &&
          isActive &&
          !keepBalance &&
          !isCompOff(policy.leaveType) &&
          days > 0
        ) {
          const balance = balancesMap.get(balKey);
          if (!balance) {
            issues.push(
              `No leave balance allocated for "${policy.leaveType}" in ${year}`,
            );
          } else {
            const ownRefund =
              matched &&
              matched.status === "APPROVED" &&
              !isCompOff(matched.leaveType) &&
              matched.leaveType.toLowerCase() ===
                policy.leaveType.toLowerCase() &&
              matched.fromDate.getFullYear() === year
                ? matched.days
                : 0;
            const available =
              balance.balance - (consumed.get(balKey) || 0) + ownRefund;
            if (available < days) {
              issues.push(
                `Insufficient leave balance (Available: ${available} days, Requested: ${days} days)`,
              );
            }
          }
        }

        // ── what will change on an existing request
        if (matched) {
          if (matched.leaveType !== leaveTypeName)
            changes.push(`Leave type: ${matched.leaveType} → ${leaveTypeName}`);
          if (matched.status !== status)
            changes.push(`Status: ${matched.status} → ${status}`);
          if (matched.days !== days)
            changes.push(`Days: ${matched.days} → ${days}`);
          if (
            matched.isHalfDay !== isHalfDay ||
            (isHalfDay && (matched.session || "FIRST_HALF") !== effSession)
          )
            changes.push("Half day / session");
          if (reasonVal && reasonVal !== (matched.reason || ""))
            changes.push("Reason");
          if (rejectNoteVal && rejectNoteVal !== (matched.rejectNote || ""))
            changes.push("Reject note");
          if (
            reviewerUserId &&
            status !== "PENDING" &&
            reviewerUserId !== matched.approvedBy
          )
            changes.push("Reviewer");
        }

        // ── row is clean: remember its range and balance effect for the rows below it
        if (issues.length === 0 && emp) {
          if (isActive) {
            const list = fileRanges.get(emp.id) || [];
            list.push({
              from: from!,
              to: to!,
              isHalfDay,
              session: effSession,
              row: rowNum,
            });
            fileRanges.set(emp.id, list);
          }
          if (
            !keepBalance &&
            matched &&
            matched.status === "APPROVED" &&
            !isCompOff(matched.leaveType)
          ) {
            const oldKey = `${emp.id}_${matched.leaveType.toLowerCase()}_${matched.fromDate.getFullYear()}`;
            consumed.set(oldKey, (consumed.get(oldKey) || 0) - matched.days);
          }
          if (
            !keepBalance &&
            status === "APPROVED" &&
            policy &&
            !isCompOff(policy.leaveType)
          ) {
            consumed.set(balKey, (consumed.get(balKey) || 0) + days);
          }
        }
      }

      const isValid = issues.length === 0;
      let action: LeaveImportRow["action"] = null;
      if (isValid) {
        validCount++;
        if (!matched) {
          action = "CREATE";
          createCount++;
        } else if (changes.length > 0) {
          action = "UPDATE";
          updateCount++;
        } else {
          action = "UNCHANGED";
          unchangedCount++;
        }
        if (warnings.length > 0) warningCount++;
      } else {
        invalidCount++;
      }

      previews.push({
        row: rowNum,
        email: emailVal,
        employeeName: emp
          ? `${emp.firstName} ${emp.lastName}`
          : "Unknown Employee",
        employeeId: emp ? emp.id : undefined,
        leaveType: leaveTypeName,
        fromDate: from
          ? from.toISOString().split("T")[0]
          : String(fromDateVal || ""),
        toDate: to ? to.toISOString().split("T")[0] : String(toDateVal || ""),
        isHalfDay,
        session: effSession,
        status,
        days,
        reason: reasonVal,
        approvedBy: approvedByVal || undefined,
        reviewerUserId,
        rejectNote: rejectNoteVal || undefined,
        isValid,
        issues,
        warnings,
        action,
        existingId: matched ? matched.id : undefined,
        existingStatus: matched ? matched.status : undefined,
        changes,
        keepBalance,
      });
    }

    return {
      totalRows: rawRows.length,
      validCount,
      invalidCount,
      createCount,
      updateCount,
      unchangedCount,
      warningCount,
      rowPreviews: previews,
    };
  }

  async previewLeaveRequestsFromExcel(
    file: Express.Multer.File,
    orgId: string,
  ) {
    return this.analyzeLeaveRequestsExcel(file, orgId);
  }

  async importLeaveRequestsFromExcel(
    file: Express.Multer.File,
    orgId: string,
    currentUser: any,
  ) {
    const preview = await this.analyzeLeaveRequestsExcel(file, orgId);
    const validPreviews = preview.rowPreviews.filter((p) => p.isValid);

    if (validPreviews.length === 0) {
      throw new BadRequestException(
        "No valid leave request rows found to import",
      );
    }

    const currentUserId: string | null =
      currentUser?.id || currentUser?.sub || null;
    const isCompOff = (t: string) =>
      t === "Compensatory Leave" || t === "COMP_OFF";

    let createdCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    const errors: Array<{ row: number; email: string; message: string }> = [];

    for (const p of validPreviews) {
      if (!p.employeeId) {
        errors.push({
          row: p.row,
          email: p.email,
          message: "Employee not found",
        });
        continue;
      }
      if (p.action === "UNCHANGED") {
        unchangedCount++;
        continue;
      }

      const employeeId = p.employeeId;
      const from = new Date(p.fromDate);
      const to = new Date(p.toDate);
      const year = from.getFullYear();
      const leaveTypeName = p.leaveType;
      const rowStatus = p.status || "PENDING";
      const reviewerId =
        rowStatus === "PENDING" ? null : p.reviewerUserId || currentUserId;

      try {
        await this.prisma.$transaction(async (tx) => {
          if (p.action === "UPDATE" && p.existingId) {
            const ex = await tx.leaveRequest.findFirst({
              where: { id: p.existingId, orgId, employeeId },
            });
            if (!ex)
              throw new Error(
                "The existing leave request was changed or removed - upload the file again",
              );

            // give back what the old record had consumed
            if (
              !p.keepBalance &&
              ex.status === "APPROVED" &&
              !isCompOff(ex.leaveType)
            ) {
              await tx.leaveBalance.updateMany({
                where: {
                  employeeId,
                  leaveType: ex.leaveType,
                  year: ex.fromDate.getFullYear(),
                },
                data: {
                  used: { decrement: ex.days },
                  balance: { increment: ex.days },
                },
              });
            }

            await tx.leaveRequest.update({
              where: { id: ex.id },
              data: {
                leaveType: leaveTypeName,
                fromDate: from,
                toDate: to,
                days: p.days,
                isHalfDay: p.isHalfDay,
                session: p.isHalfDay ? p.session || "FIRST_HALF" : null,
                reason: p.reason || ex.reason || "Imported from Excel",
                status: rowStatus as any,
                approvedBy:
                  rowStatus === "PENDING"
                    ? null
                    : p.reviewerUserId ||
                      (ex.status === rowStatus ? ex.approvedBy : null) ||
                      currentUserId,
                rejectNote:
                  p.rejectNote ||
                  (rowStatus === "REJECTED" ? ex.rejectNote : null) ||
                  null,
                ...(!p.keepBalance && ex.dayStatuses != null
                  ? { dayStatuses: Prisma.DbNull }
                  : {}),
              },
            });
          } else {
            await tx.leaveRequest.create({
              data: {
                employeeId,
                orgId,
                leaveType: leaveTypeName,
                fromDate: from,
                toDate: to,
                days: p.days,
                isHalfDay: p.isHalfDay,
                session: p.isHalfDay ? p.session || "FIRST_HALF" : null,
                reason: p.reason || "Imported from Excel",
                status: rowStatus as any,
                approvedBy: reviewerId,
                rejectNote: p.rejectNote || null,
              },
            });
          }

          if (
            !p.keepBalance &&
            rowStatus === "APPROVED" &&
            !isCompOff(leaveTypeName)
          ) {
            const r = await tx.leaveBalance.updateMany({
              where: { employeeId, leaveType: leaveTypeName, year },
              data: {
                used: { increment: p.days },
                balance: { decrement: p.days },
              },
            });
            if (r.count === 0) {
              throw new Error(
                `No leave balance for "${leaveTypeName}" in ${year}`,
              );
            }
          }
        });

        if (p.action === "UPDATE") updatedCount++;
        else createdCount++;
      } catch (err: any) {
        errors.push({
          row: p.row,
          email: p.email,
          message: err.message || "Failed to save leave request",
        });
      }
    }

    const importedCount = createdCount + updatedCount;
    const parts = [`${createdCount} created`, `${updatedCount} updated`];
    if (unchangedCount > 0) parts.push(`${unchangedCount} already up to date`);

    return {
      success: true,
      message: `Successfully imported ${importedCount} leave request(s) (${parts.join(", ")})`,
      totalRows: preview.totalRows,
      importedCount,
      createdCount,
      updatedCount,
      unchangedCount,
      skippedCount: preview.totalRows - importedCount - unchangedCount,
      errorCount: errors.length,
      errors,
    };
  }
}

/** https URL to another site, or this org's own attachment download route. */
export function isSafeLeaveAttachmentUrl(url: string, orgId: string): boolean {
  const u = url.trim();
  if (u.startsWith(`/api/v1/leaves/download?key=leaves/${orgId}/`) && !u.includes("..")) return true;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" && u.toLowerCase().startsWith("https://");
  } catch {
    return false;
  }
}
