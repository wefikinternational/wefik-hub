import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateOrganizationDto } from './create-organization.dto';

/** `plan` is changed only through PATCH /organizations/:id/plan (Super Admin). */
export class UpdateOrganizationDto extends PartialType(
  OmitType(CreateOrganizationDto, ['slug', 'adminEmail', 'adminPassword', 'plan'] as const),
) {}
