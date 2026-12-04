import { Controller, Get, Headers, Post, Query, Req, Res } from '@nestjs/common';
import { FinanceService } from './finance.service';

/**
 * Web 后台财务中心接口。
 * 全局 StaffGuard 已限制 /api/staff/finance/* 仅限持有门店密钥（x-staff-key）访问；
 * 若配置了环境变量 FINANCE_PIN，则数据接口额外要求匹配的 x-finance-pin 请求头。
 */
@Controller('staff/finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('access')
  access(@Headers('x-finance-pin') pin?: string) {
    return this.finance.getAccessStatus(pin);
  }

  @Get('overview')
  overview(@Query() query: any, @Headers('x-finance-pin') pin?: string) {
    this.finance.assertAccess(pin);
    return this.finance.getOverview(query);
  }

  @Get('ledger')
  ledger(@Query() query: any, @Headers('x-finance-pin') pin?: string) {
    this.finance.assertAccess(pin);
    return this.finance.getLedger(query);
  }

  @Get('ledger/export')
  async exportLedger(@Query() query: any, @Headers('x-finance-pin') pin: string | undefined, @Res() res: any) {
    this.finance.assertAccess(pin);
    const { filename, csv } = await this.finance.exportLedgerCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Get('liabilities')
  liabilities(@Headers('x-finance-pin') pin?: string) {
    this.finance.assertAccess(pin);
    return this.finance.getLiabilities();
  }

  @Post('reconcile')
  reconcile(@Headers('x-finance-pin') pin: string | undefined, @Req() req: any) {
    this.finance.assertAccess(pin);
    return this.finance.runReconciliation(req.staffActor || 'key');
  }
}
