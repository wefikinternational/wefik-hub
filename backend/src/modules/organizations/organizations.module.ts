import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OnboardingService } from './onboarding.service';
import { OrganizationsService } from './organizations.service';
import { RbacModule } from '../rbac/rbac.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule, RbacModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, OnboardingService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
