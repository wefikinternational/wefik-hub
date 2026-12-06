import { IsString, IsOptional, IsUUID, MinLength, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDepartmentDto {
  @ApiProperty({ example: 'Engineering' })
  @IsString() @MinLength(2)
  name: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  code?: string;


  @ApiPropertyOptional()
  @IsOptional() @IsString()
  costCenter?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsUUID()
  parentId?: string;
}
