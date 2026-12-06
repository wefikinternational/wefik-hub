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
import { Role } from "@prisma/client";
import { Request } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { AssetInventoryService } from "./asset-inventory.service";
import {
  AssignAssetsDto,
  CategoryDto,
  CreateAssetsDto,
  ReturnAssetDto,
  SetAssetStatusDto,
  UpdateAssetDto,
} from "./dto/asset-inventory.dto";

@ApiTags("asset-inventory")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("asset-inventory")
export class AssetInventoryController {
  constructor(private readonly service: AssetInventoryService) {}

  // Any signed-in employee: only their own assets, read-only.
  @Get("my")
  @ApiOperation({ summary: "Assets assigned to me (read-only)" })
  mine(@Req() req: Request) {
    const user = req.user as any;
    return this.service.listMine(user.orgId, user.employeeId);
  }

  // ── HR / Admin ──────────────────────────────────────────────────────────

  @Get("categories")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  listCategories(@Req() req: Request) {
    return this.service.listCategories((req.user as any).orgId);
  }

  @Post("categories")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  createCategory(@Req() req: Request, @Body() dto: CategoryDto) {
    return this.service.createCategory((req.user as any).orgId, dto.name);
  }

  @Patch("categories/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  renameCategory(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() dto: CategoryDto,
  ) {
    return this.service.renameCategory((req.user as any).orgId, id, dto.name);
  }

  @Delete("categories/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  deleteCategory(@Req() req: Request, @Param("id") id: string) {
    return this.service.deleteCategory((req.user as any).orgId, id);
  }

  @Get("assets")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "Inventory list with counts (HR/Admin)" })
  listAssets(
    @Req() req: Request,
    @Query("search") search?: string,
    @Query("categoryId") categoryId?: string,
    @Query("status") status?: string,
  ) {
    return this.service.listAssets((req.user as any).orgId, {
      search,
      categoryId,
      status,
    });
  }

  @Post("assets")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  createAssets(@Req() req: Request, @Body() dto: CreateAssetsDto) {
    return this.service.createAssets(req.user as any, dto);
  }

  // Static route first so it is never read as ':id'.
  @Post("assets/assign")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  assign(@Req() req: Request, @Body() dto: AssignAssetsDto) {
    return this.service.assign(req.user as any, dto);
  }

  @Get("assets/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getAsset(@Req() req: Request, @Param("id") id: string) {
    return this.service.getAsset((req.user as any).orgId, id);
  }

  @Patch("assets/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  updateAsset(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() dto: UpdateAssetDto,
  ) {
    return this.service.updateAsset((req.user as any).orgId, id, dto);
  }

  @Post("assets/:id/return")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  returnAsset(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() dto: ReturnAssetDto,
  ) {
    return this.service.returnAsset(req.user as any, id, dto);
  }

  @Post("assets/:id/status")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  setStatus(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() dto: SetAssetStatusDto,
  ) {
    return this.service.setStatus(req.user as any, id, dto);
  }

  @Delete("assets/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  removeAsset(@Req() req: Request, @Param("id") id: string) {
    return this.service.removeAsset((req.user as any).orgId, id);
  }

  @Get("employee/:employeeId/assigned")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({
    summary: "Inventory assets currently held by an employee (HR/Admin)",
  })
  assignedTo(@Req() req: Request, @Param("employeeId") employeeId: string) {
    return this.service.assignedForEmployee(
      (req.user as any).orgId,
      employeeId,
    );
  }
}
