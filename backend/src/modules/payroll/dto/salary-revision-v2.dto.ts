import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsDateString,
  IsEnum,
  ArrayMinSize,
  ArrayMaxSize,
  Min,
  Max,
} from "class-validator";
import { Type } from "class-transformer";
import { SalaryComponentType, ComponentCalcType } from "@prisma/client";

export class RevisionItemInputDto {
  @IsString()
  @IsOptional()
  componentMasterId?: string;

  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(SalaryComponentType)
  type: SalaryComponentType;

  @IsEnum(ComponentCalcType)
  calcType: ComponentCalcType;

  @IsNumber()
  monthlyAmount: number;

  @IsNumber()
  @IsOptional()
  value?: number;

  @IsString()
  @IsOptional()
  formula?: string;

  @IsNumber()
  @IsOptional()
  annualAmount?: number;

  @IsBoolean()
  @IsOptional()
  taxable?: boolean;

  @IsBoolean()
  @IsOptional()
  includeInPFWage?: boolean;

  @IsBoolean()
  @IsOptional()
  includeInESIWage?: boolean;

  @IsBoolean()
  @IsOptional()
  showInPayslip?: boolean;

  @IsString()
  @IsOptional()
  statutoryType?: string;

  @IsNumber()
  @IsOptional()
  sortOrder?: number;

  @IsNumber()
  @IsOptional()
  roundTo?: number;
}

export class CreateSalaryRevisionV2Dto {
  @IsNumber()
  annualCtc: number;

  @IsDateString()
  effectiveFrom: string;

  @IsString()
  @IsOptional()
  templateId?: string;

  @IsString()
  @IsOptional()
  templateVersionId?: string;

  @IsBoolean()
  @IsOptional()
  pfOptIn?: boolean;

  @IsNumber()
  @IsOptional()
  vpfAmount?: number;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsOptional()
  documentUrl?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RevisionItemInputDto)
  items: RevisionItemInputDto[];
}

export class AssignSalaryTemplateDto {
  @IsString()
  @IsNotEmpty()
  templateId: string;

  @IsNumber()
  annualCtc: number;

  @IsDateString()
  effectiveFrom: string;

  @IsBoolean()
  @IsOptional()
  pfOptIn?: boolean;

  @IsBoolean()
  @IsOptional()
  esiOptIn?: boolean;

  @IsNumber()
  @IsOptional()
  vpfAmount?: number;

  @IsString()
  @IsOptional()
  reason?: string;
}

export class CalculateSalaryPreviewDto {
  @IsNumber()
  annualCtc: number;

  @IsString()
  @IsOptional()
  templateId?: string;

  @IsString()
  @IsOptional()
  templateVersionId?: string;

  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => RevisionItemInputDto)
  customItems?: RevisionItemInputDto[];

  @IsBoolean()
  @IsOptional()
  pfOptIn?: boolean;

  @IsBoolean()
  @IsOptional()
  esiOptIn?: boolean;

  @IsBoolean()
  @IsOptional()
  pfEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  esiEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  profTaxEnabled?: boolean;

  @IsNumber()
  @IsOptional()
  vpfAmount?: number;

  @IsNumber()
  @IsOptional()
  lopDays?: number;

  @IsNumber()
  @IsOptional()
  totalWorkingDays?: number;
}

export class BulkAssignItemDto {
  @IsString()
  @IsNotEmpty()
  employeeId: string;

  @IsNumber()
  @Min(1)
  @Max(1_000_000_000)
  annualCtc: number;
}

/** Same template for many employees, each with their own annual CTC. dryRun = preview only. */
export class BulkAssignSalaryTemplateDto {
  @IsString()
  @IsNotEmpty()
  templateId: string;

  @IsDateString()
  effectiveFrom: string;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsBoolean()
  @IsOptional()
  dryRun?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BulkAssignItemDto)
  items: BulkAssignItemDto[];
}
