import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StoreRulesService } from '../store-rules/store-rules.service';

/**
 * 优惠券（金额券）体系：参与订单结算，与团购券（独立核销）互不影响。
 * - 面额/门槛均按「商品金额」（不含取送费）计算；
 * - 新人礼：用户首次访问券相关接口时自动发放（welcomeCouponAt 防重）；
 * - 下单核销：validateForOrder 校验 → 订单事务内 markUsedForOrder 条件更新防并发复用。
 */
@Injectable()
export class DiscountsService {
  /** 内存模式存储（仅未配置 DATABASE_URL 时） */
  private readonly mem = new Map<string, any>();
  private memSeq = 0;
  private readonly memWelcomed = new Set<string>();

  /** 新人礼券规则：满 50 减 10，30 天有效 */
  private static readonly WELCOME = {
    title: '新人礼 · 满50减10',
    amountFen: 1000,
    thresholdFen: 5000,
    validDays: 30,
  };

  constructor(private readonly prisma: PrismaService, private readonly storeRules: StoreRulesService) {}

  /** 我的优惠券：可用的在前；首次访问自动补发新人礼 */
  async listMine(uid: string) {
    await this.ensureWelcome(uid);
    if (this.prisma.enabled) {
      const rows = await this.prisma.discountCoupon.findMany({
        where: { userId: uid },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows
        .map((r) => this.toDto(r))
        .sort((a, b) => (a.status === b.status ? 0 : a.status === 'active' ? -1 : 1));
    }
    return [...this.mem.values()]
      .filter((c) => c.userId === uid)
      .sort((a, b) => {
        const aa = a.status === 'active' ? 0 : 1;
        const bb = b.status === 'active' ? 0 : 1;
        return aa - bb || (a.createdAt < b.createdAt ? 1 : -1);
      })
      .map((c) => this.toDto(c));
  }

  /** 结算页可用券：active + 未过期 + 商品金额达门槛，按面额降序 */
  async listUsable(uid: string, goodsFen: number) {
    await this.ensureWelcome(uid);
    const all = await this.listMineRaw(uid);
    return all
      .filter((c) => this.isUsable(c, goodsFen))
      .map((c) => this.toDto(c))
      .sort((a, b) => b.amountFen - a.amountFen);
  }

  /** 下单校验：归属/状态/有效期/门槛，返回券快照（面额由服务端取，不信客户端） */
  async validateForOrder(uid: string, couponId: string, goodsFen: number) {
    const coupon = await this.getRaw(couponId);
    if (!coupon || coupon.userId !== uid) {
      // 不暴露券是否存在，统一按无权限处理
      throw new ForbiddenException('无权使用该优惠券');
    }
    if (coupon.status !== 'active') throw new BadRequestException('该优惠券不可用');
    if (new Date(coupon.validTo) < new Date()) throw new BadRequestException('该优惠券已过期');
    if (goodsFen < coupon.thresholdFen) {
      throw new BadRequestException(
        `未满足使用门槛（满${(coupon.thresholdFen / 100).toFixed(0)}元可用）`,
      );
    }
    return { id: coupon.id, amountFen: coupon.amountFen, title: coupon.title };
  }

  /**
   * 下单成功后标记已用。
   * 数据库模式用条件更新（仅 active 才更新成功）防并发复用；内存模式同理判断。
   */
  async markUsedForOrder(couponId: string, orderId: string, tx?: any): Promise<void> {
    if (this.prisma.enabled) {
      const client = tx ?? this.prisma;
      const res = await client.discountCoupon.updateMany({
        where: { id: couponId, status: 'active' },
        data: { status: 'used', usedOrderId: orderId, usedAt: new Date() },
      });
      if (res.count !== 1) throw new BadRequestException('该优惠券不可用');
      return;
    }
    const coupon = this.mem.get(couponId);
    if (!coupon || coupon.status !== 'active') throw new BadRequestException('该优惠券不可用');
    coupon.status = 'used';
    coupon.usedOrderId = orderId;
    coupon.usedAt = new Date().toISOString();
  }

  /** 订单取消时退回本单使用的优惠券（过期券退回后仍按有效期判定不可用） */
  async returnByOrder(orderId: string, tx?: any): Promise<void> {
    if (this.prisma.enabled) {
      const client = tx ?? this.prisma;
      await client.discountCoupon.updateMany({
        where: { usedOrderId: orderId, status: 'used' },
        data: { status: 'active', usedOrderId: null, usedAt: null },
      });
      return;
    }
    for (const c of this.mem.values()) {
      if (c.usedOrderId === orderId && c.status === 'used') {
        c.status = 'active';
        c.usedOrderId = null;
        c.usedAt = null;
      }
    }
  }

  /** 后台/门店发放（staff 接口） */
  async grant(
    uid: string,
    dto: { title: string; amountFen: number; thresholdFen?: number; validDays: number },
  ) {
    const validTo = new Date(Date.now() + dto.validDays * 24 * 3600 * 1000);
    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({ where: { id: uid } });
      if (!user) throw new NotFoundException('用户不存在');
      const row = await this.prisma.discountCoupon.create({
        data: {
          userId: uid,
          title: dto.title,
          amountFen: dto.amountFen,
          thresholdFen: dto.thresholdFen ?? 0,
          validTo,
          source: 'admin',
        },
      });
      return this.toDto(row);
    }
    this.memSeq += 1;
    const row = {
      id: `dc-${this.memSeq}`,
      userId: uid,
      title: dto.title,
      amountFen: dto.amountFen,
      thresholdFen: dto.thresholdFen ?? 0,
      status: 'active',
      source: 'admin',
      usedOrderId: null,
      validFrom: new Date().toISOString(),
      validTo: validTo.toISOString(),
      usedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.mem.set(row.id, row);
    return this.toDto(row);
  }

  /** 新人礼：每人一次，welcomeCouponAt / memWelcomed 防重 */
  private async ensureWelcome(uid: string) {
    const rules = await this.storeRules.get();
    if (!rules.welcomeCoupon.enabled) return;
    const w = { title: `新人礼 · 满${Math.round(rules.welcomeCoupon.thresholdFen / 100)}减${Math.round(rules.welcomeCoupon.amountFen / 100)}`, ...rules.welcomeCoupon };
    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({ where: { id: uid } });
      if (!user || user.welcomeCouponAt) return;
      // 标记与发券同事务，防并发重复发放
      await this.prisma.$transaction(async (tx) => {
        const res = await tx.user.updateMany({
          where: { id: uid, welcomeCouponAt: null },
          data: { welcomeCouponAt: new Date() },
        });
        if (res.count !== 1) return;
        await tx.discountCoupon.create({
          data: {
            userId: uid,
            title: w.title,
            amountFen: w.amountFen,
            thresholdFen: w.thresholdFen,
            validTo: new Date(Date.now() + w.validDays * 24 * 3600 * 1000),
            source: 'welcome',
          },
        });
      });
      return;
    }
    if (this.memWelcomed.has(uid)) return;
    this.memWelcomed.add(uid);
    this.memSeq += 1;
    this.mem.set(`dc-${this.memSeq}`, {
      id: `dc-${this.memSeq}`,
      userId: uid,
      title: w.title,
      amountFen: w.amountFen,
      thresholdFen: w.thresholdFen,
      status: 'active',
      source: 'welcome',
      usedOrderId: null,
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + w.validDays * 24 * 3600 * 1000).toISOString(),
      usedAt: null,
      createdAt: new Date().toISOString(),
    });
  }

  private async listMineRaw(uid: string): Promise<any[]> {
    if (this.prisma.enabled) {
      return this.prisma.discountCoupon.findMany({ where: { userId: uid }, take: 100 });
    }
    return [...this.mem.values()].filter((c) => c.userId === uid);
  }

  private async getRaw(id: string): Promise<any | null> {
    if (this.prisma.enabled) {
      return this.prisma.discountCoupon.findUnique({ where: { id } });
    }
    return this.mem.get(id) ?? null;
  }

  private isUsable(c: any, goodsFen: number) {
    return (
      c.status === 'active' &&
      new Date(c.validTo) >= new Date() &&
      goodsFen >= c.thresholdFen
    );
  }

  private toDto(c: any) {
    return {
      id: c.id,
      title: c.title,
      amountFen: c.amountFen,
      thresholdFen: c.thresholdFen,
      status: c.status,
      source: c.source,
      validFrom: c.validFrom instanceof Date ? c.validFrom.toISOString() : c.validFrom,
      validTo: c.validTo instanceof Date ? c.validTo.toISOString() : c.validTo,
      usedAt: c.usedAt instanceof Date ? c.usedAt.toISOString() : c.usedAt ?? null,
    };
  }
}
