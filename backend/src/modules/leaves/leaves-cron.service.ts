import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LeavesService } from './leaves.service';

@Injectable()
export class LeavesCronService {
  private readonly logger = new Logger(LeavesCronService.name);

  constructor(private readonly leavesService: LeavesService) {}

  // Run automatically at 00:00:00 on January 1st every year
  @Cron('0 0 1 1 *')
  async handleAnnualCarryForward() {
    this.logger.log('Starting annual Carry Forward leave processing cron job...');
    try {
      const currentYear = new Date().getFullYear();
      const result = await this.leavesService.processCarryForwardForAllOrgs(currentYear);
      this.logger.log(`Carry Forward cron completed successfully: ${result.message}`);
    } catch (error) {
      this.logger.error('Error executing Carry Forward leave cron job', error);
    }
  }
}
