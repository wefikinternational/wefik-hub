import { IsString, IsOptional, IsEmail, MinLength, Matches, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Acme Corp' })
  @IsString() @MinLength(2)
  name: string;

  @ApiProperty({ example: 'acme-corp' })
  @IsString()
  @Matches(/^[a-z0-9-]+$/, { message: 'Slug must be lowercase alphanumeric with hyphens' })
  slug: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  size?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsEmail()
  domain?: string;

  @ApiProperty({ description: 'Admin email for the organization' })
  @IsEmail()
  adminEmail: string;

  @ApiProperty({ minLength: 8 })
  @IsString() @MinLength(8)
  adminPassword: string;

  @ApiPropertyOptional({ enum: ['STARTER','GROWTH','ENTERPRISE'], default: 'STARTER' })
  @IsOptional() @IsIn(['STARTER','GROWTH','ENTERPRISE'])
  plan?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  country?: string;
}
