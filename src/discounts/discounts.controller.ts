import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DiscountsService } from './discounts.service';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** 优惠券（金额券）：全部接口需要登录 */
@Controller('discounts')
@UseGuards(AuthGuard)
export class DiscountsController {
  constructor(private readonly discounts: DiscountsService) {}

  /** 我的优惠券列表（可用的在前，首次访问自动发新人礼） */
  @Get('mine')
  listMine(@CurrentUser() uid: string) {
    return this.discounts.listMine(uid);
  }

  /** 结算页可用券：按商品金额（分）过滤门槛 */
  @Get('usable')
  listUsable(@CurrentUser() uid: string, @Query('goodsFen') goodsFen?: string) {
    const fen = Number(goodsFen);
    if (!Number.isInteger(fen) || fen < 0) {
      throw new BadRequestException('goodsFen 必须为非负整数（分）');
    }
    return this.discounts.listUsable(uid, fen);
  }
}
