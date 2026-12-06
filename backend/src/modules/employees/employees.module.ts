import { Module } from '@nestjs/common';
import { EmployeesController } from './employees.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { EmployeesService } from './employees.service';
import { EmployeeImportService } from './employee-import.service';
import { EmployeesCronService } from './employees-cron.service';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { EmailModule } from '../email/email.module';
import { CustomFieldsModule } from '../custom-fields/custom-fields.module';
import { LearningModule } from '../learning/learning.module';

@Module({
  imports: [AuthModule, StorageModule, NotificationsModule, EmailModule, CustomFieldsModule, LearningModule],
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeeImportService, EmployeesCronService],
  exports: [EmployeesService, EmployeesCronService],
})
export class EmployeesModule {}
