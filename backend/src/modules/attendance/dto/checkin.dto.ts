import { Type } from 'class-transformer';
import { IsOptional, IsString, IsDateString, IsNumber, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CheckInDto {

  @ApiPropertyOptional({ description: 'Override date YYYY-MM-DD (HR only)' })
  @IsOptional() @IsDateString()
  date?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  email?: string;

  @ApiPropertyOptional({ default: 'web' })
  @IsOptional() @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  note?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'GPS latitude (mobile check-in)', example: 28.6139 })
  @IsOptional() @Type(() => Number) @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ description: 'GPS longitude (mobile check-in)', example: 77.2090 })
  @IsOptional() @Type(() => Number) @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ description: 'Device name or user-agent string', example: 'iPhone 15 / iOS 17' })
  @IsOptional() @IsString()
  deviceInfo?: string;

  @ApiPropertyOptional({ default: 'Office' })
  @IsOptional() @IsString()
  workingFrom?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  location?: string;

  @ApiPropertyOptional({ description: 'One-time code from HR, when the rules ask for it' })
  @IsOptional() @IsString() @MaxLength(12)
  code?: string;

  @ApiPropertyOptional({ description: 'At check-out: what was done today' })
  @IsOptional() @IsString() @MaxLength(1000)
  dayNote?: string;
}
