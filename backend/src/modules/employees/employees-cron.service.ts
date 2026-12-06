import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { EmailService } from "../email/email.service";

@Injectable()
export class EmployeesCronService {
  private readonly logger = new Logger(EmployeesCronService.name);
  /** Stops a second run from starting while one is still going (double trigger / slow run). */
  private birthdayRunning = false;

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private emailService: EmailService,
  ) {}

  // Run every day at 8:00 AM
  @Cron("0 8 * * *")
  async handleBirthdayNotifications() {
    if (this.birthdayRunning) {
      this.logger.warn(
        "Birthday job is already running, skipping this trigger.",
      );
      return;
    }
    this.birthdayRunning = true;
    this.logger.log("Checking for employee birthdays today...");

    try {
      const today = new Date();
      const currentMonth = today.getMonth() + 1; // getMonth() is 0-indexed
      const currentDay = today.getDate();

      // Find employees whose birthday is today
      // In Prisma, filtering by day and month requires raw queries or extracting dates,
      // but we can query all active employees and filter in memory if the number is manageable,
      // or use Prisma's advanced filtering if supported. Let's do memory filter for simplicity and cross-DB compatibility.
      const activeEmployees = await this.prisma.employee.findMany({
        where: { status: "ACTIVE", dob: { not: null } },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          dob: true,
          orgId: true,
          profilePhoto: true,
          userId: true,
        },
      });

      const birthdayEmployees = activeEmployees.filter((emp) => {
        if (!emp.dob) return false;
        const dob = new Date(emp.dob);
        return (
          dob.getDate() === currentDay && dob.getMonth() + 1 === currentMonth
        );
      });

      if (birthdayEmployees.length === 0) {
        this.logger.log("No birthdays today.");
        return;
      }

      this.logger.log(`Found ${birthdayEmployees.length} birthdays today.`);

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      // Fetch all birthday notifications sent today to avoid duplicates across server restarts
      const existingNotifs = await this.prisma.notification.findMany({
        where: { type: "BIRTHDAY", createdAt: { gte: startOfDay } },
        select: { recipientId: true, message: true },
      });
      const notifSet = new Set(
        existingNotifs.map((n) => `${n.recipientId}-${n.message}`),
      );
      // Employees for whom at least one NEW notification was created in this run. Emails follow the same rule,
      // so a repeated run (or duplicate employee rows) can never send a second round of notifications or emails.
      const freshNames = new Set<string>();

      // Send notifications to everyone in the same organization
      for (const emp of birthdayEmployees) {
        // Find all active users in the same org
        const orgUsers = await this.prisma.user.findMany({
          where: { orgId: emp.orgId },
          select: { id: true },
        });

        const message = `Today is ${emp.firstName} ${emp.lastName}'s birthday! Wish them a happy birthday.`;
        const fullName = `${emp.firstName} ${emp.lastName}`;

        const notifyPromises = orgUsers.map(async (user) => {
          const key = `${user.id}-${message}`;
          // Claim the key synchronously so duplicate employee rows in the same run cannot both send it.
          if (notifSet.has(key)) return;
          notifSet.add(key);

          try {
            // Check-and-create under a per-notification lock so two overlapping runs (or two app instances) cannot both insert.
            const created = await this.prisma.$transaction(async (tx: any) => {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"birthday:" + key}))`;
              const dup = await tx.notification.findFirst({
                where: {
                  type: "BIRTHDAY",
                  recipientId: user.id,
                  message,
                  createdAt: { gte: startOfDay },
                },
                select: { id: true },
              });
              if (dup) return false;
              await this.notifications.createNotification({
                orgId: emp.orgId,
                recipientId: user.id,
                title: "Birthday Alert! 🎂",
                message,
                type: "BIRTHDAY",
                senderId: emp.userId,
              });
              return true;
            });
            if (created) freshNames.add(`${emp.orgId}|${fullName}`);
          } catch (e) {
            this.logger.error(
              `Failed to send birthday notification to user ${user.id}`,
              e as any,
            );
          }
        });

        await Promise.all(notifyPromises);
        // An org with no login users has nobody to notify; still allow its emails, once per run.
        if (orgUsers.length === 0) freshNames.add(`${emp.orgId}|${fullName}`);
      }
      // Send emails
      const allOrgs = [...new Set(birthdayEmployees.map((e) => e.orgId))];

      for (const orgId of allOrgs) {
        // Only people announced for the first time today; the same name twice is listed once.
        const birthdayNames = [
          ...new Set(
            birthdayEmployees
              .filter(
                (e) =>
                  e.orgId === orgId &&
                  freshNames.has(`${e.orgId}|${e.firstName} ${e.lastName}`),
              )
              .map((e) => `${e.firstName} ${e.lastName}`),
          ),
        ];
        if (birthdayNames.length === 0) continue; // already announced earlier today
        const org = await this.prisma.organization.findUnique({
          where: { id: orgId },
          select: { logoUrl: true, name: true },
        });
        const orgEmployees = await this.prisma.employee.findMany({
          where: { orgId, status: "ACTIVE" },
          select: {
            personalEmail: true,
            user: { select: { email: true, emailPreferences: true } },
          },
        });

        for (const emp of orgEmployees) {
          const prefs: any = emp.user?.emailPreferences || {};
          const sendsAnnouncement = String(prefs.announcements) !== "false";

          if (sendsAnnouncement) {
            let targetEmails: string[] = [];
            if (prefs.preferredEmail === "PERSONAL" && emp.personalEmail) {
              targetEmails.push(emp.personalEmail);
            } else if (prefs.preferredEmail === "BOTH") {
              if (emp.user?.email) targetEmails.push(emp.user.email);
              if (emp.personalEmail) targetEmails.push(emp.personalEmail);
            } else {
              if (emp.user?.email) targetEmails.push(emp.user.email);
            }

            targetEmails = [...new Set(targetEmails)];
            for (const email of targetEmails) {
              this.emailService
                .sendBirthdayEmail({
                  to: email,
                  birthdayNames,
                  actionUrl: `${process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3001"}/dashboard`,
                  logoUrl: org?.logoUrl ?? undefined,
                  companyName: org?.name ?? undefined,
                })
                .catch((e) =>
                  this.logger.error("Failed to send birthday email", e),
                );
            }
          }
        }
      }
    } catch (error) {
      this.logger.error("Error processing birthday notifications", error);
    } finally {
      this.birthdayRunning = false;
    }
  }
}
