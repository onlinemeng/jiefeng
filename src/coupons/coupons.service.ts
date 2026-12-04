import { BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { MarketingService } from '../marketing/marketing.service';
import { AuthService } from '../auth/auth.service';
import { ORDER_STATUS_TEXT } from '../orders/order-meta';

/**
 * 团购券资产（独立核销模型，参考美团团购券）
 * 流程：选择支付方式并确认 → 开发模拟微信支付/会员卡余额支付 → active
 * → 取衣/到店出示动态核销码 → 门店按套餐件数核销 used。
 * 团购券不参与订单金额结算；金额类优惠由后续独立的优惠券体系承载。
 */
@Injectable()
export class CouponsService {
  private readonly mem = new Map<string, any>();
  private readonly memPurchases = new Map<string, string>();
  private readonly memPurchaseLocks = new Map<string, Promise<any>>();
  private memSeq = 0;

  /** 动态二维码时间窗（秒）：窗口滚动即换码，防截屏重放 */
  private static readonly QR_WINDOW_SEC = 60;
  /** 核销端验签容忍：当前窗口 + 上一个窗口（跨窗扫码瞬间） */
  private static readonly QR_WINDOW_TOLERANCE = 1;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly catalog: CatalogService,
    private readonly marketing: MarketingService,
    private readonly auth: AuthService,
  ) {}

  /**
   * 购买团购券：数据库唯一约束保证一次购买只扣款/发券一次。
   * 数据库模式把校验限购、扣库存、扣余额、支付流水和券资产放进同一事务。
   */
  async buy(uid: string, groupId: string, channel: 'wx' | 'stored' = 'wx', clientRequestId?: string) {
    if (channel === 'wx' && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('微信支付尚未接入，请使用会员卡余额支付');
    }
    if (!clientRequestId) throw new BadRequestException('缺少购买请求幂等号，请刷新后重试');
    if (clientRequestId.length > 191) throw new BadRequestException('购买请求幂等号过长');
    const requestKey = `${uid}:${clientRequestId}`;
    const previous = await this.findPurchase(uid, clientRequestId);
    if (previous) return this.toDto(previous, this.purchaseSnapshot(previous));
    if (this.memPurchaseLocks.has(requestKey)) {
      const asset = await this.memPurchaseLocks.get(requestKey);
      return this.toDto(asset, asset.snapshotJson);
    }

    const task = this.purchase(uid, groupId, channel, clientRequestId);
    if (!this.prisma.enabled) this.memPurchaseLocks.set(requestKey, task);
    try {
      const asset = await task;
      return this.toDto(asset, asset.snapshotJson);
    } finally {
      this.memPurchaseLocks.delete(requestKey);
    }
  }

  private async purchase(uid: string, groupId: string, channel: 'wx' | 'stored', clientRequestId: string) {
    // 与小程序列表/后台商品管理共用 CatalogService，后台修改立即影响购买核算。
    const group = await this.catalog.getGroup(groupId);
    const perUserLimit = Number(group.perUserLimit || 0);
    const data = {
      code: this.genCode(),
      userId: uid,
      groupProductId: groupId,
      paidFen: group.priceFen,
      clientRequestId,
      payChannel: channel === 'stored' ? 'stored' : 'wxpay',
      snapshotJson: {
        name: group.name,
        rule: group.rule,
        validTo: group.validTo,
        icon: group.icon,
        pieces: group.pieces,
        payChannel: channel,
        clientRequestId,
      },
    };

    if (this.prisma.enabled) {
      try {
        const asset = await this.prisma.$transaction(async (tx) => {
          if (perUserLimit > 0) {
            const bought = await tx.couponAsset.count({
              where: { userId: uid, groupProductId: groupId, status: { notIn: ['refunded', 'refunding'] } },
            });
            if (bought >= perUserLimit) throw new BadRequestException(`该套餐每人限购 ${perUserLimit} 份`);
          }
          const current = await tx.groupProduct.findUnique({ where: { id: groupId } });
          if (!current || current.status !== 'on' || current.stock === 0 || this.isExpired(current.validTo)) {
            throw new BadRequestException('套餐已下架、售罄或过期');
          }
          if (current.stock > 0) {
            const { count } = await tx.groupProduct.updateMany({
              where: { id: groupId, stock: { gt: 0 } },
              data: { stock: { decrement: 1 } },
            });
            if (!count) throw new BadRequestException('该套餐已售罄');
            if (current.stock === 1) {
              await tx.groupProduct.update({ where: { id: groupId }, data: { status: 'soldout' } });
            }
          }
          if (channel === 'stored') {
            await this.marketing.deductStoredCards(uid, current.priceFen, tx, `spend:group:${uid}:${clientRequestId}`, 'group_spend', clientRequestId);
          }
          // PaymentRecord 的订单外键必填，团购支付渠道与金额保存在券成交快照及独立字段中。
          return tx.couponAsset.create({ data });
        });
        await this.awardGroupPoints(uid, asset.id, asset.paidFen);
        return asset;
      } catch (e: any) {
        if (e?.code === 'P2002') {
          const duplicated = await this.findPurchase(uid, clientRequestId);
          if (duplicated) return duplicated;
        }
        throw e;
      }
    }

    const requestKey = `${uid}:${clientRequestId}`;
    const assetId = this.memPurchases.get(requestKey);
    if (assetId && this.mem.has(assetId)) return this.mem.get(assetId);
    if (perUserLimit > 0) {
      const bought = [...this.mem.values()].filter((c) =>
        c.userId === uid && c.groupProductId === groupId && !['refunded', 'refunding'].includes(c.status),
      ).length;
      if (bought >= perUserLimit) throw new BadRequestException(`该套餐每人限购 ${perUserLimit} 份`);
    }
    if (group.soldout || group.expired || this.isExpired(group.validTo)) {
      throw new BadRequestException('该套餐已下架、售罄或过期');
    }
    // 开发内存模式：购券前先完成库存与余额校验，避免失败留下部分状态。
    if (channel === 'stored') await this.assertStoredBalance(uid, group.priceFen);
    await this.catalog.consumeGroupStock(groupId);
    if (channel === 'stored') await this.marketing.deductStoredCards(uid, group.priceFen, undefined, `spend:group:${uid}:${clientRequestId}`, 'group_spend', clientRequestId);
    const asset = {
      ...data,
      id: `cp-${++this.memSeq}`,
      status: 'active',
      lockedOrderId: null,
      snapshot: data.snapshotJson,
      purchasedAt: new Date().toISOString(),
      usedAt: null,
    };
    this.mem.set(asset.id, asset);
    this.memPurchases.set(requestKey, asset.id);
    await this.awardGroupPoints(uid, asset.id, asset.paidFen);
    return asset;
  }

  private async findPurchase(uid: string, clientRequestId: string): Promise<any | null> {
    if (this.prisma.enabled) {
      return this.prisma.couponAsset.findUnique({
        where: { userId_clientRequestId: { userId: uid, clientRequestId } },
      });
    }
    const id = this.memPurchases.get(`${uid}:${clientRequestId}`);
    return id ? this.mem.get(id) ?? null : null;
  }

  private purchaseSnapshot(asset: any) {
    return this.prisma.enabled ? asset.snapshotJson : asset.snapshot;
  }

  private async assertStoredBalance(uid: string, amountFen: number) {
    const overview = await this.marketing.getStoredOverview(uid);
    if (overview.balanceFen < amountFen) throw new BadRequestException('会员卡余额不足');
  }

  /** 有效期统一按自然日：validTo 当天 23:59:59 前均可购买/使用。 */
  private isExpired(value: string | Date) {
    const dateText = value instanceof Date ? value.toISOString().slice(0, 10) : value;
    return new Date(`${dateText}T23:59:59.999`).getTime() < Date.now();
  }

  /** 团购消费与洗护消费共用积分规则；失败不影响已完成的支付和券资产。 */
  private async awardGroupPoints(uid: string, assetId: string, paidFen: number) {
    try {
      await this.marketing.awardOrderPoints(uid, assetId, `团购券 ${assetId}`, paidFen);
    } catch (e) {
      console.error('团购券消费送积分失败', e);
    }
  }

  /** 门店团购购买记录：只读展示为订单，不改变团购券原有核销/退款状态机。 */
  async listForStaff(status?: string, includeClosed = false, query?: any) {
    const closed = ['used', 'refunded', 'expired'];
    const visible = (row: any) => {
      if (status === 'group_active') return ['active', 'locked'].includes(row.status);
      if (status === 'group_closed') return closed.includes(row.status);
      if (status === 'exception') return ['refunding'].includes(row.status);
      if (status) return row.status === status;
      return includeClosed ? closed.includes(row.status) : !closed.includes(row.status);
    };
    let items: any[];
    if (this.prisma.enabled) {
      const where = status === 'group_active'
        ? { status: { in: ['active', 'locked'] } }
        : status === 'group_closed'
          ? { status: { in: closed } }
          : status === 'exception'
            ? { status: 'refunding' }
            : status
              ? { status }
              : includeClosed
                ? { status: { in: closed } }
                : { status: { notIn: closed } };
      const rows = await this.prisma.couponAsset.findMany({
        where,
        include: {
          groupProduct: true,
          user: { select: { id: true, nickname: true, phone: true } },
        },
        orderBy: { purchasedAt: 'desc' },
        take: query ? undefined : 50,
      });
      items = await Promise.all(rows.map((row) => this.toStaffDto(row)));
    } else {
      const rows = [...this.mem.values()]
        .filter(visible)
        .sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime());
      items = await Promise.all((query ? rows : rows.slice(0, 50)).map((row) => this.toStaffDto(row)));
    }
    if (!query) return items;
    const page = Number(query.page || 1);
    const pageSize = Number(query.pageSize || 10);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 10000) {
      throw new BadRequestException('订单分页参数无效');
    }
    const keyword = String(query.keyword || '').trim().toLowerCase();
    const payStatus = String(query.payStatus || '');
    const dateFrom = String(query.dateFrom || '');
    const dateTo = String(query.dateTo || '');
    const filtered = items.filter((order) => {
      const customer = order.customer || {};
      const searchText = [order.orderNo, order.couponCode, order.groupName, customer.nickname, customer.phone].join(' ').toLowerCase();
      const orderDate = String(order.createdAt || '').slice(0, 10);
      return !query.pickupType
        && (!keyword || searchText.includes(keyword)) && (!payStatus || order.payStatus === payStatus)
        && (!dateFrom || orderDate >= dateFrom) && (!dateTo || orderDate <= dateTo);
    });
    const total = filtered.length;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total, page, pageSize, totalPages: Math.ceil(total / pageSize),
    };
  }

  /** 门店团购购买记录详情（按券资产 ID、券码或兼容订单号查询）。 */
  async findForStaff(noOrId: string) {
    const key = (noOrId || '').trim();
    if (!key) return null;
    let row: any = null;
    if (this.prisma.enabled) {
      row = await this.prisma.couponAsset.findFirst({
        where: {
          OR: [
            { id: key },
            { code: key },
            { code: key.replace(/^TG-?/i, '') },
          ],
        },
        include: {
          groupProduct: true,
          user: { select: { id: true, nickname: true, phone: true } },
        },
      });
    } else {
      row = [...this.mem.values()].find((coupon) =>
        coupon.id === key || coupon.code === key || coupon.code === key.replace(/^TG-?/i, ''),
      ) ?? null;
    }
    return row ? await this.toStaffDto(row) : null;
  }

  private async toStaffDto(row: any) {
    const snap = (this.prisma.enabled ? row.snapshotJson : row.snapshot) || {};
    const group = row.groupProduct || {};
    const statusText: Record<string, string> = ORDER_STATUS_TEXT;
    const purchasedAt = row.purchasedAt instanceof Date ? row.purchasedAt.toISOString() : row.purchasedAt;
    const usedAt = row.usedAt instanceof Date ? row.usedAt.toISOString() : row.usedAt ?? null;
    const customer = row.user
      ? { id: row.user.id, nickname: row.user.nickname ?? null, phone: row.user.phone ?? null }
      : await this.auth.findBrief(row.userId);
    return {
      id: row.id,
      orderNo: `TG-${row.code}`,
      orderType: 'group',
      typeText: '团购订单',
      couponCode: row.code,
      groupProductId: row.groupProductId,
      groupName: snap.name || group.name || '团购套餐',
      groupImage: snap.icon || group.image || null,
      groupRule: snap.rule || '',
      groupValidTo: snap.validTo || (group.validTo instanceof Date ? group.validTo.toISOString().slice(0, 10) : group.validTo) || '',
      status: row.status,
      statusText: statusText[row.status] || row.status,
      payStatus: row.status === 'refunded' ? 'refunded' : 'paid',
      payChannel: row.payChannel || snap.payChannel || null,
      paidFen: row.paidFen,
      payableFen: row.paidFen,
      itemCount: Number(snap.pieces || group.coverSpec?.pieces || 1),
      pickupType: 'group',
      etaText: null,
      address: null,
      remark: null,
      createdAt: purchasedAt,
      purchasedAt,
      paidAt: purchasedAt,
      usedAt,
      items: [{ productId: row.groupProductId, name: snap.name || group.name || '团购套餐', priceFen: row.paidFen, qty: Number(snap.pieces || group.coverSpec?.pieces || 1) }],
      customer,
      timeline: [
        { status: 'paid', statusText: '购买成功', at: purchasedAt },
        ...(usedAt ? [{ status: 'used', statusText: statusText[row.status] || '已使用', at: usedAt }] : []),
      ],
      nextStatuses: [],
    };
  }

  /** 我的券列表：可用的在前 */
  async listMine(uid: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.couponAsset.findMany({
        where: { userId: uid },
        orderBy: { purchasedAt: 'desc' },
        take: 100,
      });
      return rows.map((r) => this.toDto(r, r.snapshotJson as any));
    }
    return [...this.mem.values()]
      .filter((c) => c.userId === uid)
      .sort((a, b) => {
        const aa = a.status === 'active' ? 0 : 1;
        const bb = b.status === 'active' ? 0 : 1;
        return aa - bb || (a.purchasedAt < b.purchasedAt ? 1 : -1);
      })
      .map((c) => this.toDto(c, c.snapshot));
  }

  /** 下单前校验券可用性（不标记），返回券实付金额快照 */
  async checkUsable(uid: string, couponId: string): Promise<{ paidFen: number }> {
    const coupon = this.prisma.enabled
      ? await this.prisma.couponAsset.findUnique({ where: { id: couponId } })
      : this.mem.get(couponId) ?? null;
    if (!coupon) throw new NotFoundException('团购券不存在');
    if (coupon.userId !== uid) throw new ForbiddenException('无权使用该团购券');
    if (coupon.status !== 'active') throw new BadRequestException('该团购券不可用');

    const snap = this.prisma.enabled ? (coupon.snapshotJson as any) : coupon.snapshot;
    if (snap?.validTo && this.isExpired(snap.validTo)) {
      throw new BadRequestException('该团购券已过期');
    }
    return { paidFen: coupon.paidFen };
  }

  /** 下单成功后标记券已使用 */
  async markUsed(couponId: string, orderId: string): Promise<void> {
    if (this.prisma.enabled) {
      await this.prisma.couponAsset.update({
        where: { id: couponId },
        data: { status: 'used', usedAt: new Date(), lockedOrderId: orderId },
      });
      return;
    }
    const coupon = this.mem.get(couponId);
    if (coupon) {
      coupon.status = 'used';
      coupon.usedAt = new Date().toISOString();
      coupon.lockedOrderId = orderId;
    }
  }

  /** 门店核销：按券码查券（核销前预览） */
  async lookupByCode(code: string) {
    const found = await this.findByCode(code);
    if (!found) throw new NotFoundException('券码不存在');
    return this.toDto(found.coupon, found.snap);
  }

  /** 门店核销：按券码确认核销（幂等：已核销直接返回当前状态） */
  async redeemByCode(code: string) {
    const found = await this.findByCode(code);
    if (!found) throw new NotFoundException('券码不存在');
    const { coupon, snap } = found;
    if (coupon.status === 'used') return this.toDto(coupon, snap);
    if (coupon.status !== 'active') {
      throw new BadRequestException(`该券不可核销（状态：${coupon.status}）`);
    }
    if (snap?.validTo && this.isExpired(snap.validTo)) {
      throw new BadRequestException('该券已过期');
    }

    if (this.prisma.enabled) {
      await this.prisma.couponAsset.update({
        where: { id: coupon.id },
        data: { status: 'used', usedAt: new Date() },
      });
      coupon.status = 'used';
      coupon.usedAt = new Date();
    } else {
      coupon.status = 'used';
      coupon.usedAt = new Date().toISOString();
    }
    return this.toDto(coupon, snap);
  }

  /**
   * 用户出示核销码：签发当前时间窗的动态二维码载荷。
   * 载荷格式：JFQ1.{券码}.{时间窗}.{HMAC签名}
   * 签名只存在于服务端密钥派生，截屏在窗口滚动后即失效。
   */
  async getCouponQr(uid: string, couponId: string) {
    const coupon = this.prisma.enabled
      ? await this.prisma.couponAsset.findUnique({ where: { id: couponId } })
      : this.mem.get(couponId) ?? null;
    if (!coupon) throw new NotFoundException('团购券不存在');
    if (coupon.userId !== uid) throw new ForbiddenException('无权使用该团购券');
    if (coupon.status !== 'active') throw new BadRequestException('该团购券不可出示核销码');

    const snap = this.prisma.enabled ? (coupon.snapshotJson as any) : coupon.snapshot;
    if (snap?.validTo && this.isExpired(snap.validTo)) {
      throw new BadRequestException('该团购券已过期');
    }

    const window = this.currentWindow();
    return {
      payload: this.buildPayload(coupon.code, window),
      windowSec: CouponsService.QR_WINDOW_SEC,
      // 当前窗口剩余秒数（客户端据此倒计时刷新）
      expiresInSec:
        CouponsService.QR_WINDOW_SEC -
        Math.floor(Date.now() / 1000) % CouponsService.QR_WINDOW_SEC,
    };
  }

  /** 门店端验签：解析动态二维码载荷，返回券码；签名/时间窗不符抛 400 */
  verifyQrPayload(payload: string): string {
    const m = /^JFQ1\.([A-Z0-9-]+)\.(\d{6,})\.([0-9a-f]{16})$/.exec(payload ?? '');
    if (!m) throw new BadRequestException('二维码格式无效，请让顾客重新出示');
    const [, code, windowStr, sig] = m;
    const window = Number(windowStr);
    const current = this.currentWindow();
    if (
      window > current ||
      window < current - CouponsService.QR_WINDOW_TOLERANCE
    ) {
      throw new BadRequestException('二维码已过期，请让顾客刷新后重扫');
    }
    if (this.buildPayload(code, window).split('.')[3] !== sig) {
      throw new BadRequestException('二维码签名校验失败，疑似伪造');
    }
    return code;
  }

  private currentWindow() {
    return Math.floor(Date.now() / (CouponsService.QR_WINDOW_SEC * 1000));
  }

  private buildPayload(code: string, window: number) {
    const secret = this.config.get('QR_SECRET') || 'dev-qr-secret';
    const sig = createHmac('sha256', secret)
      .update(`${code}|${window}`)
      .digest('hex')
      .slice(0, 16);
    return `JFQ1.${code}.${window}.${sig}`;
  }

  private async findByCode(code: string): Promise<{ coupon: any; snap: any } | null> {
    if (!code) return null;
    if (this.prisma.enabled) {
      const coupon = await this.prisma.couponAsset.findUnique({ where: { code } });
      return coupon ? { coupon, snap: coupon.snapshotJson as any } : null;
    }
    for (const coupon of this.mem.values()) {
      if (coupon.code === code) return { coupon, snap: coupon.snapshot };
    }
    return null;
  }

  /** 核销券号：JF-Q- + 8 位随机（服务端签发，前端只展示） */
  private genCode() {
    return `JF-Q-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  /** 仅供财务聚合服务在无数据库内存模式下读取券资产快照。 */
  listForFinance() {
    return [...this.mem.values()].map((c) => ({
      ...c,
      snapshotJson: c.snapshotJson || c.snapshot || {},
    }));
  }

  private toDto(c: any, snap: any) {
    return {
      id: c.id,
      code: c.code,
      status: c.status,
      name: snap?.name ?? '',
      rule: snap?.rule ?? '',
      icon: snap?.icon ?? '🎫',
      validTo: snap?.validTo ?? '',
      pieces: snap?.pieces ?? 1,
      paidFen: c.paidFen,
      purchasedAt: c.purchasedAt instanceof Date ? c.purchasedAt.toISOString() : c.purchasedAt,
      usedAt: c.usedAt instanceof Date ? c.usedAt.toISOString() : c.usedAt ?? null,
    };
  }
}
