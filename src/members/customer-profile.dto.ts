import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';

export class CreateCustomerProfileDto {
  @IsString()
  @Length(1, 80)
  name!: string;

  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.replace(/[\s-]/g, '') : value)
  @Matches(/^1\d{10}$/, { message: '请输入有效的 11 位手机号' })
  phone!: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  address?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  note?: string;

  @IsBoolean()
  consentConfirmed!: boolean;
}

export class UpdateCustomerProfileDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.replace(/[\s-]/g, '') : value)
  @Matches(/^1\d{10}$/, { message: '请输入有效的 11 位手机号' })
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  address?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  note?: string;

  @IsOptional()
  @IsString()
  @IsIn(['active', 'disabled'])
  status?: 'active' | 'disabled';
}
