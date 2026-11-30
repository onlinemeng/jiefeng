import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class UpdateGarmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  desc?: string;

  @IsOptional()
  @IsString()
  @IsIn(['intake', 'rephoto', 'detail'])
  purpose?: string;

  @IsArray()
  @ArrayMaxSize(9)
  @Matches(/^(\/uploads\/[\w.-]+|https?:\/\/\S+)$/, { each: true, message: 'photoUrls 必须是 /uploads/ 路径或 http(s) 地址' })
  photoUrls!: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}
