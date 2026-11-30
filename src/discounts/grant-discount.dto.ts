import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/** 后台发放优惠券（门店/运营用） */
export class GrantDiscountDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(50)
  title!: string;

  /** 面额（分），1 分 ~ 500 元 */
  @IsInt()
  @Min(1)
  @Max(50000)
  amountFen!: number;

  /** 使用门槛（分），缺省 0 = 无门槛 */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  thresholdFen?: number;

  /** 有效天数，1 ~ 365 */
  @IsInt()
  @Min(1)
  @Max(365)
  validDays!: number;
}
