import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { EmployeesModule } from '../employees/employees.module';
import { LeavesModule } from '../leaves/leaves.module';
import { LearningModule } from '../learning/learning.module';
import { OvertimeModule } from '../overtime/overtime.module';
import { HubModule } from '../hub/hub.module';
import { JobsController } from './jobs.controller';

@Module({
  imports: [AttendanceModule, EmployeesModule, LeavesModule, OvertimeModule, LearningModule, HubModule],
  controllers: [JobsController],
})
export class JobsModule {}
