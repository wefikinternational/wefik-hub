import { Module } from '@nestjs/common';
import { AppreciationsService } from './appreciations.service';
import { AppreciationsController } from './appreciations.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [AppreciationsController],
  providers: [AppreciationsService],
})
export class AppreciationsModule {}
