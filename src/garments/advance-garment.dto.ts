import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/** 衣物状态流转；旧小程序可不传版本，新 Web 必须携带 expectedVersion。 */
export class AdvanceGarmentDto {
  @IsIn(['received', 'washing', 'qc', 'packing', 'done', 'exception'])
  status!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
