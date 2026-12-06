import { IsBoolean, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateUnapprovedLeavePolicyDto {
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsNumber()
  @Min(1.0)
  @IsOptional()
  multiplier?: number;
}
