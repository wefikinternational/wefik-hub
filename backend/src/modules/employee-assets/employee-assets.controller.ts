import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import { Request } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { EmployeeAssetsService } from "./employee-assets.service";
import { SyncEmployeeAssetsDto } from "./dto/employee-assets.dto";

@ApiTags("employee-assets")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("employee-assets")
export class EmployeeAssetsController {
  constructor(private readonly service: EmployeeAssetsService) {}

  // Any signed-in employee: only their own assets, read-only. Declared before ':employeeId' routes.
  @Get("my")
  @ApiOperation({ summary: "Assets issued to me (read-only)" })
  mine(@Req() req: Request) {
    const user = req.user as any;
    return this.service.listMine(user.orgId, user.employeeId);
  }

  @Get("employee/:employeeId")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "List assets of an employee (HR/Admin)" })
  list(@Req() req: Request, @Param("employeeId") employeeId: string) {
    const user = req.user as any;
    return this.service.listForEmployee(user.orgId, employeeId);
  }

  @Post("employee/:employeeId/sync")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({
    summary: "Save the full asset list of an employee (HR/Admin)",
  })
  sync(
    @Req() req: Request,
    @Param("employeeId") employeeId: string,
    @Body() dto: SyncEmployeeAssetsDto,
  ) {
    const user = req.user as any;
    return this.service.sync(user.orgId, employeeId, dto.assets);
  }
}
