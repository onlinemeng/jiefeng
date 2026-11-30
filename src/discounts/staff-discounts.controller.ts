import { Body, Controller, Post } from '@nestjs/common';
import { DiscountsService } from './discounts.service';
import { GrantDiscountDto } from './grant-discount.dto';

/**
 * 门店/运营发放优惠券。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）。
 * 后续运营后台上线后迁移到正式 RBAC。
 */
@Controller('staff/discounts')
export class StaffDiscountsController {
  constructor(private readonly discounts: DiscountsService) {}

  @Post('grant')
  grant(@Body() dto: GrantDiscountDto) {
    return this.discounts.grant(dto.userId, dto);
  }
}
