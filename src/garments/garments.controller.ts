import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { GarmentsService } from './garments.service';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** 衣物追踪：用户侧接口（需登录，仅限本人订单） */
@Controller('orders')
@UseGuards(AuthGuard)
export class GarmentsController {
  constructor(private readonly garments: GarmentsService) {}

  /** 我的某笔订单的衣物清单 */
  @Get(':id/garments')
  listMine(@CurrentUser() uid: string, @Param('id') orderId: string) {
    return this.garments.listMineByOrder(uid, orderId);
  }
}
