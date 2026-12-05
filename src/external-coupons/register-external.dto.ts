import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';

/** 登记外部平台券 */
export class RegisterExternalDto {
  @IsIn(['meituan', 'douyin'])
  platform!: 'meituan' | 'douyin';

  /** 券码原文（仅用于打码与哈希，服务端不落库） */
  @IsString()
  @Matches(/^[\w-]{6,32}$/, { message: '券码格式无效（6-32位字母数字）' })
  code!: string;

  /** 登记店员名（可选，便于追责） */
  @IsOptional()
  @IsString()
  @Length(1, 32)
  staffName?: string;

  @IsOptional() @IsString() @Length(1, 100) packageName?: string;
  @IsOptional() @IsString() @Matches(/^\d{1,8}(\.\d{1,2})?$/) amount?: string;
}

/** 核销结果登记 */
export class VerifyExternalDto {
  @IsIn(['verified', 'rejected'])
  result!: 'verified' | 'rejected';

  @IsOptional()
  @IsString()
  @Length(1, 32)
  staffName?: string;

  /** verified 时可关联洗护订单 ID */
  @IsOptional()
  @IsString()
  @Length(1, 100)
  orderId?: string;
}

/** 标记异常 */
export class ExceptionExternalDto {
  @IsString()
  @Length(1, 200)
  reason!: string;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  staffName?: string;
}
