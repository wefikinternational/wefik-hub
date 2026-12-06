import { IsBoolean, IsNumber, IsOptional, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateStrictAttendancePolicyDto {
  @ApiPropertyOptional({ description: 'Enable or disable strict attendance rules' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'Hours below which the employee is marked ABSENT' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  absentThreshold?: number;

  @ApiPropertyOptional({ description: 'Hours below which the employee is marked HALF_DAY' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  halfDayThreshold?: number;
}
