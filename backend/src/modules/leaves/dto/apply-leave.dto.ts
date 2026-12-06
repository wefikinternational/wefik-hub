import { IsString, IsDateString, IsOptional, IsBoolean, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ApplyLeaveDto {
  @ApiPropertyOptional({ description: 'Target employee ID if HR is applying on behalf of someone' })
  @IsOptional()
  @IsString()
  employeeId?: string;

  @ApiPropertyOptional({ description: 'Target employee work email if applying via API or on behalf of someone' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ example: 'Casual Leave' })
  @IsOptional()
  @IsString()
  leaveType: string;

  @ApiProperty({ example: '2024-03-01' })
  @IsOptional()
  @IsDateString()
  fromDate: string;

  @ApiPropertyOptional({ description: 'Defaults to fromDate for single-day or half-day leave' })
  @IsOptional() @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({ description: 'Apply for half day only (0.5 days deducted)' })
  @IsOptional()
  isHalfDay?: any;

  @ApiPropertyOptional({ enum: ['FIRST_HALF', 'SECOND_HALF'], description: 'Required when isHalfDay=true' })
  @IsOptional() @IsIn(['FIRST_HALF', 'SECOND_HALF'])
  session?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Attachment files array or URLs' })
  @IsOptional()
  files?: any;
}
