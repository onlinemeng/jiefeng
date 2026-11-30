import { Controller, Get, UseGuards } from '@nestjs/common';
import { MembersService } from './members.service';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** 会员体系：用户侧接口（需登录） */
@Controller('membership')
@UseGuards(AuthGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  /** 我的会员状态与取送费规则（结算页/我的页展示） */
  @Get('mine')
  getMine(@CurrentUser() uid: string) {
    return this.members.getMine(uid);
  }
}
