import { PartialType } from '@nestjs/mapped-types';
import { CreateDesignationDto } from './create-designation.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateDesignationDto extends PartialType(CreateDesignationDto) {
  @ApiPropertyOptional({ example: 'L3_UUID', description: 'Grade level ID' })
  @IsOptional()
  @IsString()
  levelId?: string;
}
