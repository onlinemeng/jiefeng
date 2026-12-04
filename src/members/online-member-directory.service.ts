import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MemberLevelsService } from '../member-levels/member-levels.service';

@Injectable()
export class OnlineMemberDirectoryService {
  constructor(private readonly prisma: PrismaService, private readonly levels: MemberLevelsService) {}

  async list(query: any) {
    const page = Number(query.page || 1);
    const pageSize = Number(query.pageSize || 20);
    if (!Number.isInteger(page) || page < 1) throw new BadRequestException('页码必须为正整数');
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException('每页条数须为1至100的整数');
    const keyword = String(query.q || '').trim();
    if (keyword.length > 80) throw new BadRequestException('搜索内容不能超过80个字符');
    const level = query.level === undefined || query.level === '' ? null : Number(query.level);
    if (level !== null && (!Number.isInteger(level) || level < 0 || level > 3)) throw new BadRequestException('会员等级无效');
    const status = String(query.status || '');
    if (status && !['member', 'non_member'].includes(status)) throw new BadRequestException('会员状态无效');
    const rawSegment = String(query.segment || '').trim();
    const segment = rawSegment === 'all' ? '' : rawSegment;
    if (segment && !['member', 'stored', 'regular', 'active_30d'].includes(segment)) throw new BadRequestException('用户分群无效');
    const parseRegistrationDate = (value: unknown, endOfDay: boolean) => {
      if (value === undefined || value === '') return null;
      if (typeof value !== 'string') throw new BadRequestException('注册时间格式无效');
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
      const calendar = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
      if (!calendar || (!dateOnly && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))) throw new BadRequestException('注册时间格式无效');
      const [, yearText, monthText, dayText] = calendar;
      const [year, month, day] = [yearText, monthText, dayText].map(Number);
      const calendarDate = new Date(`${yearText}-${monthText}-${dayText}T00:00:00.000Z`);
      if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) throw new BadRequestException('注册时间格式无效');
      const date = new Date(dateOnly ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+08:00` : value);
      if (Number.isNaN(date.getTime())) throw new BadRequestException('注册时间格式无效');
      return date;
    };
    const startAt = parseRegistrationDate(query.startAt, false);
    const endAt = parseRegistrationDate(query.endAt, true);
    if (startAt && endAt && startAt > endAt) throw new BadRequestException('开始时间不能晚于结束时间');
    if (!this.prisma.enabled) return { items: [], total: 0, page, pageSize, totalPages: 0 };
    const now = new Date();
    const since30d = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    const keywordOr: any[] = keyword
      ? [
          { id: keyword },
          { nickname: { contains: keyword } },
          { phone: { contains: keyword } },
          ...(/^jf/i.test(keyword) ? [{ orders: { some: { orderNo: { contains: keyword } } } }] : []),
        ]
      : [];
    const where: any = {
      AND: [
        ...(keywordOr.length ? [{ OR: keywordOr }] : []),
        ...(startAt || endAt ? [{ createdAt: { ...(startAt ? { gte: startAt } : {}), ...(endAt ? { lte: endAt } : {}) } }] : []),
        ...(status === 'member' ? [{ freePickupUntil: { gt: now } }] : status === 'non_member' ? [{ OR: [{ freePickupUntil: null }, { freePickupUntil: { lte: now } }] }] : []),
        ...(segment === 'stored' ? [{ OR: [{ memberAccountLinks: { some: { identityType: 'user', status: 'active', account: { currentBalanceFen: { gt: 0 } } } } }, { storedCards: { some: { status: 'active', balanceFen: { gt: 0 } } } }] }] : []),
        ...(segment === 'active_30d' ? [{ OR: [{ updatedAt: { gte: since30d } }, { orders: { some: { createdAt: { gte: since30d } } } }, { storedRecharges: { some: { createdAt: { gte: since30d } } } }] }] : []),
      ],
    };
    const select = { id: true, nickname: true, avatarUrl: true, phone: true, memberLevel: true, freePickupUntil: true, points: true, createdAt: true };
    const rules = await this.levels.getLevels();
    const resolveBalances = async (ids: string[]) => {
      const map = new Map<string, number>();
      if (!ids.length) return map;
      const [links, cardSums] = await Promise.all([
        typeof this.prisma.memberAccountLink?.findMany === 'function'
          ? this.prisma.memberAccountLink.findMany({ where: { userId: { in: ids }, identityType: 'user', status: 'active' }, include: { account: { select: { currentBalanceFen: true } } } })
          : [],
        typeof this.prisma.storedCard?.groupBy === 'function'
          ? this.prisma.storedCard.groupBy({ by: ['userId'], where: { userId: { in: ids }, status: 'active' }, _sum: { balanceFen: true } })
          : [],
      ]);
      const linkedUsers = new Set<string>();
      for (const l of links || []) {
        if (l.userId) { linkedUsers.add(l.userId); map.set(l.userId, l.account?.currentBalanceFen || 0); }
      }
      for (const c of cardSums || []) {
        if (c.userId && !linkedUsers.has(c.userId) && c._sum?.balanceFen) map.set(c.userId, c._sum.balanceFen);
      }
      return map;
    };
    let total: number;
    let rows: any[];
    let effective: Map<string, number>;
    let pageBalances: Map<string, number>;
    if (level === null && segment !== 'member' && segment !== 'regular') {
      [total, rows] = await Promise.all([
        this.prisma.user.count({ where }),
        this.prisma.user.findMany({ where, select, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      ]);
      effective = await this.levels.getCurrentLevels(rows, rules);
      pageBalances = await resolveBalances(rows.map((u: any) => u.id));
    } else {
      const candidates = await this.prisma.user.findMany({ where, select: { id: true, memberLevel: true, freePickupUntil: true } });
      effective = await this.levels.getCurrentLevels(candidates, rules);
      const candidateBalances = segment === 'regular' ? await resolveBalances(candidates.map((u: any) => u.id)) : new Map<string, number>();
      const matchedIds = candidates.filter((user: any) => {
        const currentLevel = effective.get(user.id) || 0;
        const pickupActive = Boolean(user.freePickupUntil && new Date(user.freePickupUntil) > now);
        if (level !== null && currentLevel !== level) return false;
        if (segment === 'member' && currentLevel < 1 && !pickupActive) return false;
        if (segment === 'regular' && (currentLevel >= 1 || pickupActive || (candidateBalances.get(user.id) || 0) > 0)) return false;
        return true;
      }).map((user: any) => user.id);
      total = matchedIds.length;
      rows = total ? await this.prisma.user.findMany({ where: { id: { in: matchedIds } }, select, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }) : [];
      pageBalances = segment === 'regular' ? candidateBalances : await resolveBalances(rows.map((u: any) => u.id));
    }
    const rowIds = rows.map((u: any) => u.id);
    const orderStats = rowIds.length && typeof this.prisma.washOrder?.groupBy === 'function'
      ? await this.prisma.washOrder.groupBy({ by: ['userId'], where: { userId: { in: rowIds } }, _count: { _all: true }, _max: { createdAt: true } })
      : [];
    const orderMap = new Map<string, { count: number; lastAt: Date | string | null }>();
    for (const o of orderStats || []) {
      if (o.userId && (o._count?._all !== undefined || o._max?.createdAt !== undefined)) {
        orderMap.set(o.userId, { count: o._count?._all || 0, lastAt: o._max?.createdAt || null });
      }
    }
    return {
      items: rows.map((user: any) => {
        const currentLevel = effective.get(user.id) || 0;
        const pickupActive = Boolean(user.freePickupUntil && new Date(user.freePickupUntil) > now);
        const balanceFen = pageBalances.get(user.id) || 0;
        const ord = orderMap.get(user.id);
        const identityType = currentLevel >= 1 || pickupActive ? 'member' : balanceFen > 0 ? 'stored' : 'regular';
        return {
          ...user,
          memberLevel: currentLevel,
          levelName: rules[currentLevel]?.name || rules[0].name,
          status: pickupActive ? 'member' : 'non_member',
          identityType,
          balanceFen,
          orderCount: ord?.count || 0,
          lastActiveAt: ord?.lastAt || user.createdAt,
        };
      }),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async detail(userId: string) {
    if (!this.prisma.enabled) throw new NotFoundException('线上会员不存在');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, nickname: true, avatarUrl: true, phone: true, memberLevel: true, freePickupUntil: true, points: true, createdAt: true } });
    if (!user) throw new NotFoundException('线上会员不存在');
    const now = new Date();
    const [levels, link, pointsAggregate, pointsRecent, cards, cardAggregate, orders] = await Promise.all([
      this.levels.getLevels(),
      this.prisma.memberAccountLink.findFirst({ where: { userId, identityType: 'user', status: 'active' }, include: { account: { select: { id: true, status: true, currentBalanceFen: true, updatedAt: true } } } }),
      this.prisma.pointsRecord.aggregate({ where: { userId }, _sum: { delta: true }, _count: { _all: true } }),
      this.prisma.pointsRecord.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 10, select: { id: true, delta: true, balanceAfter: true, scene: true, orderNo: true, remark: true, createdAt: true } }),
      this.prisma.storedCard.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 10, select: { id: true, amountFen: true, balanceFen: true, status: true, note: true, createdAt: true } }),
      this.prisma.storedCard.aggregate({ where: { userId, status: 'active' }, _count: { _all: true }, _sum: { balanceFen: true } }),
      this.prisma.washOrder.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 10, select: { id: true, orderNo: true, status: true, payStatus: true, paidFen: true, payableFen: true, createdAt: true, completedAt: true, statusLogs: { orderBy: { createdAt: 'desc' }, take: 3, select: { status: true, createdAt: true } } } }),
    ]);
    const currentLevel = (await this.levels.getCurrentLevels([{ id: user.id, memberLevel: user.memberLevel, freePickupUntil: user.freePickupUntil }], levels)).get(user.id) || 0;
    const name = levels[currentLevel]?.name || levels[0].name;
    return {
      user: { ...user, memberLevel: currentLevel, levelName: name, status: user.freePickupUntil && new Date(user.freePickupUntil) > now ? 'member' : 'non_member' },
      summary: { balanceAccountId: link?.accountId || null, balanceStatus: link?.account?.status || 'unopened', balanceFen: link?.account?.currentBalanceFen || 0, balanceAsOf: link?.account?.updatedAt || null, points: user.points, pointsRecordCount: pointsAggregate._count._all, netPointsRecorded: pointsAggregate._sum.delta || 0, activeStoredCardCount: cardAggregate._count._all, activeStoredBalanceFen: cardAggregate._sum.balanceFen || 0 },
      storedCards: cards, pointsRecords: pointsRecent, recentOrders: orders.map((order: any) => ({ ...order, serviceRecords: order.statusLogs })),
    };
  }
}
