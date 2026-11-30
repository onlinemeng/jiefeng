import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { StaffService } from './staff.service';

/**
 * 店员名单管理（Web 工作台「店员」页签）。
 * 鉴权：仅门店密钥（由 StaffGuard 对 /api/staff/team 强制），店员 token 不可操作。
 */
@Controller('staff/team')
export class StaffTeamController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list() {
    return this.staff.list();
  }

  /** 授权/恢复店员：body { userId, name }；重复授权幂等（视为改名+恢复在职） */
  @Post()
  grant(@Body() body: { userId?: string; name?: string }) {
    return this.staff.grant(body.userId ?? '', body.name ?? '');
  }

  /** 停用/恢复：body { status: active|disabled } */
  @Post(':id/status')
  setStatus(@Param('id') id: string, @Body('status') status: string) {
    return this.staff.setStatus(id, status);
  }
}
