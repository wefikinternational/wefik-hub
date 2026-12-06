import { IsString, IsNumber, IsBoolean, IsOptional, Min, Max, MinLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateShiftDto {
  @ApiProperty({ example: 'General Shift' })
  @IsString() @MinLength(2)
  name: string;

  @ApiProperty({ example: '09:00', description: 'HH:MM 24-hour format' })
  @IsString() @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be HH:MM (e.g. 09:00)' })
  startTime: string;

  @ApiProperty({ example: '18:00' })
  @IsString() @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be HH:MM (e.g. 18:00)' })
  endTime: string;

  @ApiPropertyOptional({ default: 0, description: 'Grace period in minutes' })
  @IsOptional() @IsNumber() @Min(0) @Max(480)
  graceMinutes?: number;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional() @IsNumber() @Min(0) @Max(120)
  breakMinutes?: number;

  @ApiPropertyOptional({ default: 8, description: 'Minimum working hours (supports decimals e.g. 8.5)' })
  @IsOptional() @IsNumber() @Min(0.5) @Max(24)
  minHours?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  isNight?: boolean;
}
