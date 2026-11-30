import { Body, Controller, Get, Put } from '@nestjs/common';
import { MemberLevelsService } from './member-levels.service';

/** 门店端营销：会员日规则配置。 */
@Controller('staff/marketing/member-day')
export class MemberDayController {
  constructor(private readonly rules: MemberLevelsService) {}

  @Get()
  get() { return this.rules.getMemberDay(); }

  @Put()
  set(@Body() body: any) { return this.rules.setMemberDay(body); }
}
