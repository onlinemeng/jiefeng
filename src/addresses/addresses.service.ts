import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddressDto } from './address.dto';

@Injectable()
export class AddressesService {
  /** 内存模式地址存储（仅未配置 DATABASE_URL 时） */
  private readonly mem = new Map<string, any>();
  private memSeq = 0;

  constructor(private readonly prisma: PrismaService) {}

  async list(uid: string) {
    if (this.prisma.enabled) {
      return this.prisma.address.findMany({
        where: { userId: uid },
        orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
      });
    }
    return [...this.mem.values()]
      .filter((a) => a.userId === uid)
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.id.localeCompare(b.id));
  }

  async create(uid: string, dto: AddressDto) {
    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx) => {
        if (dto.isDefault) {
          await tx.address.updateMany({ where: { userId: uid }, data: { isDefault: false } });
        }
        // 首个地址自动设为默认
        const count = await tx.address.count({ where: { userId: uid } });
        return tx.address.create({
          data: { ...dto, userId: uid, isDefault: dto.isDefault || count === 0 },
        });
      });
    }
    if (dto.isDefault) {
      for (const a of this.mem.values()) if (a.userId === uid) a.isDefault = false;
    }
    const isFirst = ![...this.mem.values()].some((a) => a.userId === uid);
    this.memSeq += 1;
    const addr = { id: `addr-${this.memSeq}`, userId: uid, ...dto, isDefault: dto.isDefault || isFirst };
    this.mem.set(addr.id, addr);
    return addr;
  }

  async update(uid: string, id: string, dto: AddressDto) {
    const addr = await this.getOwned(uid, id);
    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx) => {
        if (dto.isDefault) {
          await tx.address.updateMany({ where: { userId: uid }, data: { isDefault: false } });
        }
        return tx.address.update({ where: { id: addr.id }, data: dto });
      });
    }
    if (dto.isDefault) {
      for (const a of this.mem.values()) if (a.userId === uid) a.isDefault = false;
    }
    Object.assign(addr, dto);
    return addr;
  }

  async remove(uid: string, id: string) {
    const addr = await this.getOwned(uid, id);
    if (this.prisma.enabled) {
      await this.prisma.address.delete({ where: { id: addr.id } });
      return { ok: true };
    }
    this.mem.delete(addr.id);
    return { ok: true };
  }

  /** 供订单等内部模块使用：取本人地址（不存在/非本人会抛异常） */
  async getOwned(uid: string, id: string) {
    const addr = this.prisma.enabled
      ? await this.prisma.address.findUnique({ where: { id } })
      : this.mem.get(id) ?? null;
    if (!addr) throw new NotFoundException('地址不存在');
    if (addr.userId !== uid) throw new ForbiddenException('无权操作该地址');
    return addr;
  }
}
