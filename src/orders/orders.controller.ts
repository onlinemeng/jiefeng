import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './create-order.dto';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** 洗护订单：全部接口需要登录 */
@Controller('orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  create(@CurrentUser() uid: string, @Body() dto: CreateOrderDto) {
    return this.orders.create(uid, dto);
  }

  @Get('mine')
  listMine(@CurrentUser() uid: string) {
    return this.orders.listMine(uid);
  }

  @Get(':id')
  getMine(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.orders.getMine(uid, id);
  }

  /** 取消订单：仅待支付可自助取消，已用优惠券自动退回 */
  @Post(':id/cancel')
  cancel(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.orders.cancel(uid, id);
  }

  /** 仅开发环境：模拟支付成功（联调用，生产返回 503） */
  @Post(':id/mock-pay')
  mockPay(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.orders.mockPay(uid, id);
  }

  /** 会员卡余额支付：余额足额时整单抵扣（FIFO 扣卡），不足 400 */
  @Post(':id/pay-stored')
  payWithStored(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.orders.payWithStored(uid, id);
  }
}
