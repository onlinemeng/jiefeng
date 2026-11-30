import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';

/** 门店开通/续期会员 */
export class GrantMemberDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;

  /** 有效天数（从 max(现在, 原截止时间) 累加） */
  @IsInt()
  @Min(1)
  @Max(3650)
  days!: number;
}
