import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { EmailModule } from '../email/email.module';
import { LeavesController } from './leaves.controller';
import { LeavesService } from './leaves.service';
import { LeavesCronService } from './leaves-cron.service';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [StorageModule, NotificationsModule, EmailModule],
  controllers: [LeavesController],
  providers: [LeavesService, LeavesCronService],
  exports: [LeavesService, LeavesCronService],
})
export class LeavesModule {}
