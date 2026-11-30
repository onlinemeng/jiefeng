import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Unified member-balance ledger. Every balance mutation is committed with its ledger row. */
@Injectable()
export class MemberAccountService {
  constructor(private readonly prisma: PrismaService) {}

  async accountForUser(tx: any, userId: string) {
    const link = await tx.memberAccountLink.findFirst({ where: { userId, status: 'active' }, include: { account: true } });
    if (link) return link.account;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('用户不存在');
    const cards = await tx.storedCard.findMany({ where: { userId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const opening = cards.filter((c: any) => c.status === 'active').reduce((s: number, c: any) => s + c.balanceFen, 0);
    const account = await tx.memberAccount.create({ data: { currentBalanceFen: 0 } });
    await tx.memberAccountLink.create({ data: { accountId: account.id, identityType: 'user', userId, verifiedAt: new Date(), verificationMethod: 'legacy_user_account' } });
    if (cards.length) await tx.storedCard.updateMany({ where: { userId, accountId: null }, data: { accountId: account.id } });
    await tx.storedRecharge.updateMany({ where: { userId, accountId: null }, data: { accountId: account.id } });
    if (opening !== 0) {
      await tx.memberBalanceLedger.create({ data: { accountId: account.id, deltaFen: opening, balanceAfterFen: opening, type: 'opening', idempotencyKey: `opening:user:${userId}`, sourceType: 'legacy_user_cards', sourceId: userId, note: '迁移既有有效储值卡余额' } });
      await tx.memberAccount.update({ where: { id: account.id }, data: { currentBalanceFen: opening, version: { increment: 1 } } });
    }
    return tx.memberAccount.findUnique({ where: { id: account.id } });
  }

  async accountForProfile(tx: any, profileId: string) {
    const profile = await tx.customerProfile.findUnique({ where: { id: profileId }, select: { id: true, status: true } });
    if (!profile) throw new NotFoundException('顾客档案不存在');
    if (profile.status !== 'active') throw new BadRequestException('顾客档案已停用，不能新增充值');
    const link = await tx.memberAccountLink.findFirst({ where: { customerProfileId: profileId, status: 'active' }, include: { account: true } });
    if (link) return link.account;
    if (!profile) throw new NotFoundException('顾客档案不存在');
    if (profile.status !== 'active') throw new BadRequestException('顾客档案已停用');
    const account = await tx.memberAccount.create({ data: {} });
    await tx.memberAccountLink.create({ data: { accountId: account.id, identityType: 'customer_profile', customerProfileId: profileId } });
    return account;
  }

  private assertKey(key: string) {
    if (!key || key.length > 191) throw new BadRequestException('幂等键必填且长度不能超过191');
  }

  /** Apply one ledger delta inside the caller's transaction. */
  async postDelta(tx: any, input: { accountId: string; deltaFen: number; type: string; idempotencyKey: string; sourceType?: string; sourceId?: string; channel?: string; operatorId?: string; note?: string; originalLedgerId?: string }) {
    this.assertKey(input.idempotencyKey);
    if (!Number.isInteger(input.deltaFen) || input.deltaFen === 0) throw new BadRequestException('余额变更金额非法');
    const duplicate = await tx.memberBalanceLedger.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (duplicate) {
      if (duplicate.accountId !== input.accountId || duplicate.deltaFen !== input.deltaFen || duplicate.type !== input.type) throw new ConflictException('幂等键已用于其他余额操作');
      return duplicate;
    }
    const account = await tx.memberAccount.findUnique({ where: { id: input.accountId } });
    if (!account) throw new NotFoundException('会员账户不存在');
    if (account.status !== 'active') throw new BadRequestException('会员余额账户不可用');
    const next = account.currentBalanceFen + input.deltaFen;
    if (next < 0) throw new BadRequestException('会员卡余额不足');
    const updated = await tx.memberAccount.updateMany({ where: { id: account.id, version: account.version, currentBalanceFen: account.currentBalanceFen }, data: { currentBalanceFen: next, version: { increment: 1 } } });
    if (!updated.count) throw new ConflictException('账户余额已变化，请刷新后重试');
    return tx.memberBalanceLedger.create({ data: { ...input, balanceAfterFen: next, status: 'posted' } });
  }

  async getMine(userId: string) {
    if (!this.prisma.enabled) return { accountId: null, status: 'unavailable', balanceFen: 0, version: 0, ledger: [] };
    const account = await this.prisma.$transaction((tx: any) => this.accountForUser(tx, userId));
    const ledger = await this.prisma.memberBalanceLedger.findMany({ where: { accountId: account.id }, orderBy: { createdAt: 'desc' }, take: 20 });
    return { accountId: account.id, status: account.status, balanceFen: account.currentBalanceFen, version: account.version, asOf: account.updatedAt, ledger };
  }

  private parseOnlineLedgerQuery(query: any, includePagination: boolean) {
    const page = Number(query.page || 1);
    const pageSize = Number(query.pageSize || 20);
    if (includePagination && (!Number.isInteger(page) || page < 1)) throw new BadRequestException('页码必须为正整数');
    if (includePagination && (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)) throw new BadRequestException('每页条数须为1至100的整数');
    const member = String(query.member || '').trim();
    if (member.length > 80) throw new BadRequestException('会员查询内容不能超过80个字符');
    const type = String(query.type || '').trim();
    const types = ['opening', 'recharge', 'bonus', 'spend', 'refund', 'grant', 'adjust', 'reversal'];
    if (type && !types.includes(type)) throw new BadRequestException('余额变动类型无效');
    const parseDate = (value: string | undefined, endOfDay: boolean) => {
      if (!value) return null;
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
      const [year, month, day] = dateOnly ? value.split('-').map(Number) : [];
      if (dateOnly) {
        const calendarDate = new Date(Date.UTC(year, month - 1, day));
        if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) throw new BadRequestException('时间范围格式无效');
      }
      const date = new Date(dateOnly ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+08:00` : value);
      if (Number.isNaN(date.getTime())) throw new BadRequestException('时间范围格式无效');
      return date;
    };
    const startAt = parseDate(query.startAt, false);
    const endAt = parseDate(query.endAt, true);
    if (startAt && endAt && startAt > endAt) throw new BadRequestException('开始时间不能晚于结束时间');
    const status = String(query.status || 'posted').trim();
    if (!['posted', 'reversed'].includes(status)) throw new BadRequestException('流水状态无效');
    const storeId = String(query.storeId || '').trim();
    if (storeId) throw new BadRequestException('暂不支持指定门店查询，仅返回当前门店数据');
    const where: any = {
      account: { links: { some: {
        identityType: 'user', status: 'active', userId: { not: null },
        ...(member ? { user: { OR: [{ id: member }, { nickname: { contains: member } }, { phone: { contains: member } }] } } : {}),
      } } },
      status,
      ...(type ? { type } : {}),
      ...(startAt || endAt ? { createdAt: { ...(startAt ? { gte: startAt } : {}), ...(endAt ? { lte: endAt } : {}) } } : {}),
    };
    return { page, pageSize, where, status };
  }

  private onlineLedgerUserInclude() {
    return { account: { select: { links: { where: { identityType: 'user', status: 'active', userId: { not: null } }, select: { user: { select: { id: true, nickname: true, phone: true } } } } } } };
  }

  private onlineLedgerItem(row: any) {
    const user = row.account.links.find((link: any) => link.user)?.user;
    return { id: row.id, userId: user?.id || '', nickname: user?.nickname || '', phone: user?.phone || '', type: row.type,
      status: row.status, deltaFen: row.deltaFen, balanceBeforeFen: row.balanceAfterFen - row.deltaFen,
      balanceAfterFen: row.balanceAfterFen, sourceType: row.sourceType || '', sourceId: row.sourceId || '',
      channel: row.channel || '', operatorId: row.operatorId || '', note: row.note || '', createdAt: row.createdAt };
  }

  /** Staff read-only query for online User accounts; never joins offline profiles by phone. */
  async listOnlineLedger(query: { member?: string; startAt?: string; endAt?: string; type?: string; status?: string; storeId?: string; page?: string; pageSize?: string }) {
    const parsed = this.parseOnlineLedgerQuery(query, true);
    const { page, pageSize, where } = parsed;
    if (!this.prisma.enabled) return { items: [], total: 0, page, pageSize, totalPages: 0 };
    const [total, rows] = await Promise.all([
      this.prisma.memberBalanceLedger.count({ where }),
      this.prisma.memberBalanceLedger.findMany({ where, include: this.onlineLedgerUserInclude(), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    const orderIds = [...new Set(rows.filter((row: any) => ['order_spend', 'order_refund'].includes(row.sourceType) && row.sourceId).map((row: any) => row.sourceId))];
    const operatorIds = [...new Set(rows.map((row: any) => row.operatorId).filter((id: string | null) => id && id !== 'key'))];
    const [orders, staff] = await Promise.all([
      orderIds.length ? this.prisma.washOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNo: true } }) : [],
      operatorIds.length ? this.prisma.staffMember.findMany({ where: { userId: { in: operatorIds } }, select: { userId: true, name: true } }) : [],
    ]);
    const orderMap = new Map<string, any>(orders.map((order: any): [string, any] => [order.id, order]));
    const staffMap = new Map<string, string>(staff.map((member: any): [string, string] => [member.userId, member.name]));
    const items = rows.map((row: any) => ({ ...this.onlineLedgerItem(row), userId: this.onlineLedgerItem(row).userId || null,
      nickname: this.onlineLedgerItem(row).nickname || null, phone: this.onlineLedgerItem(row).phone || null,
      orderId: row.sourceId ? orderMap.get(row.sourceId)?.id || null : null, orderNo: row.sourceId ? orderMap.get(row.sourceId)?.orderNo || null : null,
      operatorName: row.operatorId === 'key' ? '门店后台' : staffMap.get(row.operatorId) || row.operatorId || '系统',
      originalLedgerId: row.originalLedgerId }));
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async onlineLedgerReport(query: any) {
    const parsed = this.parseOnlineLedgerQuery(query, true);
    const { page, pageSize, where, status } = parsed;
    if (!this.prisma.enabled) return { summary: { count: 0, rechargeFen: 0, spendFen: 0, refundFen: 0, netDeltaFen: 0, status }, items: [], total: 0, page, pageSize, totalPages: 0, storeScope: 'current_store' };
    const [aggregate, rows] = await Promise.all([
      this.prisma.memberBalanceLedger.aggregate({ where, _count: { _all: true }, _sum: { deltaFen: true } }),
      this.prisma.memberBalanceLedger.findMany({ where, include: this.onlineLedgerUserInclude(), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    const categoryTotals = await Promise.all(['recharge', 'spend', 'refund'].map(async type => {
      if (where.type && where.type !== type) return 0;
      const result = await this.prisma.memberBalanceLedger.aggregate({ where: { ...where, type }, _sum: { deltaFen: true } });
      return result._sum.deltaFen || 0;
    }));
    const total = aggregate._count._all;
    return { summary: { count: total, rechargeFen: categoryTotals[0], spendFen: Math.abs(categoryTotals[1]), refundFen: categoryTotals[2], netDeltaFen: aggregate._sum.deltaFen || 0, status }, items: rows.map((row: any) => this.onlineLedgerItem(row)), total, page, pageSize, totalPages: Math.ceil(total / pageSize), storeScope: 'current_store' };
  }

  async onlineLedgerCsv(query: any) {
    const parsed = this.parseOnlineLedgerQuery(query, false);
    const fields = ['会员ID', '昵称', '手机号', '类型', '变动金额(分)', '变动前余额(分)', '变动后余额(分)', '状态', '来源类型', '来源ID', '渠道', '操作人', '备注', '时间'];
    if (!this.prisma.enabled) return `\uFEFF${fields.map(field => `"${field}"`).join(',')}`;
    const where = parsed.where;
    const rows = await this.prisma.memberBalanceLedger.findMany({ where, include: this.onlineLedgerUserInclude(), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 10001 });
    if (rows.length > 10000) throw new BadRequestException('当前筛选结果超过10000条，请缩小筛选范围后导出');
    const safe = (value: any) => {
      if (typeof value === 'number' && Number.isFinite(value)) return String(value);
      let text = String(value ?? '');
      if (/^[\s\t]*[=+@-]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const time = (value: any) => {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date(value));
      const part = (type: string) => parts.find(item => item.type === type)?.value || '';
      return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')} 中国标准时间(UTC+08:00)`;
    };
    const lines = [fields.map(safe).join(','), ...rows.map((source: any) => { const row = this.onlineLedgerItem(source); return [row.userId, row.nickname, row.phone, row.type, row.deltaFen, row.balanceBeforeFen, row.balanceAfterFen, row.status, row.sourceType, row.sourceId, row.channel, row.operatorId, row.note, time(row.createdAt)].map(safe).join(','); })];
    return `\uFEFF${lines.join('\r\n')}`;
  }

  /** Read legacy account-link state without creating accounts or inferring identity from phone. */
  async getLinkStatus(userId: string) {
    if (!this.prisma.enabled) {
      return { linked: false, bindingAvailable: false, status: 'unavailable', message: '身份关联状态暂不可查询' };
    }
    const link = await this.prisma.memberAccountLink.findFirst({
      where: { userId, status: 'active' },
      select: { accountId: true, customerProfileId: true, verifiedAt: true, verificationMethod: true },
    });
    if (!link) {
      return {
        linked: false,
        bindingAvailable: false,
        status: 'unlinked',
        message: '线下会员关联暂未开放，需先完成手机号所有权验证',
      };
    }
    return {
      linked: true,
      bindingAvailable: false,
      status: 'linked',
      verifiedAt: link.verifiedAt,
      verificationMethod: link.verificationMethod,
    };
  }

  async startLink(userId: string, profileId: string, method: string, verifiedPhone?: string): Promise<never> {
    // TODO: inject a trusted platform proof verifier before enabling any account merge.
    throw new BadRequestException('身份绑定暂不可用：尚未配置服务端手机号所有权验证');
  }

  private async startLinkVerified(userId: string, profileId: string, method: string, verifiedPhone?: string) {
    if (!this.prisma.enabled) throw new BadRequestException('身份关联需要数据库');
    if (!['wechat_phone_verified', 'sms_otp_verified'].includes(method) || !verifiedPhone) throw new BadRequestException('必须先完成可验证的手机号所有权验证');
    return this.prisma.$transaction(async (tx: any) => {
      const [user, profile, userLink, profileLink] = await Promise.all([
        tx.user.findUnique({ where: { id: userId } }),
        tx.customerProfile.findUnique({ where: { id: profileId } }),
        tx.memberAccountLink.findFirst({ where: { userId, status: 'active' } }),
        tx.memberAccountLink.findFirst({ where: { customerProfileId: profileId, status: 'active' } }),
      ]);
      if (!user || !profile) throw new NotFoundException('身份不存在');
      const normalized = String(verifiedPhone).replace(/[\\s-]/g, '');
      if (normalized !== profile.phoneNormalized) throw new BadRequestException('验证手机号与顾客档案不匹配');
      if (profile.status !== 'active') throw new BadRequestException('顾客档案已停用');
      if (userLink && profileLink && userLink.accountId === profileLink.accountId) return { linked: true, accountId: userLink.accountId, idempotent: true };
      if (userLink || profileLink) throw new ConflictException('身份已关联其他会员账户，需门店人工核验');
      const cards = await tx.storedCard.findMany({ where: { userId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
      const opening = cards.filter((c: any) => c.status === 'active').reduce((s: number, c: any) => s + c.balanceFen, 0);
      const account = await tx.memberAccount.create({ data: { currentBalanceFen: opening } });
      const now = new Date();
      await tx.memberAccountLink.createMany({ data: [
        { accountId: account.id, identityType: 'user', userId, status: 'active', verifiedAt: now, verificationMethod: method },
        { accountId: account.id, identityType: 'customer_profile', customerProfileId: profileId, status: 'active', verifiedAt: now, verificationMethod: method },
      ] });
      await tx.storedCard.updateMany({ where: { userId, accountId: null }, data: { accountId: account.id } });
      await tx.storedRecharge.updateMany({ where: { userId, accountId: null }, data: { accountId: account.id } });
      if (opening) await tx.memberBalanceLedger.create({ data: { accountId: account.id, deltaFen: opening, balanceAfterFen: opening, type: 'opening', idempotencyKey: `opening:link:${userId}:${profileId}`, sourceType: 'legacy_user_cards', sourceId: userId, note: '绑定时并入该微信用户既有活动卡余额' } });
      await tx.memberAccountAudit.create({ data: { accountId: account.id, action: 'link', identityType: 'customer_profile+user', identityId: `${profileId}:${userId}`, operatorId: userId, reason: '用户主动绑定且已验证手机号', metadata: { method } } });
      return { linked: true, accountId: account.id, balanceFen: opening };
    });
  }

  async getStaffProfile(profileId: string) {
    if (!this.prisma.enabled) return { account: null, message: '数据库未启用' };
    const profile = await this.prisma.customerProfile.findUnique({ where: { id: profileId } });
    if (!profile) throw new NotFoundException('顾客档案不存在');
    const link = await this.prisma.memberAccountLink.findFirst({ where: { customerProfileId: profileId, status: 'active' }, include: { account: true } });
    if (!link) return { profileId, account: null, status: 'unopened' };
    const [ledger, links] = await Promise.all([
      this.prisma.memberBalanceLedger.findMany({ where: { accountId: link.accountId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.memberAccountLink.findMany({ where: { accountId: link.accountId, status: 'active' }, select: { identityType: true, userId: true, customerProfileId: true, verifiedAt: true, verificationMethod: true } }),
    ]);
    return { profileId, profileStatus: profile.status, account: link.account, links, ledger };
  }

  /** Staff read-only ledger for one CustomerProfile account; never resolves users by phone. */
  async listOfflineLedger(profileId: string, query: any = {}) {
    const page = Number(query.page || 1);
    const pageSize = Number(query.pageSize || 10);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || ![10, 20, 50].includes(pageSize)) {
      throw new BadRequestException('余额流水分页参数无效');
    }
    if (!this.prisma.enabled) return { items: [], total: 0, page, pageSize, totalPages: 0, status: 'unavailable' };
    const profile = await this.prisma.customerProfile.findUnique({ where: { id: profileId }, select: { id: true } });
    if (!profile) throw new NotFoundException('顾客档案不存在');
    const link = await this.prisma.memberAccountLink.findFirst({
      where: { customerProfileId: profileId, identityType: 'customer_profile', status: 'active' },
      select: { accountId: true },
    });
    if (!link) return { items: [], total: 0, page, pageSize, totalPages: 0, status: 'unopened' };
    const where: any = { accountId: link.accountId, status: 'posted' };
    if (query.type) where.type = String(query.type);
    const [total, rows] = await Promise.all([
      this.prisma.memberBalanceLedger.count({ where }),
      this.prisma.memberBalanceLedger.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize, take: pageSize,
      }),
    ]);
    const orderIds = [...new Set(rows.filter((row: any) => ['order_spend', 'order_refund'].includes(row.sourceType) && row.sourceId).map((row: any) => row.sourceId))];
    const operatorIds = [...new Set(rows.map((row: any) => row.operatorId).filter((id: string | null) => id && id !== 'key'))];
    const [orders, staff] = await Promise.all([
      orderIds.length ? this.prisma.washOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNo: true } }) : [],
      operatorIds.length ? this.prisma.staffMember.findMany({ where: { userId: { in: operatorIds } }, select: { userId: true, name: true } }) : [],
    ]);
    const orderMap = new Map<string, any>(orders.map((order: any): [string, any] => [order.id, order]));
    const staffMap = new Map<string, string>(staff.map((member: any): [string, string] => [member.userId, member.name]));
    const items = rows.map((row: any) => ({
      id: row.id, profileId, type: row.type, status: row.status, deltaFen: row.deltaFen,
      balanceBeforeFen: row.balanceAfterFen - row.deltaFen, balanceAfterFen: row.balanceAfterFen,
      sourceType: row.sourceType || '', sourceId: row.sourceId || '', channel: row.channel || '',
      orderId: row.sourceId ? orderMap.get(row.sourceId)?.id || null : null,
      orderNo: row.sourceId ? orderMap.get(row.sourceId)?.orderNo || null : null,
      operatorId: row.operatorId || '',
      operatorName: row.operatorId === 'key' ? '门店后台' : staffMap.get(row.operatorId) || row.operatorId || '系统',
      note: row.note || '', createdAt: row.createdAt, originalLedgerId: row.originalLedgerId,
    }));
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize), status: 'active' };
  }

  /** Resolve only the independent offline-profile account; never infer a WeChat identity from phone. */
  async getStaffBalanceForProfile(profileId: string) {
    if (!this.prisma.enabled) return { profileId, accountId: null, status: 'unavailable', balanceFen: 0 };
    const profile = await this.prisma.customerProfile.findUnique({ where: { id: profileId }, select: { id: true, status: true } });
    if (!profile) throw new NotFoundException('顾客档案不存在');
    if (profile.status !== 'active') return { profileId, accountId: null, status: 'unavailable', balanceFen: 0 };
    const link = await this.prisma.memberAccountLink.findFirst({ where: { customerProfileId: profileId, status: 'active' }, include: { account: true } });
    if (!link) return { profileId, accountId: null, status: 'unopened', balanceFen: 0 };
    return { profileId, accountId: link.accountId, status: link.account.status, balanceFen: link.account.currentBalanceFen, version: link.account.version, asOf: link.account.updatedAt };
  }

  async staffRecharge(profileId: string, amountFen: number, channel: string, note: string, key: string, actor: string) {
    this.assertKey(key);
    if (!Number.isInteger(amountFen) || amountFen <= 0 || amountFen > 500000) throw new BadRequestException('充值金额必须为1至500000分');
    if (!['cash', 'wechat_offline', 'alipay_offline', 'other_offline'].includes(channel)) throw new BadRequestException('充值渠道无效');
    if (!note?.trim()) throw new BadRequestException('请填写实际收款说明');
    if (!this.prisma.enabled) throw new BadRequestException('余额写入需要数据库');
    return this.prisma.$transaction(async (tx: any) => {
      const account = await this.accountForProfile(tx, profileId);
      return this.postDelta(tx, { accountId: account.id, deltaFen: amountFen, type: 'recharge', idempotencyKey: key, sourceType: 'staff_recharge', sourceId: profileId, channel, operatorId: actor, note: note.trim() });
    });
  }

  async refundToAccount(accountId: string, amountFen: number, originalLedgerId: string, reason: string, key: string, actor: string, transaction?: any) {
    this.assertKey(key);
    if (!Number.isInteger(amountFen) || amountFen <= 0) throw new BadRequestException('退款金额非法');
    if (!reason?.trim()) throw new BadRequestException('退款原因必填');
    if (!this.prisma.enabled) throw new BadRequestException('余额退款需要数据库');
    const run = async (tx: any) => {
      const original = await tx.memberBalanceLedger.findUnique({ where: { id: originalLedgerId } });
      if (!original || original.accountId !== accountId || original.type !== 'spend' || original.deltaFen >= 0) throw new BadRequestException('原消费流水不存在或不匹配');
      const priorByKey = await tx.memberBalanceLedger.findUnique({ where: { idempotencyKey: key } });
      if (priorByKey) {
        if (priorByKey.accountId !== accountId || priorByKey.type !== 'refund' || priorByKey.deltaFen !== amountFen || priorByKey.originalLedgerId !== originalLedgerId) throw new ConflictException('幂等键已用于其他退款');
        return priorByKey;
      }
      const priorRefund = await tx.memberBalanceLedger.aggregate({ where: { originalLedgerId, type: 'refund', status: 'posted' }, _sum: { deltaFen: true } });
      const alreadyRefunded = priorRefund._sum.deltaFen || 0;
      if (alreadyRefunded + amountFen > -original.deltaFen) throw new BadRequestException('累计退款不能超过原消费金额');
      const row = await this.postDelta(tx, { accountId, deltaFen: amountFen, type: 'refund', idempotencyKey: key, sourceType: 'member_refund', sourceId: originalLedgerId, originalLedgerId, operatorId: actor, note: reason.trim() });
      await tx.memberAccountAudit.create({ data: { accountId, action: 'refund', operatorId: actor, reason: reason.trim(), metadata: { originalLedgerId, amountFen, ledgerId: row.id } } });
      return row;
    };
    return transaction ? run(transaction) : this.prisma.$transaction(run);
  }

  async adjust(accountId: string, deltaFen: number, reason: string, key: string, actor: string) {
    this.assertKey(key);
    if (!Number.isInteger(deltaFen) || deltaFen === 0 || Math.abs(deltaFen) > 500000) throw new BadRequestException('调整金额须为非零且不超过500000分');
    if (!reason?.trim() || reason.trim().length > 200) throw new BadRequestException('调整原因必填且不超过200字');
    if (!this.prisma.enabled) throw new BadRequestException('余额写入需要数据库');
    return this.prisma.$transaction(async (tx: any) => {
      const row = await this.postDelta(tx, { accountId, deltaFen, type: 'adjust', idempotencyKey: key, sourceType: 'staff_adjustment', sourceId: accountId, operatorId: actor, note: reason.trim() });
      await tx.memberAccountAudit.create({ data: { accountId, action: 'adjustment', operatorId: actor, reason: reason.trim(), metadata: { ledgerId: row.id, deltaFen } } });
      return row;
    });
  }

  async reconcile(actor: string) {
    if (!this.prisma.enabled) throw new BadRequestException('对账需要数据库');
    const accounts = await this.prisma.memberAccount.findMany({ select: { id: true, currentBalanceFen: true, status: true } });
    const diffs: any[] = [];
    for (const account of accounts) {
      const sum = await this.prisma.memberBalanceLedger.aggregate({ where: { accountId: account.id, status: 'posted' }, _sum: { deltaFen: true } });
      const ledgerBalance = sum._sum.deltaFen || 0;
      if (ledgerBalance !== account.currentBalanceFen) diffs.push({ accountId: account.id, accountBalanceFen: account.currentBalanceFen, ledgerBalanceFen: ledgerBalance, differenceFen: account.currentBalanceFen - ledgerBalance });
      const links = await this.prisma.memberAccountLink.findMany({ where: { accountId: account.id, status: 'active' }, select: { identityType: true, userId: true, customerProfileId: true } });
      if (!links.length) diffs.push({ accountId: account.id, type: 'no_active_identity' });
    }
    const run = await this.prisma.memberReconciliationRun.create({ data: { status: diffs.length ? 'has_differences' : 'completed', accountCount: accounts.length, differenceCount: diffs.length, differenceFen: diffs.reduce((s, d) => s + Math.abs(d.differenceFen || 0), 0), completedAt: new Date(), operatorId: actor, detail: diffs as any } });
    return { run, differences: diffs };
  }
}
