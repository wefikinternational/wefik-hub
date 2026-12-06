import { IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({ description: 'Password reset token received via email' })
  @IsString()
  token: string;

  @ApiProperty({ example: 'NewPass@123', description: 'New password: 8+ chars, upper, lower, number, special' })
  @IsString()
  @MaxLength(128) // the full rule is checked by assertPasswordPolicy
  password: string;
}
