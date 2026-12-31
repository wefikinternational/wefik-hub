import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { BoxService } from './box.service';
import { EventsService } from './events.service';
import { SpaceController } from './space.controller';
import { VaultService } from './vault.service';
import { NotesService } from './notes.service';
import { CareersService } from './careers.service';
import { FirstDaysService } from './first-days.service';
import { QuestionsService } from './questions.service';
import { HrLinkController, TeamController } from './team.controller';
import { BoardService } from './board.service';
import { HubController } from './hub.controller';
import { KeysService } from './keys.service';
import { NoticesService } from './notices.service';
import { PeopleService } from './people.service';

@Module({
  imports: [NotificationsModule, StorageModule, EmailModule],
  controllers: [HubController, SpaceController, TeamController, HrLinkController],
  providers: [KeysService, BoxService, PeopleService, NoticesService, EventsService, VaultService, NotesService, CareersService, QuestionsService, FirstDaysService, BoardService],
  exports: [EventsService, VaultService, CareersService, FirstDaysService],
})
export class HubModule {}
