import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** 单件衣物建档 */
export class GarmentItemDto {
  /** 客户端单件草稿幂等键：重复提交/超时重试不重复生成衣物档案 */
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  requestKey!: string;

  /** 品类（外套/上衣/裤装/裙服/家纺/鞋包/配饰/其他，自由文本便于门店习惯） */
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  category!: string;

  /** 描述备注：颜色/品牌/污渍/特殊要求等 */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  desc?: string;

  /** 收衣拍照 URL 列表（最多 9 张）：本地上传相对路径 /uploads/... 或 http(s) 绝对地址 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(9)
  @Matches(/^(\/uploads\/[\w.-]+|https?:\/\/\S+)$/, { each: true, message: 'photoUrls 必须是 /uploads/ 路径或 http(s) 地址' })
  photoUrls?: string[];
}

/** 批量建档：一笔订单一次最多录 50 件 */
export class CreateGarmentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => GarmentItemDto)
  items!: GarmentItemDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  expectedGarmentCount?: number;
}
