import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({ description: 'Password reset token received via email' })
  @IsString()
  token: string;

  @ApiProperty({ example: 'NewPass@123', description: 'New password (min 8 chars)' })
  @IsString()
  @MinLength(8)
  password: string;
}
