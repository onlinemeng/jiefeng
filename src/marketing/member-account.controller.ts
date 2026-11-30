import { Body, Controller, Get, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { MemberAccountService } from './member-account.service';

@Controller('member-account')
@UseGuards(AuthGuard)
export class MemberAccountController {
  constructor(private readonly accounts: MemberAccountService) {}

  @Get('mine')
  mine(@CurrentUser() uid: string) { return this.accounts.getMine(uid); }

  /** Legacy balance-account link status only. */
  @Get('link-status')
  linkStatus(@CurrentUser() uid: string) { return this.accounts.getLinkStatus(uid); }
}

@Controller('staff/member-accounts')
export class StaffMemberAccountController {
  constructor(private readonly accounts: MemberAccountService) {}

  @Get('online-ledger')
  onlineLedger(@Query() query: any) { return this.accounts.listOnlineLedger(query); }

  @Get('online-ledger/report')
  onlineLedgerReport(@Query() query: any) { return this.accounts.onlineLedgerReport(query); }

  @Get('online-ledger/export')
  async exportOnlineLedger(@Query() query: any, @Res() res: any) {
    const csv = await this.accounts.onlineLedgerCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="online-member-ledger.csv"');
    res.send(csv);
  }

  @Get('by-customer/:profileId/ledger')
  offlineLedger(@Param('profileId') profileId: string, @Query() query: any) {
    return this.accounts.listOfflineLedger(profileId, query);
  }

  @Get('by-customer/:profileId')
  byCustomer(@Param('profileId') profileId: string) { return this.accounts.getStaffProfile(profileId); }

  @Post('by-customer/:profileId/recharges')
  recharge(@Param('profileId') profileId: string, @Body() body: any, @Req() req: any) {
    return this.accounts.staffRecharge(profileId, Number(body.amountFen), body.channel, body.note, body.idempotencyKey, req.staffActor || 'key');
  }

  @Post(':accountId/refunds')
  refund(@Param('accountId') accountId: string, @Body() body: any, @Req() req: any) {
    return this.accounts.refundToAccount(accountId, Number(body.amountFen), body.originalLedgerId, body.reason, body.idempotencyKey, req.staffActor || 'key');
  }

  @Post(':accountId/adjustments')
  adjust(@Param('accountId') accountId: string, @Body() body: any, @Req() req: any) {
    return this.accounts.adjust(accountId, Number(body.deltaFen), body.reason, body.idempotencyKey, req.staffActor || 'key');
  }

  @Post('reconcile')
  reconcile(@Req() req: any) { return this.accounts.reconcile(req.staffActor || 'key'); }
}
