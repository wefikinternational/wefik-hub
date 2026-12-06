import { IsString, IsOptional, IsInt, Min, Max, MinLength, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateLevelDto {
  @ApiProperty({ example: 'L3' })
  @IsString()
  @MinLength(1)
  code: string;

  @ApiProperty({ example: 'Senior' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ example: 3, description: 'Numeric hierarchy value (e.g., 1 is lowest)' })
  @IsInt()
  @Min(1)
  @Max(100)
  rank: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  band?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  minExpYear?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  maxExpYear?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
