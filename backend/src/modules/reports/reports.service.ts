import { dayKey, eachDayKey, isWorkDayKey } from '../../common/work-calendar';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Ceiling for one report (per year for payroll: ×12). Far above any real org; stops a runaway export. */
export const REPORT_MAX_ROWS = 20_000;

@Injectable()
export class ReportsService {
    constructor(private prisma: PrismaService) { }

    private r2(n: number) { return Math.round(n * 100) / 100; }

    // ── Employee Reports ────────────────────────────────────────────────────────

    async employeeHeadcount(orgId: string) {
        const [total, active, inactive, newJoiners, byDept, byDesig, byMonth] = await Promise.all([
            this.prisma.employee.count({ where: { orgId } }),
            this.prisma.employee.count({ where: { orgId, status: 'ACTIVE' } }),
            this.prisma.employee.count({ where: { orgId, status: { not: 'ACTIVE' } } }),
            this.prisma.employee.count({
                where: {
                    orgId,
                    joiningDate: { gte: new Date(new Date().setDate(new Date().getDate() - 30)) }
                }
            }),
            this.prisma.employee.groupBy({
                by: ['departmentId'],
                where: { orgId, status: 'ACTIVE' },
                _count: { id: true },
            }),
            this.prisma.employee.groupBy({
                by: ['designationId'],
                where: { orgId, status: 'ACTIVE' },
                _count: { id: true },
            }),
            // Joinings per month (last 12 months)
            this.prisma.$queryRaw<any[]>`
        SELECT TO_CHAR(joining_date, 'Mon YYYY') as month,
               DATE_TRUNC('month', joining_date) as month_date,
               COUNT(*)::int as count
        FROM employees
        WHERE org_id = ${orgId}
          AND joining_date >= NOW() - INTERVAL '12 months'
        GROUP BY month_date, month
        ORDER BY month_date ASC
      `,
        ]);

        const depts = await this.prisma.department.findMany({ where: { orgId }, select: { id: true, name: true } });
        const desigs = await this.prisma.designation.findMany({ where: { orgId }, select: { id: true, name: true } });
        const deptMap = Object.fromEntries(depts.map(d => [d.id, d.name]));
        const desigMap = Object.fromEntries(desigs.map(d => [d.id, d.name]));

        return {
            summary: { total, active, inactive, newJoiners, turnoverRate: total > 0 ? this.r2(inactive / total * 100) : 0 },
            byDepartment: byDept.map(r => ({ name: deptMap[r.departmentId as string] ?? 'Unassigned', count: r._count.id }))
                .sort((a, b) => b.count - a.count),
            byDesignation: byDesig.map(r => ({ name: desigMap[r.designationId as string] ?? 'Unassigned', count: r._count.id }))
                .sort((a, b) => b.count - a.count),
            joiningTrend: byMonth.map(r => ({ month: r.month, count: Number(r.count) })),
        };
    }

    async employeeList(orgId: string, filters: {
        departmentId?: string; designationId?: string; status?: string; search?: string;
    }, includePay = false) {
        const where: any = { orgId };
        if (filters.status) where.status = filters.status;
        if (filters.departmentId) where.departmentId = filters.departmentId;
        if (filters.designationId) where.designationId = filters.designationId;
        if (filters.search) {
            where.OR = [
                { firstName: { contains: filters.search, mode: 'insensitive' } },
                { lastName: { contains: filters.search, mode: 'insensitive' } },
                { employeeCode: { contains: filters.search, mode: 'insensitive' } },
            ];
        }
        return this.prisma.employee.findMany({
            where,
            select: {
                id: true, firstName: true, lastName: true, employeeCode: true,
                email: true, mobile: true, gender: true, dob: true,
                bloodGroup: true, address: true, city: true, state: true, pincode: true,
                status: true, joiningDate: true, probationEnd: true, confirmationDate: true,
                employmentType: true, workLocation: true, profilePhoto: true,
                emergencyName: true, emergencyPhone: true, emergencyRelation: true,
                department: { select: { name: true } },
                designation: { select: { name: true } },
                reportsTo: { select: { firstName: true, lastName: true } },
                ...(includePay ? {
                    salaryStructure: { select: { grossSalary: true, basic: true, ctcAnnual: true } },
                    pfSettings: {
                        select: {
                            pfOptIn: true, pfAccountNumber: true,
                            uanNumber: true, esiNumber: true, vpfAmount: true,
                        },
                    },
                } : {}),
            },
            orderBy: { firstName: 'asc' },
            take: REPORT_MAX_ROWS,
        });
    }


    async employeeStatutoryExport(orgId: string) {
        const employees = await this.prisma.employee.findMany({
            where: { orgId },
            select: {
                id: true, firstName: true, lastName: true, employeeCode: true,
                email: true, mobile: true, dob: true, gender: true,
                joiningDate: true, status: true, employmentType: true,
                department: { select: { name: true } },
                designation: { select: { name: true } },
                salaryStructure: { select: { grossSalary: true, basic: true } },
                pfSettings: {
                    select: {
                        pfOptIn: true, pfAccountNumber: true,
                        uanNumber: true, esiNumber: true, vpfAmount: true,
                    },
                },
            },
            orderBy: { firstName: 'asc' },
            take: REPORT_MAX_ROWS,
        });
        return employees;
    }

    // ── Attendance Reports ──────────────────────────────────────────────────────

    async attendanceSummary(orgId: string, month: number, year: number) {
        const from = new Date(year, month - 1, 1);
        const to = new Date(year, month, 0);
        to.setHours(23, 59, 59, 999);

        const records = await this.prisma.attendance.findMany({
            where: { orgId, date: { gte: from, lte: to } },
            include: {
                employee: {
                    select: {
                        id: true, firstName: true, lastName: true, employeeCode: true,
                        department: { select: { name: true } }, status: true
                    },
                },
            },
            take: REPORT_MAX_ROWS * 31,
        });

        // Working days per the org WorkPolicy (weekly offs, alternate Saturdays), minus non-restricted
        // holidays, plus special working days; counted only up to today so a month in progress
        // does not show future days as absent. Same rules as payroll (common/work-calendar.ts).
        const utcKey = (d: Date) => dayKey(d);
        const monthFrom = new Date(Date.UTC(year, month - 1, 1));
        const monthTo = new Date(Date.UTC(year, month, 0));
        const [holidays, specials, policy] = await Promise.all([
            this.prisma.holiday.findMany({ where: { orgId, restricted: false, date: { gte: monthFrom, lte: monthTo } }, select: { date: true } }),
            this.prisma.specialWorkingDay.findMany({ where: { orgId, date: { gte: monthFrom, lte: monthTo } }, select: { date: true } }).catch(() => []),
            this.prisma.workPolicy.findUnique({ where: { orgId } }).catch(() => null),
        ]);
        const holidayKeys = new Set(holidays.map((h) => dayKey(h.date)));
        const specialKeys = new Set(specials.map((s) => dayKey(s.date)));
        const todayKey = dayKey(new Date());
        const lastKey = dayKey(monthTo) < todayKey ? dayKey(monthTo) : todayKey;
        const workingDayKeys = eachDayKey(dayKey(monthFrom), lastKey)
            .filter((k) => isWorkDayKey(k, policy, holidayKeys, specialKeys));
        const workingDays = workingDayKeys.length;
        const workingDaySet = new Set(workingDayKeys);

        // Approved leave days that fall on those working days (half-day leave = 0.5).
        const leaves = await this.prisma.leaveRequest.findMany({
            where: { orgId, status: 'APPROVED', fromDate: { lte: new Date(Date.UTC(year, month, 0)) }, toDate: { gte: new Date(Date.UTC(year, month - 1, 1)) } },
            select: { employeeId: true, fromDate: true, toDate: true, isHalfDay: true },
        });
        const leaveDays: Record<string, number> = {};
        for (const l of leaves) {
            const d = new Date(Date.UTC(l.fromDate.getUTCFullYear(), l.fromDate.getUTCMonth(), l.fromDate.getUTCDate()));
            while (d <= l.toDate) {
                if (workingDaySet.has(utcKey(d))) leaveDays[l.employeeId] = (leaveDays[l.employeeId] || 0) + (l.isHalfDay ? 0.5 : 1);
                d.setUTCDate(d.getUTCDate() + 1);
            }
        }

        // Group by employee
        const empMap: Record<string, any> = {};
        for (const r of records) {
            const eid = r.employeeId;
            if (!empMap[eid]) {
                empMap[eid] = {
                    employee: r.employee,
                    present: 0, absent: 0, halfDay: 0, late: 0, leave: 0,
                    totalMinutes: 0, overtimeMinutes: 0,
                };
            }
            const e = empMap[eid];
            if (['PRESENT', 'HALF_DAY'].includes(r.status)) { e.present += r.halfDay ? 0.5 : 1; }
            if (r.status === 'ABSENT') e.absent++;
            if (r.halfDay) e.halfDay++;
            if (r.lateMark) e.late++;
            e.totalMinutes += r.totalMinutes ?? 0;
            e.overtimeMinutes += r.overtimeMinutes ?? 0;
        }

        const rows = Object.values(empMap).map((e: any) => ({
            ...e,
            workingDays,
            leave: leaveDays[e.employee.id] || 0,
            absent: Math.max(0, workingDays - e.present - (leaveDays[e.employee.id] || 0)),
            attendancePct: workingDays > 0 ? this.r2(e.present / workingDays * 100) : 0,
            avgHours: e.present > 0 ? this.r2(e.totalMinutes / e.present / 60) : 0,
            overtimeHours: this.r2(e.overtimeMinutes / 60),
        }));

        // Org-level summary
        const totalPresent = rows.reduce((s, r) => s + r.present, 0);
        const totalLate = rows.reduce((s, r) => s + r.late, 0);
        const totalOT = rows.reduce((s, r) => s + r.overtimeMinutes, 0);

        return {
            workingDays, month, year,
            orgSummary: {
                avgAttendancePct: rows.length > 0 ? this.r2(totalPresent / (rows.length * workingDays) * 100) : 0,
                totalLateMarks: totalLate,
                totalOvertimeHrs: this.r2(totalOT / 60),
                employeesTracked: rows.length,
            },
            rows: rows.sort((a, b) => a.employee.firstName.localeCompare(b.employee.firstName)),
        };
    }

    async attendanceTrend(orgId: string, year: number) {
        // Monthly attendance % for the year
        const results = await this.prisma.$queryRaw<any[]>`
      SELECT
        EXTRACT(MONTH FROM date)::int AS month,
        COUNT(*) FILTER (WHERE status IN ('PRESENT','HALF_DAY'))::int AS present,
        COUNT(*) FILTER (WHERE late_mark = true)::int AS late,
        COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent,
        ROUND(AVG(total_minutes)::numeric, 0)::int AS avg_minutes
      FROM attendance
      WHERE org_id = ${orgId}
        AND EXTRACT(YEAR FROM date) = ${year}
      GROUP BY month
      ORDER BY month ASC
    `;
        const map = new Map(results.map(r => [r.month, r]));
        return Array.from({ length: 12 }, (_, i) => {
            const r = map.get(i + 1);
            return {
                month: i + 1,
                present: r ? Number(r.present) : 0,
                late: r ? Number(r.late) : 0,
                absent: r ? Number(r.absent) : 0,
                avgHours: r ? this.r2(Number(r.avg_minutes) / 60) : 0,
            };
        });
    }

    // ── Leave Reports ───────────────────────────────────────────────────────────

    async leaveSummary(orgId: string, year: number) {
        const from = new Date(year, 0, 1);
        const to = new Date(year, 11, 31);

        const requests = await this.prisma.leaveRequest.findMany({
            where: { orgId, fromDate: { gte: from, lte: to } },
            include: {
                employee: {
                    select: {
                        id: true, firstName: true, lastName: true, employeeCode: true,
                        department: { select: { name: true } }
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
            take: REPORT_MAX_ROWS,
        });

        // By type
        const byType: Record<string, { approved: number; pending: number; rejected: number; totalDays: number }> = {};
        for (const r of requests) {
            if (!byType[r.leaveType]) byType[r.leaveType] = { approved: 0, pending: 0, rejected: 0, totalDays: 0 };
            byType[r.leaveType][r.status === 'APPROVED' ? 'approved' : r.status === 'REJECTED' ? 'rejected' : 'pending']++;
            if (r.status === 'APPROVED') byType[r.leaveType].totalDays += r.days;
        }

        // By employee (top consumers)
        const empDays: Record<string, { name: string; dept: string; days: number }> = {};
        for (const r of requests.filter(r => r.status === 'APPROVED')) {
            const key = r.employeeId;
            if (!empDays[key]) empDays[key] = {
                name: `${r.employee.firstName} ${r.employee.lastName}`,
                dept: r.employee.department?.name ?? '—', days: 0,
            };
            empDays[key].days += r.days;
        }

        // Monthly trend
        const byMonth: Record<number, number> = {};
        for (const r of requests.filter(r => r.status === 'APPROVED')) {
            const m = r.fromDate.getMonth() + 1;
            byMonth[m] = (byMonth[m] ?? 0) + r.days;
        }

        const recent = requests.slice(0, 30);
        const approverIds = [...new Set(recent.map(r => r.approvedBy).filter(Boolean))] as string[];
        let approverMap = new Map<string, string>();
        if (approverIds.length > 0) {
            const users = await this.prisma.user.findMany({
                where: { id: { in: approverIds } },
                select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } }
            });
            approverMap = new Map(users.map(u => [u.id, u.employee ? `${u.employee.firstName} ${u.employee.lastName}` : u.email.split('@')[0]]));
        }

        return {
            total: requests.length,
            approved: requests.filter(r => r.status === 'APPROVED').length,
            pending: requests.filter(r => r.status === 'PENDING').length,
            rejected: requests.filter(r => r.status === 'REJECTED').length,
            byType: Object.entries(byType).map(([type, v]) => ({ type, ...v }))
                .sort((a, b) => b.totalDays - a.totalDays),
            topEmployees: Object.values(empDays).sort((a, b) => b.days - a.days).slice(0, 10),
            monthlyTrend: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, days: byMonth[i + 1] ?? 0 })),
            recentRequests: recent.map(r => ({
                ...r,
                reviewerName: r.approvedBy
                    ? (approverMap.get(r.approvedBy) || 'Unknown')
                    : (r.status === 'CANCELLED' ? `${r.employee.firstName} ${r.employee.lastName}` : null)
            })),
        };
    }

    // ── Payroll Reports ─────────────────────────────────────────────────────────

    async payrollSummary(orgId: string, year: number) {
        const records = await this.prisma.payrollRecord.findMany({
            where: { orgId, year },
            include: {
                employee: {
                    select: {
                        id: true, firstName: true, lastName: true, employeeCode: true,
                        department: { select: { name: true } }
                    },
                },
            },
            orderBy: [{ month: 'asc' }, { employee: { firstName: 'asc' } }],
            take: REPORT_MAX_ROWS * 12,
        });

        // Monthly totals
        const monthly: Record<number, { gross: number; deductions: number; net: number; count: number; lateDeductions: number; minHoursDeductions: number }> = {};
        for (const r of records) {
            const rDeductions = r.totalDeductions;
            if (!monthly[r.month]) monthly[r.month] = { gross: 0, deductions: 0, net: 0, count: 0, lateDeductions: 0, minHoursDeductions: 0 };
            monthly[r.month].gross += r.grossEarnings;
            monthly[r.month].deductions += rDeductions;
            monthly[r.month].net += r.netPay;
            monthly[r.month].count++;
            monthly[r.month].lateDeductions += r.lateDeduction ?? 0;
            monthly[r.month].minHoursDeductions += r.minHoursDeduction ?? 0;
        }

        // By department
        const byDept: Record<string, { gross: number; net: number; count: number }> = {};
        for (const r of records) {
            const dept = r.employee.department?.name ?? 'Unassigned';
            if (!byDept[dept]) byDept[dept] = { gross: 0, net: 0, count: 0 };
            byDept[dept].gross += r.grossEarnings;
            byDept[dept].net += r.netPay;
            byDept[dept].count++;
        }

        const ytdGross = records.reduce((s, r) => s + r.grossEarnings, 0);
        const ytdNet = records.reduce((s, r) => s + r.netPay, 0);
        const ytdDeductions = records.reduce((s, r) => s + r.totalDeductions, 0);
        const ytdPF = records.reduce((s, r) => s + r.pfDeduction, 0);
        const ytdESI = records.reduce((s, r) => s + r.esiDeduction, 0);

        return {
            year,
            ytd: {
                gross: this.r2(ytdGross), net: this.r2(ytdNet),
                deductions: this.r2(ytdDeductions), pf: this.r2(ytdPF), esi: this.r2(ytdESI),
            },
            monthlyTrend: Array.from({ length: 12 }, (_, i) => ({
                month: i + 1,
                gross: this.r2(monthly[i + 1]?.gross ?? 0),
                net: this.r2(monthly[i + 1]?.net ?? 0),
                deductions: this.r2(monthly[i + 1]?.deductions ?? 0),
                count: monthly[i + 1]?.count ?? 0,
                lateDeductions: this.r2(monthly[i + 1]?.lateDeductions ?? 0),
                minHoursDeductions: this.r2(monthly[i + 1]?.minHoursDeductions ?? 0),
            })),
            byDepartment: Object.entries(byDept)
                .map(([dept, v]) => ({ dept, gross: this.r2(v.gross), net: this.r2(v.net), avgNet: this.r2(v.net / v.count) }))
                .sort((a, b) => b.gross - a.gross),
            records: records.map(r => ({
                ...r,
                totalDeductions: r.pfDeduction + r.esiDeduction + r.profTax + r.tds + r.lateDeduction + r.minHoursDeduction + r.otherDeductions,
                employeeName: `${r.employee.firstName} ${r.employee.lastName}`,
                department: r.employee.department?.name ?? '—',
            })),
        };
    }
}
