import { IsIn, IsInt, IsOptional, Min } from 'class-validator';

export class ReviewGarmentsDto {
  @IsIn(['reviewed'])
  status!: 'reviewed';

  /** 新 Web 传入当前档案修订号，避免复核期间档案被并发修改。 */
  @IsOptional()
  @IsInt()
  @Min(0)
  revision?: number;
}
