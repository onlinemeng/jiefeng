import { Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { CouponsService } from './coupons.service';

/**
 * 门店核销端（店员用，非小程序用户接口）。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）。
 */
@Controller('staff/coupons')
export class StaffCouponsController {
  constructor(private readonly coupons: CouponsService) {}

  /** 门店订单工作台使用的团购购买订单只读列表。 */
  @Get('orders')
  listOrders(@Query() query: any) {
    const paginated = query.page !== undefined || query.pageSize !== undefined;
    return this.coupons.listForStaff(query.status, query.includeClosed === 'true', paginated ? query : undefined);
  }

  /** 门店订单详情查询：团购订单按 TG-券码、券码或资产 ID 查找。 */
  @Get('orders/:noOrId')
  async findOrder(@Param('noOrId') noOrId: string) {
    const order = await this.coupons.findForStaff(noOrId);
    if (!order) throw new NotFoundException('团购订单不存在');
    return order;
  }

  /** 核销前预览：查券状态与套餐内容 */
  @Get(':code')
  lookup(@Param('code') code: string) {
    return this.coupons.lookupByCode(code);
  }

  /** 确认核销：券标记为已使用 */
  @Post(':code/redeem')
  redeem(@Param('code') code: string) {
    return this.coupons.redeemByCode(code);
  }

  /**
   * 扫码核销：店员用扫码枪扫顾客小程序二维码，得到 JFQ1. 开头载荷。
   * 服务端验签（HMAC + 时间窗）后等价于按券码查询/核销，截屏重放会因窗口过期被拒。
   */
  @Post('lookup-qr')
  lookupQr(@Body('payload') payload: string) {
    const code = this.coupons.verifyQrPayload(payload);
    return this.coupons.lookupByCode(code);
  }

  @Post('redeem-qr')
  redeemQr(@Body('payload') payload: string) {
    const code = this.coupons.verifyQrPayload(payload);
    return this.coupons.redeemByCode(code);
  }
}
