import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CouponsService } from './coupons.service';
import { BuyCouponDto } from './buy-coupon.dto';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** 团购券：全部接口需要登录 */
@Controller('coupons')
@UseGuards(AuthGuard)
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  /** 确认支付方式后购买：微信为开发模拟支付，余额由服务端足额扣减。 */
  @Post('buy')
  buy(@CurrentUser() uid: string, @Body() dto: BuyCouponDto) {
    return this.coupons.buy(uid, dto.groupId, 'wx', dto.clientRequestId);
  }

  @Post('buy-stored')
  buyStored(@CurrentUser() uid: string, @Body() dto: BuyCouponDto) {
    return this.coupons.buy(uid, dto.groupId, 'stored', dto.clientRequestId);
  }

  @Get('mine')
  listMine(@CurrentUser() uid: string) {
    return this.coupons.listMine(uid);
  }
}
