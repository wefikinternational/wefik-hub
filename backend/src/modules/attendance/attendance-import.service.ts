import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import * as XLSX from "xlsx";
import { PrismaService } from "../../prisma/prisma.service";

type ParsedStatus =
  | "PRESENT"
  | "ABSENT"
  | "HALF_DAY"
  | "ON_LEAVE"
  | "HOLIDAY"
  | "WEEKEND";

const STATUS_ALIASES: Record<string, ParsedStatus> = {
  present: "PRESENT",
  p: "PRESENT",
  absent: "ABSENT",
  a: "ABSENT",
  halfday: "HALF_DAY",
  half: "HALF_DAY",
  hd: "HALF_DAY",
  onleave: "ON_LEAVE",
  leave: "ON_LEAVE",
  l: "ON_LEAVE",
  holiday: "HOLIDAY",
  h: "HOLIDAY",
  weekend: "WEEKEND",
  weekoff: "WEEKEND",
  wo: "WEEKEND",
  off: "WEEKEND",
};

const TIME_STATUSES: ParsedStatus[] = ["PRESENT", "HALF_DAY"];
const MAX_ROWS = 5000;

export interface AttendanceImportRow {
  row: number;
  email: string;
  employeeName: string;
  date: string;
  status: ParsedStatus | null;
  checkIn: string | null;
  checkOut: string | null;
  checkOutDate: string | null;
  shift: string | null;
  note: string | null;
  action: "create" | "update" | null;
  isValid: boolean;
  issues: string[];
  /** Does not block the row; something HR should know before importing. */
  warnings: string[];
}

/**
 * Excel import of attendance history. Kept in its own service so the live attendance code is untouched.
 * Rows are matched on (employee, date): re-uploading the same file updates, it never duplicates.
 */
@Injectable()
export class AttendanceImportService {
  private readonly logger = new Logger(AttendanceImportService.name);

  constructor(private prisma: PrismaService) {}

  // ───────────────────────── helpers ─────────────────────────
  private clean(h: string) {
    return String(h || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  private findHeader(headers: string[], ...candidates: string[]) {
    const want = candidates.map((c) => this.clean(c));
    return headers.find((h) => want.includes(this.clean(h)));
  }

  private pad(n: number) {
    return String(n).padStart(2, "0");
  }

  private parseDate(val: any): string | null {
    if (val === null || val === undefined || val === "") return null;
    let y: number, m: number, d: number;
    if (val instanceof Date && !isNaN(val.getTime())) {
      y = val.getFullYear();
      m = val.getMonth() + 1;
      d = val.getDate();
    } else if (typeof val === "number") {
      const js = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (isNaN(js.getTime())) return null;
      y = js.getUTCFullYear();
      m = js.getUTCMonth() + 1;
      d = js.getUTCDate();
    } else if (typeof val === "string") {
      const s = val.trim();
      let mt = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (mt) {
        y = +mt[1];
        m = +mt[2];
        d = +mt[3];
      } else {
        mt = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
        if (!mt) return null;
        d = +mt[1];
        m = +mt[2];
        y = +mt[3];
      }
    } else return null;
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (
      probe.getUTCFullYear() !== y ||
      probe.getUTCMonth() !== m - 1 ||
      probe.getUTCDate() !== d
    )
      return null;
    return `${y}-${this.pad(m)}-${this.pad(d)}`;
  }

  /** Returns 'HH:mm', '' when empty, or null when it cannot be read. */
  private parseTime(val: any): string | null {
    if (val === null || val === undefined || String(val).trim() === "")
      return "";
    if (typeof val === "number") {
      const frac = val - Math.floor(val);
      const mins = Math.round(frac * 1440) % 1440;
      return `${this.pad(Math.floor(mins / 60))}:${this.pad(mins % 60)}`;
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      return `${this.pad(val.getHours())}:${this.pad(val.getMinutes())}`;
    }
    const s = String(val).trim().toUpperCase();
    const mt = s.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(AM|PM)?$/);
    if (!mt) return null;
    let h = +mt[1];
    const mi = +mt[2];
    if (mi > 59) return null;
    if (mt[3]) {
      if (h < 1 || h > 12) return null;
      if (mt[3] === "PM" && h < 12) h += 12;
      if (mt[3] === "AM" && h === 12) h = 0;
    } else if (h > 23) return null;
    return `${this.pad(h)}:${this.pad(mi)}`;
  }

  private toMin(t: string) {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  }

  private todayYmd() {
    const n = new Date();
    return `${n.getFullYear()}-${this.pad(n.getMonth() + 1)}-${this.pad(n.getDate())}`;
  }

  // ───────────────────────── template ─────────────────────────
  async generateTemplate(orgId: string): Promise<Buffer> {
    const [employees, shifts] = await Promise.all([
      this.prisma.employee.findMany({
        where: { orgId, status: "ACTIVE" },
        take: 3,
        orderBy: { createdAt: "asc" },
        select: { email: true, user: { select: { email: true } } },
      }),
      this.prisma.shiftMaster.findMany({
        where: { orgId, isActive: true },
        orderBy: { name: "asc" },
        select: { name: true },
      }),
    ]);

    const y = new Date(Date.now() - 86400000);
    const ymd = `${y.getFullYear()}-${this.pad(y.getMonth() + 1)}-${this.pad(y.getDate())}`;
    const emails = employees
      .map((e) => e.user?.email || e.email)
      .filter(Boolean) as string[];
    const e1 = emails[0] || "employee1@company.com";
    const e2 = emails[1] || emails[0] || "employee2@company.com";
    const e3 = emails[2] || emails[0] || "employee3@company.com";
    const shift = shifts[0]?.name || "";
    const nx = new Date(y.getTime() + 86400000);
    const nextYmd = `${nx.getFullYear()}-${this.pad(nx.getMonth() + 1)}-${this.pad(nx.getDate())}`;

    const headers = [
      "Employee Email",
      "Date",
      "Status",
      "Check In",
      "Check Out",
      "Check Out Date",
      "Shift",
      "Note",
    ];
    const rows = [
      headers,
      [e1, ymd, "Present", "09:30", "18:30", "", shift, ""],
      [e2, ymd, "Half Day", "09:30", "13:30", "", "", "Doctor appointment"],
      [e3, ymd, "Absent", "", "", "", "", "Uninformed absence"],
      [
        e1,
        ymd,
        "Present",
        "22:00",
        "06:00",
        nextYmd,
        "",
        "Night shift: Date is the day it STARTED",
      ],
    ];
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = [
      { wch: 30 },
      { wch: 12 },
      { wch: 12 },
      { wch: 10 },
      { wch: 10 },
      { wch: 16 },
      { wch: 18 },
      { wch: 34 },
    ];

    const help = [
      ["Column", "Required", "What to enter"],
      [
        "Employee Email",
        "Yes",
        "Work email of the employee, exactly as in WefikHR.",
      ],
      [
        "Date",
        "Yes",
        "YYYY-MM-DD or DD/MM/YYYY. For a night shift this is the day the shift STARTED (the day of the check in). Cannot be in the future or before the employee's joining date.",
      ],
      [
        "Status",
        "Yes*",
        "Present, Absent, Half Day, On Leave, Holiday or Weekend. *May be left blank only when a Check In time is given (then it is Present).",
      ],
      [
        "Check In",
        "No",
        "Time such as 09:30 or 9:30 AM. Only for Present and Half Day.",
      ],
      ["Check Out", "No", "Time such as 18:30. Needs a Check In."],
      [
        "Check Out Date",
        "No",
        "Only when the check out is on a later day (night shifts). Blank = same day, or the next day automatically when the shift is a night shift. At most 1 day after Date.",
      ],
      [
        "Shift",
        "No",
        "Shift name exactly as in WefikHR. Blank = the employee's shift on that date. Used for the late mark.",
      ],
      ["Note", "No", "Free text. Blank keeps the existing note."],
      [],
      ["How it works"],
      [
        "One row per employee per day (the day the shift starts). Re-uploading a day that already has a record UPDATES it; nothing is duplicated.",
      ],
      [
        "Night shifts: check in 22:00 on 10 Apr and check out 06:00 on 11 Apr is ONE row with Date 10 Apr. The next night is a separate row with Date 11 Apr.",
      ],
      [
        "Worked hours are calculated from Check In and Check Out. A late mark is set when Check In is after shift start plus grace.",
      ],
      [
        'Status "On Leave" here only marks attendance. It does not create a leave request or change leave balances.',
      ],
    ];
    const helpSheet = XLSX.utils.aoa_to_sheet(help);
    helpSheet["!cols"] = [{ wch: 18 }, { wch: 10 }, { wch: 110 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Attendance");
    XLSX.utils.book_append_sheet(wb, helpSheet, "Instructions");
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  }

  // ───────────────────────── preview ─────────────────────────
  async preview(file: Express.Multer.File, orgId: string) {
    if (!file || !file.buffer)
      throw new BadRequestException("Excel file is required");

    let wb: XLSX.WorkBook;
    try {
      wb = XLSX.read(file.buffer, { type: "buffer" });
    } catch {
      throw new BadRequestException("Invalid Excel file format");
    }
    const sheetName = wb.SheetNames[0];
    if (!sheetName) throw new BadRequestException("Excel sheet is empty");
    const raw = XLSX.utils.sheet_to_json<Record<string, any>>(
      wb.Sheets[sheetName],
      { defval: "" },
    );
    if (!raw.length)
      throw new BadRequestException("No data rows found in Excel sheet");
    if (raw.length > MAX_ROWS)
      throw new BadRequestException(
        `Too many rows (${raw.length}). Import at most ${MAX_ROWS} rows at a time.`,
      );

    const headers = Object.keys(raw[0]);
    const hEmail = this.findHeader(
      headers,
      "Employee Email",
      "Email",
      "Work Email",
    );
    const hDate = this.findHeader(headers, "Date", "Attendance Date");
    const hStatus = this.findHeader(headers, "Status", "Attendance Status");
    const hIn = this.findHeader(
      headers,
      "Check In",
      "CheckIn",
      "In Time",
      "In",
    );
    const hOut = this.findHeader(
      headers,
      "Check Out",
      "CheckOut",
      "Out Time",
      "Out",
    );
    const hOutDate = this.findHeader(
      headers,
      "Check Out Date",
      "CheckOut Date",
      "Out Date",
    );
    const hShift = this.findHeader(headers, "Shift", "Shift Name");
    const hNote = this.findHeader(
      headers,
      "Note",
      "Notes",
      "Remarks",
      "Reason",
    );
    if (!hEmail || !hDate) {
      throw new BadRequestException(
        'Excel file must contain "Employee Email" and "Date" columns.',
      );
    }

    const [employees, shifts] = await Promise.all([
      this.prisma.employee.findMany({
        where: { orgId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          joiningDate: true,
          user: { select: { email: true } },
        },
      }),
      this.prisma.shiftMaster.findMany({
        where: { orgId },
        select: {
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          graceMinutes: true,
        },
      }),
    ]);

    const empByEmail = new Map<string, any>();
    for (const e of employees) {
      if (e.email) empByEmail.set(e.email.toLowerCase().trim(), e);
      if (e.user?.email) empByEmail.set(e.user.email.toLowerCase().trim(), e);
    }
    const shiftByName = new Map(
      shifts.map((s) => [s.name.toLowerCase().trim(), s]),
    );
    const shiftById = new Map(shifts.map((s) => [s.id, s]));

    // First pass: parse each row and find which employees/dates are touched.
    const parsed = raw.map((r, idx) => {
      const email = String(r[hEmail] ?? "").trim();
      return {
        idx,
        row: idx + 2,
        email,
        emp: email ? empByEmail.get(email.toLowerCase()) : undefined,
        date: this.parseDate(r[hDate]),
        dateRaw: r[hDate],
        statusRaw: hStatus ? String(r[hStatus] ?? "").trim() : "",
        inRaw: hIn ? r[hIn] : "",
        outRaw: hOut ? r[hOut] : "",
        outDateRaw: hOutDate ? r[hOutDate] : "",
        shiftRaw: hShift ? String(r[hShift] ?? "").trim() : "",
        note: hNote ? String(r[hNote] ?? "").trim() : "",
      };
    });

    const empIds = [
      ...new Set(parsed.filter((p) => p.emp).map((p) => p.emp.id)),
    ];
    const dates = parsed.map((p) => p.date).filter(Boolean) as string[];
    const minDate = dates.length
      ? dates.reduce((a, b) => (a < b ? a : b))
      : null;
    const maxDate = dates.length
      ? dates.reduce((a, b) => (a > b ? a : b))
      : null;

    const [existing, assignments] = await Promise.all([
      empIds.length && minDate && maxDate
        ? this.prisma.attendance.findMany({
            where: {
              orgId,
              employeeId: { in: empIds },
              date: {
                gte: new Date(`${minDate}T00:00:00.000Z`),
                lte: new Date(`${maxDate}T00:00:00.000Z`),
              },
            },
            select: { employeeId: true, date: true },
          })
        : Promise.resolve([] as any[]),
      empIds.length
        ? this.prisma.shiftAssignment.findMany({
            where: { employeeId: { in: empIds } },
            select: {
              employeeId: true,
              shiftId: true,
              effectiveFrom: true,
              effectiveTo: true,
            },
          })
        : Promise.resolve([] as any[]),
    ]);
    const existingKeys = new Set(
      existing.map(
        (a: any) =>
          `${a.employeeId}|${new Date(a.date).toISOString().slice(0, 10)}`,
      ),
    );

    const shiftOn = (employeeId: string, ymd: string) => {
      const day = new Date(`${ymd}T00:00:00.000Z`).getTime();
      const hits = assignments
        .filter(
          (a: any) =>
            a.employeeId === employeeId &&
            new Date(a.effectiveFrom).getTime() <= day &&
            (!a.effectiveTo || new Date(a.effectiveTo).getTime() >= day),
        )
        .sort(
          (a: any, b: any) =>
            new Date(b.effectiveFrom).getTime() -
            new Date(a.effectiveFrom).getTime(),
        );
      return hits.length ? shiftById.get(hits[0].shiftId) : undefined;
    };

    const today = this.todayYmd();
    const seen = new Map<string, number>();
    const rowPreviews: Array<AttendanceImportRow & { _calc?: any }> = [];

    for (const p of parsed) {
      const issues: string[] = [];
      const warnings: string[] = [];

      if (!p.email) issues.push("Employee email is required");
      else if (!p.emp)
        issues.push(
          `Employee with email "${p.email}" not found in your organization`,
        );

      if (!p.date)
        issues.push(
          p.dateRaw === "" || p.dateRaw === undefined
            ? "Date is required"
            : "Invalid date (use YYYY-MM-DD or DD/MM/YYYY)",
        );
      else if (p.date > today)
        issues.push("Attendance cannot be imported for a future date");

      if (p.emp && p.date && p.emp.joiningDate) {
        const joined = new Date(p.emp.joiningDate).toISOString().slice(0, 10);
        if (p.date < joined) issues.push(`Before the joining date (${joined})`);
      }

      const tIn = this.parseTime(p.inRaw);
      const tOut = this.parseTime(p.outRaw);
      if (tIn === null) issues.push("Invalid Check In time (use e.g. 09:30)");
      if (tOut === null) issues.push("Invalid Check Out time (use e.g. 18:30)");
      const checkIn = tIn || "";
      const checkOut = tOut || "";

      let status: ParsedStatus | null = null;
      if (p.statusRaw) {
        status = STATUS_ALIASES[this.clean(p.statusRaw)] || null;
        if (!status)
          issues.push(
            `Invalid Status "${p.statusRaw}". Allowed: Present, Absent, Half Day, On Leave, Holiday, Weekend`,
          );
      } else if (checkIn) {
        status = "PRESENT";
      } else {
        issues.push("Status is required (or give a Check In time)");
      }

      if (status && !TIME_STATUSES.includes(status) && (checkIn || checkOut)) {
        issues.push(
          `Check In/Out can only be given for Present or Half Day, not ${status.replace("_", " ").toLowerCase()}`,
        );
      }
      if (checkOut && !checkIn) issues.push("Check Out needs a Check In time");

      // Optional date of the check out (night shifts that end the next day).
      let outDate: string | null = null;
      if (
        p.outDateRaw !== "" &&
        p.outDateRaw !== null &&
        p.outDateRaw !== undefined
      ) {
        outDate = this.parseDate(p.outDateRaw);
        if (!outDate)
          issues.push("Invalid Check Out Date (use YYYY-MM-DD or DD/MM/YYYY)");
        else if (!checkOut)
          issues.push("Check Out Date needs a Check Out time");
        else if (p.date) {
          const dayMs = 86400000;
          const gap = Math.round(
            (Date.parse(`${outDate}T00:00:00Z`) -
              Date.parse(`${p.date}T00:00:00Z`)) /
              dayMs,
          );
          if (gap < 0 || gap > 1)
            issues.push(
              "Check Out Date must be the same day as Date or the next day",
            );
        }
      }

      let shiftName: string | null = null;
      let shiftId: string | undefined;
      let shift: any;
      if (p.shiftRaw) {
        shift = shiftByName.get(p.shiftRaw.toLowerCase().trim());
        if (!shift) issues.push(`Shift "${p.shiftRaw}" not found`);
        else {
          shiftId = shift.id;
          shiftName = shift.name;
        }
      } else if (p.emp && p.date) {
        shift = shiftOn(p.emp.id, p.date);
      }

      // Worked minutes. A check out at or before the check in is read as the next day only for night shifts.
      let totalMinutes: number | null = null;
      let lateMark = false;
      let outAt: string | null = null; // yyyy-mm-dd of the actual check out
      if (status && TIME_STATUSES.includes(status) && checkIn) {
        if (checkOut) {
          let diff = this.toMin(checkOut) - this.toMin(checkIn);
          if (outDate && p.date && outDate > p.date) {
            diff += 1440; // explicit next-day check out
            outAt = outDate;
          } else if (diff <= 0) {
            const overnight =
              shift && this.toMin(shift.endTime) <= this.toMin(shift.startTime);
            if (overnight) {
              diff += 1440;
              if (p.date)
                outAt = new Date(Date.parse(`${p.date}T00:00:00Z`) + 86400000)
                  .toISOString()
                  .slice(0, 10);
            } else
              issues.push(
                'Check Out is not after Check In. For a night shift, fill "Check Out Date" or the Shift column',
              );
          }
          if (diff > 0) totalMinutes = diff;
        }
        if (status === "PRESENT" && shift) {
          lateMark =
            this.toMin(checkIn) >
            this.toMin(shift.startTime) + (shift.graceMinutes ?? 0);
        }
        if (status === "PRESENT" && !shift) {
          warnings.push(
            "No shift on this date, so no late mark is calculated (fill the Shift column to get one)",
          );
        }
        if (totalMinutes !== null && totalMinutes > 1440)
          issues.push("Worked time cannot be more than 24 hours");
      }

      let action: "create" | "update" | null = null;
      if (p.emp && p.date) {
        const key = `${p.emp.id}|${p.date}`;
        if (seen.has(key))
          issues.push(
            `Duplicate of row ${seen.get(key)}: only one record per employee per day (a night shift belongs to the day it starts)`,
          );
        else seen.set(key, p.row);
        action = existingKeys.has(key) ? "update" : "create";
      }

      const isValid = issues.length === 0;
      rowPreviews.push({
        row: p.row,
        email: p.email,
        employeeName: p.emp
          ? `${p.emp.firstName} ${p.emp.lastName}`
          : "Unknown Employee",
        date: p.date || String(p.dateRaw ?? ""),
        status,
        checkIn: checkIn || null,
        checkOut: checkOut || null,
        checkOutDate: outAt && p.date && outAt !== p.date ? outAt : null,
        shift: shiftName,
        note: p.note || null,
        action: isValid ? action : null,
        isValid,
        issues,
        warnings: isValid ? warnings : [],
        _calc: isValid
          ? {
              employeeId: p.emp.id,
              shiftId: shiftId ?? null,
              totalMinutes,
              lateMark,
            }
          : undefined,
      });
    }

    // A night-shift row must end before the same employee's next row starts.
    const byEmp = new Map<
      string,
      Array<AttendanceImportRow & { _calc?: any }>
    >();
    for (const rp of rowPreviews) {
      if (!rp.isValid || !rp.checkIn || !rp.checkOut) continue;
      const k = rp._calc.employeeId;
      byEmp.set(k, [...(byEmp.get(k) || []), rp]);
    }
    const startMs = (rp: AttendanceImportRow) =>
      Date.parse(`${rp.date}T${rp.checkIn}:00Z`);
    for (const list of byEmp.values()) {
      list.sort((a, b) => startMs(a) - startMs(b));
      for (let i = 0; i < list.length - 1; i++) {
        const end =
          startMs(list[i]) + (list[i]._calc.totalMinutes || 0) * 60000;
        if (end > startMs(list[i + 1])) {
          list[i].isValid = false;
          list[i].action = null;
          list[i].warnings = [];
          list[i].issues.push(
            `Check Out runs past the Check In on row ${list[i + 1].row}`,
          );
        }
      }
    }

    const validCount = rowPreviews.filter((r) => r.isValid).length;
    return {
      warningCount: rowPreviews.filter(
        (r) => r.isValid && r.warnings.length > 0,
      ).length,
      totalRows: raw.length,
      validCount,
      invalidCount: raw.length - validCount,
      willCreate: rowPreviews.filter((r) => r.isValid && r.action === "create")
        .length,
      willUpdate: rowPreviews.filter((r) => r.isValid && r.action === "update")
        .length,
      rowPreviews,
    };
  }

  // ───────────────────────── import ─────────────────────────
  async import(file: Express.Multer.File, orgId: string) {
    const pv = await this.preview(file, orgId);
    const valid = pv.rowPreviews.filter((r) => r.isValid);
    if (valid.length === 0)
      throw new BadRequestException("No valid attendance rows found to import");

    let created = 0;
    let updated = 0;
    const errors: Array<{ row: number; email: string; message: string }> = [];

    const run = async (r: any) => {
      const c = r._calc;
      const date = new Date(`${r.date}T00:00:00.000Z`);
      const times = r.status === "PRESENT" || r.status === "HALF_DAY";
      let checkInAt: Date | null = null;
      let checkOutAt: Date | null = null;
      if (times && r.checkIn) {
        checkInAt = new Date(`${r.date}T${r.checkIn}:00`); // server-local time, same as manual / bulk marking
        if (r.checkOut && c.totalMinutes != null)
          checkOutAt = new Date(checkInAt.getTime() + c.totalMinutes * 60000);
      }
      const common = {
        status: r.status,
        checkIn: checkInAt,
        checkOut: checkOutAt,
        totalMinutes: checkInAt && checkOutAt ? c.totalMinutes : null,
        lateMark: c.lateMark,
        ...(r.note ? { note: r.note } : {}),
        ...(c.shiftId ? { shiftId: c.shiftId } : {}),
      };
      const where = { employeeId_date: { employeeId: c.employeeId, date } };
      // Upsert for both cases: safe even if the day was added or removed between preview and import.
      await this.prisma.attendance.upsert({
        where,
        update: { ...common, sessionStart: null, workedSec: null, pausedAt: null, needsReview: false },
        create: {
          employeeId: c.employeeId,
          orgId,
          date,
          source: "import",
          note: r.note || undefined,
          ...common,
        },
      });
      if (r.action === "update") updated++;
      else created++;
    };

    for (let i = 0; i < valid.length; i += 25) {
      const batch = valid.slice(i, i + 25);
      const res = await Promise.allSettled(batch.map((r) => run(r)));
      res.forEach((x, j) => {
        if (x.status === "rejected") {
          const r = batch[j];
          this.logger.error(
            `Attendance import row ${r.row} failed: ${(x.reason as any)?.message || x.reason}`,
          );
          errors.push({
            row: r.row,
            email: r.email,
            message: (x.reason as any)?.message || "Failed to save",
          });
        }
      });
    }

    const importedCount = created + updated;
    return {
      success: true,
      message: `Imported ${importedCount} attendance record(s): ${created} new, ${updated} updated`,
      totalRows: pv.totalRows,
      importedCount,
      createdCount: created,
      updatedCount: updated,
      skippedCount: pv.totalRows - importedCount,
      errorCount: errors.length,
      errors,
    };
  }
}
