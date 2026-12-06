import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ConferenceBookingController } from "./conference-booking.controller";
import { ConferenceBookingService } from "./conference-booking.service";

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [ConferenceBookingController],
  providers: [ConferenceBookingService],
})
export class ConferenceBookingModule {}
