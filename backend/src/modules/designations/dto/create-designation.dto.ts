import { IsString, IsOptional, MinLength, IsEnum, IsBoolean, IsNumber, IsArray, ArrayMinSize } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Track } from '@prisma/client';

export class CreateDesignationDto {
  @ApiProperty({ example: 'Senior Engineer' })
  @IsString() @MinLength(2)
  name: string;

  @ApiPropertyOptional({ example: 'L3_UUID', description: 'Grade level ID' })
  @IsOptional() @IsString()
  levelId?: string;

  @ApiPropertyOptional({ enum: Track })
  @IsOptional() @IsEnum(Track)
  track?: Track;



  @ApiPropertyOptional()
  @IsOptional() @IsBoolean()
  isPeopleManager?: boolean;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Minimum compensation band limit' })
  @IsOptional() @IsNumber()
  minCtc?: number;

  @ApiPropertyOptional({ description: 'Maximum compensation band limit' })
  @IsOptional() @IsNumber()
  maxCtc?: number;

  @ApiProperty({ type: [String], description: 'List of department IDs this designation maps to' })
  @IsArray() 
  @ArrayMinSize(1, { message: 'At least one department must be selected' })
  @IsString({ each: true })
  departmentIds: string[];
}
