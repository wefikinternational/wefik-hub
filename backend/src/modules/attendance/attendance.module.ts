import { Module } from "@nestjs/common";
import { AttendanceController } from "./attendance.controller";
import { AttendanceService } from "./attendance.service";
import { AttendanceCronService } from "./attendance-cron.service";
import { TrackerIntegrationService } from "./tracker-integration.service";
import { AttendanceImportService } from "./attendance-import.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { StorageModule } from "../storage/storage.module";
import { ClockController } from "./clock/clock.controller";
import { ClockService } from "./clock/clock.service";

@Module({
  imports: [NotificationsModule, StorageModule],
  controllers: [ClockController, AttendanceController],
  providers: [
    AttendanceService,
    AttendanceCronService,
    TrackerIntegrationService,
    AttendanceImportService,
    ClockService,
  ],
  exports: [ClockService, AttendanceService, TrackerIntegrationService, AttendanceCronService],
})
export class AttendanceModule {}
