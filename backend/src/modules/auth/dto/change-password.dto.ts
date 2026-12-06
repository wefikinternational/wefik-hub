import { IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  currentPassword: string;

  @ApiProperty({ example: 'NewSecurePass@123' })
  @IsString()
  @MaxLength(128) // the full rule is checked by assertPasswordPolicy
  newPassword: string;
}
