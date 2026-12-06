import { IsString, IsNumber, IsBoolean, IsOptional, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateLeavePolicyDto {
  @ApiProperty({ example: 'Casual Leave' })
  @IsString()
  leaveType: string;

  @ApiProperty({ example: 12 })
  @IsNumber() @Min(0) @Max(365)
  annualDays: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  carryForward?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional() @IsNumber() @Min(0)
  maxCarry?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  encashable?: boolean;

  @ApiPropertyOptional({ enum: ['annual', 'monthly'], default: 'annual' })
  @IsOptional() @IsString()
  accrualType?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional() @IsBoolean()
  isPaid?: boolean;
}
