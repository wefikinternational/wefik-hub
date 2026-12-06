import { IsString, IsOptional, IsDateString, IsUUID, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegularizeDto {
  @ApiProperty()
  @IsUUID()
  attendanceId: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  requestedIn?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  requestedOut?: string;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class ReviewRegularizeDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsIn(['APPROVED', 'REJECTED'])
  status: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  reviewNote?: string;
}
