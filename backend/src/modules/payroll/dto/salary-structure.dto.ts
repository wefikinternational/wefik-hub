import { IsNumber, IsDateString, IsOptional, IsString, IsUUID, Min, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSalaryStructureDto {
  @ApiProperty({ example: '2024-01-01' })
  @IsDateString()
  effectiveFrom: string;

  @ApiPropertyOptional({ description: 'Use a salary template to auto-calculate components' })
  @IsOptional() @IsUUID()
  templateId?: string;

  @ApiPropertyOptional({ description: 'Annual CTC — components auto-calculated from template' })
  @IsOptional() @IsNumber() @Min(0)
  ctcAnnual?: number;

  @ApiProperty({ example: 30000 })
  @IsNumber() @Min(0)
  basic: number;

  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) hra?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) conveyance?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) medicalAllow?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) specialAllow?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) otherAllow?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) tds?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsNumber() @Min(0) profTax?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() revisionReason?: string;

  @ApiPropertyOptional({ description: 'Whether employee opts in for PF', default: true })
  @IsOptional() @IsBoolean() pfOptIn?: boolean;

  @ApiPropertyOptional({ description: 'Whether employee opts in for ESI', default: true })
  @IsOptional() @IsBoolean() esiOptIn?: boolean;
}

export class CalculateFromCtcDto {
  @ApiProperty({ description: 'Annual CTC in ₹' })
  @IsNumber() @Min(0)
  ctcAnnual: number;

  @ApiProperty({ description: 'Template ID to use for calculation' })
  @IsUUID()
  templateId: string;

  @ApiPropertyOptional({ description: 'Whether employee opts in for PF', default: true })
  @IsOptional() @IsBoolean() pfOptIn?: boolean;

  @ApiPropertyOptional({ description: 'Whether employee opts in for ESI', default: true })
  @IsOptional() @IsBoolean() esiOptIn?: boolean;
}
