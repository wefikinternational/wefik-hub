import { IsString, IsNotEmpty, IsOptional, IsEnum, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AssignmentReason, EmploymentType } from '@prisma/client';

export class LogJobChangeDto {
  @ApiProperty({ enum: AssignmentReason })
  @IsEnum(AssignmentReason)
  @IsNotEmpty()
  reason: AssignmentReason;

  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  effectiveDate: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  designationId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  levelId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  reportsToId?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsEnum(EmploymentType)
  @IsOptional()
  employmentType?: EmploymentType;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}
