import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { EmployeeAssetsController } from "./employee-assets.controller";
import { EmployeeAssetsService } from "./employee-assets.service";

@Module({
  imports: [PrismaModule],
  controllers: [EmployeeAssetsController],
  providers: [EmployeeAssetsService],
})
export class EmployeeAssetsModule {}
