import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StoreRulesService } from '../store-rules/store-rules.service';

/**
 * 会员体系（P1 首版：免费取送权益）
 * - 会员判定：freePickupUntil > 当前时间 即视为会员（memberLevel >= 1）；
 * - 权益：上门取送（home）取送费全免；非会员按 HOME_DELIVERY_FEE_FEN 收取；到店自送（store）恒免费；
 * - 取送费一律由服务端在下单时核算（orders.service 调用 computeDelivery），客户端展示仅供参考；
 * - 开通/续期由门店端 staff 接口发放（线下收款/活动赠送场景），线上售卖会员 P1 后续接支付。
 */
@Injectable()
export class MembersService {
  /** 内存模式会员存储（仅未配置 DATABASE_URL 时）：uid -> { level, until } */
  private readonly mem = new Map<string, { level: number; until: string | null }>();

  /** 上门取送费（分）。首版固定价，后续可做距离/重量阶梯 */
  static readonly HOME_DELIVERY_FEE_FEN = 500;

  constructor(private readonly prisma: PrismaService, private readonly storeRules: StoreRulesService) {}

  /** 我的会员状态 + 取送费规则（结算页/我的页展示用） */
  async getMine(uid: string) {
    const m = await this.getRaw(uid);
    const isMember = this.isMemberActive(m);
    return {
      memberLevel: m.level,
      isMember,
      freePickupUntil: m.until,
      deliveryFeeFen: (await this.storeRules.get()).delivery.singleFen,
      benefitText: isMember
        ? '会员权益生效中：上门取送免费'
        : `上门取送费 ${((await this.storeRules.get()).delivery.singleFen / 100).toFixed(0)} 元/单，会员免费`,
    };
  }

  /**
   * 取送费核算（下单时服务端权威计算）。
   * 返回 { feeFen, waivedFen }：feeFen 实际收取，waivedFen 会员减免金额（计入 deliveryFreeFen 字段）。
   */
  async computeDelivery(uid: string, pickupType: string, goodsFen = 0): Promise<{ feeFen: number; waivedFen: number }> {
    if (pickupType !== 'home') return { feeFen: 0, waivedFen: 0 };
    const delivery = (await this.storeRules.get()).delivery;
    const m = await this.getRaw(uid);
    if (this.isMemberActive(m) || (delivery.freeThresholdFen > 0 && goodsFen >= delivery.freeThresholdFen)) {
      return { feeFen: 0, waivedFen: delivery.singleFen };
    }
    return { feeFen: delivery.singleFen, waivedFen: 0 };
  }

  /** 门店开通/续期会员：有效期从 max(当前时间, 原截止时间) 起累加天数 */
  async grant(uid: string, days: number) {
    const m = await this.getRaw(uid);
    const base = Math.max(Date.now(), m.until ? new Date(m.until).getTime() : 0);
    const until = new Date(base + days * 24 * 3600 * 1000);

    if (this.prisma.enabled) {
      const row = await this.prisma.user.update({
        where: { id: uid },
        data: { memberLevel: 1, freePickupUntil: until },
      });
      return this.toGrantDto(row.memberLevel, row.freePickupUntil);
    }
    const entry = { level: 1, until: until.toISOString() };
    this.mem.set(uid, entry);
    return this.toGrantDto(entry.level, entry.until);
  }

  /** 读取会员原始信息（数据库/内存双模） */
  private async getRaw(uid: string): Promise<{ level: number; until: string | Date | null }> {
    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({
        where: { id: uid },
        select: { memberLevel: true, freePickupUntil: true },
      });
      if (!user) throw new NotFoundException('用户不存在');
      return { level: user.memberLevel, until: user.freePickupUntil };
    }
    const m = this.mem.get(uid);
    return { level: m?.level ?? 0, until: m?.until ?? null };
  }

  private isMemberActive(m: { level: number; until: string | Date | null }) {
    return m.level >= 1 && !!m.until && new Date(m.until) > new Date();
  }

  private toGrantDto(level: number, until: string | Date | null) {
    return {
      memberLevel: level,
      isMember: !!until && new Date(until) > new Date(),
      freePickupUntil: until instanceof Date ? until.toISOString() : until,
    };
  }
}
