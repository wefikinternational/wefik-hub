import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { StorageService } from '../../storage/storage.service';
import { AttendanceService } from '../attendance.service';
import { breakSeconds, dayStatus, workedMinutes, workedSeconds } from '../attendance-time';
import { CODE_MINUTES, CODE_TRIES, codeHash, makeCode, permitCheck } from './clock-permit';
import { ClockRuleFields, resolveClockRule } from './clock-rules';

/** Photos stay for the day itself and three more days. */
export const PHOTO_DAYS = 3;
const HR_ROLES = ['ORG_ADMIN', 'HR_MANAGER', 'SUPER_ADMIN'];
export const isHr = (user: any) => HR_ROLES.includes(String(user?.role));
const PERSON = { id: true, userId: true, firstName: true, lastName: true, status: true, employmentType: true, departmentId: true, reportsToId: true } as const;
const NO = {
  CODE_NEEDED: 'Enter the code you got from HR',
  CODE_WRONG: 'That code is not right. Check it and try again',
  CODE_ENDED: 'This code no longer works. Ask HR for a new one',
  ASK_FIRST: 'Ask HR first. You can start when they approve',
  WAITING: 'HR has not answered yet',
  DECLINED: 'HR declined your request',
};

/** The date of today in the server's time zone (India), as the database stores dates. */
export const todayDate = (now = new Date()) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

/** Only real pictures: the first bytes decide, not the name the phone sent. */
function pictureType(b?: Buffer): { mime: string; ext: string } | null {
  if (!b || b.length < 1000) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { mime: 'image/png', ext: '.png' };
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
  return null;
}

/**
 * The working day as the person lives it: ask, start, break, go on, stop. AttendanceService keeps the records;
 * this service decides who may start and what they have to show (rules by HR), and looks after photos.
 */
@Injectable()
export class ClockService {
  private readonly logger = new Logger(ClockService.name);
  constructor(
    private prisma: PrismaService,
    private attendance: AttendanceService,
    private storage: StorageService,
    private notifications: NotificationsService,
  ) {}

  // ── The person ──────────────────────────────────────────────────────────

  async start(employeeId: string | null, orgId: string, dto: any, photo?: Buffer) {
    const person = await this.person(employeeId, orgId);
    const rule = await this.ruleOf(orgId, person);
    if (rule.photoIn && !photo) throw new BadRequestException('Take a photo to clock in');
    const permit = await this.usePermit(rule, person.id, dto.code);
    let key: string | null = null;
    try {
      key = photo ? await this.keepPhoto(orgId, photo) : null;
      const { code: _code, dayNote: _note, ...rest } = dto;
      const again = await this.prisma.attendance.findFirst({ where: { employeeId: person.id, date: todayDate(), checkIn: { not: null } }, select: { id: true } });
      const record: any = await this.attendance.checkIn(person.id, orgId, rest);
      // Only the first start of the day is news.
      if (record.checkIn && !again) void this.news(orgId, person, 'CLOCK_IN', `${this.nameOf(person)} is in`, `At ${this.clockText(new Date(record.checkIn))}${record.lateMark ? ', late' : ''}${record.workingFrom && record.workingFrom !== 'Office' ? `, from ${String(record.workingFrom).toLowerCase()}` : ''}`);
      if (!key) return record;
      // The first photo of the day stays; one from a second clock-in would hide it.
      if (record.checkInPhoto) { void this.dropPhoto(key); return record; }
      return await this.prisma.attendance.update({ where: { id: record.id }, data: { checkInPhoto: key } });
    } catch (e) {
      if (key) await this.dropPhoto(key);
      // Give the permission back, unless another tap got in at the same moment.
      if (permit && !(await this.prisma.attendance.findFirst({ where: { employeeId: person.id, date: todayDate(), checkIn: { not: null } } }))) {
        await this.prisma.clockPermit.updateMany({ where: { id: permit, status: 'USED' }, data: { status: 'APPROVED' } });
      }
      throw e;
    }
  }

  async pause(employeeId: string | null, orgId: string) {
    const person = await this.person(employeeId, orgId);
    const rule = await this.ruleOf(orgId, person);
    if (!rule.pause) throw new ForbiddenException('HR has switched off breaks in the timer');
    const rec = await this.running(person.id);
    // Two taps, or a tap from two phones: only the first one sets the time.
    await this.prisma.attendance.updateMany({ where: { id: rec.id, checkOut: null, pausedAt: null }, data: { pausedAt: new Date() } });
    return { ok: true };
  }

  async resume(employeeId: string | null, orgId: string) {
    const person = await this.person(employeeId, orgId);
    const rec = await this.running(person.id);
    if (rec.pausedAt) {
      const now = new Date();
      const workedSec = workedSeconds(rec, now);
      await this.prisma.attendance.updateMany({
        where: { id: rec.id, checkOut: null, pausedAt: rec.pausedAt },
        data: { pausedAt: null, sessionStart: now, breakSec: breakSeconds(rec, now), workedSec, totalMinutes: Math.round(workedSec / 60) },
      });
    }
    return { ok: true };
  }

  async stop(employeeId: string | null, orgId: string, dto: any, photo?: Buffer) {
    const person = await this.person(employeeId, orgId);
    const rule = await this.ruleOf(orgId, person);
    const dayNote = String(dto.dayNote ?? '').trim().slice(0, 1000);
    if (rule.dayNote && dayNote.length < 5) throw new BadRequestException('Write in a few words what you did today');
    if (rule.photoOut && !photo) throw new BadRequestException('Take a photo to clock out');
    const key = photo ? await this.keepPhoto(orgId, photo) : null;
    let record: any;
    try {
      const { code: _code, dayNote: _note, ...rest } = dto;
      record = await this.attendance.checkOut(person.id, orgId, rest);
    } catch (e) {
      if (key) await this.dropPhoto(key);
      throw e;
    }
    void this.news(orgId, person, 'CLOCK_OUT', `${this.nameOf(person)} is done for today`, `${Math.floor((record.totalMinutes ?? 0) / 60)} h ${(record.totalMinutes ?? 0) % 60} min${dayNote ? `: ${dayNote.slice(0, 150)}` : ''}`);
    if (!key && !dayNote) return record;
    const old = record.checkOutPhoto;
    const saved = await this.prisma.attendance.update({ where: { id: record.id }, data: { ...(key ? { checkOutPhoto: key } : {}), ...(dayNote ? { dayNote } : {}) } });
    if (key && old) void this.dropPhoto(old);
    return saved;
  }

  /** Ask HR to be let in, or for today's code. */
  async ask(employeeId: string | null, orgId: string) {
    const person = await this.person(employeeId, orgId);
    const rule = await this.ruleOf(orgId, person);
    if (rule.permission === 'NONE') throw new BadRequestException('You do not need permission. Just clock in');
    const date = todayDate();
    const open = await this.prisma.clockPermit.findFirst({ where: { employeeId: person.id, date, status: 'PENDING' } });
    if (open) return { id: open.id, status: open.status };
    const p = await this.prisma.clockPermit.create({ data: { orgId, employeeId: person.id, date, kind: rule.permission, status: 'PENDING' } });
    const name = `${person.firstName} ${person.lastName ?? ''}`.trim();
    await this.tellHr(orgId, person.userId, rule.permission === 'CODE' ? `${name} asks for a code` : `${name} asks to start work`, 'Answer on the Attendance page', '/attendance?view=today');
    return { id: p.id, status: p.status };
  }

  private lastTidy = 0;

  async status(employeeId: string | null, orgId: string) {
    if (!employeeId) return null;
    // Reminders and the removal of old photos also run when the outside scheduler does not: at most once in ten minutes.
    if (Date.now() - this.lastTidy > 600_000) { this.lastTidy = Date.now(); void this.housekeeping().catch((e) => this.logger.warn(`Housekeeping: ${e?.message}`)); }
    const person = await this.prisma.employee.findFirst({ where: { id: employeeId, orgId }, select: PERSON });
    if (!person) return null;
    const now = new Date(), date = todayDate(now);
    const [rule, record, shift, permits, workDay] = await Promise.all([
      this.ruleOf(orgId, person),
      this.attendance.getMyTodayRecord(employeeId),
      this.attendance.getEmployeeShiftInfo(employeeId),
      this.prisma.clockPermit.findMany({ where: { employeeId, date }, orderBy: { createdAt: 'desc' } }),
      this.attendance.isWorkingDay(orgId, date),
    ]);
    const answer = permitCheck(rule.permission, permits, undefined, now);
    const last = permits[0];
    return {
      now, rule, shift, workDay,
      permission: answer.ok ? 'OPEN' : answer.reason,
      hasCode: permits.some((p) => p.kind === 'CODE' && p.status === 'APPROVED' && p.attempts < CODE_TRIES && !!p.decidedAt && +now - +p.decidedAt <= CODE_MINUTES * 60_000),
      declinedNote: last?.status === 'DECLINED' ? last.note : null,
      asked: last?.status === 'PENDING',
      record: record && this.dayView(record, now),
    };
  }

  // ── HR ──────────────────────────────────────────────────────────────────

  async createCode(user: any, orgId: string, employeeId: string) {
    const person = await this.other(user, orgId, employeeId);
    const date = todayDate();
    await this.prisma.clockPermit.updateMany({ where: { employeeId, date, status: { in: ['PENDING', 'APPROVED'] } }, data: { status: 'REPLACED' } });
    const code = makeCode();
    const p = await this.prisma.clockPermit.create({ data: { orgId, employeeId, date, kind: 'CODE', status: 'PENDING', decidedById: user.id } });
    await this.prisma.clockPermit.update({ where: { id: p.id }, data: { status: 'APPROVED', codeHash: codeHash(p.id, code), decidedAt: new Date() } });
    return { code, minutes: CODE_MINUTES, name: person.firstName };
  }

  /** Let somebody start without having asked, for example after a phone call. */
  async letIn(user: any, orgId: string, employeeId: string) {
    const person = await this.other(user, orgId, employeeId);
    const date = todayDate();
    await this.prisma.clockPermit.updateMany({ where: { employeeId, date, status: { in: ['PENDING', 'APPROVED'] } }, data: { status: 'REPLACED' } });
    await this.prisma.clockPermit.create({ data: { orgId, employeeId, date, kind: 'APPROVAL', status: 'APPROVED', decidedById: user.id, decidedAt: new Date() } });
    await this.tell(orgId, person.userId, user.id, 'You can start now', 'HR approved your day. Clock in within one hour.', '/dashboard');
    return { ok: true };
  }

  async decide(user: any, orgId: string, id: string, ok: boolean, note?: string) {
    const p = await this.prisma.clockPermit.findFirst({ where: { id, orgId } });
    if (!p) throw new NotFoundException('Request not found');
    const person = await this.other(user, orgId, p.employeeId);
    // An approval opens the day whether the person needed a code or an approval.
    const done = await this.prisma.clockPermit.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: ok ? 'APPROVED' : 'DECLINED', kind: 'APPROVAL', decidedById: user.id, decidedAt: new Date(), note: note?.trim().slice(0, 300) || null },
    });
    if (!done.count) throw new BadRequestException('This request is already answered');
    await this.tell(orgId, person.userId, user.id, ok ? 'You can start now' : 'You cannot start yet', ok ? 'HR approved your day. Clock in within one hour.' : note?.trim() || 'HR declined your request.', '/dashboard');
    return { ok: true };
  }

  async rules(orgId: string) {
    const [rows, departments] = await Promise.all([
      this.prisma.clockRule.findMany({ where: { orgId } }),
      this.prisma.department.findMany({ where: { orgId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    const ids = rows.filter((r) => r.scope === 'PERSON').map((r) => r.target);
    const people = ids.length ? await this.prisma.employee.findMany({ where: { orgId, id: { in: ids } }, select: { id: true, firstName: true, lastName: true, profilePhoto: true } }) : [];
    return { rows, departments, people, photos: this.storage.keepsPrivateImages() };
  }

  async setRule(user: any, orgId: string, dto: { scope: string; target?: string; photoOffUntil?: string | null } & Partial<Record<keyof ClockRuleFields, any>>) {
    const target = dto.scope === 'ORG' ? '' : dto.target ?? '';
    if (dto.scope === 'PERSON') {
      const p = await this.prisma.employee.findFirst({ where: { id: target, orgId }, select: { id: true } });
      if (!p) throw new NotFoundException('Employee not found');
      if (user.employeeId === target && user.role !== 'ORG_ADMIN') throw new ForbiddenException('You cannot set the rules for yourself');
    }
    if (dto.scope === 'DEPARTMENT' && !(await this.prisma.department.findFirst({ where: { id: target, orgId }, select: { id: true } }))) throw new NotFoundException('Department not found');
    if ((dto.photoIn || dto.photoOut) && !this.storage.keepsPrivateImages()) throw new BadRequestException('Connect Cloudinary first. Photos are kept there and nowhere else');
    if (dto.photoOffUntil && dto.scope !== 'PERSON') throw new BadRequestException('Photos can be paused for one person only');
    const photoOffUntil = dto.photoOffUntil ? new Date(`${String(dto.photoOffUntil).slice(0, 10)}T00:00:00.000Z`) : null;
    if (photoOffUntil && (photoOffUntil < todayDate() || +photoOffUntil > +todayDate() + 366 * 86_400_000)) throw new BadRequestException('Choose a day from today on, at most a year ahead');
    const data = { permission: dto.permission ?? null, photoIn: dto.photoIn ?? null, photoOut: dto.photoOut ?? null, pause: dto.pause ?? null, dayNote: dto.dayNote ?? null, photoOffUntil, updatedBy: user.id };
    const where = { orgId_scope_target: { orgId, scope: dto.scope, target } };
    const { updatedBy: _by, ...fields } = data;
    if (Object.values(fields).every((v) => v === null)) await this.prisma.clockRule.deleteMany({ where: { orgId, scope: dto.scope, target } });
    else await this.prisma.clockRule.upsert({ where, create: { orgId, scope: dto.scope, target, ...data }, update: data });
    return this.rules(orgId);
  }

  /** Everybody's day right now, for HR (all) or a manager (own team). */
  async board(orgId: string, managerId?: string) {
    const now = new Date(), date = todayDate(now);
    const [people, rules, workDay, leaves, permits, records] = await Promise.all([
      this.prisma.employee.findMany({
        where: { orgId, status: 'ACTIVE', ...(managerId ? { OR: [{ reportsToId: managerId }, { id: managerId }] } : {}) },
        select: { ...PERSON, profilePhoto: true, employeeCode: true, department: { select: { name: true } }, designation: { select: { name: true } } },
        orderBy: { firstName: 'asc' },
      }),
      this.prisma.clockRule.findMany({ where: { orgId } }),
      this.attendance.isWorkingDay(orgId, date),
      this.prisma.leaveRequest.findMany({ where: { orgId, status: 'APPROVED', fromDate: { lte: date }, toDate: { gte: date } }, select: { employeeId: true, leaveType: true } }),
      this.prisma.clockPermit.findMany({ where: { orgId, date }, orderBy: { createdAt: 'desc' } }),
      this.prisma.attendance.findMany({ where: { orgId, OR: [{ date }, { checkIn: { not: null }, checkOut: null }] }, orderBy: { date: 'desc' } }),
    ]);
    const dayOf = new Map<string, any>();
    for (const r of records) if (!dayOf.has(r.employeeId) || (r.checkIn && !r.checkOut)) dayOf.set(r.employeeId, r);
    return {
      now, workDay,
      people: people.map((p) => {
        const rule = resolveClockRule(rules as any, p, date), rec = dayOf.get(p.id), mine = permits.filter((x) => x.employeeId === p.id);
        const leave = leaves.find((l) => l.employeeId === p.id);
        const asked = mine.find((x) => x.status === 'PENDING');
        const state = rec?.checkIn ? (rec.checkOut ? 'DONE' : rec.pausedAt ? 'BREAK' : 'WORKING') : asked ? 'ASKING' : leave ? 'LEAVE' : 'NOT_IN';
        return {
          id: p.id, firstName: p.firstName, lastName: p.lastName, code: p.employeeCode, photo: p.profilePhoto, department: p.department?.name ?? null, designation: p.designation?.name ?? null,
          state, leaveType: leave?.leaveType ?? null, permission: rule.permission, request: asked && { id: asked.id, kind: asked.kind, at: asked.createdAt },
          declined: !rec?.checkIn && mine[0]?.status === 'DECLINED',
          day: rec?.checkIn ? this.dayView(rec, now) : null,
        };
      }),
    };
  }

  /** Days the system closed because nobody clocked out. */
  toReview(orgId: string, managerId?: string) {
    return this.prisma.attendance.findMany({
      where: { orgId, needsReview: true, ...(managerId ? { employee: { reportsToId: managerId } } : {}) },
      orderBy: { date: 'desc' }, take: 100,
      select: { id: true, date: true, checkIn: true, checkOut: true, totalMinutes: true, breakSec: true, employee: { select: { id: true, firstName: true, lastName: true, profilePhoto: true } } },
    });
  }

  async review(user: any, orgId: string, id: string, end?: string) {
    const rec = await this.prisma.attendance.findFirst({ where: { id, orgId, needsReview: true }, include: { shift: true } });
    if (!rec?.checkIn) throw new NotFoundException('This day is already checked');
    if (user.employeeId === rec.employeeId && user.role !== 'ORG_ADMIN') throw new ForbiddenException('Somebody else has to check your hours');
    const checkOut = end ? new Date(end) : rec.checkOut!;
    if (isNaN(+checkOut) || checkOut < rec.checkIn || +checkOut - +rec.checkIn > 24 * 3_600_000 || checkOut > new Date()) throw new BadRequestException('The end must be after the start, and within 24 hours');
    const worked = Math.max(0, Math.round((+checkOut - +rec.checkIn) / 1000) - rec.breakSec), minutes = Math.round(worked / 60);
    const policy = (await this.attendance.isWorkingDay(orgId, rec.date)) ? await this.prisma.strictAttendancePolicy.findUnique({ where: { orgId } }) : null;
    return this.prisma.attendance.update({
      where: { id },
      data: { checkOut, sessionStart: null, workedSec: null, pausedAt: null, totalMinutes: minutes, overtimeMinutes: Math.max(0, minutes - (rec.shift?.minHours ?? 8) * 60), needsReview: false, ...dayStatus(policy, minutes) },
    });
  }

  // ── Photos ──────────────────────────────────────────────────────────────

  async photo(user: any, permissions: string[], orgId: string, attendanceId: string, which: 'in' | 'out') {
    const rec: any = await this.prisma.attendance.findFirst({ where: { id: attendanceId, orgId }, include: { employee: { select: { reportsToId: true } } } });
    const key = which === 'in' ? rec?.checkInPhoto : rec?.checkOutPhoto;
    const mine = user.employeeId && (rec?.employeeId === user.employeeId || rec?.employee?.reportsToId === user.employeeId);
    // The same answer for "no photo" and "not for you".
    if (!key || !(isHr(user) || permissions.includes('attendance:mark') || mine)) throw new NotFoundException('No photo');
    const buffer = await this.storage.getBuffer(key);
    return { buffer, type: pictureType(buffer)?.mime ?? 'application/octet-stream' };
  }

  /** Every ten minutes with the automatic clock-out: remind people who forgot to stop, and delete old photos. */
  async housekeeping(now = new Date()) {
    const open = await this.prisma.attendance.findMany({
      where: { checkIn: { not: null }, checkOut: null, remindedAt: null, shiftId: { not: null } },
      include: { shift: true, employee: { select: { userId: true } } }, take: 500,
    });
    for (const r of open) {
      const end = new Date(r.checkIn!), [h, m] = r.shift!.endTime.split(':').map(Number);
      end.setHours(h, m, 0, 0);
      if (end <= r.checkIn!) end.setDate(end.getDate() + 1);
      if (+now < +end + 30 * 60_000) continue;
      const first = await this.prisma.attendance.updateMany({ where: { id: r.id, remindedAt: null, checkOut: null }, data: { remindedAt: now } });
      if (first.count) await this.tell(r.orgId, r.employee.userId, undefined, 'Are you still working?', 'Your shift has ended and the timer is still running. Clock out when you stop.', '/dashboard');
    }
    const old = await this.prisma.attendance.findMany({
      where: { date: { lt: new Date(+todayDate(now) - PHOTO_DAYS * 86_400_000) }, OR: [{ checkInPhoto: { not: null } }, { checkOutPhoto: { not: null } }] },
      select: { id: true, checkInPhoto: true, checkOutPhoto: true }, take: 100,
    });
    for (const r of old) {
      for (const field of ['checkInPhoto', 'checkOutPhoto'] as const) {
        if (!r[field]) continue;
        // Forgotten only when it is really gone; otherwise the next round tries again.
        await this.storage.delete(r[field]!).then(
          () => this.prisma.attendance.update({ where: { id: r.id }, data: { [field]: null } }),
          (e: any) => this.logger.warn(`Old photo: ${e?.message}`),
        );
      }
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────

  private dayView(r: any, now: Date) {
    const end = r.checkOut ?? now;
    return {
      id: r.id, date: r.date, checkIn: r.checkIn, checkOut: r.checkOut, pausedAt: r.checkOut ? null : r.pausedAt, lateMark: r.lateMark, status: r.status, workingFrom: r.workingFrom,
      workedSec: r.checkOut ? r.workedSec ?? (r.totalMinutes ?? workedMinutes(r, end)) * 60 : workedSeconds(r, now),
      breakSec: r.checkOut ? r.breakSec ?? 0 : breakSeconds(r, now),
      dayNote: r.dayNote ?? null, needsReview: !!r.needsReview, photoIn: !!r.checkInPhoto, photoOut: !!r.checkOutPhoto,
    };
  }

  private async person(id: string | null, orgId: string) {
    const p = id ? await this.prisma.employee.findFirst({ where: { id, orgId }, select: PERSON }) : null;
    if (!p) throw new BadRequestException('Your login is not linked to an employee. Ask HR to link it');
    return p;
  }

  /** Somebody of this company who is not the one answering. Only the owner's account may act for itself. */
  private async other(user: any, orgId: string, id: string) {
    if (user.employeeId === id && user.role !== 'ORG_ADMIN') throw new ForbiddenException('You cannot do this for yourself. Ask another HR person');
    const p = await this.prisma.employee.findFirst({ where: { id, orgId }, select: PERSON });
    if (!p) throw new NotFoundException('Employee not found');
    return p;
  }

  private async ruleOf(orgId: string, person: any) {
    const rule = resolveClockRule((await this.prisma.clockRule.findMany({ where: { orgId } })) as any, person, todayDate());
    // Without a place for photos nobody is asked for one: a missing setting must not keep people from working.
    return this.storage.keepsPrivateImages() ? rule : { ...rule, photoIn: false, photoOut: false };
  }

  private async running(employeeId: string) {
    const rec = await this.prisma.attendance.findFirst({ where: { employeeId, checkIn: { not: null }, checkOut: null }, orderBy: { checkIn: 'desc' } });
    if (!rec) throw new BadRequestException('You are not clocked in');
    return rec;
  }

  /** Checks the permission and uses it up. Returns its id, so that a failed clock-in can give it back. */
  private async usePermit(rule: ClockRuleFields, employeeId: string, typed?: string): Promise<string | null> {
    if (rule.permission === 'NONE') return null;
    const now = new Date();
    let permits = await this.prisma.clockPermit.findMany({ where: { employeeId, date: todayDate(now) }, orderBy: { createdAt: 'desc' } });
    const open = permits.find((p) => p.kind === 'CODE' && p.status === 'APPROVED');
    if (rule.permission === 'CODE' && typed?.trim() && open && !permits.some((p) => p.status === 'USED')) {
      // The try is counted before the code is compared, so that many tries at once cannot get around the limit.
      const counted = await this.prisma.clockPermit.updateMany({ where: { id: open.id, attempts: { lt: CODE_TRIES } }, data: { attempts: { increment: 1 } } });
      if (!counted.count) throw new BadRequestException(NO.CODE_ENDED);
      permits = permits.map((p) => (p.id === open.id ? { ...p, attempts: 0 } : p));
    }
    const answer = permitCheck(rule.permission, permits, typed, now);
    if (!answer.ok) throw new BadRequestException(answer.reason === 'DECLINED' && permits[0]?.note ? permits[0].note : NO[answer.reason]);
    if (!answer.use) return null;
    const used = await this.prisma.clockPermit.updateMany({ where: { id: answer.use, status: 'APPROVED' }, data: { status: 'USED' } });
    if (!used.count) throw new BadRequestException(NO.CODE_ENDED);
    return answer.use;
  }

  private async keepPhoto(orgId: string, buffer: Buffer) {
    const type = pictureType(buffer);
    if (!type) throw new BadRequestException('The photo did not arrive. Take it again');
    try {
      return (await this.storage.uploadPrivateImage(buffer, `orgs/${orgId}/attendance`, type.mime)).key;
    } catch (e: any) {
      this.logger.error(`Photo not saved: ${e?.message}`);
      throw new BadRequestException('Your photo could not be saved. Try again in a moment; if it keeps failing, tell HR');
    }
  }
  private dropPhoto(key: string) {
    return this.storage.delete(key).catch((e: any) => this.logger.warn(`Photo not deleted: ${e?.message}`));
  }

  private nameOf(p: { firstName: string; lastName?: string | null }) { return `${p.firstName} ${p.lastName ?? ''}`.trim(); }
  private clockText(d: Date) { return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).toUpperCase(); }
  /** For HR to know, not to answer. Everybody in HR can switch it off for themselves. */
  private async news(orgId: string, person: any, type: string, title: string, message: string) {
    try {
      const hr = await this.prisma.user.findMany({ where: { orgId, role: { in: ['ORG_ADMIN', 'HR_MANAGER'] }, active: true }, select: { id: true, emailPreferences: true } });
      for (const u of hr) if (String((u.emailPreferences as any)?.starts) !== 'false') await this.notifications.createNotification({ orgId, recipientId: u.id, senderId: person.userId ?? undefined, title, message, type, link: '/attendance?view=today', quiet: true });
    } catch (e: any) { this.logger.warn(`Notice not sent: ${e?.message}`); }
  }

  private async tell(orgId: string, userId: string | null | undefined, senderId: string | undefined, title: string, message: string, link: string, ask = false) {
    if (!userId) return;
    await this.notifications.createNotification({ orgId, recipientId: userId, senderId, title, message, type: 'CLOCK', link, ask }).catch((e: any) => this.logger.warn(`Notice not sent: ${e?.message}`));
  }
  private async tellHr(orgId: string, from: string | null | undefined, title: string, message: string, link: string) {
    const hr = await this.prisma.user.findMany({ where: { orgId, role: { in: ['ORG_ADMIN', 'HR_MANAGER'] }, active: true }, select: { id: true } });
    for (const u of hr) await this.tell(orgId, u.id, from ?? undefined, title, message, link, true);
  }
}
