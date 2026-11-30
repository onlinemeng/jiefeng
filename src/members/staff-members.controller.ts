import { Body, Controller, Post } from '@nestjs/common';
import { MembersService } from './members.service';
import { GrantMemberDto } from './grant-member.dto';

/**
 * 门店开通/续期会员。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）。
 * 适用场景：线下收款开卡、活动赠送；线上售卖会员待支付接入后补齐。
 */
@Controller('staff/membership')
export class StaffMembersController {
  constructor(private readonly members: MembersService) {}

  @Post('grant')
  grant(@Body() dto: GrantMemberDto) {
    return this.members.grant(dto.userId, dto.days);
  }
}
