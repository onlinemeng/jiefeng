import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

/**
 * 外部平台券（美团/抖音）人工核销登记，P0 为人工模式：
 * 店员登记券码（原文不落库：打码展示 + sha256 防重）→ 去平台商户端人工核销
 * → 回本系统标记 verified/rejected（可关联洗护订单）→ 异常备注原因、可人工纠正。
 */
@Injectable()
export class ExternalCouponsService {
  /** 内存模式存储（仅未配置 DATABASE_URL 时） */
  private readonly mem = new Map<string, any>();
  private memSeq = 0;

  /** 状态机：pending 可核销/拒绝/标记异常；exception 可人工纠正；verified/rejected 终态 */
  private static readonly TRANSITIONS: Record<string, string[]> = {
    pending: ['verified', 'rejected', 'exception'],
    exception: ['verified', 'rejected', 'pending'],
    verified: [],
    rejected: [],
  };

  constructor(private readonly prisma: PrismaService) {}

  /** 登记券码：原文只用于打码与哈希，不存储 */
  async register(dto: { platform: string; code: string; staffName?: string }) {
    const hash = this.hashCode(dto.code);
    if (await this.findByHash(hash)) {
      throw new BadRequestException('该券码已登记过，请勿重复录入');
    }
    const masked = this.mask(dto.code);

    if (this.prisma.enabled) {
      const row = await this.prisma.externalCoupon.create({
        data: {
          platform: dto.platform,
          codeMasked: masked,
          codeHash: hash,
          staffId: dto.staffName ?? null,
        },
      });
      return this.toDto(row);
    }
    this.memSeq += 1;
    const row = {
      id: `ec-${this.memSeq}`,
      platform: dto.platform,
      codeMasked: masked,
      codeHash: hash,
      status: 'pending',
      verifyType: 'manual',
      staffId: dto.staffName ?? null,
      reviewStaffId: null,
      orderId: null,
      exceptionReason: null,
      createdAt: new Date().toISOString(),
      verifiedAt: null,
    };
    this.mem.set(row.id, row);
    return this.toDto(row);
  }

  /** 列表：默认待处理在前，可按状态过滤 */
  async list(status?: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.externalCoupon.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return this.sortRows(rows.map((r) => this.toDto(r)));
    }
    return this.sortRows(
      [...this.mem.values()]
        .filter((r) => !status || r.status === status)
        .map((r) => this.toDto(r)),
    );
  }

  async get(id: string) {
    const row = await this.getRaw(id);
    if (!row) throw new NotFoundException('登记记录不存在');
    return this.toDto(row);
  }

  /** 仅供财务服务在无数据库内存模式下统计外部券核销情况。 */
  listForFinance() {
    return [...this.mem.values()].map((r) => ({ ...r }));
  }

  /**
   * 核销结果登记：result = verified / rejected。
   * verified 可关联洗护订单；重复登记同一结果幂等返回当前态。
   */
  async verify(
    id: string,
    result: 'verified' | 'rejected',
    opts: { staffName?: string; orderId?: string },
  ) {
    const row = await this.getRaw(id);
    if (!row) throw new NotFoundException('登记记录不存在');
    if (row.status === result) return this.toDto(row); // 幂等
    this.checkTransition(row.status, result);

    if (result === 'verified' && opts.orderId) {
      await this.checkOrderExists(opts.orderId);
    }

    const patch = {
      status: result,
      reviewStaffId: opts.staffName ?? null,
      orderId: result === 'verified' ? opts.orderId ?? row.orderId ?? null : row.orderId,
      verifiedAt: new Date(),
      exceptionReason: null,
    };
    return this.applyPatch(row, patch);
  }

  /** 标记异常（附原因） */
  async markException(id: string, reason: string, staffName?: string) {
    const row = await this.getRaw(id);
    if (!row) throw new NotFoundException('登记记录不存在');
    this.checkTransition(row.status, 'exception');
    return this.applyPatch(row, {
      status: 'exception',
      exceptionReason: reason,
      reviewStaffId: staffName ?? null,
    });
  }

  /** 异常纠正回待处理 */
  async reopen(id: string, staffName?: string) {
    const row = await this.getRaw(id);
    if (!row) throw new NotFoundException('登记记录不存在');
    this.checkTransition(row.status, 'pending');
    return this.applyPatch(row, {
      status: 'pending',
      exceptionReason: null,
      reviewStaffId: staffName ?? null,
    });
  }

  private checkTransition(from: string, to: string) {
    const allowed = ExternalCouponsService.TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(
        `「${STATUS_TEXT[from] || from}」不能流转到「${STATUS_TEXT[to] || to}」`,
      );
    }
  }

  private async applyPatch(row: any, patch: any) {
    if (this.prisma.enabled) {
      const updated = await this.prisma.externalCoupon.update({
        where: { id: row.id },
        data: patch,
      });
      return this.toDto(updated);
    }
    Object.assign(row, {
      ...patch,
      verifiedAt: patch.verifiedAt instanceof Date ? patch.verifiedAt.toISOString() : row.verifiedAt,
    });
    return this.toDto(row);
  }

  private async checkOrderExists(orderId: string) {
    if (this.prisma.enabled) {
      const o = await this.prisma.washOrder.findUnique({ where: { id: orderId } });
      if (!o) throw new BadRequestException('关联的洗护订单不存在');
      return;
    }
    // 内存模式无法跨模块直接访问订单表，仅做格式校验；订单关联以门店核对为准
    if (!/^[\w-]{1,64}$/.test(orderId)) {
      throw new BadRequestException('订单 ID 格式无效');
    }
  }

  private async findByHash(hash: string) {
    if (this.prisma.enabled) {
      return this.prisma.externalCoupon.findUnique({ where: { codeHash: hash } });
    }
    return [...this.mem.values()].find((r) => r.codeHash === hash) ?? null;
  }

  private async getRaw(id: string) {
    if (this.prisma.enabled) {
      return this.prisma.externalCoupon.findUnique({ where: { id } });
    }
    return this.mem.get(id) ?? null;
  }

  /** 打码：仅保留末 4 位 */
  private mask(code: string) {
    const tail = code.slice(-4);
    return `****${tail}`;
  }

  private hashCode(code: string) {
    return createHash('sha256').update(code.trim()).digest('hex');
  }

  private sortRows(rows: any[]) {
    const weight = (s: string) => ({ pending: 0, exception: 1, verified: 2, rejected: 3 }[s] ?? 4);
    return rows.sort(
      (a, b) => weight(a.status) - weight(b.status) || (a.createdAt < b.createdAt ? 1 : -1),
    );
  }

  private toDto(r: any) {
    return {
      id: r.id,
      platform: r.platform,
      platformText: PLATFORM_TEXT[r.platform] || r.platform,
      codeMasked: r.codeMasked,
      status: r.status,
      statusText: STATUS_TEXT[r.status] || r.status,
      verifyType: r.verifyType,
      staffName: r.staffId ?? null,
      reviewStaffName: r.reviewStaffId ?? null,
      orderId: r.orderId ?? null,
      exceptionReason: r.exceptionReason ?? null,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
      verifiedAt: r.verifiedAt instanceof Date ? r.verifiedAt.toISOString() : r.verifiedAt ?? null,
    };
  }
}

const PLATFORM_TEXT: Record<string, string> = {
  meituan: '美团',
  douyin: '抖音',
};

const STATUS_TEXT: Record<string, string> = {
  pending: '待核销',
  verified: '已核销',
  rejected: '已拒绝',
  exception: '异常',
};
