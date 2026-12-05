import { Controller, Get, Query } from '@nestjs/common';
import { StatsService } from './stats.service';

/**
 * 运营数据接口（门店端）。
 * 鉴权由全局 StaffGuard 接管（门店密钥或店员登录态）。
 */
@Controller('staff/stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  /** 完整看板数据（今日 + 趋势 + 热门商品 + 状态分布） */
  @Get('dashboard')
  dashboard(@Query('days') days?: string) {
    const n = days ? Math.min(Math.max(parseInt(days, 10) || 7, 1), 30) : 7;
    return this.stats.getDashboard(n);
  }

  /** 门店待处理订单角标计数（待支付 / 待取衣 / 异常 / 待送回） */
  @Get('badges')
  badges() {
    return this.stats.getBadges();
  }

  /** 今日实时数据 */
  @Get('today')
  today() {
    return this.stats.getToday();
  }

  /** 近 N 日趋势 */
  @Get('trend')
  trend(@Query('days') days?: string) {
    const n = days ? Math.min(Math.max(parseInt(days, 10) || 7, 1), 30) : 7;
    return this.stats.getTrend(n);
  }

  /** 热门商品 TOP N */
  @Get('top-products')
  topProducts(@Query('limit') limit?: string) {
    const n = limit ? Math.min(Math.max(parseInt(limit, 10) || 5, 1), 20) : 5;
    return this.stats.getTopProducts(n);
  }
}
