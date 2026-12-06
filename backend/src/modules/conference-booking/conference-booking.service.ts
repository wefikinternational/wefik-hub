import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  CreateBookingDto,
  RepeatFrequency,
  UpdateBookingDto,
} from "./dto/conference-booking.dto";

export const MAX_OCCURRENCES = 120;
export const MAX_SERIES_DAYS = 366;
const MAX_RANGE_DAYS = 62;
const DAY_MS = 86_400_000;

/** 'yyyy-mm-dd' -> UTC-midnight Date (used for @db.Date columns). */
export function parseDay(value: string, field = "date"): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) throw new BadRequestException(`${field} must be yyyy-mm-dd`);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (
    d.getUTCFullYear() !== +m[1] ||
    d.getUTCMonth() !== +m[2] - 1 ||
    d.getUTCDate() !== +m[3]
  ) {
    throw new BadRequestException(`${field} is not a real date`);
  }
  return d;
}

export const fmtDay = (d: Date) => d.toISOString().slice(0, 10);

/** 'HH:mm' (or '24:00') -> minutes since midnight. */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export const fmtMinutes = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const niceDay = (d: Date) =>
  `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const to12h = (n: number) => {
  const h = Math.floor(n / 60),
    m = n % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 && h < 24 ? "PM" : "AM"}`;
};

const daysInMonth = (y: number, m0: number) =>
  new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** All booking days of a series, first day included, `until` inclusive. */
export function expandDates(
  start: Date,
  frequency: RepeatFrequency,
  until: Date,
): Date[] {
  if (until.getTime() < start.getTime())
    throw new BadRequestException(
      "Repeat end date must be on or after the booking date",
    );
  if ((until.getTime() - start.getTime()) / DAY_MS > MAX_SERIES_DAYS) {
    throw new BadRequestException(
      "A repeating booking can run for at most 12 months",
    );
  }
  const out: Date[] = [];
  const push = (d: Date) => {
    out.push(d);
    if (out.length > MAX_OCCURRENCES) {
      throw new BadRequestException(
        `A repeating booking can have at most ${MAX_OCCURRENCES} occurrences`,
      );
    }
  };
  if (frequency === "MONTHLY") {
    const y0 = start.getUTCFullYear(),
      m0 = start.getUTCMonth(),
      day = start.getUTCDate();
    for (let i = 0; ; i++) {
      const y = y0 + Math.floor((m0 + i) / 12);
      const m = (m0 + i) % 12;
      const d = new Date(Date.UTC(y, m, Math.min(day, daysInMonth(y, m))));
      if (d.getTime() > until.getTime()) break;
      push(d);
    }
    return out;
  }
  const step = frequency === "WEEKLY" ? 7 : 1;
  for (let t = start.getTime(); t <= until.getTime(); t += step * DAY_MS) {
    const d = new Date(t);
    if (
      frequency === "WEEKDAYS" &&
      (d.getUTCDay() === 0 || d.getUTCDay() === 6)
    )
      continue;
    push(d);
  }
  return out;
}

@Injectable()
export class ConferenceBookingService {
  private readonly logger = new Logger(ConferenceBookingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private get conferenceBooking(): any {
    return (this.prisma as any).conferenceBooking;
  }

  /** Server-local "now" as a UTC-midnight day + minutes since midnight (same clock the rest of payroll/attendance uses). */
  private nowParts() {
    const n = new Date();
    return {
      day: new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())),
      minutes: n.getHours() * 60 + n.getMinutes(),
    };
  }

  private shape(b: any, userId?: string | null, now = this.nowParts()) {
    const day = b.bookingDate as Date;
    const ended =
      day.getTime() < now.day.getTime() ||
      (day.getTime() === now.day.getTime() && b.endMin <= now.minutes);
    return {
      id: b.id,
      date: fmtDay(day),
      startTime: fmtMinutes(b.startMin),
      endTime: fmtMinutes(b.endMin),
      reason: b.reason,
      bookedBy: b.bookerName,
      mine: !!userId && b.userId === userId,
      seriesId: b.seriesId || null,
      past: ended,
    };
  }

  async list(orgId: string, userId: string, from: string, to: string) {
    const f = parseDay(from, "from");
    const t = parseDay(to, "to");
    if (t.getTime() < f.getTime())
      throw new BadRequestException("to must be on or after from");
    if ((t.getTime() - f.getTime()) / DAY_MS > MAX_RANGE_DAYS)
      throw new BadRequestException("Date range too large");
    const rows = await this.conferenceBooking.findMany({
      where: { orgId, cancelledAt: null, bookingDate: { gte: f, lte: t } },
      orderBy: [{ bookingDate: "asc" }, { startMin: "asc" }],
    });
    const now = this.nowParts();
    return rows.map((r: any) => this.shape(r, userId, now));
  }

  async mine(orgId: string, userId?: string | null) {
    if (!userId) return [];
    const rows = await this.conferenceBooking.findMany({
      where: { orgId, userId, cancelledAt: null },
      orderBy: [{ bookingDate: "desc" }, { startMin: "desc" }],
      take: 300,
    });
    const now = this.nowParts();
    return rows.map((r: any) => this.shape(r, userId, now));
  }

  private async bookerName(user: any): Promise<string> {
    if (user.employeeId) {
      const e = await this.prisma.employee.findFirst({
        where: { id: user.employeeId, orgId: user.orgId },
        select: { firstName: true, lastName: true },
      });
      if (e) return `${e.firstName} ${e.lastName}`.trim();
    }
    const u = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { email: true },
    });
    return u?.email?.split("@")[0] || "User";
  }

  async create(user: any, dto: CreateBookingDto) {
    if (!user?.id || !user?.orgId)
      throw new ForbiddenException(
        "Bookings can only be made by a signed-in user",
      );

    const start = toMinutes(dto.startTime);
    const end = toMinutes(dto.endTime);
    if (end <= start)
      throw new BadRequestException("End time must be after start time");
    const reason = (dto.reason || "").trim();
    if (!reason) throw new BadRequestException("Reason is required");

    const first = parseDay(dto.date);
    const now = this.nowParts();
    if (
      first.getTime() < now.day.getTime() ||
      (first.getTime() === now.day.getTime() && start < now.minutes)
    ) {
      throw new BadRequestException(
        "You cannot book a time that has already started",
      );
    }

    const days = dto.repeat
      ? expandDates(
          first,
          dto.repeat.frequency,
          parseDay(dto.repeat.until, "until"),
        )
      : [first];
    if (!days.length)
      throw new BadRequestException(
        "The repeat pattern has no booking days in that range",
      );
    const seriesId = days.length > 1 ? randomUUID() : null;
    const bookerName = await this.bookerName(user);
    const orgId: string = user.orgId;

    const created = await this.prisma.$transaction(async (tx: any) => {
      // One writer per org at a time: makes "check then insert" safe against two people booking at once.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"conference:" + orgId}))`;

      const existing = await tx.conferenceBooking.findMany({
        where: {
          orgId,
          cancelledAt: null,
          bookingDate: { in: days },
          startMin: { lt: end },
          endMin: { gt: start },
        },
        orderBy: [{ bookingDate: "asc" }, { startMin: "asc" }],
      });
      if (existing.length) {
        // The global exception filter only forwards `message`, so the clash details are written into it.
        const line = (e: any) =>
          `${niceDay(e.bookingDate)}, ${to12h(e.startMin)}–${to12h(e.endMin)} · ${e.bookerName} (${e.reason})`;
        const message =
          existing.length === 1
            ? `The conference room is already booked: ${line(existing[0])}`
            : `The conference room is already booked on ${existing.length} of the selected days:\n` +
              existing.slice(0, 6).map(line).join("\n") +
              (existing.length > 6 ? `\n…and ${existing.length - 6} more` : "");
        throw new ConflictException({
          statusCode: 409,
          message,
          conflicts: existing.map((e: any) => ({
            date: fmtDay(e.bookingDate),
            startTime: fmtMinutes(e.startMin),
            endTime: fmtMinutes(e.endMin),
            bookedBy: e.bookerName,
            reason: e.reason,
          })),
        });
      }

      const rows: any[] = [];
      for (const d of days) {
        rows.push(
          await tx.conferenceBooking.create({
            data: {
              orgId,
              userId: user.id,
              bookerName,
              bookingDate: d,
              startMin: start,
              endMin: end,
              reason,
              seriesId,
            },
          }),
        );
      }
      return rows;
    });

    return {
      count: created.length,
      bookings: created.map((r: any) => this.shape(r, user.id)),
    };
  }

  /** Tell the booker when HR / Admin changes or cancels their booking. Never blocks the action. */
  private async notifyBooker(
    actor: any,
    booking: any,
    title: string,
    message: string,
  ) {
    if (!booking.userId || booking.userId === actor.id) return;
    try {
      await this.notifications.createNotification({
        orgId: actor.orgId,
        recipientId: booking.userId,
        senderId: actor.id || undefined,
        title,
        message,
        type: "CONFERENCE_BOOKING",
        link: "/conference-booking",
      });
    } catch (e: any) {
      this.logger.warn(`Booking notification failed: ${e?.message || e}`);
    }
  }

  /** Change one booking (date, time or reason). The booker or HR / Admin may do this; past bookings are locked. */
  async update(user: any, id: string, dto: UpdateBookingDto) {
    const booking = await this.conferenceBooking.findFirst({
      where: { id, orgId: user.orgId, cancelledAt: null },
    });
    if (!booking) throw new NotFoundException("Booking not found");

    const isHr = ["ORG_ADMIN", "HR_MANAGER", "SUPER_ADMIN"].includes(user.role);
    if (booking.userId !== user.id && !isHr)
      throw new ForbiddenException("You can only change your own bookings");

    const now = this.nowParts();
    const oldDay = booking.bookingDate as Date;
    const alreadyEnded =
      oldDay.getTime() < now.day.getTime() ||
      (oldDay.getTime() === now.day.getTime() && booking.endMin <= now.minutes);
    if (alreadyEnded)
      throw new BadRequestException("Past bookings cannot be changed");

    const start = toMinutes(dto.startTime);
    const end = toMinutes(dto.endTime);
    if (end <= start)
      throw new BadRequestException("End time must be after start time");
    const reason = (dto.reason || "").trim();
    if (!reason) throw new BadRequestException("Reason is required");
    const day = parseDay(dto.date);

    // A new start in the past is refused, but a booking that is already running may keep its own start (e.g. to extend it).
    const sameStart =
      day.getTime() === oldDay.getTime() && start === booking.startMin;
    if (
      !sameStart &&
      (day.getTime() < now.day.getTime() ||
        (day.getTime() === now.day.getTime() && start < now.minutes))
    ) {
      throw new BadRequestException(
        "You cannot move a booking to a time that has already started",
      );
    }
    if (end <= now.minutes && day.getTime() === now.day.getTime())
      throw new BadRequestException("The new time has already passed");

    const orgId: string = user.orgId;
    await this.prisma.$transaction(async (tx: any) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"conference:" + orgId}))`;
      const clash = await tx.conferenceBooking.findFirst({
        where: {
          orgId,
          cancelledAt: null,
          id: { not: id },
          bookingDate: day,
          startMin: { lt: end },
          endMin: { gt: start },
        },
        orderBy: { startMin: "asc" },
      });
      if (clash) {
        throw new ConflictException(
          `The conference room is already booked: ${niceDay(clash.bookingDate)}, ${to12h(clash.startMin)}–${to12h(clash.endMin)} · ${clash.bookerName} (${clash.reason})`,
        );
      }
      await tx.conferenceBooking.update({
        where: { id },
        data: { bookingDate: day, startMin: start, endMin: end, reason },
      });
    });

    const updated = await this.conferenceBooking.findFirst({ where: { id } });
    await this.notifyBooker(
      user,
      booking,
      "Your conference room booking was changed",
      `${await this.bookerName(user)} changed your booking to ${niceDay(day)}, ${to12h(start)}–${to12h(end)} (${reason}).`,
    );
    return this.shape(updated, user.id);
  }

  async cancel(user: any, id: string, scope: "one" | "series") {
    const booking = await this.conferenceBooking.findFirst({
      where: { id, orgId: user.orgId, cancelledAt: null },
    });
    if (!booking) throw new NotFoundException("Booking not found");

    const isHr = ["ORG_ADMIN", "HR_MANAGER", "SUPER_ADMIN"].includes(user.role);
    if (booking.userId !== user.id && !isHr)
      throw new ForbiddenException("You can only cancel your own bookings");

    const now = this.nowParts();
    const day = booking.bookingDate as Date;
    const ended =
      day.getTime() < now.day.getTime() ||
      (day.getTime() === now.day.getTime() && booking.endMin <= now.minutes);
    if (ended)
      throw new BadRequestException("Past bookings cannot be cancelled");

    const data = { cancelledAt: new Date(), cancelledById: user.id };
    if (scope === "series" && booking.seriesId) {
      const r = await this.conferenceBooking.updateMany({
        where: {
          orgId: user.orgId,
          seriesId: booking.seriesId,
          cancelledAt: null,
          bookingDate: { gte: day },
          // later days only, or today's still-running/upcoming slot
          ...(isHr ? {} : { userId: user.id }),
        },
        data,
      });
      if (booking.userId !== user.id)
        await this.notifyBooker(
          user,
          booking,
          "Your conference room bookings were cancelled",
          `${await this.bookerName(user)} cancelled your repeating booking "${booking.reason}" from ${niceDay(day)} onwards.`,
        );
      return { cancelled: r.count };
    }
    await this.conferenceBooking.update({ where: { id }, data });
    if (booking.userId !== user.id)
      await this.notifyBooker(
        user,
        booking,
        "Your conference room booking was cancelled",
        `${await this.bookerName(user)} cancelled your booking on ${niceDay(day)}, ${to12h(booking.startMin)}–${to12h(booking.endMin)} (${booking.reason}).`,
      );
    return { cancelled: 1 };
  }
}
