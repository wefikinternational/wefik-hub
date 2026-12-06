import { IsBoolean, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdatePreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  leaves?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  payslips?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  expenses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  announcements?: boolean;

  @ApiPropertyOptional({ enum: ['WORK', 'PERSONAL', 'BOTH'] })
  @IsOptional()
  preferredEmail?: 'WORK' | 'PERSONAL' | 'BOTH';
}
