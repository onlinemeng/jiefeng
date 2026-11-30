import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class OrderItemDto {
  @IsString()
  @Length(1, 64)
  productId: string;

  @IsInt()
  @Min(1)
  @Max(99)
  qty: number;
}

export class CreateOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  /** 取衣方式：home 上门取送 / store 到店 */
  @IsIn(['home', 'store'])
  pickupType: 'home' | 'store';

  /** 取衣时段文案（上门取送时前端必传，如 "2026-11-19 09:00-11:00"） */
  @IsOptional()
  @IsString()
  @Length(1, 50)
  pickupSlot?: string;

  /** 取衣地址 ID（上门取送时必传，须在本人地址簿中） */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  addressId?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  remark?: string;

  /** 优惠券 ID（金额券，须在本人券包中且满足门槛；团购券不参与结算） */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  discountCouponId?: string;
}
