import { IsArray, IsOptional, IsString } from 'class-validator';

export class UpdateWorkPolicyDto {
  @IsOptional()
  @IsString()
  preset?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  workingDays?: string[];

  @IsOptional()
  @IsString()
  weekendType?: string;

  @IsOptional()
  @IsArray()
  offSaturdays?: number[];
}
