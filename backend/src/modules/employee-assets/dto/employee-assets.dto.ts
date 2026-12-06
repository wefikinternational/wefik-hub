import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

export class AssetDetailDto {
  @ApiProperty()
  @IsString()
  @MaxLength(100)
  key: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  value?: string;
}

export class AssetItemDto {
  /** Present for an existing asset; omit for a new one. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  serialNo?: string;

  @ApiPropertyOptional({ description: "yyyy-mm-dd; empty string clears it" })
  @IsOptional()
  @IsString()
  issuedOn?: string;

  @ApiPropertyOptional({ description: "yyyy-mm-dd; empty string clears it" })
  @IsOptional()
  @IsString()
  returnedOn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  condition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;

  @ApiPropertyOptional({ type: [AssetDetailDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AssetDetailDto)
  details?: AssetDetailDto[];
}

export class SyncEmployeeAssetsDto {
  @ApiProperty({ type: [AssetItemDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AssetItemDto)
  assets: AssetItemDto[];
}
