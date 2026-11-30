import { IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

export class AddressDto {
  @IsString()
  @Length(1, 20)
  contact: string;

  /** 手机号（中国大陆 11 位） */
  @Matches(/^1\d{10}$/, { message: '手机号格式不正确' })
  phone: string;

  /** 省市区，如 "北京市 北京市 朝阳区" */
  @IsString()
  @Length(2, 60)
  region: string;

  /** 详细地址：小区/楼栋/门牌号 */
  @IsString()
  @Length(2, 120)
  detail: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
