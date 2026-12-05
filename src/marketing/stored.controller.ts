import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { MarketingService } from './marketing.service';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/**
 * 会员卡储值：用户侧接口（需登录）。
 * 金额一律以「分」计，赠送/入账由服务端按储值规则核算，客户端金额仅作创建请求。
 */
@Controller('stored')
@UseGuards(AuthGuard)
export class StoredController {
  constructor(private readonly marketing: MarketingService) {}

  /** 我的储值总览：余额（active 卡求和）+ 卡列表 */
  @Get('mine')
  getMine(@CurrentUser() uid: string) {
    return this.marketing.getStoredOverview(uid);
  }

  /** 储值套餐档位（含赠送与入账金额） */
  @Get('tiers')
  async getTiers() {
    return { tiers: await this.marketing.getStoredTiers() };
  }

  /** 创建储值单（pending）；同金额 30 分钟内重复提交复用原单 */
  @Post('recharges')
  createRecharge(@CurrentUser() uid: string, @Body() body: { amountFen: number; idempotencyKey?: string }) {
    return this.marketing.createRecharge(uid, Number(body?.amountFen), body?.idempotencyKey);
  }

  /** 我的储值记录（在线储值单 + 门店加款，合并倒序；kind 区分来源） */
  @Get('recharges/mine')
  listRecharges(@CurrentUser() uid: string) {
    return this.marketing.getStoredRecords(uid);
  }

  /** 储值单状态（支付结果轮询） */
  @Get('recharges/:id')
  getRecharge(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.marketing.getRecharge(uid, id);
  }

  /** 仅开发环境：模拟支付成功并入账（生产返回 503，由微信支付回调驱动） */
  @Post('recharges/:id/mock-pay')
  mockPay(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.marketing.mockPayRecharge(uid, id);
  }

  /** 取消待支付储值单 */
  @Post('recharges/:id/cancel')
  cancel(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.marketing.cancelRecharge(uid, id);
  }
}
