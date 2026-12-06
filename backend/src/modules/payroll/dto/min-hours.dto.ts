import { IsBoolean, IsNumber, IsOptional, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateMinHoursPolicyDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'Grace hours buffer before deduction triggers (default 5)', default: 5 })
  @IsOptional() @IsNumber() @Min(0)
  graceHours?: number;

  @ApiPropertyOptional({ description: 'Use shift.minHours × workingDays as required hours', default: true })
  @IsOptional() @IsBoolean()
  useShiftMinHours?: boolean;

  @ApiPropertyOptional({ description: 'Override: fixed required hours per month (if not using shift)' })
  @IsOptional() @IsNumber() @Min(0)
  fixedMonthlyHours?: number;
}
