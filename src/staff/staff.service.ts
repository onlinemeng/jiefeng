import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * 店员白名单（双模：Prisma / 内存）。
 * 授权由门店密钥持有者在 Web 工作台操作；店员凭本人微信登录态访问 /api/staff/*。
 */
@Injectable()
export class StaffService {
  private readonly mem = new Map<string, any>(); // userId -> member
  private memSeq = 0;

  constructor(private readonly prisma: PrismaService) {}

  /** 是否为在职店员（守卫用） */
  async findActive(userId: string) {
    if (this.prisma.enabled) {
      return this.prisma.staffMember.findFirst({ where: { userId, status: 'active' } });
    }
    const m = this.mem.get(userId);
    return m && m.status === 'active' ? m : null;
  }

  /** 店员身份卡（小程序「我的」入口与工作台首页展示用） */
  async profile(userId: string) {
    const m = await this.findActive(userId);
    if (!m) throw new NotFoundException('非店员账号');
    return { userId: m.userId, name: m.name, since: this.iso(m.createdAt) };
  }

  async list() {
    const rows = this.prisma.enabled
      ? await this.prisma.staffMember.findMany({ orderBy: { createdAt: 'desc' }, take: 100 })
      : [...this.mem.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return rows.map((m: any) => this.toDto(m));
  }

  /** 授权店员：同一用户重复授权视为改名/恢复在职（幂等） */
  async grant(userId: string, name: string) {
    if (!userId) throw new BadRequestException('缺少用户ID');
    if (!name || !name.trim()) throw new BadRequestException('请填写店员姓名');
    const trimmed = name.trim().slice(0, 20);
    if (this.prisma.enabled) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('用户不存在（请确认该用户已登录过小程序）');
      const m = await this.staffMemberUpsert(userId, trimmed);
      return this.toDto(m);
    }
    const exist = this.mem.get(userId);
    if (exist) {
      exist.name = trimmed;
      exist.status = 'active';
      return this.toDto(exist);
    }
    this.memSeq += 1;
    const m = { id: `sm-${this.memSeq}`, userId, name: trimmed, status: 'active', createdAt: new Date().toISOString() };
    this.mem.set(userId, m);
    return this.toDto(m);
  }

  private async staffMemberUpsert(userId: string, name: string) {
    const exist = await this.prisma.staffMember.findUnique({ where: { userId } });
    if (exist) {
      return this.prisma.staffMember.update({ where: { userId }, data: { name, status: 'active' } });
    }
    return this.prisma.staffMember.create({ data: { userId, name } });
  }

  /** 停用/恢复：停用立即失去店员权限（守卫实时查库） */
  async setStatus(id: string, status: string) {
    if (!['active', 'disabled'].includes(status)) throw new BadRequestException('非法状态');
    if (this.prisma.enabled) {
      const exist = await this.prisma.staffMember.findUnique({ where: { id } });
      if (!exist) throw new NotFoundException('店员记录不存在');
      return this.toDto(await this.prisma.staffMember.update({ where: { id }, data: { status } }));
    }
    const m = [...this.mem.values()].find((x) => x.id === id);
    if (!m) throw new NotFoundException('店员记录不存在');
    m.status = status;
    return this.toDto(m);
  }

  private iso(v: any) {
    return v instanceof Date ? v.toISOString() : v;
  }

  private toDto(m: any) {
    return { id: m.id, userId: m.userId, name: m.name, status: m.status, createdAt: this.iso(m.createdAt) };
  }
}
