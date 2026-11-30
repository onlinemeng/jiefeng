import { IsOptional, IsString, Length } from 'class-validator';

export class BuyCouponDto {
  @IsString()
  @Length(1, 64)
  groupId: string;

  /** 同一次购买请使用同一个幂等号；重复提交返回首次签发的券，不重复扣款。 */
  @IsOptional()
  @IsString()
  @Length(8, 64)
  clientRequestId?: string;
}
