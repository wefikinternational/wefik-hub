import { IsInt, IsOptional, IsArray, IsUUID, IsIn, IsString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RunPayrollDto {
  @ApiProperty({ example: 6 }) @IsInt() @Min(1) @Max(12)
  month: number;

  @ApiProperty({ example: 2024 }) @IsInt() @Min(2020)
  year: number;

  @ApiPropertyOptional({ description: 'Specific employee IDs — empty = all active employees' })
  @IsOptional() @IsArray() @IsUUID('all', { each: true })
  employeeIds?: string[];

  @ApiPropertyOptional({
    description: 'Attendance mode: LOP_BASED (default, industry standard), FULL_MONTH (ignore attendance), ACTUAL_DAYS (strict check-ins only)',
    enum: ['LOP_BASED', 'FULL_MONTH', 'ACTUAL_DAYS', 'CALENDAR_DAYS'],
    default: 'LOP_BASED',
  })
  @IsOptional() @IsString() @IsIn(['LOP_BASED', 'FULL_MONTH', 'ACTUAL_DAYS', 'CALENDAR_DAYS'])
  payrollMode?: 'LOP_BASED' | 'FULL_MONTH' | 'ACTUAL_DAYS' | 'CALENDAR_DAYS';

  @ApiPropertyOptional({
    description: 'Source of attendance data: SYSTEM (default) or TRACKER',
    enum: ['SYSTEM', 'TRACKER'],
    default: 'SYSTEM',
  })
  @IsOptional() @IsString() @IsIn(['SYSTEM', 'TRACKER'])
  attendanceSource?: 'SYSTEM' | 'TRACKER';

  @ApiPropertyOptional({ description: 'Employee IDs to calculate overtime payment for' })
  @IsOptional() @IsArray() @IsUUID('all', { each: true })
  overtimeEmployeeIds?: string[];

  @ApiPropertyOptional({ description: 'Employee IDs to exempt from late arrival deductions' })
  @IsOptional() @IsArray() @IsUUID('all', { each: true })
  exemptLateArrivalIds?: string[];

  @ApiPropertyOptional({ description: 'Employee IDs to exempt from min-hours deductions' })
  @IsOptional() @IsArray() @IsUUID('all', { each: true })
  exemptMinHoursIds?: string[];

  @ApiPropertyOptional({ description: 'Custom components to add or override for the specified employees' })
  @IsOptional() @IsArray()
  customComponents?: { code: string; name: string; type: 'EARNING' | 'DEDUCTION'; amount: number; isDeleted?: boolean }[];

  @ApiPropertyOptional({ description: 'If true, calculates and returns the estimated payroll totals without saving to the DB' })
  @IsOptional()
  estimateOnly?: boolean;
}

