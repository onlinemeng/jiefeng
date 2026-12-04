import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerProfilesService } from './customer-profiles.service';

@Injectable()
export class CustomerTagsService {
  private readonly memGroups = new Map<string, any>();
  private readonly memTags = new Map<string, any>();
  private readonly memAssignments = new Map<string, any>();

  constructor(private readonly prisma: PrismaService, private readonly profiles: CustomerProfilesService) {}

  private id(prefix: string) { return `${prefix}-${randomBytes(9).toString('hex')}`; }
  private validateName(value: string, label: string) {
    const name = String(value || '').trim();
    if (!name || name.length > 40) throw new BadRequestException(`${label}名称必填且不超过40字`);
    return name;
  }
  private validateColor(value?: string) {
    const color = value || '#537A68';
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new BadRequestException('颜色格式须为#RRGGBB');
    return color;
  }

  async list(includeDisabled = false) {
    if (this.prisma.enabled) return this.prisma.customerTagGroup.findMany({
      where: includeDisabled ? {} : { status: 'active' },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { tags: { where: includeDisabled ? {} : { status: 'active' }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] } },
    });
    return [...this.memGroups.values()].filter(g => includeDisabled || g.status === 'active')
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map(g => ({ ...g, tags: [...this.memTags.values()].filter(t => t.groupId === g.id && (includeDisabled || t.status === 'active')).sort((a, b) => a.sortOrder - b.sortOrder) }));
  }

  async createGroup(nameValue: string, sortOrder = 0) {
    const name = this.validateName(nameValue, '标签组');
    if (!Number.isInteger(sortOrder)) throw new BadRequestException('排序值必须为整数');
    if (this.prisma.enabled) {
      try { return await this.prisma.customerTagGroup.create({ data: { name, sortOrder } }); }
      catch (e: any) { if (e?.code === 'P2002') throw new ConflictException('标签组名称已存在'); throw e; }
    }
    if ([...this.memGroups.values()].some(g => g.name === name)) throw new ConflictException('标签组名称已存在');
    const row = { id: this.id('tg'), name, sortOrder, status: 'active', tags: [] };
    this.memGroups.set(row.id, row); return row;
  }

  async updateGroup(id: string, input: { name?: string; sortOrder?: number; status?: string }) {
    const data: any = {};
    if (input.name !== undefined) data.name = this.validateName(input.name, '标签组');
    if (input.sortOrder !== undefined) { if (!Number.isInteger(input.sortOrder)) throw new BadRequestException('排序值必须为整数'); data.sortOrder = input.sortOrder; }
    if (input.status !== undefined) { if (!['active', 'disabled'].includes(input.status)) throw new BadRequestException('状态无效'); data.status = input.status; }
    if (!Object.keys(data).length) throw new BadRequestException('没有可更新内容');
    if (this.prisma.enabled) {
      if (data.status === 'active') {
        const disabledTags = await this.prisma.customerTag.count({ where: { groupId: id, status: 'disabled' } });
        if (disabledTags) throw new BadRequestException('该组中存在停用标签，请先逐个启用标签');
      }
      try { return await this.prisma.customerTagGroup.update({ where: { id }, data }); }
      catch (e: any) { if (e?.code === 'P2025') throw new NotFoundException('标签组不存在'); if (e?.code === 'P2002') throw new ConflictException('标签组名称已存在'); throw e; }
    }
    const old = this.memGroups.get(id); if (!old) throw new NotFoundException('标签组不存在');
    if (data.name && [...this.memGroups.values()].some(g => g.id !== id && g.name === data.name)) throw new ConflictException('标签组名称已存在');
    if (data.status === 'active' && [...this.memTags.values()].some(t => t.groupId === id && t.status === 'disabled')) throw new BadRequestException('该组中存在停用标签，请先逐个启用标签');
    const row = { ...old, ...data }; this.memGroups.set(id, row); return row;
  }

  async createTag(groupId: string, input: { name: string; color?: string; sortOrder?: number }) {
    const name = this.validateName(input.name, '标签');
    const color = this.validateColor(input.color);
    const sortOrder = input.sortOrder ?? 0;
    if (!Number.isInteger(sortOrder)) throw new BadRequestException('排序值必须为整数');
    if (this.prisma.enabled) {
      const group = await this.prisma.customerTagGroup.findUnique({ where: { id: groupId } });
      if (!group || group.status !== 'active') throw new NotFoundException('标签组不存在或已停用');
      try { return await this.prisma.customerTag.create({ data: { groupId, name, color, sortOrder } }); }
      catch (e: any) { if (e?.code === 'P2002') throw new ConflictException('该标签组中已有同名标签'); throw e; }
    }
    const group = this.memGroups.get(groupId); if (!group || group.status !== 'active') throw new NotFoundException('标签组不存在或已停用');
    if ([...this.memTags.values()].some(t => t.groupId === groupId && t.name === name)) throw new ConflictException('该标签组中已有同名标签');
    const row = { id: this.id('tag'), groupId, name, color, sortOrder, status: 'active' }; this.memTags.set(row.id, row); return row;
  }

  async updateTag(id: string, input: { name?: string; color?: string; sortOrder?: number; status?: string }) {
    const data: any = {};
    if (input.name !== undefined) data.name = this.validateName(input.name, '标签');
    if (input.color !== undefined) data.color = this.validateColor(input.color);
    if (input.sortOrder !== undefined) { if (!Number.isInteger(input.sortOrder)) throw new BadRequestException('排序值必须为整数'); data.sortOrder = input.sortOrder; }
    if (input.status !== undefined) { if (!['active', 'disabled'].includes(input.status)) throw new BadRequestException('状态无效'); data.status = input.status; }
    if (!Object.keys(data).length) throw new BadRequestException('没有可更新内容');
    if (this.prisma.enabled) {
      if (data.status === 'active') {
        const tag = await this.prisma.customerTag.findUnique({ where: { id }, include: { group: true } });
        if (tag?.group.status !== 'active') throw new BadRequestException('请先启用标签组');
      }
      try { return await this.prisma.customerTag.update({ where: { id }, data }); }
      catch (e: any) { if (e?.code === 'P2025') throw new NotFoundException('标签不存在'); if (e?.code === 'P2002') throw new ConflictException('该标签组中已有同名标签'); throw e; }
    }
    const old = this.memTags.get(id); if (!old) throw new NotFoundException('标签不存在');
    if (data.name && [...this.memTags.values()].some(t => t.id !== id && t.groupId === old.groupId && t.name === data.name)) throw new ConflictException('该标签组中已有同名标签');
    const row = { ...old, ...data }; this.memTags.set(id, row); return row;
  }

  async setProfileTags(profileId: string, tagIds: string[], actor: string) {
    if (!Array.isArray(tagIds) || tagIds.length > 30 || tagIds.some(id => typeof id !== 'string') || new Set(tagIds).size !== tagIds.length) throw new BadRequestException('标签列表无效');
    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx: any) => {
        const profile = await tx.customerProfile.findUnique({ where: { id: profileId }, select: { id: true } });
        if (!profile) throw new NotFoundException('顾客档案不存在');
        const tags = tagIds.length ? await tx.customerTag.findMany({ where: { id: { in: tagIds }, status: 'active', group: { status: 'active' } }, select: { id: true, groupId: true } }) : [];
        if (tags.length !== tagIds.length) throw new BadRequestException('所选标签中包含不存在或已停用项');
        if (new Set(tags.map((tag: any) => tag.groupId)).size !== tags.length) throw new BadRequestException('同一标签组只能选择一个标签');
        await tx.customerTagAssignment.deleteMany({ where: { customerProfileId: profileId, tag: { status: 'active' } } });
        if (tagIds.length) await tx.customerTagAssignment.createMany({ data: tagIds.map(tagId => ({ tagId, customerProfileId: profileId, assignedBy: actor })) });
        return tx.customerTagAssignment.findMany({ where: { customerProfileId: profileId }, include: { tag: { include: { group: true } } }, orderBy: { createdAt: 'asc' } });
      });
    }
    const tags = tagIds.map(id => this.memTags.get(id));
    if (tags.some(t => !t || t.status !== 'active' || this.memGroups.get(t.groupId)?.status !== 'active')) throw new BadRequestException('所选标签中包含不存在或已停用项');
    if (new Set(tags.map(t => t.groupId)).size !== tags.length) throw new BadRequestException('同一标签组只能选择一个标签');
    for (const [id, row] of this.memAssignments) if (row.customerProfileId === profileId && this.memTags.get(row.tagId)?.status === 'active') this.memAssignments.delete(id);
    for (const tagId of tagIds) { const id = this.id('assign'); this.memAssignments.set(id, { id, tagId, customerProfileId: profileId, assignedBy: actor }); }
    return this.getProfileTags(profileId);
  }

  async getProfileTags(profileId: string) {
    if (this.prisma.enabled) return this.prisma.customerTagAssignment.findMany({ where: { customerProfileId: profileId, tag: { status: 'active' } }, include: { tag: { include: { group: true } } }, orderBy: { createdAt: 'asc' } });
    return [...this.memAssignments.values()].filter(a => a.customerProfileId === profileId).map(a => { const tag = this.memTags.get(a.tagId); return { ...a, tag: tag ? { ...tag, group: this.memGroups.get(tag.groupId) } : null }; });
  }

  async searchProfiles(query: string, tagId?: string, status?: string, rawSegment?: string) {
    const q = String(query || '').trim();
    if (status && !['active', 'disabled'].includes(status)) throw new BadRequestException('档案状态无效');
    const segment = String(rawSegment || '').trim() === 'all' ? '' : String(rawSegment || '').trim();
    if (segment && !['stored', 'regular'].includes(segment)) throw new BadRequestException('用户分群无效');
    if (q.length > 80) throw new BadRequestException('查询内容不能超过80个字符');
    if (q.length === 1 && !tagId && !status && !segment) throw new BadRequestException('请输入 2–80 个字符');
    if (!this.prisma.enabled) {
      const result = await this.profiles.search(q, tagId, true);
      const profiles = result.profiles.map((profile: any) => ({
        ...profile,
        balanceFen: Number(profile.balanceFen || 0),
        orderCount: Number(profile.orderCount || 0),
        identityType: Number(profile.balanceFen || 0) > 0 ? 'stored' : 'regular',
        tags: [...this.memAssignments.values()].filter(a => {
          const tag = this.memTags.get(a.tagId);
          const group = tag && this.memGroups.get(tag.groupId);
          return a.customerProfileId === profile.id && tag?.status === 'active' && group?.status === 'active' && (!tagId || a.tagId === tagId);
        }).map(a => ({ ...a, tag: this.memTags.get(a.tagId) })),
      })).filter((profile: any) => (!tagId || profile.tags.length > 0) && (!status || profile.status === status) && (!segment || profile.identityType === segment));
      return { profiles, total: profiles.length };
    }
    const normalized = q.replace(/[\s-]/g, '');
    const where: any = {
      status: { not: 'merged' },
      AND: [
        ...(q ? [{ OR: [{ phoneNormalized: { contains: normalized } }, { name: { contains: q } }, { memberNo: { contains: q } }] }] : []),
        ...(tagId ? [{ tags: { some: { tagId, tag: { status: 'active', group: { status: 'active' } } } } }] : []),
        ...(status ? [{ status }] : []),
        ...(segment === 'stored' ? [{ memberAccountLinks: { some: { identityType: 'customer_profile', status: 'active', account: { currentBalanceFen: { gt: 0 } } } } }] : []),
        ...(segment === 'regular' ? [{ NOT: { memberAccountLinks: { some: { identityType: 'customer_profile', status: 'active', account: { currentBalanceFen: { gt: 0 } } } } } }] : []),
      ],
    };
    const [totalCount, rawProfiles] = await Promise.all([
      typeof this.prisma.customerProfile?.count === 'function' ? this.prisma.customerProfile.count({ where }) : Promise.resolve(0),
      this.prisma.customerProfile.findMany({
        where,
        include: { tags: { where: { tag: { status: 'active' } }, include: { tag: { include: { group: true } } } } },
        orderBy: { updatedAt: 'desc' }, take: 50,
      }),
    ]);
    const ids = rawProfiles.map((p: any) => p.id);
    const [links, orderCounts] = ids.length ? await Promise.all([
      typeof this.prisma.memberAccountLink?.findMany === 'function'
        ? this.prisma.memberAccountLink.findMany({ where: { customerProfileId: { in: ids }, identityType: 'customer_profile', status: 'active' }, include: { account: { select: { currentBalanceFen: true } } } })
        : [],
      typeof this.prisma.washOrder?.groupBy === 'function'
        ? this.prisma.washOrder.groupBy({ by: ['customerProfileId'], where: { customerProfileId: { in: ids } }, _count: { _all: true } })
        : [],
    ]) : [[], []];
    const balMap = new Map<string, number>((links || []).filter((l: any) => l.customerProfileId).map((l: any) => [l.customerProfileId, l.account?.currentBalanceFen || 0]));
    const ordMap = new Map<string, number>((orderCounts || []).filter((o: any) => o.customerProfileId).map((o: any) => [o.customerProfileId, o._count?._all || 0]));
    const profiles = rawProfiles.map((p: any) => {
      const balanceFen = balMap.get(p.id) || 0;
      const orderCount = ordMap.get(p.id) || 0;
      return {
        ...p,
        balanceFen,
        orderCount,
        identityType: balanceFen > 0 ? 'stored' : 'regular',
      };
    });
    return { profiles, total: totalCount || profiles.length };
  }
}
