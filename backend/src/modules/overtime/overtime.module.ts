import { Module } from '@nestjs/common';
import { OvertimeService } from './overtime.service';
import { OvertimeController } from './overtime.controller';
import { OvertimeCronService } from './overtime-cron.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [OvertimeController],
  providers: [OvertimeService, OvertimeCronService],
  exports: [OvertimeService, OvertimeCronService],
})
export class OvertimeModule {}
