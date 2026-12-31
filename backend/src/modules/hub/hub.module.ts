import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { BoxService } from './box.service';
import { EventsService } from './events.service';
import { HubController } from './hub.controller';
import { KeysService } from './keys.service';
import { NoticesService } from './notices.service';
import { PeopleService } from './people.service';

@Module({
  imports: [NotificationsModule, StorageModule, EmailModule],
  controllers: [HubController],
  providers: [KeysService, BoxService, PeopleService, NoticesService, EventsService],
  exports: [EventsService],
})
export class HubModule {}
