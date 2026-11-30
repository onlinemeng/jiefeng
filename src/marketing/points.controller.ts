import { Controller, Get, UseGuards } from '@nestjs/common';
import { MarketingService } from './marketing.service';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/**
 * 积分：用户侧接口（需登录）。
 * 口径与门店端一致：当前/可用积分 = user.points；累计获得/使用由 PointsRecord 明细聚合。
 */
@Controller('points')
@UseGuards(AuthGuard)
export class PointsController {
  constructor(private readonly marketing: MarketingService) {}

  /** 积分总览：points（当前/可用）、totalEarned（累计获得）、totalUsed（累计使用） */
  @Get('mine')
  async getMine(@CurrentUser() uid: string) {
    const [overview, rule] = await Promise.all([
      this.marketing.getPointsOverview(uid),
      this.marketing.getPointsRule(),
    ]);
    return { ...overview, rule };
  }

  /** 积分明细（倒序，最近 100 条；delta 正=获得，负=使用） */
  @Get('records')
  listRecords(@CurrentUser() uid: string) {
    return this.marketing.listPointsRecords(uid);
  }
}
