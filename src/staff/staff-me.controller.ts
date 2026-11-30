import { Controller, Get, Req } from '@nestjs/common';
import { StaffService } from './staff.service';

/**
 * 店员身份探测（小程序「我的」页）。
 * 普通顾客/未登录返回 { isStaff: false }，这是正常结果而非权限错误；
 * 只有确认在职店员时才返回店员资料。其他门店接口仍由 StaffGuard 严格拦截。
 */
@Controller('staff/me')
export class StaffMeController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  async me(@Req() req: any) {
    if (!req.isStaff || !req.uid) return { isStaff: false };
    const profile = await this.staff.profile(req.uid);
    return { isStaff: true, ...profile };
  }
}
