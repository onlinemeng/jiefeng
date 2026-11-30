import { IsBoolean, IsString, Length, Matches, ValidateIf } from 'class-validator';

export class CustomerProfileAddressDto {
  @IsString()
  @Length(1, 100)
  contact!: string;

  @IsString()
  @Length(1, 30)
  @Matches(/^1(?:[\s-]*\d){10}$/, { message: '请输入有效的 11 位手机号' })
  phone!: string;

  @IsString()
  @Length(1, 100)
  region!: string;

  @IsString()
  @Length(1, 200)
  detail!: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isDefault?: boolean;
}
