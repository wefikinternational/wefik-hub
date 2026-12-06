import {
  IsString, IsEmail, IsOptional, IsUUID, IsDateString,
  IsEnum, MinLength, IsMobilePhone, IsIn,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EmploymentType, Gender, MaritalStatus } from '@prisma/client';

export class CreateEmployeeDto {
  @ApiProperty() @IsString() @MinLength(1)
  firstName: string;

  @ApiProperty() @IsString() @MinLength(1)
  lastName: string;

  @ApiProperty() @IsEmail()
  email: string;

  @ApiProperty() @IsEmail()
  personalEmail: string;

  @ApiPropertyOptional() @IsOptional()
  sendToPersonalEmail?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsString()
  mobile?: string;

  @ApiPropertyOptional() @IsOptional() @IsDateString()
  dob?: string;

  @ApiPropertyOptional({ enum: Gender }) @IsOptional() @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional() @IsOptional() @IsString()
  bloodGroup?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  profilePhoto?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  address?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  city?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  state?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  pincode?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  permanentAddress?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  permanentCity?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  permanentState?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  permanentPincode?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  designationId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  reportsToId?: string;

  @ApiProperty({ enum: EmploymentType, default: EmploymentType.FULL_TIME })
  @IsEnum(EmploymentType)
  employmentType: EmploymentType = EmploymentType.FULL_TIME;

  @ApiPropertyOptional() @IsOptional() @IsString()
  workLocation?: string;

  @ApiProperty({ example: '2024-01-15' }) @IsDateString()
  joiningDate: string;

  @ApiPropertyOptional() @IsOptional() @IsDateString()
  probationEnd?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  emergencyName?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  emergencyPhone?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  emergencyRelation?: string;

  @ApiPropertyOptional() @IsOptional()
  emergencyContacts?: any[];

  @ApiPropertyOptional({ description: 'Create login account for employee' })
  @IsOptional()
  createAccount?: boolean;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MinLength(8)
  password?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  shiftId?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() fathersName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() mothersName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEnum(MaritalStatus) maritalStatus?: MaritalStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() panNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() aadharNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() previousCompanyName?: string;
  @ApiPropertyOptional() @IsOptional() yearsOfExperience?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() highestEducation?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() previousCollege?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() uanNo?: string;


  @ApiPropertyOptional() @IsOptional() hourlyRate?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() skills?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() language?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() noticePeriodStartDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() noticePeriodEndDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() exitDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankAccountNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankAccountName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankIfsc?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankAccountBranch?: string;
  @ApiPropertyOptional() @IsOptional() metadata?: any;
}
