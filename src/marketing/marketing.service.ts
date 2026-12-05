import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MemberLevelsService } from '../member-levels/member-levels.service';
import { MemberAccountService } from './member-account.service';
import { StoreRulesService } from '../store-rules/store-rules.service';

/**
 * 会员营销工具（双模：Prisma / 内存）。
 * 储值卡、积分、推荐有礼。
 *
 * 储值规则（服务端权威，客户端展示仅供参考）：
 * - 套餐档位见 RECHARGE_TIERS；命中档位按档位赠送，自定义金额无赠送；
 * - 入账金额 creditFen = amountFen + bonusFen，一律服务端核算，绝不信任客户端；
 * - 储值单状态机：pending（待支付）→ paid（已入账）/ failed（支付失败或取消关闭）；
 * - 幂等：同用户同金额 30 分钟内的 pending 单复用不新建；支付入账只在 pending→paid 原子流转时发生一次。
 */
@Injectable()
export class MarketingService {
  /** 储值套餐档位（分）：充 X 送 Y */
  static readonly RECHARGE_TIERS = [
    { amountFen: 10000, bonusFen: 0 },
    { amountFen: 20000, bonusFen: 1000 },
    { amountFen: 50000, bonusFen: 4000 },
    { amountFen: 100000, bonusFen: 10000 },
  ];
  /** 单笔储值下限/上限（分） */
  static readonly MIN_RECHARGE_FEN = 1000;
  static readonly MAX_RECHARGE_FEN = 500000;
  /** pending 储值单复用窗口（毫秒）：窗口内同金额重复提交直接返回原单 */
  static readonly RECHARGE_REUSE_MS = 30 * 60 * 1000;
  /** 默认积分规则：每消费 1 元（100 分）得 1 积分 */
  static readonly DEFAULT_POINTS_RULE = { yuanFen: 100, points: 1 };
  private static readonly POINTS_RULE_KEY = 'pointsRule';

  private readonly memAccounts = new Map<string, any>();
  private readonly memLedger = new Map<string, any>();
  private readonly memStoredCards = new Map<string, any>();
  private readonly memRecharges = new Map<string, any>();
  private readonly memPoints = new Map<string, number>();
  private readonly memPointsRecords = new Map<string, any>();
  private memPointsRule: { yuanFen: number; points: number } | null = null;
  private readonly memReferrals = new Map<string, any[]>();
  private memSeq = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly memberLevels: MemberLevelsService,
    private readonly accounts: MemberAccountService,
    private readonly storeRules: StoreRulesService,
  ) {}

  /* ---------- 储值卡 ---------- */

  /** 发放储值卡（门店端：线下收款/活动赠送） */
  async issueStoredCard(userId: string, amountFen: number, note?: string) {
    if (!userId) throw new BadRequestException('缺少用户ID');
    if (!Number.isInteger(amountFen) || amountFen <= 0) throw new BadRequestException('储值金额必须为正整数（分）');
    if (amountFen > MarketingService.MAX_RECHARGE_FEN) throw new BadRequestException('单张储值卡金额过大');

    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('用户不存在');
      return this.prisma.$transaction(async (tx: any) => {
        const account = await this.accounts.accountForUser(tx, userId);
        const card = await tx.storedCard.create({ data: { user: { connect: { id: userId } }, account: { connect: { id: account.id } }, amountFen, balanceFen: amountFen, note: note || null } });
        await this.accounts.postDelta(tx, { accountId: account.id, deltaFen: amountFen, type: 'grant', idempotencyKey: `grant:${card.id}`, sourceType: 'stored_card_grant', sourceId: card.id, note: note || null });
        return card;
      });
    }

    this.memSeq += 1;
    const card = {
      id: `sc-${this.memSeq}`,
      userId,
      amountFen,
      balanceFen: amountFen,
      note: note || null,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.memStoredCards.set(card.id, card);
    const accountKey = `user:${userId}`;
    const account = this.memAccounts.get(accountKey) || { id: accountKey, status: 'active', currentBalanceFen: 0, version: 0 };
    account.currentBalanceFen += amountFen;
    account.version += 1;
    this.memAccounts.set(accountKey, account);
    this.memLedger.set(`grant:${card.id}`, { id: `ledger-${card.id}`, accountId: account.id, deltaFen: amountFen, balanceAfterFen: account.currentBalanceFen, type: 'grant', idempotencyKey: `grant:${card.id}`, sourceType: 'stored_card_grant', sourceId: card.id, note: note || null, createdAt: card.createdAt });
    return card;
  }

  /** Restore an online stored-value order to the same account/cards; caller owns order transaction. */
  async refundStoredOrder(tx: any, orderId: string, userId: string, actor: string, reason: string) {
    if (!this.prisma.enabled) {
      const spend = this.memLedger.get(`spend:order:${orderId}`);
      if (!spend || spend.accountId !== `user:${userId}` || spend.type !== 'spend' || spend.deltaFen >= 0) throw new BadRequestException('找不到储值消费原流水，拒绝自动退款');
      const key = `refund:order:${orderId}`;
      const priorRefund = this.memLedger.get(key);
      const amountFen = -spend.deltaFen;
      if (priorRefund) {
        if (priorRefund.accountId !== spend.accountId || priorRefund.type !== 'refund' || priorRefund.deltaFen !== amountFen || priorRefund.originalLedgerId !== spend.id) throw new ConflictException('退款幂等键已用于其他操作');
        return priorRefund;
      }
      const allocations = spend.allocations || [];
      const allocated = allocations.reduce((sum: number, item: any) => sum + Number(item.amountFen || 0), 0);
      if (!allocations.length || allocated !== amountFen) throw new BadRequestException('原消费分摊明细不完整，拒绝自动退款');
      for (const allocation of allocations) {
        const card = this.memStoredCards.get(allocation.storedCardId);
        if (!card || card.userId !== userId) throw new BadRequestException('原储值批次不存在，退款未执行');
      }
      const account = this.memAccounts.get(spend.accountId);
      if (!account) throw new NotFoundException('会员账户不存在');
      account.currentBalanceFen += amountFen;
      account.version += 1;
      for (const allocation of spend.allocations || []) this.memStoredCards.get(allocation.storedCardId).balanceFen += allocation.amountFen;
      const row = { id: `ledger-${++this.memSeq}`, accountId: spend.accountId, deltaFen: amountFen, balanceAfterFen: account.currentBalanceFen, type: 'refund', idempotencyKey: key, sourceType: 'order_refund', sourceId: orderId, originalLedgerId: spend.id, operatorId: actor, note: reason || '储值订单退款', createdAt: new Date().toISOString() };
      this.memLedger.set(key, row);
      return row;
    }
    const original = await tx.memberBalanceLedger.findFirst({ where: { sourceType: 'order_spend', sourceId: orderId, type: 'spend', status: 'posted' } });
    if (!original || original.deltaFen >= 0) throw new BadRequestException('找不到储值消费原流水，拒绝自动退款');
    const key = `refund:order:${orderId}`;
    const prior = await tx.memberBalanceLedger.findUnique({ where: { idempotencyKey: key } });
    if (prior) {
      if (prior.accountId !== original.accountId || prior.type !== 'refund' || prior.deltaFen !== -original.deltaFen || prior.originalLedgerId !== original.id) throw new ConflictException('退款幂等键已用于其他操作');
      return prior;
    }
    const allocations = await tx.memberBalanceAllocation.findMany({ where: { ledgerId: original.id }, orderBy: { id: 'asc' } });
    const allocated = allocations.reduce((sum: number, row: any) => sum + row.amountFen, 0);
    if (!allocations.length || allocated !== -original.deltaFen) throw new BadRequestException('原消费分摊明细不完整，拒绝自动退款');
    const refund = await this.accounts.postDelta(tx, { accountId: original.accountId, deltaFen: -original.deltaFen, type: 'refund', idempotencyKey: key, sourceType: 'order_refund', sourceId: orderId, originalLedgerId: original.id, operatorId: actor, note: reason || '储值订单退款' });
    for (const allocation of allocations) {
      const restored = await tx.storedCard.updateMany({ where: { id: allocation.storedCardId, accountId: original.accountId }, data: { balanceFen: { increment: allocation.amountFen } } });
      if (!restored.count) throw new BadRequestException('原储值批次不存在或已迁移，退款已回滚');
    }
    return refund;
  }

  /** 查询用户储值卡 */
  async listStoredCards(userId: string) {
    if (this.prisma.enabled) {
      await this.prisma.$transaction((tx: any) => this.accounts.accountForUser(tx, userId));
      return this.prisma.storedCard.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
    }
    return [...this.memStoredCards.values()].filter((c) => c.userId === userId);
  }

  /** 储值总览：余额 = 全部 active 卡余额求和（小程序/后台同一口径） */
  async getStoredOverview(userId: string) {
    const cards = await this.listStoredCards(userId);
    const active = cards.filter((c) => c.status === 'active');
    if (this.prisma.enabled) {
      const account = await this.prisma.$transaction((tx: any) => this.accounts.accountForUser(tx, userId));
      return { accountId: account.id, balanceFen: account.currentBalanceFen, version: account.version, asOf: account.updatedAt, cardCount: active.length, cards };
    }
    const accountKey = `user:${userId}`;
    const account = this.memAccounts.get(accountKey);
    return { accountId: account?.id || accountKey, balanceFen: account ? account.currentBalanceFen : active.reduce((s, c) => s + c.balanceFen, 0), version: account?.version || 0, cardCount: active.length, cards };
  }

  /**
   * 会员卡余额扣减（订单余额支付用）：按开卡时间 FIFO 从 active 卡扣除。
   * 余额不足抛 400 且不产生任何扣减；Prisma 模式可传入外部事务 tx。
   * 返回各卡扣款明细（留痕/售后用）。
   */
  async deductStoredCards(userId: string, amountFen: number, tx?: any, idempotencyKey?: string, sourceType = 'stored_spend', sourceId?: string) {
    return this.deductAccountCards('user', userId, amountFen, tx, idempotencyKey, sourceType, sourceId);
  }

  /** Consume an independent offline-profile account using the same FIFO card ledger. */
  async deductProfileCards(profileId: string, amountFen: number, tx?: any, idempotencyKey?: string, sourceType = 'order_spend', sourceId?: string, operatorId?: string) {
    return this.deductAccountCards('profile', profileId, amountFen, tx, idempotencyKey, sourceType, sourceId, operatorId);
  }

  private async deductAccountCards(identityType: 'user' | 'profile', identityId: string, amountFen: number, tx?: any, idempotencyKey?: string, sourceType = 'stored_spend', sourceId?: string, operatorId?: string) {
    if (!Number.isInteger(amountFen) || amountFen <= 0) throw new BadRequestException('扣减金额非法');
    if (!idempotencyKey || idempotencyKey.length > 191) throw new BadRequestException('会员余额消费必须提供有效的稳定幂等键');
    const db = tx ?? this.prisma;

    if (this.prisma.enabled) {
      if (!tx) {
        return this.prisma.$transaction((inner: any) =>
          this.deductAccountCards(identityType, identityId, amountFen, inner, idempotencyKey, sourceType, sourceId, operatorId),
        );
      }
      const account = identityType === 'user' ? await this.accounts.accountForUser(db, identityId) : await this.accounts.accountForProfile(db, identityId);
      if (identityType === 'profile') {
        const profileLink = await db.memberAccountLink.findFirst({ where: { customerProfileId: identityId, accountId: account.id, status: 'active' } });
        if (!profileLink) throw new BadRequestException('线下档案账户身份映射不完整');
      }
      const ledgerKey = idempotencyKey;
      const prior = await db.memberBalanceLedger.findUnique({ where: { idempotencyKey: ledgerKey } });
      if (prior) {
        if (prior.accountId !== account.id || prior.deltaFen !== -amountFen || prior.type !== 'spend' || (sourceType && prior.sourceType !== sourceType) || (sourceId && prior.sourceId !== sourceId)) throw new ConflictException('幂等键已用于其他余额操作');
        return db.memberBalanceAllocation.findMany({ where: { ledgerId: prior.id }, orderBy: { id: 'asc' } });
      }
      if (account.status !== 'active' || account.currentBalanceFen < amountFen) throw new BadRequestException('会员卡余额不足或账户不可用');
      const splits: { cardId: string; fen: number }[] = [];
      if (identityType === 'user') {
        const cards = await db.storedCard.findMany({
          where: { accountId: account.id, status: 'active', balanceFen: { gt: 0 } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        const total = cards.reduce((s: number, c: any) => s + c.balanceFen, 0);
        if (total < amountFen) throw new BadRequestException('会员卡余额不足');
        let remain = amountFen;
        for (const c of cards) {
          if (remain <= 0) break;
          const take = Math.min(c.balanceFen, remain);
          const { count } = await db.storedCard.updateMany({ where: { id: c.id, balanceFen: { gte: take } }, data: { balanceFen: { decrement: take } } });
          if (!count) throw new BadRequestException('会员卡余额不足，请重试');
          splits.push({ cardId: c.id, fen: take });
          remain -= take;
        }
      }
      const spend = await this.accounts.postDelta(db, { accountId: account.id, deltaFen: -amountFen, type: 'spend', idempotencyKey: ledgerKey, sourceType, sourceId, operatorId: operatorId || (identityType === 'user' ? identityId : undefined), note: identityType === 'user' ? 'FIFO card spend' : 'Offline profile account spend' });
      for (const split of splits) await db.memberBalanceAllocation.create({ data: { ledgerId: spend.id, storedCardId: split.cardId, amountFen: split.fen } });
      return splits;
    }

    const accountKey = `${identityType}:${identityId}`;
    const account = this.memAccounts.get(accountKey) || { id: accountKey, status: 'active', currentBalanceFen: 0, version: 0 };
    const prior = this.memLedger.get(idempotencyKey);
    if (prior) {
      if (prior.accountId !== account.id || prior.deltaFen !== -amountFen || prior.type !== 'spend') throw new ConflictException('幂等键已用于其他余额操作');
      return this.prisma.enabled ? await db.memberBalanceAllocation.findMany({ where: { ledgerId: prior.id } }) : prior.allocations || [];
    }
    if (account.status !== 'active' || account.currentBalanceFen < amountFen) throw new BadRequestException('会员卡余额不足或账户不可用');
    this.memAccounts.set(accountKey, account);
    const cards = [...this.memStoredCards.values()]
      .filter((c) => identityType === 'user' && c.userId === identityId && c.status === 'active' && c.balanceFen > 0)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const total = cards.reduce((s, c) => s + c.balanceFen, 0);
    if (total < amountFen) throw new BadRequestException('会员卡余额不足');
    let remain = amountFen;
    const splits: { cardId: string; fen: number }[] = [];
    for (const c of cards) {
      if (remain <= 0) break;
      const take = Math.min(c.balanceFen, remain);
      c.balanceFen -= take;
      splits.push({ cardId: c.id, fen: take });
      remain -= take;
    }
    account.currentBalanceFen -= amountFen;
    account.version += 1;
    const ledger = {
      id: `ledger-${++this.memSeq}`,
      accountId: account.id,
      deltaFen: -amountFen,
      balanceAfterFen: account.currentBalanceFen,
      type: 'spend',
      idempotencyKey,
      sourceType,
      sourceId: sourceId || null,
      allocations: splits.map((s) => ({ storedCardId: s.cardId, amountFen: s.fen })),
      createdAt: new Date().toISOString(),
    };
    this.memLedger.set(idempotencyKey, ledger);
    return splits;
  }

  /**
   * 储值记录（小程序「储值记录」与后台同一口径）：
   * 在线储值单（pending/paid/failed）+ 门店发放（kind=grant，未关联储值单的储值卡），
   * 合并后按时间倒序。
   */
  async getStoredRecords(userId: string) {
    const recharges = (await this.listRecharges(userId)).map((r) => ({ ...r, kind: 'recharge' }));

    if (this.prisma.enabled) {
      const linked = await this.prisma.storedRecharge.findMany({
        where: { userId, storedCardId: { not: null } },
        select: { storedCardId: true },
      });
      const linkedIds = new Set(linked.map((l) => l.storedCardId));
      const cards = await this.prisma.storedCard.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
      const grants = cards
        .filter((c) => !linkedIds.has(c.id))
        .map((c) => this.toGrantRecordDto(c));
      return this.sortRecords([...recharges, ...grants]);
    }

    const linkedIds = new Set(
      [...this.memRecharges.values()].map((r) => r.storedCardId).filter(Boolean),
    );
    const grants = [...this.memStoredCards.values()]
      .filter((c) => c.userId === userId && !linkedIds.has(c.id))
      .map((c) => this.toGrantRecordDto(c));
    return this.sortRecords([...recharges, ...grants]);
  }

  /** 门店发放记录（储值记录中的「门店加款」条目） */
  private toGrantRecordDto(c: any) {
    return {
      id: `grant-${c.id}`,
      kind: 'grant',
      amountFen: c.amountFen, // 门店发放金额（无在线实付，由 kind=grant 区分文案）
      bonusFen: 0,
      creditFen: c.amountFen,
      status: 'paid', // 发放即入账
      channel: 'staff',
      outTradeNo: null,
      storedCardId: c.id,
      remark: c.note || '门店加款',
      paidAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : c.createdAt,
      createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : c.createdAt,
    };
  }

  private sortRecords(rows: any[]) {
    return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  /** 储值套餐档位（附入账金额，供小程序展示） */
  async getStoredTiers() {
    const rules = await this.storeRules.get();
    return rules.storedTiers.map((t) => ({
      ...t,
      creditFen: t.amountFen + t.bonusFen,
    }));
  }

  /** 仅供财务聚合服务在无数据库内存模式下读取账户、账本与充值快照。 */
  listForFinance() {
    return {
      accounts: [...this.memAccounts.values()].map((a) => ({ ...a })),
      ledger: [...this.memLedger.values()].map((l) => ({ ...l })),
      recharges: [...this.memRecharges.values()].map((r) => ({ ...r })),
      cards: [...this.memStoredCards.values()].map((c) => ({ ...c })),
    };
  }

  /* ---------- 储值单（充值流水） ---------- */

  /** 按规则核算赠送金额；自定义金额（非档位）无赠送 */
  private async computeBonus(amountFen: number) {
    const rules = await this.storeRules.get();
    return rules.storedTiers.find(t => t.amountFen === amountFen)?.bonusFen || 0;
  }

  /**
   * 创建储值单（pending）。
   * 防重复提交：同用户同金额且处于复用窗口内的 pending 单直接返回，不新建。
   */
  async createRecharge(userId: string, amountFen: number, idempotencyKey?: string) {
    if (!Number.isInteger(amountFen)) throw new BadRequestException('储值金额非法');
    if (amountFen < MarketingService.MIN_RECHARGE_FEN)
      throw new BadRequestException(`储值金额最低 ${MarketingService.MIN_RECHARGE_FEN / 100} 元`);
    if (amountFen > MarketingService.MAX_RECHARGE_FEN)
      throw new BadRequestException(`单笔储值最高 ${MarketingService.MAX_RECHARGE_FEN / 100} 元`);

    const since = new Date(Date.now() - MarketingService.RECHARGE_REUSE_MS);
    if (idempotencyKey && (idempotencyKey.length > 191 || idempotencyKey.length < 8)) throw new BadRequestException('幂等键长度无效');
    if (this.prisma.enabled) {
      if (idempotencyKey) {
        const byKey = await this.prisma.storedRecharge.findUnique({ where: { idempotencyKey } });
        if (byKey) {
          if (byKey.userId !== userId || byKey.amountFen !== amountFen) throw new ConflictException('幂等键已用于其他充值');
          return this.toRechargeDto(byKey);
        }
      }
      const account = await this.prisma.$transaction((tx: any) => this.accounts.accountForUser(tx, userId));
      const existing = await this.prisma.storedRecharge.findFirst({
        where: { userId, amountFen, status: 'pending', createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) return this.toRechargeDto(existing);

      const bonusFen = await this.computeBonus(amountFen);
      const row = await this.prisma.storedRecharge.create({
        data: {
          user: { connect: { id: userId } },
          account: { connect: { id: account.id } },
          ...(idempotencyKey ? { idempotencyKey } : {}),
          amountFen,
          bonusFen,
          creditFen: amountFen + bonusFen,
          outTradeNo: this.genOutTradeNo(),
        },
      });
      return this.toRechargeDto(row);
    }

    if (idempotencyKey) {
      const byKey = [...this.memRecharges.values()].find((r) => r.idempotencyKey === idempotencyKey);
      if (byKey) {
        if (byKey.userId !== userId || byKey.amountFen !== amountFen) throw new ConflictException('幂等键已用于其他充值');
        return this.toRechargeDto(byKey);
      }
    }
    for (const r of [...this.memRecharges.values()].reverse()) {
      if (
        r.userId === userId &&
        r.amountFen === amountFen &&
        r.status === 'pending' &&
        new Date(r.createdAt).getTime() >= since.getTime()
      ) {
        return this.toRechargeDto(r);
      }
    }
    const bonusFen = await this.computeBonus(amountFen);
    const row = {
      id: `sr-${++this.memSeq}`,
      userId,
      idempotencyKey: idempotencyKey || null,
      amountFen,
      bonusFen,
      creditFen: amountFen + bonusFen,
      status: 'pending',
      channel: 'mock',
      outTradeNo: this.genOutTradeNo(),
      storedCardId: null,
      remark: null,
      paidAt: null,
      createdAt: new Date().toISOString(),
    };
    this.memRecharges.set(row.id, row);
    return this.toRechargeDto(row);
  }

  /** 我的储值记录（含 pending/paid/failed，倒序） */
  async listRecharges(userId: string) {
    if (this.prisma.enabled) {
      await this.prisma.$transaction((tx: any) => this.accounts.accountForUser(tx, userId));
      const rows = await this.prisma.storedRecharge.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      return rows.map((r) => this.toRechargeDto(r));
    }
    return [...this.memRecharges.values()]
      .filter((r) => r.userId === userId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((r) => this.toRechargeDto(r));
  }

  /** 储值单详情（支付状态轮询用；校验归属） */
  async getRecharge(userId: string, id: string) {
    const row = await this.findRecharge(id);
    if (!row) throw new NotFoundException('储值单不存在');
    if (row.userId !== userId) throw new ForbiddenException('无权查看该储值单');
    return this.toRechargeDto(row);
  }

  /**
   * 确认储值充值已支付后原子入账（目前仅开发模拟入口；生产须由验签支付回调调用同一事务逻辑）。
   * 幂等：仅 pending→paid 原子流转成功时才入账储值卡；重复调用直接返回当前状态。
   */
  async mockPayRecharge(userId: string, id: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('生产环境不提供模拟支付');
    }
    const row = await this.findRecharge(id);
    if (!row) throw new NotFoundException('储值单不存在');
    if (row.userId !== userId) throw new ForbiddenException('无权操作该储值单');
    if (row.status === 'paid') return this.toRechargeDto(row);
    if (row.status !== 'pending') throw new BadRequestException('储值单已关闭，请重新发起储值');

    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx: any) => {
        const { count } = await tx.storedRecharge.updateMany({ where: { id, userId, status: 'pending' }, data: { status: 'paid', paidAt: new Date() } });
        if (!count) {
          const current = await tx.storedRecharge.findUnique({ where: { id } });
          return this.toRechargeDto(current);
        }
        const fresh = await tx.storedRecharge.findUnique({ where: { id } });
      const account = await this.accounts.accountForUser(tx, userId);
      const rechargeLedgerKey = `recharge:${fresh.id}`;
      const ledger = await this.accounts.postDelta(tx, { accountId: account.id, deltaFen: fresh.creditFen, type: 'recharge', idempotencyKey: rechargeLedgerKey, sourceType: 'stored_recharge', sourceId: fresh.id, channel: fresh.channel, note: `实付${fresh.amountFen}分，赠送${fresh.bonusFen}分` });
      const card = await tx.storedCard.create({
        data: {
          user: { connect: { id: userId } }, account: { connect: { id: account.id } },
          amountFen: fresh.creditFen, balanceFen: fresh.creditFen,
          note: `在线储值 ${fresh.outTradeNo}${fresh.bonusFen > 0 ? `（含赠送 ${fresh.bonusFen / 100} 元）` : ''}`,
        },
      });
      await tx.memberBalanceAllocation.create({ data: { ledgerId: ledger.id, storedCardId: card.id, amountFen: fresh.creditFen } });
        const updated = await tx.storedRecharge.update({ where: { id }, data: { storedCardId: card.id, accountId: account.id } });
        return this.toRechargeDto(updated);
      });
    }

    if (row.status !== 'pending') return this.toRechargeDto(row);
    row.status = 'paid';
    row.paidAt = new Date().toISOString();
    const card = {
      id: `sc-${++this.memSeq}`,
      userId,
      amountFen: row.creditFen,
      balanceFen: row.creditFen,
      note: `在线储值 ${row.outTradeNo}${row.bonusFen > 0 ? `（含赠送 ${row.bonusFen / 100} 元）` : ''}`,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.memStoredCards.set(card.id, card);
    row.storedCardId = card.id;
    const accountKey = `user:${userId}`;
    const account = this.memAccounts.get(accountKey) || { id: accountKey, status: 'active', currentBalanceFen: 0, version: 0 };
    const ledgerKey = `recharge:${row.id}`;
    account.currentBalanceFen += row.creditFen;
    account.version += 1;
    this.memAccounts.set(accountKey, account);
    this.memLedger.set(ledgerKey, { id: `ledger-${++this.memSeq}`, accountId: account.id, deltaFen: row.creditFen, balanceAfterFen: account.currentBalanceFen, type: 'recharge', idempotencyKey: ledgerKey, sourceType: 'stored_recharge', sourceId: row.id, createdAt: row.paidAt });
    return this.toRechargeDto(row);
  }

  /** 关闭待支付储值单（用户取消支付）：pending → failed；已支付单不可关闭 */
  async cancelRecharge(userId: string, id: string) {
    const row = await this.findRecharge(id);
    if (!row) throw new NotFoundException('储值单不存在');
    if (row.userId !== userId) throw new ForbiddenException('无权操作该储值单');
    if (row.status === 'paid') throw new BadRequestException('储值单已支付，不可取消');
    if (row.status !== 'pending') return this.toRechargeDto(row);

    if (this.prisma.enabled) {
      const updated = await this.prisma.storedRecharge.update({
        where: { id },
        data: { status: 'failed', remark: '用户取消支付' },
      });
      return this.toRechargeDto(updated);
    }
    row.status = 'failed';
    row.remark = '用户取消支付';
    return this.toRechargeDto(row);
  }

  /** 门店端：储值流水（可按用户过滤，最近 200 条） */
  async listAllRecharges(userId?: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.storedRecharge.findMany({
        where: userId ? { userId } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      return rows.map((r) => this.toRechargeDto(r));
    }
    return [...this.memRecharges.values()]
      .filter((r) => !userId || r.userId === userId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((r) => this.toRechargeDto(r));
  }

  private async findRecharge(id: string): Promise<any | null> {
    if (this.prisma.enabled) {
      return this.prisma.storedRecharge.findUnique({ where: { id } });
    }
    return this.memRecharges.get(id) ?? null;
  }

  private genOutTradeNo() {
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `RC${Date.now()}${rand}`;
  }

  private toRechargeDto(r: any) {
    if (!r) return r;
    return {
      id: r.id,
      amountFen: r.amountFen,
      bonusFen: r.bonusFen,
      creditFen: r.creditFen,
      status: r.status,
      channel: r.channel,
      outTradeNo: r.outTradeNo,
      storedCardId: r.storedCardId ?? null,
      remark: r.remark ?? null,
      paidAt: r.paidAt instanceof Date ? r.paidAt.toISOString() : (r.paidAt ?? null),
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    };
  }

  /* ---------- 积分 ---------- */

  /**
   * 积分口径（小程序与后台一致）：
   * - 当前/可用积分 = user.points（同一字段）；
   * - 累计获得 = 明细中 delta>0 之和；累计使用 = 明细中 delta<0 绝对值之和；
   * - 每次变动写 PointsRecord 留痕（scene: order/grant/redeem/adjust）；
   * - 消费送积分：任一已支付订单（微信/储值余额）按 pointsRule 送积分，
   *   与是否会员、是否储值无关；按 orderId 幂等，不重复送。
   */

  /** 当前积分规则（每消费 yuanFen 分 = points 积分；默认 1 元 = 1 积分） */
  async getPointsRule() {
    if (this.prisma.enabled) {
      const row = await this.prisma.storeConfig.findUnique({
        where: { key: MarketingService.POINTS_RULE_KEY },
      });
      if (row) {
        try {
          const v = JSON.parse(row.value);
          if (v.yuanFen > 0 && v.points > 0) return { yuanFen: v.yuanFen, points: v.points };
        } catch {}
      }
      return { ...MarketingService.DEFAULT_POINTS_RULE };
    }
    return this.memPointsRule ?? { ...MarketingService.DEFAULT_POINTS_RULE };
  }

  /** 设置积分规则（门店端）：X 元 = Y 积分 */
  async setPointsRule(yuanFen: number, points: number) {
    if (!Number.isInteger(yuanFen) || yuanFen <= 0) throw new BadRequestException('消费金额必须为正整数（分）');
    if (!Number.isInteger(points) || points <= 0) throw new BadRequestException('积分必须为正整数');
    if (yuanFen > 100000) throw new BadRequestException('消费金额换算基数过大');
    if (points > 10000) throw new BadRequestException('积分换算值过大');
    const rule = { yuanFen, points };
    if (this.prisma.enabled) {
      await this.prisma.storeConfig.upsert({
        where: { key: MarketingService.POINTS_RULE_KEY },
        update: { value: JSON.stringify(rule) },
        create: { key: MarketingService.POINTS_RULE_KEY, value: JSON.stringify(rule) },
      });
    } else {
      this.memPointsRule = rule;
    }
    return rule;
  }

  /**
   * 订单消费送积分（微信/储值支付成功均调用）。
   * 幂等：同一 orderId 已送过则跳过；送积分失败不阻断支付主流程（调用方 try/catch）。
   */
  async awardOrderPoints(userId: string, orderId: string, orderNo: string, paidFen: number) {
    if (paidFen <= 0) return { awarded: 0 };
    const [rule, cards, memberDay] = await Promise.all([
      this.getPointsRule(),
      this.listStoredCards(userId),
      this.memberLevels.getMemberDay(),
    ]);
    const maxRechargeFen = cards.reduce((max, c) => Math.max(max, c.amountFen || 0), 0);
    const member = await this.memberLevels.getCurrentLevel(userId, undefined, maxRechargeFen);
    // 本单先按支付前等级送分，再累计消费；达到门槛后下一单自动使用新倍率。
    const base = Math.floor(paidFen / rule.yuanFen) * rule.points;
    const rawDayMult = Number((memberDay as any)?.pointsMultiplier);
    const dayMultiplier = Number.isFinite(rawDayMult) && rawDayMult >= 1
      ? rawDayMult
      : (/双倍/.test(memberDay.pointsText) ? 2 : 1);
    const isMemberDayBonus = new Date().getDate() === memberDay.day && dayMultiplier > 1;
    const earned = Math.floor(base * member.pointsMultiplier * (isMemberDayBonus ? dayMultiplier : 1));
    await this.memberLevels.recordPaidOrder(userId, orderId, paidFen);
    if (earned <= 0) return { awarded: 0 };
    const dayBonusLabel = dayMultiplier === 2 ? '双倍' : `${dayMultiplier}倍`;
    const remark = `消费 ${orderNo} · ${member.name}${member.pointsMultiplier}倍${isMemberDayBonus ? ` · 会员日${dayBonusLabel}` : ''}`;

    if (this.prisma.enabled) {
      try {
        // orderId+scene 唯一约束兜底：并发重复调用最多入账一次。
        await this.addPoints(userId, earned, 'order', remark, orderId, orderNo);
        return { awarded: earned };
      } catch (e: any) {
        if (e?.code === 'P2002') return { awarded: 0, duplicated: true };
        throw e;
      }
    } else {
      const dup = [...this.memPointsRecords.values()].find(
        (r) => r.orderId === orderId && r.scene === 'order',
      );
      if (dup) return { awarded: 0, duplicated: true };
    }

    await this.addPoints(userId, earned, 'order', remark, orderId, orderNo);
    return { awarded: earned };
  }

  /** 查询用户积分（当前余额） */
  async getPoints(userId: string) {
    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { points: true },
      });
      return { userId, points: user?.points || 0 };
    }
    return { userId, points: this.memPoints.get(userId) || 0 };
  }

  /** 积分总览：当前/可用 + 累计获得 + 累计使用（由明细聚合） */
  async getPointsOverview(userId: string) {
    const { points } = await this.getPoints(userId);
    if (this.prisma.enabled) {
      const [earned, used] = await Promise.all([
        this.prisma.pointsRecord.aggregate({ where: { userId, delta: { gt: 0 } }, _sum: { delta: true } }),
        this.prisma.pointsRecord.aggregate({ where: { userId, delta: { lt: 0 } }, _sum: { delta: true } }),
      ]);
      return {
        points,
        totalEarned: earned._sum.delta || 0,
        totalUsed: Math.abs(used._sum.delta || 0),
      };
    }
    const rows = [...this.memPointsRecords.values()].filter((r) => r.userId === userId);
    return {
      points,
      totalEarned: rows.filter((r) => r.delta > 0).reduce((s, r) => s + r.delta, 0),
      totalUsed: rows.filter((r) => r.delta < 0).reduce((s, r) => s + Math.abs(r.delta), 0),
    };
  }

  /** 积分明细（倒序，最近 100 条） */
  async listPointsRecords(userId: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.pointsRecord.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((r) => this.toPointsRecordDto(r));
    }
    return [...this.memPointsRecords.values()]
      .filter((r) => r.userId === userId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 100)
      .map((r) => this.toPointsRecordDto(r));
  }

  /** 增加积分（消费累计/门店发放），写明细 */
  async addPoints(userId: string, points: number, scene = 'adjust', remark?: string, orderId?: string, orderNo?: string) {
    if (!Number.isInteger(points) || points <= 0) throw new BadRequestException('积分必须为正整数');

    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: userId },
          data: { points: { increment: points } },
          select: { id: true, points: true },
        });
        await tx.pointsRecord.create({
          data: {
            userId,
            delta: points,
            balanceAfter: user.points,
            scene,
            orderId: orderId || null,
            orderNo: orderNo || null,
            remark: remark || null,
          },
        });
        return { id: userId, points: user.points };
      });
    }

    const current = (this.memPoints.get(userId) || 0) + points;
    this.memPoints.set(userId, current);
    this.pushMemPointsRecord(userId, points, current, scene, remark, orderId, orderNo);
    return { id: userId, points: current };
  }

  /** 兑换积分（扣减），写明细；余额不足 400 */
  async redeemPoints(userId: string, points: number, scene = 'redeem', remark?: string) {
    if (!Number.isInteger(points) || points <= 0) throw new BadRequestException('兑换积分必须为正整数');

    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { points: true },
      });
      if (!user || user.points < points) throw new BadRequestException('积分不足');
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: { points: { decrement: points } },
        select: { id: true, points: true },
      });
      await this.prisma.pointsRecord.create({
        data: {
          userId,
          delta: -points,
          balanceAfter: updated.points,
          scene,
          remark: remark || null,
        },
      });
      return { id: userId, points: updated.points };
    }

    const current = this.memPoints.get(userId) || 0;
    if (current < points) throw new BadRequestException('积分不足');
    this.memPoints.set(userId, current - points);
    this.pushMemPointsRecord(userId, -points, current - points, scene, remark);
    return { id: userId, points: current - points };
  }

  private pushMemPointsRecord(userId: string, delta: number, balanceAfter: number, scene: string, remark?: string, orderId?: string, orderNo?: string) {
    const id = `pr-${++this.memSeq}`;
    this.memPointsRecords.set(id, {
      id,
      userId,
      delta,
      balanceAfter,
      scene,
      orderId: orderId || null,
      orderNo: orderNo || null,
      remark: remark || null,
      createdAt: new Date().toISOString(),
    });
  }

  private toPointsRecordDto(r: any) {
    return {
      id: r.id,
      delta: r.delta,
      balanceAfter: r.balanceAfter,
      scene: r.scene,
      orderId: r.orderId ?? null,
      orderNo: r.orderNo ?? null,
      remark: r.remark ?? null,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    };
  }

  /* ---------- 推荐有礼 ---------- */

  /** 生成推荐码 */
  async generateReferralCode(userId: string) {
    if (!userId) throw new BadRequestException('缺少用户ID');

    if (this.prisma.enabled) {
      const existing = await this.prisma.referralCode.findUnique({ where: { userId } });
      if (existing) return existing;

      const code = this.genCode();
      return this.prisma.referralCode.create({
        data: {
          user: { connect: { id: userId } },
          code,
        },
      });
    }

    const existing = this.memReferrals.get(userId)?.[0];
    if (existing) return existing;

    const code = this.genCode();
    const record = { id: `rc-${++this.memSeq}`, userId, code, createdAt: new Date().toISOString() };
    this.memReferrals.set(userId, [record]);
    return record;
  }

  /** 记录推荐关系 */
  async recordReferral(referrerCode: string, newUserId: string) {
    if (!referrerCode || !newUserId) throw new BadRequestException('参数缺失');

    if (this.prisma.enabled) {
      const referrer = await this.prisma.referralCode.findUnique({ where: { code: referrerCode } });
      if (!referrer) throw new NotFoundException('推荐码不存在');
      return this.prisma.referralRecord.create({
        data: {
          referrer: { connect: { id: referrer.userId } },
          newUserId,
        },
      });
    }

    return { id: `rr-${++this.memSeq}`, referrerCode, newUserId, createdAt: new Date().toISOString() };
  }

  /** 查询推荐记录 */
  async listReferrals(userId: string) {
    if (this.prisma.enabled) {
      return this.prisma.referralRecord.findMany({
        where: { referrerUserId: userId },
        orderBy: { createdAt: 'desc' },
      });
    }
    return [];
  }

  private genCode() {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }
}
