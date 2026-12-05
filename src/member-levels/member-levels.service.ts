import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type MemberLevelCode = 'normal' | 'silver' | 'gold' | 'blackGold';
export interface MemberLevelRule {
  code: MemberLevelCode;
  name: string;
  spendThresholdFen: number;
  rechargeThresholdFen: number;
  pointsMultiplier: number;
  freePickup: string;
  priority: string;
  birthday: string;
  concierge: boolean;
}
export interface MemberDayRule {
  day: number;
  title: string;
  pointsMultiplier: number;
  pointsText: string;
  couponText: string;
  blackGoldText: string;
}

/** 会员等级与权益的统一事实源。所有金额以分存储，前台仅做格式化。 */
export const DEFAULT_MEMBER_LEVELS: MemberLevelRule[] = [
  { code: 'normal', name: '普通会员', spendThresholdFen: 0, rechargeThresholdFen: 0, pointsMultiplier: 1, freePickup: '满129元免取送费', priority: '标准工期', birthday: '生日月双倍积分', concierge: false },
  { code: 'silver', name: '银卡', spendThresholdFen: 50000, rechargeThresholdFen: 50000, pointsMultiplier: 1.2, freePickup: '满99元免取送费', priority: '标准工期', birthday: '20元券（满99元）+双倍积分', concierge: false },
  { code: 'gold', name: '金卡', spendThresholdFen: 150000, rechargeThresholdFen: 150000, pointsMultiplier: 1.5, freePickup: '满79元免取送费', priority: '48小时优先', birthday: '50元券（满199元）+双倍积分', concierge: true },
  { code: 'blackGold', name: '黑金', spendThresholdFen: 300000, rechargeThresholdFen: 300000, pointsMultiplier: 2, freePickup: '满59元免取送费；每月额外1次不限金额取送', priority: '24小时优先（预约）', birthday: '100元券（满299元）+双倍积分+1次取送', concierge: true },
];
export const DEFAULT_MEMBER_DAY: MemberDayRule = {
  day: 8,
  title: '洁丰会员日',
  pointsMultiplier: 2,
  pointsText: '所有会员积分双倍',
  couponText: '可领1张“满100减15”会员日券',
  blackGoldText: '黑金会员额外获得1张取送券',
};

@Injectable()
export class MemberLevelsService {
  private static readonly LEVELS_KEY = 'memberLevelRules';
  private static readonly DAY_KEY = 'memberDayRule';
  private memLevels: MemberLevelRule[] | null = null;
  private memDay: MemberDayRule | null = null;
  private readonly memSpent = new Map<string, { paidFen: number; paidAt: number }[]>();
  private readonly memPaidOrders = new Set<string>();

  constructor(private readonly prisma: PrismaService) {}

  async getLevels() {
    const rows = this.prisma.enabled
      ? await this.readConfig<MemberLevelRule[]>(MemberLevelsService.LEVELS_KEY, DEFAULT_MEMBER_LEVELS)
      : this.memLevels ?? DEFAULT_MEMBER_LEVELS;
    return DEFAULT_MEMBER_LEVELS.map((base, index) => {
      const row = rows[index] || base;
      return {
        code: base.code,
        name: base.name,
        spendThresholdFen: Number(row.spendThresholdFen) || 0,
        rechargeThresholdFen: Number(row.rechargeThresholdFen) || 0,
        pointsMultiplier: Number(row.pointsMultiplier) || base.pointsMultiplier,
        freePickup: typeof row.freePickup === 'string' ? row.freePickup : base.freePickup,
        priority: typeof row.priority === 'string' ? row.priority : base.priority,
        birthday: typeof row.birthday === 'string' ? row.birthday : base.birthday,
        concierge: row.concierge === true,
      };
    });
  }

  async setLevels(input: any) {
    if (!Array.isArray(input) || input.length !== 4) throw new BadRequestException('须完整配置普通会员、银卡、金卡、黑金四个等级');
    const levels = DEFAULT_MEMBER_LEVELS.map((base, i) => {
      const x = input[i] || {};
      if (x.code !== base.code || x.name !== base.name) throw new BadRequestException('等级顺序、编码和名称不可修改');
      const spendThresholdFen = this.fen(x.spendThresholdFen, `${base.name}消费门槛`);
      const rechargeThresholdFen = this.fen(x.rechargeThresholdFen, `${base.name}储值门槛`);
      if ((i === 0) !== (spendThresholdFen === 0 && rechargeThresholdFen === 0)) {
        throw new BadRequestException('普通会员注册即享，其余等级须设置消费和储值门槛');
      }
      const pointsMultiplier = Number(x.pointsMultiplier);
      if (!Number.isFinite(pointsMultiplier) || pointsMultiplier <= 0 || pointsMultiplier > 100) {
        throw new BadRequestException(`${base.name}积分倍率须大于0且不超过100`);
      }
      return {
        ...base,
        spendThresholdFen,
        rechargeThresholdFen,
        pointsMultiplier: Math.round(pointsMultiplier * 100) / 100,
        freePickup: this.text(x.freePickup, `${base.name}免费取送`, 200),
        priority: this.text(x.priority, `${base.name}优先洗护`, 100),
        birthday: this.text(x.birthday, `${base.name}生日礼`, 200),
        concierge: x.concierge === true,
      };
    });
    if (this.prisma.enabled) await this.writeConfig(MemberLevelsService.LEVELS_KEY, levels);
    else this.memLevels = levels;
    return levels;
  }

  async getMemberDay() {
    const raw = this.prisma.enabled
      ? await this.readConfig<any>(MemberLevelsService.DAY_KEY, DEFAULT_MEMBER_DAY)
      : (this.memDay ?? { ...DEFAULT_MEMBER_DAY });
    const parsedMult = Number(raw?.pointsMultiplier);
    const pointsMultiplier = Number.isFinite(parsedMult) && parsedMult >= 1 && parsedMult <= 10
      ? Math.round(parsedMult * 100) / 100
      : (/双倍|2倍/.test(String(raw?.pointsText || '')) ? 2 : 1);
    return {
      day: Number(raw?.day) || DEFAULT_MEMBER_DAY.day,
      title: raw?.title || DEFAULT_MEMBER_DAY.title,
      pointsMultiplier,
      pointsText: typeof raw?.pointsText === 'string' ? raw.pointsText : DEFAULT_MEMBER_DAY.pointsText,
      couponText: typeof raw?.couponText === 'string' ? raw.couponText : DEFAULT_MEMBER_DAY.couponText,
      blackGoldText: typeof raw?.blackGoldText === 'string' ? raw.blackGoldText : DEFAULT_MEMBER_DAY.blackGoldText,
    };
  }

  async setMemberDay(input: any) {
    const day = Number(input?.day);
    if (!Number.isInteger(day) || day < 1 || day > 28) throw new BadRequestException('会员日须为每月1至28日');
    const pointsText = this.text(input?.pointsText, '会员日积分规则', 100);
    let pointsMultiplier = /双倍|2倍/.test(pointsText) ? 2 : 1;
    if (input?.pointsMultiplier !== undefined && input?.pointsMultiplier !== null && input?.pointsMultiplier !== '') {
      const parsed = Number(input.pointsMultiplier);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10) {
        throw new BadRequestException('会员日积分倍率须在1至10之间');
      }
      pointsMultiplier = Math.round(parsed * 100) / 100;
    }
    const rule: MemberDayRule = {
      day,
      title: this.text(input?.title, '会员日名称', 30),
      pointsMultiplier,
      pointsText,
      couponText: this.text(input?.couponText, '会员日优惠券规则', 150),
      blackGoldText: this.text(input?.blackGoldText, '黑金会员日权益', 150),
    };
    if (this.prisma.enabled) await this.writeConfig(MemberLevelsService.DAY_KEY, rule);
    else this.memDay = rule;
    return rule;
  }

  /** 当前等级：门店已设置等级、近12个月消费和单次储值三种依据取最高。 */
  async getCurrentLevel(userId: string, levels?: MemberLevelRule[], maxRechargeFen = 0) {
    const rules = levels ?? await this.getLevels();
    let level = 0;
    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { memberLevel: true, freePickupUntil: true } });
      if (!user) throw new BadRequestException('用户不存在');
      const manualActive = !!user.freePickupUntil && new Date(user.freePickupUntil) > new Date();
      level = manualActive ? Math.max(0, Math.min(3, user.memberLevel || 0)) : 0;
      const since = new Date();
      since.setFullYear(since.getFullYear() - 1);
      const [spent, recharge] = await Promise.all([
        this.prisma.washOrder.aggregate({ where: { userId, payStatus: 'paid', paidAt: { gte: since } }, _sum: { paidFen: true } }),
        this.prisma.storedCard.findFirst({ where: { userId, amountFen: { gt: 0 } }, orderBy: { amountFen: 'desc' }, select: { amountFen: true } }),
      ]);
      level = Math.max(level, this.levelByThresholds(rules, spent._sum.paidFen || 0, recharge?.amountFen || 0));
    } else {
      // 内存模式同样只累计最近12个月已支付消费；储值卡由 MarketingService 汇总传入。
      const since = Date.now() - 365 * 24 * 3600 * 1000;
      const spent = (this.memSpent.get(userId) || []).filter(x => x.paidAt >= since).reduce((s, x) => s + x.paidFen, 0);
      level = this.levelByThresholds(rules, spent, maxRechargeFen);
    }
    return { level, ...rules[level] };
  }

  /** 批量计算目录用户有效等级，避免逐用户查询。 */
  async getCurrentLevels(users: { id: string; memberLevel: number; freePickupUntil: Date | null }[], rules?: MemberLevelRule[]) {
    const configured = rules ?? await this.getLevels();
    if (!users.length) return new Map<string, number>();
    if (!this.prisma.enabled) return new Map(users.map(user => [user.id, 0]));

    const since = new Date();
    since.setFullYear(since.getFullYear() - 1);
    const userIds = users.map(user => user.id);
    const [spentRows, rechargeRows] = await Promise.all([
      this.prisma.washOrder.groupBy({ by: ['userId'], where: { userId: { in: userIds }, payStatus: 'paid', paidAt: { gte: since } }, _sum: { paidFen: true } }),
      this.prisma.storedCard.groupBy({ by: ['userId'], where: { userId: { in: userIds }, amountFen: { gt: 0 } }, _max: { amountFen: true } }),
    ]);
    const spent = new Map(spentRows.map(row => [row.userId, row._sum.paidFen || 0]));
    const recharge = new Map(rechargeRows.map(row => [row.userId, row._max.amountFen || 0]));
    const now = new Date();
    return new Map(users.map(user => {
      const manual = user.freePickupUntil && user.freePickupUntil > now ? Math.max(0, Math.min(3, user.memberLevel || 0)) : 0;
      return [user.id, Math.max(manual, this.levelByThresholds(configured, spent.get(user.id) || 0, recharge.get(user.id) || 0))];
    }));
  }

  /** 支付成功后更新内存累计消费；数据库直接聚合已支付订单，无需额外流水。 */
  async recordPaidOrder(userId: string, orderId: string, paidFen: number) {
    if (this.prisma.enabled || this.memPaidOrders.has(orderId) || !Number.isInteger(paidFen) || paidFen <= 0) return;
    this.memPaidOrders.add(orderId);
    const rows = this.memSpent.get(userId) || [];
    rows.push({ paidFen, paidAt: Date.now() });
    this.memSpent.set(userId, rows);
  }

  async getPublic() {
    const [levels, memberDay] = await Promise.all([this.getLevels(), this.getMemberDay()]);
    return { name: '洁丰·净享会员', slogan: '越洗越省心，越用越值得', levels, memberDay };
  }

  async getMine(userId: string, maxRechargeFen = 0) {
    const [publicData, current] = await Promise.all([
      this.getPublic(), this.getCurrentLevel(userId, undefined, maxRechargeFen),
    ]);
    return { ...publicData, currentLevel: current };
  }

  private levelByThresholds(rules: MemberLevelRule[], spentFen: number, rechargeFen: number) {
    let result = 0;
    rules.forEach((r, i) => {
      if (i > 0 && (spentFen >= r.spendThresholdFen || (rechargeFen > 0 && rechargeFen >= r.rechargeThresholdFen))) result = i;
    });
    return result;
  }

  private fen(value: any, label: string) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n > 100000000) throw new BadRequestException(`${label}须为非负整数（分）`);
    return n;
  }
  private text(value: any, label: string, max: number) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new BadRequestException(`${label}须为1至${max}字`);
    return value.trim();
  }
  private async readConfig<T>(key: string, fallback: T): Promise<T> {
    const row = await this.prisma.storeConfig.findUnique({ where: { key } });
    if (!row) return JSON.parse(JSON.stringify(fallback));
    try { return JSON.parse(row.value); } catch { return JSON.parse(JSON.stringify(fallback)); }
  }
  private async writeConfig(key: string, value: any) {
    const text = JSON.stringify(value);
    await this.prisma.storeConfig.upsert({ where: { key }, update: { value: text }, create: { key, value: text } });
  }
}
