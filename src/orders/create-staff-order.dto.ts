import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min, ValidateNested } from 'class-validator';

export class StaffOrderItemDto {
  @IsString()
  @Length(1, 64)
  productId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  qty!: number;
}

export class CreateStaffOrderDto {
  @IsString()
  @Length(16, 80)
  @Matches(/^[a-zA-Z0-9_-]+$/)
  clientRequestId!: string;

  @IsString()
  @Length(1, 64)
  customerProfileId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => StaffOrderItemDto)
  items!: StaffOrderItemDto[];

  @IsIn(['home', 'store'])
  pickupType!: 'home' | 'store';

  @IsOptional()
  @IsString()
  @Length(1, 50)
  pickupSlot?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  deliveryFen?: number;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  contact?: string;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  region?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  detail?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  remark?: string;
}

export class StaffRefundDto {
  @IsOptional()
  @IsBoolean()
  offlineRefundConfirmed?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  reason?: string;
}

export class RecordStaffPaymentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  amountFen!: number;

  @IsIn(['cash', 'wechat_offline', 'alipay_offline', 'other_offline'])
  channel!: 'cash' | 'wechat_offline' | 'alipay_offline' | 'other_offline';

  @IsOptional()
  @IsString()
  @Length(0, 100)
  note?: string;
}
