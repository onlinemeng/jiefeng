import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

class BrandDto {
  @IsString() @Length(1, 20) name!: string;
  @IsString() @Length(1, 20) store!: string;
  @IsString() @Length(1, 20) openHours!: string;
  @IsBoolean() isOpen!: boolean;
  /** 门店头像图 URL（/uploads/ 相对路径或 http(s) 绝对地址） */
  @IsOptional() @IsString() @Length(0, 300) @Matches(/^(https?:\/\/|\/uploads\/|$)/)
  avatar?: string;
}

class BannerDto {
  @IsInt() id!: number;
  @IsString() @Length(1, 30) title!: string;
  @IsOptional() @IsString() @Length(0, 60) subtitle?: string;
  /** Banner 图 URL（配置后小程序端整图展示，未配置回退渐变+文案） */
  @IsOptional() @IsString() @Length(0, 300) @Matches(/^(https?:\/\/|\/uploads\/|$)/)
  image?: string;
}

class NoticeDto {
  @IsInt() id!: number;
  @IsString() @Length(1, 100) text!: string;
}

class CategoryDto {
  @IsString() @Length(1, 10) name!: string;
  @IsString() @Length(1, 8) icon!: string;
}

class StoreDto {
  @IsString() @Length(1, 100) address!: string;
  @IsString() @Length(1, 30) phone!: string;
}

/** 富文本页面（协议/隐私/关于我们等），支持 \n 换行 */
class ContentPageDto {
  @IsString() @Length(1, 30) title!: string;
  @IsString() @Length(1, 5000) content!: string;
}

class PagesDto {
  @IsOptional() @ValidateNested() @Type(() => ContentPageDto)
  serviceAgreement?: ContentPageDto;

  @IsOptional() @ValidateNested() @Type(() => ContentPageDto)
  privacyPolicy?: ContentPageDto;

  @IsOptional() @ValidateNested() @Type(() => ContentPageDto)
  about?: ContentPageDto;
}

/**
 * 首页装修内容（发布载荷）。各分区均可选：缺省分区沿用当前已发布内容（增量更新）。
 * 图片字段（brand.avatar / banners[].image）支持 /uploads/ 相对路径或完整 URL；
 * 未配置时小程序端回退渐变+文字占位。
 */
export class HomeContentDto {
  @IsOptional() @ValidateNested() @Type(() => BrandDto)
  brand?: BrandDto;

  @IsOptional() @IsArray() @ArrayMaxSize(8) @ValidateNested({ each: true }) @Type(() => BannerDto)
  banners?: BannerDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => NoticeDto)
  notices?: NoticeDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(8) @ValidateNested({ each: true }) @Type(() => CategoryDto)
  categories?: CategoryDto[];

  @IsOptional() @ValidateNested() @Type(() => StoreDto)
  store?: StoreDto;

  /** 页面内容：服务协议/隐私政策/关于我们（小程序「我的」入口展示） */
  @IsOptional() @ValidateNested() @Type(() => PagesDto)
  pages?: PagesDto;
}
