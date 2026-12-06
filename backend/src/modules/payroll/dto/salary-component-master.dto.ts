import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsNumber,
  IsBoolean,
  Min,
  Max,
} from "class-validator";
import {
  SalaryComponentType,
  ComponentCalcType,
  ComponentFrequency,
} from "@prisma/client";

export class CreateSalaryComponentMasterDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(SalaryComponentType)
  type: SalaryComponentType;

  @IsEnum(ComponentCalcType)
  calcType: ComponentCalcType;

  @IsNumber()
  @IsOptional()
  defaultFormulaValue?: number;

  @IsString()
  @IsOptional()
  formula?: string;

  @IsEnum(ComponentFrequency)
  @IsOptional()
  frequency?: ComponentFrequency;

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
  mandatory?: boolean;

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

export class UpdateSalaryComponentMasterDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(SalaryComponentType)
  @IsOptional()
  type?: SalaryComponentType;

  @IsEnum(ComponentCalcType)
  @IsOptional()
  calcType?: ComponentCalcType;

  @IsNumber()
  @IsOptional()
  defaultFormulaValue?: number;

  @IsString()
  @IsOptional()
  formula?: string;

  @IsEnum(ComponentFrequency)
  @IsOptional()
  frequency?: ComponentFrequency;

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
  mandatory?: boolean;

  @IsBoolean()
  @IsOptional()
  showInPayslip?: boolean;

  @IsNumber()
  @IsOptional()
  sortOrder?: number;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
