import { IsString, IsNumber, IsBoolean, IsOptional, IsArray, IsIn, Min, Max, ValidateNested, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SalaryComponentDto {
  @IsOptional() @IsString() id?: string;
  @ApiProperty() @IsString() @MinLength(1) name: string;
  @ApiProperty() @IsString() code: string;
  @ApiProperty({ enum: ['EARNING','DEDUCTION'] }) @IsIn(['EARNING','DEDUCTION']) componentType: string;
  @ApiProperty({ enum: ['pct_ctc','pct_basic','pct_gross','fixed','remainder','slab'] })
  @IsIn(['pct_ctc','pct_basic','pct_gross','fixed','remainder','slab']) calcType: string;
  @ApiProperty() @IsNumber() @Min(0) calcValue: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isMandatory?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showInPayslip?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() includeInPFWage?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() includeInESIWage?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() statutoryType?: string;
}

export class CreateSalaryTemplateDto {
  @ApiProperty({ example: 'Full Time with PF' }) @IsString() @MinLength(2) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional({ enum: ['FULL_TIME_NO_PF','FULL_TIME_PF','CONTRACTUAL','INTERNSHIP','CUSTOM'] })
  @IsOptional() @IsString() templateType?: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() pfEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) pfRate?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) pfAdminCharge?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() esiEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() profTaxEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() profTaxSlab?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) profTaxFixed?: number;

  @ApiPropertyOptional({ type: [SalaryComponentDto] })
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => SalaryComponentDto)
  components?: SalaryComponentDto[];
}
