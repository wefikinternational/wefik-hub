import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

export const REPEAT_FREQUENCIES = [
  "DAILY",
  "WEEKDAYS",
  "WEEKLY",
  "MONTHLY",
] as const;
export type RepeatFrequency = (typeof REPEAT_FREQUENCIES)[number];

export class RepeatDto {
  @ApiProperty({ enum: REPEAT_FREQUENCIES })
  @IsIn(REPEAT_FREQUENCIES as unknown as string[])
  frequency: RepeatFrequency;

  @ApiProperty({
    description: "Last day of the series, yyyy-mm-dd (inclusive)",
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "until must be yyyy-mm-dd" })
  until: string;
}

export class CreateBookingDto {
  @ApiProperty({ description: "yyyy-mm-dd" })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "date must be yyyy-mm-dd" })
  date: string;

  @ApiProperty({ description: "HH:mm (24h)" })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "startTime must be HH:mm" })
  startTime: string;

  @ApiProperty({ description: "HH:mm (24h)" })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, {
    message: "endTime must be HH:mm",
  })
  endTime: string;

  @ApiProperty()
  @IsString()
  @MinLength(1, { message: "Reason is required" })
  @MaxLength(300)
  reason: string;

  @ApiPropertyOptional({ type: RepeatDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RepeatDto)
  repeat?: RepeatDto;
}

/** Same fields as a new booking, without repeat: edits apply to this one booking only. */
export class UpdateBookingDto {
  @ApiProperty({ description: "yyyy-mm-dd" })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "date must be yyyy-mm-dd" })
  date: string;

  @ApiProperty({ description: "HH:mm (24h)" })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "startTime must be HH:mm" })
  startTime: string;

  @ApiProperty({ description: "HH:mm (24h)" })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, {
    message: "endTime must be HH:mm",
  })
  endTime: string;

  @ApiProperty()
  @IsString()
  @MinLength(1, { message: "Reason is required" })
  @MaxLength(300)
  reason: string;
}
