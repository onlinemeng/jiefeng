import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { MarketingService } from './marketing.service';
import { StoreRulesService } from '../store-rules/store-rules.service';

/**
 * 会员营销工具接口（门店端）。
 * 鉴权由全局 StaffGuard 接管（门店密钥或店员登录态）。
 */
@Controller('staff/marketing')
export class MarketingController {
  constructor(private readonly marketing: MarketingService, private readonly storeRules: StoreRulesService) {}

  @Get('operations-rules')
  getOperationsRules() { return this.storeRules.get(); }

  @Post('operations-rules')
  setOperationsRules(@Body() body: any) { return this.storeRules.set(body); }

  /* ---------- 储值卡 ---------- */

  /** 发放储值卡 */
  @Post('stored-cards')
  issueStoredCard(@Body() body: { userId: string; amountFen: number; note?: string }) {
    return this.marketing.issueStoredCard(body.userId, body.amountFen, body.note);
  }

  /** 查询用户储值卡 */
  @Get('stored-cards/:userId')
  listStoredCards(@Param('userId') userId: string) {
    return this.marketing.listStoredCards(userId);
  }

  /** 查询用户储值总览（余额 = active 卡求和） */
  @Get('stored-overview/:userId')
  getStoredOverview(@Param('userId') userId: string) {
    return this.marketing.getStoredOverview(userId);
  }

  /** 储值流水（可按 ?userId= 过滤，最近 200 条） */
  @Get('recharges')
  listRecharges(@Query('userId') userId?: string) {
    return this.marketing.listAllRecharges(userId || undefined);
  }

  /* ---------- 积分 ---------- */

  /** 查询用户积分 */
  @Get('points/:userId')
  getPoints(@Param('userId') userId: string) {
    return this.marketing.getPoints(userId);
  }

  /** 查询用户积分明细（时间/来源/变动值/关联订单/变动后积分） */
  @Get('points-records/:userId')
  listPointsRecords(@Param('userId') userId: string) {
    return this.marketing.listPointsRecords(userId);
  }

  /** 查询积分规则（每消费 X 元 = Y 积分） */
  @Get('points-rule')
  getPointsRule() {
    return this.marketing.getPointsRule();
  }

  /** 设置积分规则：{ yuanFen, points }（金额为分，均为正整数） */
  @Post('points-rule')
  setPointsRule(@Body() body: { yuanFen: number; points: number }) {
    return this.marketing.setPointsRule(Number(body?.yuanFen), Number(body?.points));
  }

  /** 增加积分（门店发放/活动补发） */
  @Post('points/add')
  addPoints(@Body() body: { userId: string; points: number; remark?: string }) {
    const remark = typeof body?.remark === 'string' && body.remark.trim() ? body.remark.trim().slice(0, 100) : undefined;
    return this.marketing.addPoints(body?.userId, Number(body?.points), 'grant', remark);
  }

  /** 兑换积分（扣减） */
  @Post('points/redeem')
  redeemPoints(@Body() body: { userId: string; points: number; remark?: string }) {
    const remark = typeof body?.remark === 'string' && body.remark.trim() ? body.remark.trim().slice(0, 100) : undefined;
    return this.marketing.redeemPoints(body?.userId, Number(body?.points), 'redeem', remark);
  }

  /* ---------- 推荐有礼 ---------- */

  /** 生成推荐码 */
  @Post('referral-code')
  generateReferralCode(@Body('userId') userId: string) {
    return this.marketing.generateReferralCode(userId);
  }

  /** 查询推荐记录 */
  @Get('referrals/:userId')
  listReferrals(@Param('userId') userId: string) {
    return this.marketing.listReferrals(userId);
  }
}
