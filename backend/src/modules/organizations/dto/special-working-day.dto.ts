import { IsString, IsNotEmpty, IsOptional, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSpecialWorkingDayDto {
  @ApiProperty({ example: '2026-09-12', description: 'Date in YYYY-MM-DD format' })
  @IsDateString()
  @IsNotEmpty()
  date: string;

  @ApiProperty({ example: 'Working Saturday for Q3 Audit', description: 'Title or label for the special working day' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({ example: 'Compensatory working day for festival holiday', description: 'Reason or note' })
  @IsString()
  @IsOptional()
  description?: string;
}
