import { IsString, IsIn, IsOptional, IsInt, IsDateString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdatePlanDto {
  @ApiProperty({ enum: ['STARTER', 'GROWTH', 'ENTERPRISE'] })
  @IsString() @IsIn(['STARTER', 'GROWTH', 'ENTERPRISE'])
  plan: string;

  @ApiPropertyOptional({ description: 'Custom employee limit (0 = use plan default)' })
  @IsOptional() @IsInt() @Min(0)
  employeeLimit?: number;

  @ApiPropertyOptional({ description: 'Plan expiry date (null = never expires)' })
  @IsOptional() @IsDateString()
  planExpiresAt?: string;

  @ApiPropertyOptional({ description: 'Trial end date' })
  @IsOptional() @IsDateString()
  trialEndsAt?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  billingEmail?: string;

  @ApiPropertyOptional({ description: 'Internal notes' })
  @IsOptional() @IsString()
  notes?: string;
}
