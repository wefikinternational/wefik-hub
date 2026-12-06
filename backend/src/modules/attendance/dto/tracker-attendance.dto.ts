import { IsEmail, IsNotEmpty, IsInt, IsOptional, IsDateString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartTrackerDto {
  @ApiProperty({ example: 'employee@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({ example: '2026-07-27T10:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  timestamp?: string;
}

export class UpdateTrackerDto {
  @ApiProperty({ example: 'employee@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: 480, description: 'Cumulative active total minutes' })
  @IsInt()
  @Min(0)
  @Max(1440)
  @IsNotEmpty()
  totalMinutes: number;
}
