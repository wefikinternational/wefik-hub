import { IsBoolean, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdatePfSettingsDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional() @IsBoolean()
  pfOptIn?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional() @IsBoolean()
  esiOptIn?: boolean;

  @ApiPropertyOptional({ default: 0, description: 'Extra voluntary PF contribution in ₹' })
  @IsOptional() @IsNumber() @Min(0)
  vpfAmount?: number;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  pfAccountNumber?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  uanNumber?: string;

  @ApiPropertyOptional({ description: 'ESI / ESIC IP Number' })
  @IsOptional() @IsString()
  esiNumber?: string;
}
