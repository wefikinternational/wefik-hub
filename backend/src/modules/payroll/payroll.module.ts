import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { EmailModule } from '../email/email.module';
import { PayrollController } from './payroll.controller';
import { PayrollService } from './payroll.service';
import { SalaryEngineService } from './salary-engine.service';
import { SalaryMigrationService } from './salary-migration.service';
import { SalaryService } from './salary.service';
import { SalaryController } from './salary.controller';

@Module({
  imports: [NotificationsModule, EmailModule],
  controllers: [PayrollController, SalaryController],
  providers: [PayrollService, SalaryEngineService, SalaryMigrationService, SalaryService],
  exports: [PayrollService, SalaryEngineService, SalaryMigrationService, SalaryService],
})
export class PayrollModule {}
