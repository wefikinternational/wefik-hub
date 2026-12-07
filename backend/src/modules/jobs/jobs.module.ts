import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { EmployeesModule } from '../employees/employees.module';
import { LeavesModule } from '../leaves/leaves.module';
import { LearningModule } from '../learning/learning.module';
import { OvertimeModule } from '../overtime/overtime.module';
import { JobsController } from './jobs.controller';

@Module({
  imports: [AttendanceModule, EmployeesModule, LeavesModule, OvertimeModule, LearningModule],
  controllers: [JobsController],
})
export class JobsModule {}
