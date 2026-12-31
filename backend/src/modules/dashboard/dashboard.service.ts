import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmployeeStatus } from '@prisma/client';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class DashboardService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    private notifications: NotificationsService
  ) { }

  async getOrgStats(orgId: string) {
    if (!orgId) {
      throw new BadRequestException(
        'Super Admin has no organization. Use the Organizations page to manage all orgs.',
      );
    }

    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const thisMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));

    const [totalEmployees, activeEmployees, newThisMonth, onNotice, departments, designations] =
      await Promise.all([
        this.prisma.employee.count({ where: { orgId } }),
        this.prisma.employee.count({ where: { orgId, status: EmployeeStatus.ACTIVE } }),
        this.prisma.employee.count({ where: { orgId, joiningDate: { gte: thisMonth, lt: nextMonth } } }),
        this.prisma.employee.count({ where: { orgId, status: EmployeeStatus.ON_NOTICE } }),
        this.prisma.department.count({ where: { orgId } }),
        this.prisma.designation.count({ where: { orgId } }),
      ]);

    const [upcomingBirthdays, upcomingAnniversaries, employeesByDept] = await Promise.all([
      this.getUpcomingBirthdays(orgId),
      this.getUpcomingAnniversaries(orgId),
      this.getEmployeesByDept(orgId),
    ]);

    return {
      overview: { totalEmployees, activeEmployees, newThisMonth, onNotice, departments, designations },
      upcomingBirthdays,
      upcomingAnniversaries,
      employeesByDept,
    };
  }

  async getSuperAdminStats() {
    const [totalOrgs, activeOrgs, totalEmployees] = await Promise.all([
      this.prisma.organization.count(),
      this.prisma.organization.count({ where: { active: true } }),
      this.prisma.employee.count({ where: { status: EmployeeStatus.ACTIVE } }),
    ]);

    const recentOrgs = await this.prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { _count: { select: { employees: true } } },
    });

    return { overview: { totalOrgs, activeOrgs, totalEmployees }, recentOrgs };
  }


  // ── Org Admin Dashboard ─────────────────────────────────────────────────────
  async getOrgAdminStats(orgId: string) {
    if (!orgId) {
      throw new BadRequestException('Organization ID is required');
    }

    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const thisMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const prevMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
    const prevMonthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
    const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));

    const [
      totalEmployees, activeEmployees, newThisMonth, onNotice, departments,
      payrollThisMonth, payrollPrevMonth, payrollYTD,
      pendingLeaves, pendingRegularize,
    ] = await Promise.all([
      this.prisma.employee.count({ where: { orgId } }),
      this.prisma.employee.count({ where: { orgId, status: EmployeeStatus.ACTIVE } }),
      this.prisma.employee.count({ where: { orgId, joiningDate: { gte: thisMonth } } }),
      this.prisma.employee.count({ where: { orgId, status: EmployeeStatus.ON_NOTICE } }),
      this.prisma.department.count({ where: { orgId } }),
      // Payroll cost this month
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: today.getFullYear(), month: today.getMonth() + 1 },
        _sum: { grossEarnings: true, netPay: true, pfDeduction: true },
        _count: { id: true },
      }).catch(() => ({ _sum: { grossEarnings: 0, netPay: 0, pfDeduction: 0 }, _count: { id: 0 } })),
      // Payroll cost last month
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: prevMonthStart.getFullYear(), month: prevMonthStart.getMonth() + 1 },
        _sum: { grossEarnings: true, netPay: true },
      }).catch(() => ({ _sum: { grossEarnings: 0, netPay: 0 } })),
      // YTD payroll
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: today.getFullYear() },
        _sum: { grossEarnings: true, netPay: true },
      }).catch(() => ({ _sum: { grossEarnings: 0, netPay: 0 } })),
      // Pending leave approvals
      this.prisma.leaveRequest.count({ where: { orgId, status: 'PENDING' } }).catch(() => 0),
      // Pending attendance regularizations
      this.prisma.regularizationRequest.count({ where: { orgId, status: 'PENDING' } }).catch(() => 0),
    ]);

    // Salary structure coverage
    const structureCount = await this.prisma.salaryStructure.count({ where: { orgId } }).catch(() => 0);
    const coveragePct = activeEmployees > 0 ? Math.round(structureCount / activeEmployees * 100) : 0;

    // Monthly payroll trend (YTD)
    const payrollTrend = await this.prisma.payrollRecord.groupBy({
      by: ['month', 'year'],
      where: {
        orgId,
        year: today.getFullYear(),
      },
      _sum: { netPay: true, grossEarnings: true },
      orderBy: [{ month: 'asc' }],
    }).catch(() => []);

    // Employees by department
    const [employeesByDept, upcomingAnniversaries] = await Promise.all([
      this.getEmployeesByDept(orgId),
      this.getUpcomingAnniversaries(orgId),
    ]);

    return {
      overview: {
        totalEmployees, activeEmployees, newThisMonth, onNotice, departments,
        pendingLeaves, pendingRegularize,
        coveragePct, structureCount,
      },
      payroll: {
        thisMonthGross: Math.round((payrollThisMonth._sum.grossEarnings ?? 0) * 100) / 100,
        thisMonthNet: Math.round((payrollThisMonth._sum.netPay ?? 0) * 100) / 100,
        thisMonthPF: Math.round((payrollThisMonth._sum.pfDeduction ?? 0) * 100) / 100,
        employeesProcessed: payrollThisMonth._count.id,
        prevMonthGross: Math.round((payrollPrevMonth._sum.grossEarnings ?? 0) * 100) / 100,
        prevMonthNet: Math.round((payrollPrevMonth._sum.netPay ?? 0) * 100) / 100,
        ytdGross: Math.round((payrollYTD._sum.grossEarnings ?? 0) * 100) / 100,
        ytdNet: Math.round((payrollYTD._sum.netPay ?? 0) * 100) / 100,
        momChange: payrollPrevMonth._sum.netPay
          ? Math.round(((payrollThisMonth._sum.netPay ?? 0) - (payrollPrevMonth._sum.netPay ?? 0))
            / (payrollPrevMonth._sum.netPay) * 100)
          : 0,
        trend: payrollTrend.map(r => ({
          month: r.month, year: r.year,
          net: Math.round((r._sum.netPay ?? 0) * 100) / 100,
          gross: Math.round((r._sum.grossEarnings ?? 0) * 100) / 100,
        })),
      },
      employeesByDept,
      upcomingAnniversaries,
    };
  }

  // ── HR Manager Dashboard ────────────────────────────────────────────────────
  async getHRManagerStats(orgId: string, reportsToId?: string, employeeId?: string) {
    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const thisMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    const empFilter = reportsToId ? { OR: [{ reportsToId }, { id: reportsToId }] } : {};
    const relFilter = reportsToId ? { employee: { OR: [{ reportsToId }, { id: reportsToId }] } } : {};
    const directRelFilter = reportsToId ? { employee: { reportsToId } } : {};

    const [
      totalEmployees, activeEmployees, newThisMonth,
      todayPresent, todayAbsent, todayOnLeave, todayLate,
      pendingLeaves, pendingRegularize,
      pendingOvertime, pendingSalary, pendingEmployeeLogins
    ] = await Promise.all([
      this.prisma.employee.count({ where: { orgId, ...empFilter } }),
      this.prisma.employee.count({ where: { orgId, status: EmployeeStatus.ACTIVE, ...empFilter } }),
      this.prisma.employee.count({ where: { orgId, joiningDate: { gte: thisMonth }, ...empFilter } }),
      // Today's attendance
      this.prisma.attendance.count({
        where: { orgId, date: today, status: { in: ['PRESENT', 'HALF_DAY'] }, ...relFilter },
      }),
      this.prisma.attendance.count({ where: { orgId, date: today, status: 'ABSENT', ...relFilter } }),
      this.prisma.leaveRequest.count({ where: { orgId, status: 'APPROVED', fromDate: { lte: today }, toDate: { gte: today }, ...relFilter } }),
      this.prisma.attendance.count({ where: { orgId, date: today, lateMark: true, ...relFilter } }),
      // Pending leave requests (only direct reports)
      this.prisma.leaveRequest.count({ where: { orgId, status: 'PENDING', ...directRelFilter } }),
      // Pending regularizations (only direct reports)
      this.prisma.regularizationRequest.count({ where: { orgId, status: 'PENDING', ...directRelFilter } }).catch(() => 0),
      // Pending overtime requests (only direct reports)
      this.prisma.overtimeRequest.count({ where: { orgId, status: 'PENDING', ...directRelFilter } }).catch(() => 0),
      // Missing salary structures for active/on-notice employees
      this.prisma.employee.count({ where: { orgId, status: { not: EmployeeStatus.SEPARATED }, salaryStructure: null } }).catch(() => 0),
      // Pending employee logins (global org)
      this.prisma.employee.count({ where: { orgId, userId: null, status: { not: EmployeeStatus.SEPARATED } } }).catch(() => 0),
    ]);

    // Not yet checked in (active employees - today's records)
    const todayRecords = await this.prisma.attendance.count({ where: { orgId, date: today, ...relFilter } });
    const notCheckedIn = Math.max(0, activeEmployees - todayRecords);

    // Pending leave requests list (only direct reports)
    const pendingLeaveList = await this.prisma.leaveRequest.findMany({
      where: { orgId, status: 'PENDING', ...directRelFilter },
      include: {
        employee: {
          select: {
            firstName: true, lastName: true, profilePhoto: true,
            department: { select: { name: true } }
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: 8,
    });

    // Who's on leave today
    const onLeaveToday = await this.prisma.leaveRequest.findMany({
      where: {
        orgId, status: 'APPROVED',
        fromDate: { lte: today }, toDate: { gte: today },
        ...relFilter,
      },
      include: {
        employee: {
          select: {
            firstName: true, lastName: true, profilePhoto: true,
            department: { select: { name: true } }
          },
        },
      },
      take: 8,
    });

    // Late arrivals today
    const lateToday = await this.prisma.attendance.findMany({
      where: { orgId, date: today, lateMark: true, ...relFilter },
      include: {
        employee: {
          select: {
            firstName: true, lastName: true, profilePhoto: true,
            department: { select: { name: true } }
          },
        },
      },
      take: 8,
    });

    // The last two weeks, so that the chart is not empty at the start of a month.
    const recentDays = await this.prisma.attendance.groupBy({
      by: ['date'],
      where: { orgId, date: { gte: new Date(today.getTime() - 14 * 86_400_000), lte: today }, status: { in: ['PRESENT', 'HALF_DAY'] }, ...relFilter },
      _count: { id: true },
      orderBy: { date: 'asc' },
    });

    // Month attendance trend (daily present count for current month)
    const monthAttendance = await this.prisma.attendance.groupBy({
      by: ['date'],
      where: { orgId, date: { gte: thisMonth, lte: today }, status: { in: ['PRESENT', 'HALF_DAY'] }, ...relFilter },
      _count: { id: true },
      orderBy: { date: 'asc' },
    });

    const [upcomingBirthdays, employeesByDept, todaysJoiningsAndAnniversaries, upcomingHolidays, upcomingLeaves, announcements] = await Promise.all([
      this.getUpcomingBirthdays(orgId, reportsToId),
      this.getEmployeesByDept(orgId, reportsToId),
      this.getTodaysJoiningsAndAnniversaries(orgId, reportsToId),
      this.prisma.holiday.findMany({
        where: { orgId, date: { gte: new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1) } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          orgId,
          status: 'APPROVED',
          toDate: { gte: new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1) },
          ...relFilter
        },
        include: { employee: { select: { firstName: true, lastName: true } } },
        orderBy: { fromDate: 'asc' },
      }),
      this.prisma.announcement.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      })
    ]);

    return {
      overview: {
        totalEmployees, activeEmployees, newThisMonth,
        pendingLeaves, pendingRegularize,
      },
      todayAttendance: {
        present: todayPresent, absent: todayAbsent,
        onLeave: todayOnLeave, late: todayLate, notCheckedIn,
        total: activeEmployees,
        presentPct: activeEmployees > 0 ? Math.round(todayPresent / activeEmployees * 100) : 0,
      },
      pendingLeaveList,
      onLeaveToday,
      lateToday,
      recentDays: recentDays.map(r => ({ date: r.date.toISOString().split('T')[0], count: r._count.id })),
      monthAttendanceTrend: monthAttendance.map(r => ({
        date: r.date.toISOString().split('T')[0],
        count: r._count.id,
      })),
      upcomingBirthdays,
      todaysJoiningsAndAnniversaries,
      upcomingHolidays,
      upcomingLeaves,
      announcements: announcements.map(a => ({ ...a, isRead: employeeId ? a.readBy.includes(employeeId) : false })),
      employeesByDept,
      pendingApprovals: {
        leaves: pendingLeaves,
        overtime: pendingOvertime,
        payroll: pendingSalary,
        employeeLogins: pendingEmployeeLogins
      }
    };
  }

  private async getTodaysJoiningsAndAnniversaries(orgId: string, reportsToId?: string) {
    const today = new Date();
    const todayMonth = today.getMonth();
    const todayDate = today.getDate();
    const empFilter = reportsToId ? { OR: [{ reportsToId }, { id: reportsToId }] } : {};

    const employees = await this.prisma.employee.findMany({
      where: { orgId, status: EmployeeStatus.ACTIVE, ...empFilter },
      select: {
        id: true, firstName: true, lastName: true, joiningDate: true, profilePhoto: true,
        designation: { select: { name: true } },
      },
    });

    return employees
      .filter(e => {
        if (!e.joiningDate) return false;
        const ann = new Date(e.joiningDate);
        return ann.getMonth() === todayMonth && ann.getDate() === todayDate && ann.getFullYear() <= today.getFullYear();
      })
      .map(e => {
        const ann = new Date(e.joiningDate);
        const years = today.getFullYear() - ann.getFullYear();
        return { ...e, years };
      })
      .sort((a, b) => b.years - a.years);
  }

  private async getUpcomingBirthdays(orgId: string, reportsToId?: string) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const empFilter = reportsToId ? { OR: [{ reportsToId }, { id: reportsToId }] } : {};

    const employees = await this.prisma.employee.findMany({
      where: { orgId, status: EmployeeStatus.ACTIVE, dob: { not: null }, ...empFilter },
      select: {
        id: true, firstName: true, lastName: true, dob: true, profilePhoto: true,
        department: { select: { name: true } },
      },
    });

    return employees
      .filter(e => {
        if (!e.dob) return false;
        const next = new Date(today.getFullYear(), e.dob.getMonth(), e.dob.getDate());
        if (next < today) next.setFullYear(next.getFullYear() + 1);
        return (next.getTime() - today.getTime()) / 86400000 <= 30;
      })
      .sort((a, b) => {
        const next = (d: Date) => {
          const n = new Date(today.getFullYear(), d.getMonth(), d.getDate());
          if (n < today) n.setFullYear(n.getFullYear() + 1);
          return n.getTime();
        };
        return next(a.dob!) - next(b.dob!);
      })
      .slice(0, 10);
  }

  private async getUpcomingAnniversaries(orgId: string, reportsToId?: string) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const empFilter = reportsToId ? { OR: [{ reportsToId }, { id: reportsToId }] } : {};

    const employees = await this.prisma.employee.findMany({
      where: { orgId, status: 'ACTIVE', ...empFilter },
      select: { id: true, firstName: true, lastName: true, joiningDate: true, profilePhoto: true }
    });

    return employees
      .map(e => {
        const ann = new Date(e.joiningDate);
        const next = new Date(today.getFullYear(), ann.getMonth(), ann.getDate());
        if (next < today) next.setFullYear(next.getFullYear() + 1);
        const diff = (next.getTime() - today.getTime()) / 86400000;
        const years = next.getFullYear() - ann.getFullYear();
        return { ...e, diff, years };
      })
      .filter(e => e.diff <= 30 && e.years > 0)
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 10);
  }

  private async getEmployeesByDept(orgId: string, reportsToId?: string) {
    const empFilter = reportsToId ? { OR: [{ reportsToId }, { id: reportsToId }] } : {};

    const grouped = await this.prisma.employee.groupBy({
      by: ['departmentId'],
      where: { orgId, status: EmployeeStatus.ACTIVE, ...empFilter },
      _count: { id: true },
    });

    const depts = await this.prisma.department.findMany({
      where: { orgId },
      select: { id: true, name: true },
    });

    const deptMap = new Map(depts.map(d => [d.id, d.name]));
    return grouped
      .map(g => ({ department: deptMap.get(g.departmentId ?? '') ?? 'Unassigned', count: g._count.id }))
      .sort((a, b) => b.count - a.count);
  }

  async createAnnouncement(orgId: string, data: any, creatorName: string) {
    const announcement = await this.prisma.announcement.create({
      data: {
        orgId,
        title: data.title,
        message: data.message,
        type: data.type || 'INFO',
        createdAt: data.date ? new Date(data.date) : undefined,
        createdBy: creatorName,
      },
    });

    // Send emails
    try {
      const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { logoUrl: true, name: true } });
      const employees = await this.prisma.employee.findMany({
        where: { orgId, status: 'ACTIVE' },
        select: { personalEmail: true, user: { select: { id: true, email: true, emailPreferences: true } } }
      });

      for (const emp of employees) {
        const prefs: any = emp.user?.emailPreferences || {};
        const sendsAnnouncement = String(prefs.announcements) !== 'false';

        if (sendsAnnouncement) {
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
            this.emailService.sendAnnouncementEmail({
              to: email,
              title: announcement.title,
              content: announcement.message,
              actionUrl: `${process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001'}/dashboard`,
              logoUrl: org?.logoUrl ?? undefined,
              companyName: org?.name ?? undefined
            }).catch(e => console.error('Failed to send announcement email:', e));
          }
        }

        // Send In-App Notification
        if (emp.user && emp.user.id) {
          await this.notifications.createNotification({
            orgId,
            recipientId: emp.user.id,
            title: announcement.title,
            message: announcement.message || announcement.title,
            type: announcement.type,
            link: '/dashboard',
          }).catch(e => console.error('Failed to send in-app announcement notification:', e));
        }
      }
    } catch (e) {
      console.error('Error sending announcement emails:', e);
    }

    return announcement;
  }

  async deleteAnnouncement(orgId: string, id: string) {
    return this.prisma.announcement.deleteMany({
      where: { orgId, id },
    });
  }

  async getEmployeeDashboardStats(orgId: string, employeeId: string) {
    const today = new Date();
    // Fetch attendance from the start of the current month
    const firstDayOfMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    const lastDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

    const [attendances, holidays, leaves, employee] = await Promise.all([
      this.prisma.attendance.findMany({
        where: {
          orgId,
          employeeId,
          date: { gte: firstDayOfMonth }
        }
      }),
      this.prisma.holiday.findMany({
        where: { orgId, date: { gte: firstDayOfMonth, lte: lastDate } },
        select: { date: true }
      }),
      this.prisma.leaveRequest.findMany({
        where: { orgId, employeeId, status: 'APPROVED', fromDate: { lte: lastDate }, toDate: { gte: firstDayOfMonth } },
        select: { fromDate: true, toDate: true }
      }),
      this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: { joiningDate: true }
      })
    ]);

    const holidayDates = new Set(holidays.map(h => h.date.toISOString().split('T')[0]));
    const leaveDates = new Set<string>();
    for (const l of leaves) {
      let cur = new Date(l.fromDate);
      const end = new Date(l.toDate);
      while (cur <= end) {
        leaveDates.add(cur.toISOString().split('T')[0]);
        cur.setDate(cur.getDate() + 1);
      }
    }

    let totalCheckInMins = 0;
    let totalCheckOutMins = 0;
    let checkInCount = 0;
    let checkOutCount = 0;
    let totalMinutesWorked = 0;
    let daysWithMinutes = 0;

    let onTimeCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let wfhCount = 0;
    let halfDayCount = 0;
    let onLeaveCount = 0;

    for (const record of attendances) {
      if (record.status === 'ABSENT') {
        absentCount++;
      } else if (record.status === 'HALF_DAY') {
        halfDayCount++;
      } else if (record.status === 'ON_LEAVE') {
        onLeaveCount++;
      } else if (record.status === 'PRESENT') {
        if (record.workingFrom === 'Home') {
          wfhCount++;
        } else if (record.lateMark) {
          lateCount++;
        } else {
          onTimeCount++;
        }
      }

      if (record.checkIn) {
        const d = new Date(record.checkIn);
        totalCheckInMins += d.getHours() * 60 + d.getMinutes();
        checkInCount++;
      }
      if (record.checkOut) {
        const d = new Date(record.checkOut);
        totalCheckOutMins += d.getHours() * 60 + d.getMinutes();
        checkOutCount++;
      }
      if (record.totalMinutes) {
        totalMinutesWorked += record.totalMinutes;
        daysWithMinutes++;
      }
    }

    const attMap = new Set(attendances.map(a => a.date.toISOString().split('T')[0]));

    let loopStart = firstDayOfMonth;
    if (employee?.joiningDate && employee.joiningDate > firstDayOfMonth) {
      loopStart = new Date(Date.UTC(
        employee.joiningDate.getUTCFullYear(),
        employee.joiningDate.getUTCMonth(),
        employee.joiningDate.getUTCDate()
      ));
    }

    // Fill in missing days up to today
    for (let d = new Date(loopStart); d <= lastDate; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      if (attMap.has(dateStr)) continue;

      const dow = d.getUTCDay();
      const isWeekend = dow === 0 || dow === 6;
      const isHoliday = holidayDates.has(dateStr);

      if (isWeekend || isHoliday) continue;

      if (leaveDates.has(dateStr)) {
        onLeaveCount++;
      } else {
        absentCount++;
      }
    }

    const totalElapsedWorkingDays = onTimeCount + lateCount + wfhCount + halfDayCount + absentCount + onLeaveCount;

    // Averages
    const avgCheckInMins = checkInCount > 0 ? Math.round(totalCheckInMins / checkInCount) : 0;
    const avgCheckOutMins = checkOutCount > 0 ? Math.round(totalCheckOutMins / checkOutCount) : 0;
    const avgMinutesWorked = daysWithMinutes > 0 ? Math.round(totalMinutesWorked / daysWithMinutes) : 0;

    const formatTime = (totalMins: number) => {
      if (totalMins === 0) return '—';
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hours12 = h % 12 || 12;
      return `${hours12.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${ampm}`;
    };

    const formatDuration = (totalMins: number) => {
      if (totalMins === 0) return '—';
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      return `${h}h ${m}m`;
    };

    const presentDays = onTimeCount + lateCount + wfhCount;
    const onTimePctNumber = presentDays > 0 ? (onTimeCount / presentDays) * 100 : 0;
    const onTimeArrivalPct = onTimePctNumber.toFixed(2);

    // Calculate betterThanPct compared to other employees
    const allAttendances = await this.prisma.attendance.findMany({
      where: {
        orgId,
        date: { gte: firstDayOfMonth },
        status: 'PRESENT'
      },
      select: {
        employeeId: true,
        lateMark: true
      }
    });

    const employeeStats = new Map<string, { total: number, onTime: number }>();
    for (const record of allAttendances) {
      const st = employeeStats.get(record.employeeId) || { total: 0, onTime: 0 };
      st.total++;
      if (!record.lateMark) st.onTime++;
      employeeStats.set(record.employeeId, st);
    }

    let worseEmployees = 0;
    let totalOtherEmployees = 0;
    for (const [empId, st] of employeeStats.entries()) {
      if (empId === employeeId) continue;
      totalOtherEmployees++;
      const pct = (st.onTime / st.total) * 100;
      if (pct < onTimePctNumber) {
        worseEmployees++;
      }
    }

    const betterThanPct = totalOtherEmployees > 0
      ? ((worseEmployees / totalOtherEmployees) * 100).toFixed(1)
      : '100';

    return {
      averageHours: formatDuration(avgMinutesWorked),
      averageCheckIn: formatTime(avgCheckInMins),
      averageCheckOut: formatTime(avgCheckOutMins),
      onTimeArrivalPct,
      betterThanPct,
      attendanceBreakdown: {
        onTime: onTimeCount,
        wfh: wfhCount,
        late: lateCount,
        absent: absentCount,
        halfDay: halfDayCount,
        onLeave: onLeaveCount,
        total: totalElapsedWorkingDays,
      }
    };
  }

  async markAnnouncementAsRead(orgId: string, id: string, identifier: string) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id, orgId }
    });
    if (!announcement) return null;
    if (!announcement.readBy.includes(identifier)) {
      return this.prisma.announcement.update({
        where: { id },
        data: { readBy: [...announcement.readBy, identifier] }
      });
    }
    return announcement;
  }
}
