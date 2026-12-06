import { IsOptional, IsString, IsEnum, IsUUID } from 'class-validator';
import { EmployeeStatus, EmploymentType } from '@prisma/client';

export class FilterEmployeeDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsUUID() departmentId?: string;
  @IsOptional() @IsUUID() designationId?: string;
  @IsOptional() @IsEnum(EmployeeStatus) status?: EmployeeStatus;
  @IsOptional() @IsEnum(EmploymentType) employmentType?: EmploymentType;
  @IsOptional() @IsUUID() reportsToId?: string;
  @IsOptional() @IsString() hasLogin?: string;
  @IsOptional() @IsString() leaveType?: string;
  @IsOptional() page?: string;
  @IsOptional() limit?: string;
  @IsOptional() @IsString() export?: string;
  @IsOptional() @IsString() unassignedOnly?: string;
  @IsOptional() @IsUUID() shiftId?: string;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
}

