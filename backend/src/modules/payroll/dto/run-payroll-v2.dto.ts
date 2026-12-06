import {
  IsInt,
  IsOptional,
  IsArray,
  IsUUID,
  IsIn,
  IsString,
  Min,
  Max,
  IsBoolean,
  ValidateNested,
  IsNumber,
  ValidateIf,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CustomComponentOverrideV2Dto {
  @ApiPropertyOptional({
    description:
      "Optional specific employee ID to allocate variable item to (if omitted, allocates to all selected)",
  })
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ["EARNING", "DEDUCTION"] })
  @IsString()
  @IsIn(["EARNING", "DEDUCTION"])
  type: "EARNING" | "DEDUCTION";

  @ApiProperty()
  @ValidateIf((o) => !o.isDeleted)
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  taxable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDeleted?: boolean;
}

export class RunPayrollV2Dto {
  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  year: number;

  @ApiPropertyOptional({
    description: "Specific employee IDs — empty = all active employees",
  })
  @IsOptional()
  @IsArray()
  @IsUUID("all", { each: true })
  employeeIds?: string[];

  @ApiPropertyOptional({
    description:
      "Attendance mode: LOP_BASED (default), FULL_MONTH, ACTUAL_DAYS, CALENDAR_DAYS",
    enum: ["LOP_BASED", "FULL_MONTH", "ACTUAL_DAYS", "CALENDAR_DAYS"],
    default: "LOP_BASED",
  })
  @IsOptional()
  @IsString()
  @IsIn(["LOP_BASED", "FULL_MONTH", "ACTUAL_DAYS", "CALENDAR_DAYS"])
  payrollMode?: "LOP_BASED" | "FULL_MONTH" | "ACTUAL_DAYS" | "CALENDAR_DAYS";

  @ApiPropertyOptional({
    description: "Source of attendance data: SYSTEM (default) or TRACKER",
    enum: ["SYSTEM", "TRACKER"],
    default: "SYSTEM",
  })
  @IsOptional()
  @IsString()
  @IsIn(["SYSTEM", "TRACKER"])
  attendanceSource?: "SYSTEM" | "TRACKER";

  @ApiPropertyOptional({
    description: "Employee IDs to calculate overtime payment for",
  })
  @IsOptional()
  @IsArray()
  @IsUUID("all", { each: true })
  overtimeEmployeeIds?: string[];

  @ApiPropertyOptional({
    description: "Employee IDs to exempt from late arrival deductions",
  })
  @IsOptional()
  @IsArray()
  @IsUUID("all", { each: true })
  exemptLateArrivalIds?: string[];

  @ApiPropertyOptional({
    description: "Employee IDs to exempt from min-hours deductions",
  })
  @IsOptional()
  @IsArray()
  @IsUUID("all", { each: true })
  exemptMinHoursIds?: string[];

  @ApiPropertyOptional({
    description:
      "Custom components to add or override for the specified employees",
    type: [CustomComponentOverrideV2Dto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomComponentOverrideV2Dto)
  customComponents?: CustomComponentOverrideV2Dto[];

  @ApiPropertyOptional({
    description:
      "If true, calculates and returns estimated payroll totals without saving to the DB",
  })
  @IsOptional()
  @IsBoolean()
  estimateOnly?: boolean;
}
