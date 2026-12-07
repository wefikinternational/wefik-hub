import { LearningActivityService } from './learning-activity.service';
import { LearningCertificatesService } from './learning-certificates.service';
import { LearningRemindersService } from './learning-reminders.service';
import { CertificateVerifyController } from './certificate-verify.controller';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LearningAdminController } from './learning-admin.controller';
import { LearnerController } from './learner.controller';
import { LearningAdminService } from './learning-admin.service';
import { LearnerService } from './learner.service';
import { LearningProgressService } from './learning-progress.service';
import { LearningSyncService } from './learning-sync.service';
import { NoApiKeyGuard } from './no-api-key.guard';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [LearningAdminController, LearnerController, CertificateVerifyController],
  providers: [LearningAdminService, LearnerService, LearningProgressService, LearningSyncService, LearningCertificatesService, LearningRemindersService, LearningActivityService, NoApiKeyGuard],
  // EmployeesModule calls LearningSyncService on create / job change / exit.
  // JobsModule runs the daily reminders.
  exports: [LearningSyncService, LearningRemindersService],
})
export class LearningModule {}
