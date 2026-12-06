import { Module } from "@nestjs/common";
import { AttendanceController } from "./attendance.controller";
import { AttendanceService } from "./attendance.service";
import { AttendanceCronService } from "./attendance-cron.service";
import { TrackerIntegrationService } from "./tracker-integration.service";
import { AttendanceImportService } from "./attendance-import.service";

@Module({
  controllers: [AttendanceController],
  providers: [
    AttendanceService,
    AttendanceCronService,
    TrackerIntegrationService,
    AttendanceImportService,
  ],
  exports: [AttendanceService, TrackerIntegrationService, AttendanceCronService],
})
export class AttendanceModule {}
