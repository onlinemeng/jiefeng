import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerProfileDto, UpdateCustomerProfileDto } from './customer-profile.dto';

@Injectable()
export class CustomerProfilesService {
  private readonly mem = new Map<string, any>();

  constructor(private readonly prisma: PrismaService) {}

  private normalizePhone(phone: string) { return String(phone || '').replace(/[\s-]/g, ''); }
  private memberNo() { return `JF${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`; }
  private present(row: any) {
    return {
      ...row,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
      updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
    };
  }

  async findById(id: string) {
    const row = this.prisma.enabled
      ? await this.prisma.customerProfile.findUnique({ where: { id } })
      : this.mem.get(id) ?? null;
    return row ? this.present(row) : null;
  }

  async search(query: string, tagId?: string, allowEmpty = false) {
    const q = String(query || '').trim();
    if ((!tagId && !allowEmpty && q.length < 2) || q.length > 80) throw new BadRequestException(tagId ? '查询内容不能超过80个字符' : '请输入 2–80 个字符');
    const normalized = this.normalizePhone(q);
    let profiles: any[];
    if (this.prisma.enabled) {
      profiles = await this.prisma.customerProfile.findMany({
        where: {
          status: { not: 'merged' },
          AND: [
            ...(q ? [{ OR: [{ phoneNormalized: { contains: normalized } }, { name: { contains: q } }, { memberNo: { contains: q } }] }] : []),
            ...(tagId ? [{ tags: { some: { tagId, tag: { status: 'active', group: { status: 'active' } } } } }] : []),
          ],
        },
        include: { tags: { where: { tag: { status: 'active' } }, include: { tag: { include: { group: true } } } } },
        orderBy: { updatedAt: 'desc' }, take: 50,
      });
    } else {
      profiles = [...this.mem.values()].filter(p => p.status !== 'merged' && (String(p.phoneNormalized).includes(normalized) || [p.name, p.memberNo].some(v => String(v || '').toLowerCase().includes(q.toLowerCase())))).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 50);
    }
    return { profiles: profiles.map(p => this.present(p)), total: profiles.length };
  }

  async create(dto: CreateCustomerProfileDto, actor: string, source: string) {
    if (!dto.consentConfirmed) throw new BadRequestException('请确认顾客已知晓并同意提供手机号用于门店会员档案');
    const name = String(dto.name || '').trim();
    if (!name) throw new BadRequestException('请填写顾客称呼');
    const phone = this.normalizePhone(dto.phone);
    if (!/^1\d{10}$/.test(phone)) throw new BadRequestException('请输入有效的 11 位手机号');
    const duplicate = this.prisma.enabled
      ? await this.prisma.customerProfile.findUnique({ where: { phoneNormalized: phone } })
      : [...this.mem.values()].find(p => p.phoneNormalized === phone);
    if (duplicate) throw new ConflictException({ message: '该手机号已有线下顾客档案，请先查询并维护现有档案', profile: this.present(duplicate) });
    const row = {
      memberNo: this.memberNo(), name, phone, phoneNormalized: phone,
      address: dto.address?.trim() || null, note: dto.note?.trim() || null, status: 'active', source,
      createdBy: actor, updatedBy: actor,
      consentConfirmedAt: new Date(), consentConfirmedBy: actor,
    };
    try {
      if (this.prisma.enabled) return this.present(await this.prisma.customerProfile.create({ data: row }));
      if ([...this.mem.values()].some(p => p.phoneNormalized === phone)) throw new ConflictException('该手机号已有线下顾客档案，请先查询并维护现有档案');
      const id = `cp-${randomBytes(8).toString('hex')}`;
      const now = new Date().toISOString();
      const saved = { id, ...row, createdAt: now, updatedAt: now };
      this.mem.set(id, saved);
      return this.present(saved);
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('该手机号或会员编号已存在，请重新查询后操作');
      throw e;
    }
  }

  async update(id: string, dto: UpdateCustomerProfileDto, actor: string) {
    const previous = this.prisma.enabled ? await this.prisma.customerProfile.findUnique({ where: { id } }) : this.mem.get(id);
    if (!previous || previous.status === 'merged') throw new NotFoundException('顾客档案不存在');
    const data: any = { updatedBy: actor };
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name) throw new BadRequestException('请填写顾客称呼');
      data.name = name;
    }
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.note !== undefined) data.note = dto.note.trim() || null;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.phone !== undefined) {
      const phone = this.normalizePhone(dto.phone);
      if (!/^1\d{10}$/.test(phone)) throw new BadRequestException('请输入有效的 11 位手机号');
      const duplicate = this.prisma.enabled
        ? await this.prisma.customerProfile.findFirst({ where: { phoneNormalized: phone, id: { not: id }, status: { not: 'merged' } } })
        : [...this.mem.values()].find(p => p.id !== id && p.status !== 'merged' && p.phoneNormalized === phone);
      if (duplicate) throw new ConflictException({ message: '该手机号已关联其他线下顾客档案', profile: this.present(duplicate) });
      data.phone = phone; data.phoneNormalized = phone;
    }
    try {
      if (this.prisma.enabled) return this.present(await this.prisma.customerProfile.update({ where: { id }, data }));
      if (data.phoneNormalized && [...this.mem.values()].some(p => p.id !== id && p.phoneNormalized === data.phoneNormalized)) throw new ConflictException('该手机号已关联其他线下顾客档案');
      const updated = { ...previous, ...data, updatedAt: new Date().toISOString() };
      this.mem.set(id, updated);
      return this.present(updated);
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('该手机号已关联其他线下顾客档案');
      throw e;
    }
  }
}
