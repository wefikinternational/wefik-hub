import { IsBoolean, IsInt, IsNumber, IsIn, IsOptional, Min, Max } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateLateDeductionPolicyDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'First N lates per month = free (no deduction)', default: 3 })
  @IsOptional() @IsInt() @Min(0) @Max(31)
  graceLateCount?: number;

  @ApiPropertyOptional({ enum: ['PERCENT_BASIC', 'PER_LATE_FIXED', 'HALF_DAY_AFTER'] })
  @IsOptional() @IsIn(['PERCENT_BASIC', 'PER_LATE_FIXED', 'HALF_DAY_AFTER'])
  deductionMethod?: string;

  @ApiPropertyOptional({ description: '% of basic per deductible late (PERCENT_BASIC)', default: 1 })
  @IsOptional() @IsNumber() @Min(0) @Max(100)
  ratePercent?: number;

  @ApiPropertyOptional({ description: 'Fixed ₹ per deductible late (PER_LATE_FIXED)' })
  @IsOptional() @IsNumber() @Min(0)
  fixedAmount?: number;

  @ApiPropertyOptional({ description: 'Every N lates beyond grace = 0.5 LOP day (HALF_DAY_AFTER)', default: 2 })
  @IsOptional() @IsInt() @Min(1)
  halfDayAfterN?: number;

  @ApiPropertyOptional({ description: 'Max deduction as % of basic (0 = no cap)' })
  @IsOptional() @IsNumber() @Min(0) @Max(100)
  maxDeductionPercent?: number;
}
