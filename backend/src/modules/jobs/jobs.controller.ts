import {
  Controller,
  Headers,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  Post,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { IS_PUBLIC_KEY } from '../../common/guards/jwt-auth.guard';
import { ClockService } from '../attendance/clock/clock.service';
import { AttendanceCronService } from '../attendance/attendance-cron.service';
import { EmployeesCronService } from '../employees/employees-cron.service';
import { LeavesCronService } from '../leaves/leaves-cron.service';
import { LearningRemindersService } from '../learning/learning-reminders.service';
import { LearningCertificatesService } from '../learning/learning-certificates.service';
import { LearningLibraryService } from '../learning/learning-library.service';
import { EventsService } from '../hub/events.service';
import { VaultService } from '../hub/vault.service';
import { CareersService } from '../hub/careers.service';
import { FirstDaysService } from '../hub/first-days.service';
import { OvertimeCronService } from '../overtime/overtime-cron.service';

/**
 * Scheduled jobs triggered over HTTP by an outside scheduler (cron-job.org),
 * for hosts that sleep when idle (Render free). Enable with CRON_MODE=http,
 * which also turns off the in-process @Cron timers so nothing runs twice.
 *
 *   POST /api/v1/jobs/<name>   header  x-cron-secret: <CRON_SECRET>
 *
 * The job runs in the background; the call returns at once (schedulers time out
 * after ~30 s). A job that is still running is not started again.
 */
@ApiExcludeController()
@Controller('jobs')
export class JobsController {
  private readonly logger = new Logger(JobsController.name);
  private readonly running = new Set<string>();
  private readonly jobs: Record<string, () => Promise<unknown>>;

  constructor(
    attendance: AttendanceCronService,
    clock: ClockService,
    employees: EmployeesCronService,
    leaves: LeavesCronService,
    overtime: OvertimeCronService,
    learning: LearningRemindersService,
    certificates: LearningCertificatesService,
    library: LearningLibraryService,
    events: EventsService,
    vault: VaultService,
    careers: CareersService,
    firstDays: FirstDaysService,
  ) {
    this.jobs = {
      // every 10 min (also keeps the API awake), with reminders to clock out and of events and the removal of old photos
      'auto-clock-out': async () => { await attendance.handleAutoClockOut(); await clock.housekeeping(); await events.remind(); await vault.housekeeping(); await firstDays.welcome(); await careers.refresh(); },
      birthdays: () => employees.handleBirthdayNotifications(), // daily 08:00
      'overtime-evaluation': () => overtime.evaluateOvertime(), // daily 12:00
      'leave-carry-forward': () => leaves.handleAnnualCarryForward(), // 1 Jan 00:00
      // daily 09:00, with whatever the certificate register or the course library could not do earlier
      'learning-reminders': async () => {
        await certificates.syncRegister().catch((e) => this.logger.warn(`Certificate register: ${e.message}`));
        await library.sync().catch((e) => this.logger.warn(`Course library: ${e.message}`));
        await learning.run();
      },
    };
  }

  @Post(':name')
  @SetMetadata(IS_PUBLIC_KEY, true)
  @HttpCode(202)
  run(@Param('name') name: string, @Headers('x-cron-secret') secret?: string) {
    this.checkSecret(secret);
    const job = this.jobs[name];
    if (!job) throw new NotFoundException('Unknown job');
    if (this.running.has(name)) return { job: name, started: false, reason: 'already running' };

    this.running.add(name);
    const started = Date.now();
    job()
      .then(() => this.logger.log(`Job ${name} finished in ${Date.now() - started} ms`))
      .catch((e) => this.logger.error(`Job ${name} failed: ${e?.message ?? e}`, e?.stack))
      .finally(() => this.running.delete(name));
    return { job: name, started: true };
  }

  private checkSecret(given?: string) {
    const expected = process.env.CRON_SECRET;
    // No secret configured = endpoint closed (never open by accident).
    if (!expected || expected.length < 24 || !given) throw new UnauthorizedException();
    const a = crypto.createHash('sha256').update(given).digest();
    const b = crypto.createHash('sha256').update(expected).digest();
    if (!crypto.timingSafeEqual(a, b)) throw new UnauthorizedException();
  }
}
