import { IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

/** 与小程序洗衣页分类 tab 保持一致；后台不可自由输入其他分类。 */
export const PRODUCT_CATEGORIES = ['干洗', '水洗', '熨烫', '鞋包', '家纺'] as const;
const PRODUCT_STATUS = ['on', 'off'] as const;
const GROUP_STATUS = ['on', 'off', 'soldout'] as const;

/** 门店端商品字段约束：金额单位统一为分，详情为纯文本（后台可换行维护） */
export class CreateProductDto {
  @IsIn(PRODUCT_CATEGORIES, { message: '商品分类须为干洗/水洗/熨烫/鞋包/家纺之一' })
  category: string;

  @IsString()
  @Length(1, 60)
  name: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  desc?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  image?: string;

  @IsInt()
  @Min(1)
  @Max(10000000)
  priceFen: number;

  @IsOptional()
  @IsString()
  @Length(0, 50)
  cycleText?: string;

  @IsOptional()
  @IsString()
  @Length(0, 5000)
  detailText?: string;

  @IsOptional()
  @IsObject()
  detailSections?: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999)
  sort?: number;
}

export class UpdateProductDto {
  @IsOptional()
  @IsIn(PRODUCT_CATEGORIES, { message: '商品分类须为干洗/水洗/熨烫/鞋包/家纺之一' })
  category?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  desc?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  image?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000000)
  priceFen?: number;

  @IsOptional()
  @IsString()
  @Length(0, 50)
  cycleText?: string;

  @IsOptional()
  @IsString()
  @Length(0, 5000)
  detailText?: string;

  @IsOptional()
  @IsObject()
  detailSections?: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999)
  sort?: number;
}

export class UpdateProductStatusDto {
  @IsIn(PRODUCT_STATUS)
  status: 'on' | 'off';
}

export class CreateGroupDto {
  @IsString()
  @Length(1, 80)
  name: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  image?: string;

  @IsInt()
  @Min(1)
  @Max(10000000)
  priceFen: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000000)
  originalFen?: number;

  @IsInt()
  @Min(1)
  @Max(999)
  pieces: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  ruleText?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '有效期格式应为 YYYY-MM-DD' })
  validTo: string;

  /** -1 不限库存；0 售罄；正数为剩余可售数量 */
  @IsOptional()
  @IsInt()
  @Min(-1)
  @Max(999999)
  stock?: number;

  /** 0 不限购 */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999)
  perUserLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999999)
  sold?: number;

  @IsOptional()
  @IsBoolean()
  hot?: boolean;

  @IsOptional()
  @IsString()
  @Length(0, 5000)
  detailText?: string;

  @IsOptional()
  @IsObject()
  detailSections?: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999)
  sort?: number;
}

export class UpdateGroupDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  image?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000000)
  priceFen?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000000)
  originalFen?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999)
  pieces?: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  ruleText?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '有效期格式应为 YYYY-MM-DD' })
  validTo?: string;

  @IsOptional()
  @IsInt()
  @Min(-1)
  @Max(999999)
  stock?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999)
  perUserLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999999)
  sold?: number;

  @IsOptional()
  @IsBoolean()
  hot?: boolean;

  @IsOptional()
  @IsString()
  @Length(0, 5000)
  detailText?: string;

  @IsOptional()
  @IsObject()
  detailSections?: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999)
  sort?: number;
}

export class UpdateGroupStatusDto {
  @IsIn(GROUP_STATUS)
  status: 'on' | 'off' | 'soldout';
}
