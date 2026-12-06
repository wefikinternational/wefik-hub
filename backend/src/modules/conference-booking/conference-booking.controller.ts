import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { ConferenceBookingService } from "./conference-booking.service";
import {
  CreateBookingDto,
  UpdateBookingDto,
} from "./dto/conference-booking.dto";

/** Open to every signed-in employee; ownership / HR rules are enforced in the service. */
@ApiTags("conference-bookings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("conference-bookings")
export class ConferenceBookingController {
  constructor(private readonly service: ConferenceBookingService) {}

  @Get()
  @ApiOperation({
    summary: "Bookings between two dates (yyyy-mm-dd), for the calendar",
  })
  list(
    @Req() req: Request,
    @Query("from") from: string,
    @Query("to") to: string,
  ) {
    const user = req.user as any;
    return this.service.list(user.orgId, user.id, from, to);
  }

  @Get("mine")
  @ApiOperation({ summary: "My bookings" })
  mine(@Req() req: Request) {
    const user = req.user as any;
    return this.service.mine(user.orgId, user.id);
  }

  @Post()
  @ApiOperation({ summary: "Book the conference room (optionally recurring)" })
  create(@Req() req: Request, @Body() dto: CreateBookingDto) {
    return this.service.create(req.user as any, dto);
  }

  @Patch(":id")
  @ApiOperation({
    summary:
      "Change one booking (date, time, reason): the booker or HR / Admin",
  })
  update(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() dto: UpdateBookingDto,
  ) {
    return this.service.update(req.user as any, id, dto);
  }

  @Delete(":id")
  @ApiOperation({
    summary:
      "Cancel a booking; ?scope=series cancels this and all later ones in the series",
  })
  cancel(
    @Req() req: Request,
    @Param("id") id: string,
    @Query("scope") scope?: string,
  ) {
    return this.service.cancel(
      req.user as any,
      id,
      scope === "series" ? "series" : "one",
    );
  }
}
