import { Body, Controller, Get, Put } from '@nestjs/common';
import { MemberLevelsService } from './member-levels.service';

/** 门店端：会员等级、积分倍率与核心权益配置。 */
@Controller('staff/member-levels')
export class MemberLevelsController {
  constructor(private readonly rules: MemberLevelsService) {}

  @Get()
  get() { return this.rules.getLevels(); }

  @Put()
  set(@Body() body: { levels: any[] }) { return this.rules.setLevels(body?.levels); }
}
