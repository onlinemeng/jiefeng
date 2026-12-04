import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { MarketingService } from '../marketing/marketing.service';
import { MemberAccountService } from '../marketing/member-account.service';
import { CouponsService } from '../coupons/coupons.service';
import { ExternalCouponsService } from '../external-coupons/external-coupons.service';

export interface FinanceLedgerRow {
  id: string;
  occurredAt: string;
  category: 'wash_order' | 'recharge' | 'group_coupon' | 'balance_ops';
  categoryText: string;
  direction: 'in' | 'out' | 'consume' | 'grant';
  directionText: string;
  isCash: boolean;
  channel: string;
  channelText: string;
  amountFen: number;
  signedFen: number;
  refNo: string;
  orderId: string | null;
  subject: string;
  operatorText: string;
  note: string;
}

const CHANNEL_DEFS: ReadonlyArray<{ key: string; label: string; isCash: boolean }> = [
  { key: 'wxpay', label: '小程序微信支付', isCash: true },
  { key: 'cash', label: '门店现金', isCash: true },
  { key: 'wechat_offline', label: '门店微信扫码', isCash: true },
  { key: 'alipay_offline', label: '门店支付宝扫码', isCash: true },
  { key: 'other_offline', label: '刷卡 / 其他线下', isCash: true },
  { key: 'stored', label: '会员储值余额', isCash: false },
];

const CHANNEL_LABELS: Record<string, string> = {
  ...Object.fromEntries(CHANNEL_DEFS.map((c) => [c.key, c.label])),
  staff_ops: '门店手工登记',
};

@Injectable()
export class FinanceService {
  private lastMemReconciliation: any = null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly marketing: MarketingService,
    private readonly memberAccounts: MemberAccountService,
    private readonly coupons: CouponsService,
    private readonly externalCoupons: ExternalCouponsService,
  ) {}

  /* ---------- 财务二级口令保护 ---------- */

  private expectedPin(): string {
    return String(this.config.get('FINANCE_PIN') || this.config.get('STAFF_FINANCE_PIN') || '').trim();
  }

  private pinMatches(provided: string, expected: string): boolean {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  getAccessStatus(providedPin?: string) {
    const expected = this.expectedPin();
    if (!expected) return { pinRequired: false, unlocked: true };
    const clean = String(providedPin || '').trim();
    return {
      pinRequired: true,
      unlocked: clean.length > 0 && this.pinMatches(clean, expected),
    };
  }

  assertAccess(providedPin?: string) {
    const status = this.getAccessStatus(providedPin);
    if (!status.unlocked) {
      throw new ForbiddenException('财务板块已启用口令保护，请输入正确的财务口令');
    }
  }

  /* ---------- 北京时间日期工具 ---------- */

  private dateKey(date: Date | string): string {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(date));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  private dateAtOffset(date: string, offset: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const value = new Date(Date.UTC(year, month - 1, day + offset));
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
  }

  private parseRange(startRaw?: string, endRaw?: string) {
    const today = this.dateKey(new Date());
    const startDateStr = String(startRaw || today).trim();
    const endDateStr = String(endRaw || startDateStr).trim();
    for (const s of [startDateStr, endDateStr]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        throw new BadRequestException('日期格式须为 YYYY-MM-DD');
      }
      const [y, m, d] = s.split('-').map(Number);
      const check = new Date(Date.UTC(y, m - 1, d));
      if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
        throw new BadRequestException('日期超出有效日历范围');
      }
    }
    const startAt = new Date(`${startDateStr}T00:00:00.000+08:00`);
    const endAt = new Date(`${endDateStr}T23:59:59.999+08:00`);
    if (startAt.getTime() > endAt.getTime()) {
      throw new BadRequestException('开始日期不能晚于结束日期');
    }
    const days = Math.round((new Date(`${endDateStr}T00:00:00Z`).getTime() - new Date(`${startDateStr}T00:00:00Z`).getTime()) / 86400000) + 1;
    if (days > 366) {
      throw new BadRequestException('单次查询时间跨度不超过 366 天');
    }
    return { startDateStr, endDateStr, startAt, endAt, days };
  }

  private normalizeChannel(raw?: string | null): string {
    const ch = String(raw || '').trim();
    if (!ch || ch === 'mock' || ch === 'wx' || ch === 'wxpay') return 'wxpay';
    if (ch === 'stored') return 'stored';
    if (ch === 'cash' || ch === 'wechat_offline' || ch === 'alipay_offline') return ch;
    return 'other_offline';
  }

  private toIso(d: Date | string): string {
    return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
  }

  private inRange(d: Date | string | null | undefined, startAt: Date, endAt: Date): boolean {
    if (!d) return false;
    const t = new Date(d).getTime();
    return !Number.isNaN(t) && t >= startAt.getTime() && t <= endAt.getTime();
  }

  private resolveOperator(raw: string | null | undefined, staffMap: Map<string, string>): string {
    if (!raw) return '顾客自助';
    if (raw === 'key') return '门店后台';
    return staffMap.get(raw) || raw;
  }

  /* ---------- 采集区间内全部标准化财务流水 ---------- */

  private async collectEvents(startAt: Date, endAt: Date) {
    const rows: FinanceLedgerRow[] = [];
    let discountCouponFen = 0;
    let rechargeBonusFen = 0;
    let groupRedeemedCount = 0;
    let groupRedeemedFen = 0;
    let externalVerifiedCount = 0;
    let meituanVerifiedCount = 0;
    let douyinVerifiedCount = 0;

    if (this.prisma.enabled) {
      const [
        paidPayments,
        refundedPayments,
        paidRecharges,
        ledgerOps,
        boughtCoupons,
        refundedCoupons,
        usedCoupons,
        verifiedExternals,
        staffList,
      ] = await Promise.all([
        this.prisma.paymentRecord.findMany({
          where: { scene: 'order', status: { in: ['paid', 'refunded'] }, paidAt: { gte: startAt, lte: endAt } },
          include: {
            order: {
              select: {
                id: true,
                orderNo: true,
                couponFen: true,
                user: { select: { id: true, nickname: true, phone: true } },
                customerProfile: { select: { name: true, phone: true, memberNo: true } },
              },
            },
          },
        }),
        this.prisma.paymentRecord.findMany({
          where: { scene: 'order', status: 'refunded', refundedAt: { gte: startAt, lte: endAt } },
          include: {
            order: {
              select: {
                id: true,
                orderNo: true,
                user: { select: { id: true, nickname: true, phone: true } },
                customerProfile: { select: { name: true, phone: true, memberNo: true } },
              },
            },
          },
        }),
        this.prisma.storedRecharge.findMany({
          where: { status: 'paid', paidAt: { gte: startAt, lte: endAt } },
          include: { user: { select: { id: true, nickname: true, phone: true } } },
        }),
        this.prisma.memberBalanceLedger.findMany({
          where: {
            status: 'posted',
            sourceType: { in: ['staff_recharge', 'stored_card_grant', 'staff_adjustment', 'member_refund'] },
            createdAt: { gte: startAt, lte: endAt },
          },
          include: {
            account: {
              include: {
                links: {
                  where: { status: 'active' },
                  include: {
                    user: { select: { id: true, nickname: true, phone: true } },
                    customerProfile: { select: { name: true, phone: true, memberNo: true } },
                  },
                },
              },
            },
          },
        }),
        this.prisma.couponAsset.findMany({
          where: { purchasedAt: { gte: startAt, lte: endAt } },
          include: { user: { select: { id: true, nickname: true, phone: true } } },
        }),
        this.prisma.couponAsset.findMany({
          where: { status: 'refunded', refundedAt: { gte: startAt, lte: endAt } },
          include: { user: { select: { id: true, nickname: true, phone: true } } },
        }),
        this.prisma.couponAsset.findMany({
          where: { status: 'used', usedAt: { gte: startAt, lte: endAt } },
          select: { id: true, paidFen: true },
        }),
        this.prisma.externalCoupon.findMany({
          where: { status: 'verified', verifiedAt: { gte: startAt, lte: endAt } },
          select: { platform: true },
        }),
        this.prisma.staffMember.findMany({ select: { userId: true, name: true } }),
      ]);

      const staffMap = new Map<string, string>(staffList.map((s) => [s.userId, s.name]));
      const orderSubject = (o: any) => {
        if (o?.customerProfile) return `${o.customerProfile.name}（${o.customerProfile.phone}）`;
        if (o?.user) return o.user.nickname || o.user.phone || `线上用户 ${o.user.id.slice(-6)}`;
        return '顾客';
      };

      for (const p of paidPayments) {
        const ch = this.normalizeChannel(p.channel);
        const isStored = ch === 'stored';
        if (p.order?.couponFen > 0) discountCouponFen += p.order.couponFen;
        rows.push({
          id: `pay-${p.id}`,
          occurredAt: this.toIso(p.paidAt || p.createdAt),
          category: 'wash_order',
          categoryText: isStored ? '洗护订单（扣储值）' : '洗护订单收款',
          direction: isStored ? 'consume' : 'in',
          directionText: isStored ? '耗卡消费' : '资金实收',
          isCash: !isStored,
          channel: ch,
          channelText: CHANNEL_LABELS[ch] || ch,
          amountFen: p.amountFen,
          signedFen: p.amountFen,
          refNo: p.order?.orderNo || p.outTradeNo,
          orderId: p.orderId,
          subject: orderSubject(p.order),
          operatorText: this.resolveOperator(p.staffId, staffMap),
          note: p.note || (p.order?.couponFen > 0 ? `含优惠券抵扣 ¥${(p.order.couponFen / 100).toFixed(2)}` : ''),
        });
      }

      for (const p of refundedPayments) {
        const ch = this.normalizeChannel(p.channel);
        const isStored = ch === 'stored';
        rows.push({
          id: `ref-${p.id}`,
          occurredAt: this.toIso(p.refundedAt!),
          category: 'wash_order',
          categoryText: isStored ? '洗护退单（退回余额）' : '洗护订单退款',
          direction: isStored ? 'grant' : 'out',
          directionText: isStored ? '退回余额' : '资金退款',
          isCash: !isStored,
          channel: ch,
          channelText: CHANNEL_LABELS[ch] || ch,
          amountFen: p.amountFen,
          signedFen: -p.amountFen,
          refNo: p.order?.orderNo || p.outTradeNo,
          orderId: p.orderId,
          subject: orderSubject(p.order),
          operatorText: this.resolveOperator(p.refundedBy || p.staffId || 'key', staffMap),
          note: p.refundNote || '订单退款',
        });
      }

      for (const r of paidRecharges) {
        const ch = this.normalizeChannel(r.channel);
        rechargeBonusFen += r.bonusFen || 0;
        const subject = r.user ? r.user.nickname || r.user.phone || `线上会员 ${r.user.id.slice(-6)}` : `会员 ${r.userId.slice(-6)}`;
        rows.push({
          id: `sr-${r.id}`,
          occurredAt: this.toIso(r.paidAt || r.createdAt),
          category: 'recharge',
          categoryText: '线上会员储值',
          direction: 'in',
          directionText: '资金实收',
          isCash: true,
          channel: ch,
          channelText: CHANNEL_LABELS[ch] || ch,
          amountFen: r.amountFen,
          signedFen: r.amountFen,
          refNo: r.outTradeNo,
          orderId: null,
          subject,
          operatorText: '顾客自助',
          note: r.bonusFen > 0 ? `实付 ¥${(r.amountFen / 100).toFixed(2)}，赠 ¥${(r.bonusFen / 100).toFixed(2)}` : (r.remark || ''),
        });
      }

      for (const l of ledgerOps) {
        const link = l.account?.links?.[0];
        const subject = link?.customerProfile
          ? `${link.customerProfile.name}（${link.customerProfile.phone}）`
          : link?.user
            ? link.user.nickname || link.user.phone || `线上会员 ${link.user.id.slice(-6)}`
            : `账户 ${l.accountId.slice(-6)}`;

        if (l.sourceType === 'staff_recharge') {
          const ch = this.normalizeChannel(l.channel || 'cash');
          rows.push({
            id: `led-${l.id}`,
            occurredAt: this.toIso(l.createdAt),
            category: 'recharge',
            categoryText: '线下档案充值',
            direction: 'in',
            directionText: '资金实收',
            isCash: true,
            channel: ch,
            channelText: CHANNEL_LABELS[ch] || ch,
            amountFen: Math.abs(l.deltaFen),
            signedFen: Math.abs(l.deltaFen),
            refNo: `RCG-${l.id.slice(-8).toUpperCase()}`,
            orderId: null,
            subject,
            operatorText: this.resolveOperator(l.operatorId || 'key', staffMap),
            note: l.note || '门店档案充值',
          });
        } else {
          const isPositive = l.deltaFen >= 0;
          rows.push({
            id: `led-${l.id}`,
            occurredAt: this.toIso(l.createdAt),
            category: 'balance_ops',
            categoryText: l.sourceType === 'stored_card_grant' ? '门店发放储值卡' : l.sourceType === 'member_refund' ? '会员余额人工退回' : '会员余额人工调账',
            direction: isPositive ? 'grant' : 'consume',
            directionText: isPositive ? '余额增加' : '余额扣减',
            isCash: false,
            channel: 'staff_ops',
            channelText: CHANNEL_LABELS.staff_ops,
            amountFen: Math.abs(l.deltaFen),
            signedFen: l.deltaFen,
            refNo: `BAL-${l.id.slice(-8).toUpperCase()}`,
            orderId: null,
            subject,
            operatorText: this.resolveOperator(l.operatorId || 'key', staffMap),
            note: l.note || '',
          });
        }
      }

      for (const c of boughtCoupons) {
        const ch = this.normalizeChannel(c.payChannel || 'wxpay');
        const isStored = ch === 'stored';
        const snap = (c.snapshotJson as any) || {};
        const subject = c.user ? c.user.nickname || c.user.phone || `线上会员 ${c.user.id.slice(-6)}` : `会员 ${c.userId.slice(-6)}`;
        rows.push({
          id: `cpn-buy-${c.id}`,
          occurredAt: this.toIso(c.purchasedAt),
          category: 'group_coupon',
          categoryText: isStored ? '购买团购券（扣储值）' : '购买自营团购券',
          direction: isStored ? 'consume' : 'in',
          directionText: isStored ? '耗卡消费' : '资金实收',
          isCash: !isStored,
          channel: ch,
          channelText: CHANNEL_LABELS[ch] || ch,
          amountFen: c.paidFen,
          signedFen: c.paidFen,
          refNo: c.code,
          orderId: null,
          subject,
          operatorText: '顾客自助',
          note: snap.name || '团购套餐券',
        });
      }

      for (const c of refundedCoupons) {
        const ch = this.normalizeChannel(c.payChannel || 'wxpay');
        const isStored = ch === 'stored';
        const snap = (c.snapshotJson as any) || {};
        const subject = c.user ? c.user.nickname || c.user.phone || `线上会员 ${c.user.id.slice(-6)}` : `会员 ${c.userId.slice(-6)}`;
        rows.push({
          id: `cpn-ref-${c.id}`,
          occurredAt: this.toIso(c.refundedAt!),
          category: 'group_coupon',
          categoryText: isStored ? '团购退券（退回余额）' : '自营团购退券',
          direction: isStored ? 'grant' : 'out',
          directionText: isStored ? '退回余额' : '资金退款',
          isCash: !isStored,
          channel: ch,
          channelText: CHANNEL_LABELS[ch] || ch,
          amountFen: c.paidFen,
          signedFen: -c.paidFen,
          refNo: c.code,
          orderId: null,
          subject,
          operatorText: '系统/门店',
          note: snap.name || '团购券退款',
        });
      }

      groupRedeemedCount = usedCoupons.length;
      groupRedeemedFen = usedCoupons.reduce((s, c) => s + (c.paidFen || 0), 0);
      externalVerifiedCount = verifiedExternals.length;
      meituanVerifiedCount = verifiedExternals.filter((e) => e.platform === 'meituan').length;
      douyinVerifiedCount = verifiedExternals.filter((e) => e.platform === 'douyin').length;
    } else {
      // 隔离内存模式（供本地 check-offline-orders.cjs 与无数据库联调完全一致运行）
      const memOrders = this.orders.listForStatistics();
      const memMkt = this.marketing.listForFinance();
      const memCoupons = this.coupons.listForFinance();
      const memExts = this.externalCoupons.listForFinance();
      const staffMap = new Map<string, string>();

      for (const o of memOrders) {
        if (!['paid', 'refunded'].includes(o.payStatus)) continue;
        const paidTime = o.offlinePayment?.paidAt || o.paidAt || o.createdAt;
        const ch = this.normalizeChannel(o.offlinePayment?.channel || o.payChannel || 'wxpay');
        const isStored = ch === 'stored';
        const amountFen = o.offlinePayment?.amountFen ?? o.paidFen ?? o.payableFen ?? 0;
        const subject = o.addressSnap?.contact ? `${o.addressSnap.contact}（${o.addressSnap.phone || ''}）` : o.userId ? `线上用户 ${String(o.userId).slice(-6)}` : '门店顾客';

        if (this.inRange(paidTime, startAt, endAt)) {
          if (o.couponFen > 0) discountCouponFen += o.couponFen;
          rows.push({
            id: `pay-${o.id}`,
            occurredAt: this.toIso(paidTime),
            category: 'wash_order',
            categoryText: isStored ? '洗护订单（扣储值）' : '洗护订单收款',
            direction: isStored ? 'consume' : 'in',
            directionText: isStored ? '耗卡消费' : '资金实收',
            isCash: !isStored,
            channel: ch,
            channelText: CHANNEL_LABELS[ch] || ch,
            amountFen,
            signedFen: amountFen,
            refNo: o.orderNo,
            orderId: o.id,
            subject,
            operatorText: this.resolveOperator(o.offlinePayment?.staffId || (o.customerProfileId ? o.createdBy : null), staffMap),
            note: o.offlinePayment?.note || (o.couponFen > 0 ? `含优惠券抵扣 ¥${(o.couponFen / 100).toFixed(2)}` : ''),
          });
        }

        if (o.payStatus === 'refunded') {
          const cancelLog = Array.isArray(o.statusLogs) ? [...o.statusLogs].reverse().find((x: any) => x.status === 'cancelled') : null;
          const refTime = o.offlinePayment?.refundedAt || cancelLog?.createdAt || o.updatedAt || o.createdAt;
          if (this.inRange(refTime, startAt, endAt)) {
            rows.push({
              id: `ref-${o.id}`,
              occurredAt: this.toIso(refTime),
              category: 'wash_order',
              categoryText: isStored ? '洗护退单（退回余额）' : '洗护订单退款',
              direction: isStored ? 'grant' : 'out',
              directionText: isStored ? '退回余额' : '资金退款',
              isCash: !isStored,
              channel: ch,
              channelText: CHANNEL_LABELS[ch] || ch,
              amountFen,
              signedFen: -amountFen,
              refNo: o.orderNo,
              orderId: o.id,
              subject,
              operatorText: this.resolveOperator(o.offlinePayment?.refundedBy || 'key', staffMap),
              note: o.offlinePayment?.refundNote || '订单退款',
            });
          }
        }
      }

      for (const r of memMkt.recharges) {
        if (r.status !== 'paid' || !this.inRange(r.paidAt || r.createdAt, startAt, endAt)) continue;
        const ch = this.normalizeChannel(r.channel);
        rechargeBonusFen += r.bonusFen || 0;
        rows.push({
          id: `sr-${r.id}`,
          occurredAt: this.toIso(r.paidAt || r.createdAt),
          category: 'recharge',
          categoryText: '线上会员储值',
          direction: 'in',
          directionText: '资金实收',
          isCash: true,
          channel: ch,
          channelText: CHANNEL_LABELS[ch] || ch,
          amountFen: r.amountFen,
          signedFen: r.amountFen,
          refNo: r.outTradeNo,
          orderId: null,
          subject: `线上会员 ${String(r.userId || '').slice(-6)}`,
          operatorText: '顾客自助',
          note: r.bonusFen > 0 ? `实付 ¥${(r.amountFen / 100).toFixed(2)}，赠 ¥${(r.bonusFen / 100).toFixed(2)}` : (r.remark || ''),
        });
      }

      for (const l of memMkt.ledger) {
        if (!['staff_recharge', 'stored_card_grant', 'staff_adjustment', 'member_refund'].includes(l.sourceType)) continue;
        if (!this.inRange(l.createdAt, startAt, endAt)) continue;
        if (l.sourceType === 'staff_recharge') {
          const ch = this.normalizeChannel(l.channel || 'cash');
          rows.push({
            id: `led-${l.id}`,
            occurredAt: this.toIso(l.createdAt),
            category: 'recharge',
            categoryText: '线下档案充值',
            direction: 'in',
            directionText: '资金实收',
            isCash: true,
            channel: ch,
            channelText: CHANNEL_LABELS[ch] || ch,
            amountFen: Math.abs(l.deltaFen),
            signedFen: Math.abs(l.deltaFen),
            refNo: `RCG-${String(l.id).slice(-8).toUpperCase()}`,
            orderId: null,
            subject: `账户 ${String(l.accountId || '').slice(-6)}`,
            operatorText: this.resolveOperator(l.operatorId || 'key', staffMap),
            note: l.note || '门店档案充值',
          });
        } else {
          const isPositive = l.deltaFen >= 0;
          rows.push({
            id: `led-${l.id}`,
            occurredAt: this.toIso(l.createdAt),
            category: 'balance_ops',
            categoryText: l.sourceType === 'stored_card_grant' ? '门店发放储值卡' : '会员余额调账',
            direction: isPositive ? 'grant' : 'consume',
            directionText: isPositive ? '余额增加' : '余额扣减',
            isCash: false,
            channel: 'staff_ops',
            channelText: CHANNEL_LABELS.staff_ops,
            amountFen: Math.abs(l.deltaFen),
            signedFen: l.deltaFen,
            refNo: `BAL-${String(l.id).slice(-8).toUpperCase()}`,
            orderId: null,
            subject: `账户 ${String(l.accountId || '').slice(-6)}`,
            operatorText: this.resolveOperator(l.operatorId || 'key', staffMap),
            note: l.note || '',
          });
        }
      }

      for (const c of memCoupons) {
        const ch = this.normalizeChannel(c.payChannel || 'wxpay');
        const isStored = ch === 'stored';
        const snap = c.snapshotJson || {};
        if (this.inRange(c.purchasedAt, startAt, endAt)) {
          rows.push({
            id: `cpn-buy-${c.id}`,
            occurredAt: this.toIso(c.purchasedAt),
            category: 'group_coupon',
            categoryText: isStored ? '购买团购券（扣储值）' : '购买自营团购券',
            direction: isStored ? 'consume' : 'in',
            directionText: isStored ? '耗卡消费' : '资金实收',
            isCash: !isStored,
            channel: ch,
            channelText: CHANNEL_LABELS[ch] || ch,
            amountFen: c.paidFen,
            signedFen: c.paidFen,
            refNo: c.code,
            orderId: null,
            subject: `线上会员 ${String(c.userId || '').slice(-6)}`,
            operatorText: '顾客自助',
            note: snap.name || '团购套餐券',
          });
        }
        if (c.status === 'refunded' && this.inRange(c.refundedAt, startAt, endAt)) {
          rows.push({
            id: `cpn-ref-${c.id}`,
            occurredAt: this.toIso(c.refundedAt),
            category: 'group_coupon',
            categoryText: isStored ? '团购退券（退回余额）' : '自营团购退券',
            direction: isStored ? 'grant' : 'out',
            directionText: isStored ? '退回余额' : '资金退款',
            isCash: !isStored,
            channel: ch,
            channelText: CHANNEL_LABELS[ch] || ch,
            amountFen: c.paidFen,
            signedFen: -c.paidFen,
            refNo: c.code,
            orderId: null,
            subject: `线上会员 ${String(c.userId || '').slice(-6)}`,
            operatorText: '系统/门店',
            note: snap.name || '团购券退款',
          });
        }
        if (c.status === 'used' && this.inRange(c.usedAt, startAt, endAt)) {
          groupRedeemedCount += 1;
          groupRedeemedFen += c.paidFen || 0;
        }
      }

      for (const e of memExts) {
        if (e.status === 'verified' && this.inRange(e.verifiedAt, startAt, endAt)) {
          externalVerifiedCount += 1;
          if (e.platform === 'meituan') meituanVerifiedCount += 1;
          if (e.platform === 'douyin') douyinVerifiedCount += 1;
        }
      }
    }

    rows.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id));

    return {
      rows,
      discountCouponFen,
      rechargeBonusFen,
      groupRedeemedCount,
      groupRedeemedFen,
      externalVerifiedCount,
      meituanVerifiedCount,
      douyinVerifiedCount,
    };
  }

  /* ---------- 模块 1：双口径收支总览 + 渠道扎帐 ---------- */

  async getOverview(query: { startAt?: string; endAt?: string }) {
    const { startDateStr, endDateStr, startAt, endAt, days } = this.parseRange(query.startAt, query.endAt);
    const data = await this.collectEvents(startAt, endAt);

    let orderCashInFen = 0;
    let onlineRechargeInFen = 0;
    let offlineRechargeInFen = 0;
    let groupCashInFen = 0;
    let refundOutFen = 0;
    let txCount = 0;
    let refundCount = 0;

    let balanceSpendFen = 0;
    let balanceRefundFen = 0;
    let staffGrantCardFen = 0;

    const channelMap = new Map<string, { channel: string; label: string; isCash: boolean; inCount: number; inFen: number; outCount: number; outFen: number; netFen: number }>();
    for (const def of CHANNEL_DEFS) {
      channelMap.set(def.key, { channel: def.key, label: def.label, isCash: def.isCash, inCount: 0, inFen: 0, outCount: 0, outFen: 0, netFen: 0 });
    }

    const dailyMap = new Map<string, { date: string; cashInFen: number; cashOutFen: number; netCashFen: number; balanceSpendFen: number }>();
    for (let i = 0; i < days; i++) {
      const d = this.dateAtOffset(startDateStr, i);
      dailyMap.set(d, { date: d, cashInFen: 0, cashOutFen: 0, netCashFen: 0, balanceSpendFen: 0 });
    }

    for (const r of data.rows) {
      const day = dailyMap.get(this.dateKey(r.occurredAt));
      const chStat = channelMap.get(r.channel);

      if (r.isCash && r.direction === 'in') {
        txCount += 1;
        if (r.category === 'wash_order') orderCashInFen += r.amountFen;
        else if (r.category === 'recharge' && r.categoryText === '线上会员储值') onlineRechargeInFen += r.amountFen;
        else if (r.category === 'recharge') offlineRechargeInFen += r.amountFen;
        else if (r.category === 'group_coupon') groupCashInFen += r.amountFen;

        if (chStat) { chStat.inCount += 1; chStat.inFen += r.amountFen; chStat.netFen += r.amountFen; }
        if (day) { day.cashInFen += r.amountFen; day.netCashFen += r.amountFen; }
      } else if (r.isCash && r.direction === 'out') {
        refundCount += 1;
        refundOutFen += r.amountFen;
        if (chStat) { chStat.outCount += 1; chStat.outFen += r.amountFen; chStat.netFen -= r.amountFen; }
        if (day) { day.cashOutFen += r.amountFen; day.netCashFen -= r.amountFen; }
      } else if (r.channel === 'stored') {
        if (r.direction === 'consume') {
          balanceSpendFen += r.amountFen;
          if (chStat) { chStat.inCount += 1; chStat.inFen += r.amountFen; chStat.netFen += r.amountFen; }
          if (day) day.balanceSpendFen += r.amountFen;
        } else if (r.direction === 'grant') {
          balanceRefundFen += r.amountFen;
          if (chStat) { chStat.outCount += 1; chStat.outFen += r.amountFen; chStat.netFen -= r.amountFen; }
          if (day) day.balanceSpendFen -= r.amountFen;
        }
      } else if (r.category === 'balance_ops' && r.direction === 'grant') {
        staffGrantCardFen += r.amountFen;
      }
    }

    const grossInFen = orderCashInFen + onlineRechargeInFen + offlineRechargeInFen + groupCashInFen;
    const netInFen = grossInFen - refundOutFen;

    return {
      range: { startAt: startDateStr, endAt: endDateStr, days },
      cash: {
        grossInFen,
        orderCashInFen,
        onlineRechargeInFen,
        offlineRechargeInFen,
        groupCashInFen,
        refundOutFen,
        netInFen,
        txCount,
        refundCount,
      },
      fulfillment: {
        balanceSpendFen,
        balanceRefundFen,
        netBalanceSpendFen: balanceSpendFen - balanceRefundFen,
        rechargeBonusFen: data.rechargeBonusFen,
        discountCouponFen: data.discountCouponFen,
        staffGrantCardFen,
        groupRedeemedCount: data.groupRedeemedCount,
        groupRedeemedFen: data.groupRedeemedFen,
        externalVerifiedCount: data.externalVerifiedCount,
        meituanVerifiedCount: data.meituanVerifiedCount,
        douyinVerifiedCount: data.douyinVerifiedCount,
      },
      channels: Array.from(channelMap.values()),
      daily: Array.from(dailyMap.values()),
    };
  }

  /* ---------- 模块 2：全渠道统一资金流水 + CSV 导出 ---------- */

  private filterRows(rows: FinanceLedgerRow[], query: any): FinanceLedgerRow[] {
    const category = String(query.category || '').trim();
    const direction = String(query.direction || '').trim();
    const channel = String(query.channel || '').trim();
    const q = String(query.q || '').trim().toLowerCase();
    if (q.length > 80) throw new BadRequestException('搜索词不能超过 80 个字符');

    return rows.filter((r) => {
      if (category && r.category !== category) return false;
      if (direction && r.direction !== direction) return false;
      if (channel && r.channel !== channel) return false;
      if (q) {
        const hay = `${r.refNo} ${r.subject} ${r.operatorText} ${r.note} ${r.categoryText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  async getLedger(query: any) {
    const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(query.pageSize || '20'), 10) || 20));
    const { startDateStr, endDateStr, startAt, endAt } = this.parseRange(query.startAt, query.endAt);
    const data = await this.collectEvents(startAt, endAt);
    const filtered = this.filterRows(data.rows, query);
    const total = filtered.length;
    const totalPages = total ? Math.ceil(total / pageSize) : 0;
    const items = filtered.slice((page - 1) * pageSize, page * pageSize);

    return {
      range: { startAt: startDateStr, endAt: endDateStr },
      page,
      pageSize,
      total,
      totalPages,
      items,
    };
  }

  private csvCell(val: string | number | null | undefined): string {
    let s = String(val ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  async exportLedgerCsv(query: any) {
    const { startDateStr, endDateStr, startAt, endAt } = this.parseRange(query.startAt, query.endAt);
    const data = await this.collectEvents(startAt, endAt);
    const filtered = this.filterRows(data.rows, query).slice(0, 5000);

    const header = ['发生时间(北京)', '业务归类', '资金性质', '是否现金流', '支付/变动渠道', '金额(元)', '带符号金额(元)', '关联单号/券号', '交易对象', '经办人', '备注'];
    const lines = [header.join(',')];

    for (const r of filtered) {
      const bjTime = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(r.occurredAt));

      lines.push([
        this.csvCell(bjTime),
        this.csvCell(r.categoryText),
        this.csvCell(r.directionText),
        this.csvCell(r.isCash ? '是（现金流）' : '否（储值/卡券）'),
        this.csvCell(r.channelText),
        this.csvCell((r.amountFen / 100).toFixed(2)),
        this.csvCell((r.signedFen / 100).toFixed(2)),
        this.csvCell(r.refNo),
        this.csvCell(r.subject),
        this.csvCell(r.operatorText),
        this.csvCell(r.note),
      ].join(','));
    }

    return {
      filename: `jiefeng-finance-${startDateStr}-to-${endDateStr}.csv`,
      csv: '\uFEFF' + lines.join('\r\n'),
    };
  }

  /* ---------- 模块 3：预收款负债看板与一键账本对账 ---------- */

  async getLiabilities() {
    if (this.prisma.enabled) {
      const [accounts, activeCoupons, lockedCoupons, lastRun] = await Promise.all([
        this.prisma.memberAccount.findMany({
          where: { status: 'active', currentBalanceFen: { gt: 0 } },
          select: {
            id: true,
            currentBalanceFen: true,
            links: { where: { status: 'active' }, select: { identityType: true } },
          },
        }),
        this.prisma.couponAsset.findMany({ where: { status: 'active' }, select: { paidFen: true, snapshotJson: true } }),
        this.prisma.couponAsset.findMany({ where: { status: 'locked' }, select: { paidFen: true } }),
        this.prisma.memberReconciliationRun.findFirst({ orderBy: { startedAt: 'desc' } }),
      ]);

      let onlineBalanceFen = 0;
      let onlineAccountCount = 0;
      let offlineBalanceFen = 0;
      let offlineAccountCount = 0;

      for (const acc of accounts) {
        const hasProfile = acc.links.some((l) => l.identityType === 'customer_profile');
        const hasUser = acc.links.some((l) => l.identityType === 'user');
        if (hasProfile && !hasUser) {
          offlineBalanceFen += acc.currentBalanceFen;
          offlineAccountCount += 1;
        } else {
          onlineBalanceFen += acc.currentBalanceFen;
          onlineAccountCount += 1;
        }
      }

      const now = new Date();
      const validActive = activeCoupons.filter((c) => {
        const snap = (c.snapshotJson as any) || {};
        if (!snap.validTo) return true;
        return new Date(`${snap.validTo}T23:59:59.999+08:00`).getTime() >= now.getTime();
      });

      const activeFen = validActive.reduce((s, c) => s + (c.paidFen || 0), 0);
      const lockedFen = lockedCoupons.reduce((s, c) => s + (c.paidFen || 0), 0);

      return {
        storedPool: {
          totalBalanceFen: onlineBalanceFen + offlineBalanceFen,
          onlineBalanceFen,
          onlineAccountCount,
          offlineBalanceFen,
          offlineAccountCount,
        },
        unredeemedCoupons: {
          activeCount: validActive.length,
          activeFen,
          lockedCount: lockedCoupons.length,
          lockedFen,
          totalLiabilityFen: activeFen + lockedFen,
        },
        lastReconciliation: lastRun
          ? {
              id: lastRun.id,
              status: lastRun.status,
              accountCount: lastRun.accountCount,
              differenceCount: lastRun.differenceCount,
              differenceFen: lastRun.differenceFen,
              completedAt: lastRun.completedAt ? this.toIso(lastRun.completedAt) : this.toIso(lastRun.startedAt),
            }
          : null,
      };
    }

    // 内存模式预收池快照
    const memMkt = this.marketing.listForFinance();
    const memCoupons = this.coupons.listForFinance();
    let onlineBalanceFen = 0;
    let onlineAccountCount = 0;
    let offlineBalanceFen = 0;
    let offlineAccountCount = 0;

    for (const acc of memMkt.accounts) {
      if (acc.status !== 'active' || (acc.currentBalanceFen || 0) <= 0) continue;
      if (String(acc.id).startsWith('profile:')) {
        offlineBalanceFen += acc.currentBalanceFen;
        offlineAccountCount += 1;
      } else {
        onlineBalanceFen += acc.currentBalanceFen;
        onlineAccountCount += 1;
      }
    }

    const activeList = memCoupons.filter((c) => c.status === 'active');
    const lockedList = memCoupons.filter((c) => c.status === 'locked');
    const activeFen = activeList.reduce((s, c) => s + (c.paidFen || 0), 0);
    const lockedFen = lockedList.reduce((s, c) => s + (c.paidFen || 0), 0);

    return {
      storedPool: {
        totalBalanceFen: onlineBalanceFen + offlineBalanceFen,
        onlineBalanceFen,
        onlineAccountCount,
        offlineBalanceFen,
        offlineAccountCount,
      },
      unredeemedCoupons: {
        activeCount: activeList.length,
        activeFen,
        lockedCount: lockedList.length,
        lockedFen,
        totalLiabilityFen: activeFen + lockedFen,
      },
      lastReconciliation: this.lastMemReconciliation,
    };
  }

  async runReconciliation(actor: string) {
    if (this.prisma.enabled) {
      const { run, differences } = await this.memberAccounts.reconcile(actor);
      return {
        run: {
          id: run.id,
          status: run.status,
          accountCount: run.accountCount,
          differenceCount: run.differenceCount,
          differenceFen: run.differenceFen,
          completedAt: run.completedAt ? this.toIso(run.completedAt) : this.toIso(run.startedAt),
        },
        differences,
      };
    }

    const memMkt = this.marketing.listForFinance();
    const diffs: any[] = [];
    for (const acc of memMkt.accounts) {
      const ledgerBalance = memMkt.ledger
        .filter((l) => l.accountId === acc.id && (l.status || 'posted') === 'posted')
        .reduce((s, l) => s + (l.deltaFen || 0), 0);
      if (ledgerBalance !== (acc.currentBalanceFen || 0)) {
        diffs.push({
          accountId: acc.id,
          accountBalanceFen: acc.currentBalanceFen || 0,
          ledgerBalanceFen: ledgerBalance,
          differenceFen: (acc.currentBalanceFen || 0) - ledgerBalance,
        });
      }
    }
    const run = {
      id: `mem-recon-${Date.now()}`,
      status: diffs.length ? 'has_differences' : 'completed',
      accountCount: memMkt.accounts.length,
      differenceCount: diffs.length,
      differenceFen: diffs.reduce((s, d) => s + Math.abs(d.differenceFen || 0), 0),
      completedAt: new Date().toISOString(),
    };
    this.lastMemReconciliation = run;
    return { run, differences: diffs };
  }
}
