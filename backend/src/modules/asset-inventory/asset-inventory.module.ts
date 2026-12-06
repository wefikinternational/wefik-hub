import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AssetInventoryController } from "./asset-inventory.controller";
import { AssetInventoryService } from "./asset-inventory.service";

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [AssetInventoryController],
  providers: [AssetInventoryService],
})
export class AssetInventoryModule {}
