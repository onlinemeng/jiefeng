import {
  Body,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import { ContentService } from './content.service';
import { HomeContentDto } from './home-content.dto';

/**
 * 门店/运营发布首页内容。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）；
 * 运营后台上线后迁移正式 RBAC。
 */
@Controller('staff/content')
export class StaffContentController {
  constructor(private readonly content: ContentService) {}

  /** 当前已发布内容（含版本号） */
  @Get()
  current() {
    return this.content.getHome();
  }

  /** 发布新版本：分区增量合并，版本号 +1 */
  @Post('publish')
  publish(@Body() dto: HomeContentDto, @Body('staffName') staffName?: string) {
    return this.content.publish(dto, staffName);
  }
}
