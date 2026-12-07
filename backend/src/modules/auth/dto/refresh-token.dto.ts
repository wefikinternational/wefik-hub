import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RefreshTokenDto {
  /** Older clients and API tools send it here; the web apps use the httpOnly cookie instead. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  refreshToken?: string;
}
