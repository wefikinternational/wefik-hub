import { IsBoolean, IsNumber, IsOptional, Min, IsString } from 'class-validator';

export class UpdateOvertimePolicyDto {
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  thresholdHours?: number;
}

export class ProcessOvertimeRequestDto {
  @IsString()
  status: 'APPROVED' | 'REJECTED';

  @IsString()
  @IsOptional()
  reason?: string;

  @IsNumber()
  @IsOptional()
  overtimeHours?: number;
}
