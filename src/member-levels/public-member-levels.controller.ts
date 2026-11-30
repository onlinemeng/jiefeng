import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { MemberLevelsService } from './member-levels.service';
import { MarketingService } from '../marketing/marketing.service';

/** 顾客端：当前等级及完整权益说明，与门店配置共用数据源。 */
@Controller('member-levels')
export class PublicMemberLevelsController {
  constructor(
    private readonly rules: MemberLevelsService,
    private readonly marketing: MarketingService,
  ) {}

  @Get('public')
  async getPublic() {
    return this.rules.getPublic();
  }

  @Get('mine')
  @UseGuards(AuthGuard)
  async getMine(@CurrentUser() uid: string) {
    const cards = await this.marketing.listStoredCards(uid);
    const maxRechargeFen = cards.reduce((max, c) => Math.max(max, c.amountFen || 0), 0);
    return this.rules.getMine(uid, maxRechargeFen);
  }
}
