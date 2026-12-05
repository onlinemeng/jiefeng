import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ExternalCouponsService } from './external-coupons.service';
import {
  ExceptionExternalDto,
  RegisterExternalDto,
  VerifyExternalDto,
} from './register-external.dto';

/**
 * 外部平台券（美团/抖音）人工核销登记，门店端接口。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）。
 */
@Controller('staff/external-coupons')
export class StaffExternalCouponsController {
  constructor(private readonly external: ExternalCouponsService) {}

  /** 登记券码（打码存储，重复登记 400） */
  @Post()
  register(@Body() dto: RegisterExternalDto) {
    return this.external.register({ ...dto, amountFen: Math.round(Number(dto.amount || 0) * 100) });
  }

  /** 登记列表（待处理在前，?status= 过滤） */
  @Get()
  list(@Query() query: any) {
    const status = query.status === 'all' ? undefined : query.status || 'pending,exception';
    return this.external.list(status, { platform: query.platform, startAt: query.startAt, endAt: query.endAt });
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.external.get(id);
  }

  /** 核销结果：{ result: verified|rejected, orderId? }，幂等 */
  @Post(':id/verify')
  verify(@Param('id') id: string, @Body() dto: VerifyExternalDto) {
    return this.external.verify(id, dto.result, dto);
  }

  /** 标记异常：{ reason } */
  @Post(':id/exception')
  exception(@Param('id') id: string, @Body() dto: ExceptionExternalDto) {
    return this.external.markException(id, dto.reason, dto.staffName);
  }

  /** 异常纠正回待处理 */
  @Post(':id/reopen')
  reopen(@Param('id') id: string, @Body('staffName') staffName: string | undefined) {
    return this.external.reopen(id, staffName);
  }
}
