import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateStaffOrderDto, RecordStaffPaymentDto, StaffRefundDto } from './create-staff-order.dto';

/**
 * 门店订单操作端（店员用，非小程序用户接口）。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）。
 */
@Controller('staff/orders')
export class StaffOrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** 店员为线下顾客创建洗护订单；默认待支付，不自动生成收款记录。 */
  @Post('offline')
  createOffline(@Body() dto: CreateStaffOrderDto, @Req() req: any) {
    return this.orders.createStaffOrder(dto, req.staffActor || 'key');
  }

  @Post('offline/quick-pay')
  async createOfflineAndPay(@Body() body: any, @Req() req: any) {
    const { payment, ...orderDto } = body || {};
    if (!payment || !['cash', 'wechat_offline', 'alipay_offline', 'other_offline'].includes(payment.channel)) throw new BadRequestException('请选择有效的线下收款方式');
    const order = await this.orders.createStaffOrder(orderDto, req.staffActor || 'key');
    if (order.payStatus === 'paid') {
      if (order.payment?.channel !== payment.channel || order.payment?.note !== (payment.note || null)) throw new BadRequestException('该建单请求已使用其他参数收款');
      return order;
    }
    return this.orders.recordStaffPayment(order.id, { amountFen: order.payableFen, channel: payment.channel, note: payment.note }, req.staffActor || 'key');
  }

  /** 查看线下档案账户余额；此余额仅用于提示，支付时服务端重新校验。 */
  @Get(':id/balance')
  balance(@Param('id') id: string) {
    return this.orders.getStaffOrderBalance(id);
  }

  /** 使用订单关联线下档案的统一账户支付，不接受客户端账户或金额。 */
  @Post(':id/pay-balance')
  payBalance(@Param('id') id: string, @Req() req: any) {
    return this.orders.payStaffOrderWithBalance(id, req.staffActor || 'key');
  }

  /** 实际收款后登记线下支付流水；重复登记由订单支付状态保护。 */
  @Post(':id/offline-payment')
  recordOfflinePayment(@Param('id') id: string, @Body() dto: RecordStaffPaymentDto, @Req() req: any) {
    return this.orders.recordStaffPayment(id, dto, req.staffActor || 'key');
  }

  /** 门店订单列表；传入分页参数时同时返回真实总数，旧调用仍返回数组。 */
  @Get()
  list(@Query() query: any) {
    const paginated = query.page !== undefined || query.pageSize !== undefined;
    return this.orders.listForStaff(query.status, query.includeClosed === 'true', paginated ? query : undefined);
  }

  /** 保存门店内部备注；与顾客下单备注分开存储 */
  @Post(':id/note')
  saveNote(@Param('id') id: string, @Body('note') note: string) {
    if (typeof note !== 'string') throw new BadRequestException('备注内容格式不正确');
    return this.orders.updateStaffNote(id, note);
  }

  /** 按订单号或订单 ID 查询（附当前可流转状态） */
  @Get(':noOrId')
  find(@Param('noOrId') noOrId: string) {
    return this.orders.staffFind(noOrId);
  }

  /** 推进订单状态：body { status }，非法流转 400 */
  @Post(':id/status')
  advance(@Param('id') id: string, @Body('status') status: string) {
    if (!status) throw new BadRequestException('缺少目标状态 status');
    return this.orders.advanceStatus(id, status);
  }

  /** 已支付订单退款并取消（真实微信退款待商户号接入，当前为账务状态流转） */
  @Post(':id/refund')
  refund(@Param('id') id: string, @Body() dto: StaffRefundDto, @Req() req: any) {
    return this.orders.refund(id, dto, req.staffActor || 'key');
  }
}
