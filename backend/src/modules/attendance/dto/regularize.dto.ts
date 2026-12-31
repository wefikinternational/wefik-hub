import { IsString, IsOptional, IsUUID, IsIn, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegularizeDto {
  @ApiPropertyOptional({ description: 'The day to fix, when it has a record' })
  @IsOptional() @IsUUID()
  attendanceId?: string;

  @ApiPropertyOptional({ description: 'The day to fix (YYYY-MM-DD), when nothing was recorded' })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  requestedIn?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  requestedOut?: string;

  @ApiProperty()
  @IsString() @MinLength(3) @MaxLength(500)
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
