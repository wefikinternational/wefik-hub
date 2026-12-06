import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsArray,
  ValidateNested,
  IsEnum,
} from "class-validator";
import { Type } from "class-transformer";
import { SalaryComponentType, ComponentCalcType } from "@prisma/client";

export class TemplateItemInputDto {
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
  value: number;

  @IsString()
  @IsOptional()
  basisComponentId?: string;

  @IsString()
  @IsOptional()
  formula?: string;

  @IsNumber()
  @IsOptional()
  minValue?: number;

  @IsNumber()
  @IsOptional()
  maxValue?: number;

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

  /** Decimal places to round this component to (default 2; Basic/HRA typically 0) */
  @IsNumber()
  @IsOptional()
  roundTo?: number;
}

export class CreateSalaryTemplateV2Dto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  pfEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  esiEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  profTaxEnabled?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateItemInputDto)
  items: TemplateItemInputDto[];
}

export class CreateTemplateVersionDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  pfEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  esiEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  profTaxEnabled?: boolean;

  @IsString()
  @IsOptional()
  changeNotes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateItemInputDto)
  items: TemplateItemInputDto[];
}
