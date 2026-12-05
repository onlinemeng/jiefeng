import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { CreateGarmentsDto } from './create-garments.dto';
import { UpdateGarmentDto } from './garment-photo.dto';

/**
 * 衣物追踪：一件衣物一个永久编号，逐件建档、扫码流转。
 * - 建档时机：订单收衣后（received 及之后状态）由门店逐件录入；
 * - garmentNo = 订单号-两位序号（如 JF20261120002-01），全局唯一、可追溯订单；
 * - 状态机独立于订单（订单是整单维度，衣物是件维度），异常可标记并人工纠正。
 */
@Injectable()
export class GarmentsService {
  /** 内存模式存储（仅未配置 DATABASE_URL 时）；订单复核字段保存在 OrdersService 的订单对象中。 */
  private readonly mem = new Map<string, any>();
  private memSeq = 0;

  /** 衣物状态机：执行中可标记异常，异常可纠正到任意后续态 */
  static readonly TRANSITIONS: Record<string, string[]> = {
    received: ['washing', 'exception'],
    washing: ['qc', 'exception'],
    qc: ['packing', 'exception'],
    packing: ['done', 'exception'],
    done: [],
    exception: ['washing', 'qc', 'packing', 'done'],
  };

  static readonly STATUS_TEXT: Record<string, string> = {
    received: '已收衣',
    washing: '洗护中',
    qc: '质检中',
    packing: '打包中',
    done: '已完成',
    exception: '异常',
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
  ) {}

  /**
   * 门店：为一笔订单批量建档衣物。
   * requestKey 全局幂等；相同订单与相同内容可重试，跨订单或不同内容均拒绝。
   */
  async createForOrder(orderId: string, dto: CreateGarmentsDto, staffId = 'key') {
    const items = this.normalizeCreateItems(dto);
    const requestKeys = items.map((item) => item.requestKey);

    if (this.prisma.enabled) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM WashOrder WHERE id = ${orderId} FOR UPDATE`;
          const order = await tx.washOrder.findUnique({ where: { id: orderId } });
          this.assertCanIntake(order);

          // 必须全局查 requestKey：同 key 即使内容相同也不能跨订单复用。
          const existing = await tx.garment.findMany({ where: { requestKey: { in: requestKeys } } });
          this.assertRequestReuse(items, existing, orderId);
          const resultByKey = new Map(existing.map((garment) => [garment.requestKey, garment]));
          const pending = items.filter((item) => !resultByKey.has(item.requestKey));
          const expectedChanged = dto.expectedGarmentCount !== undefined && dto.expectedGarmentCount !== order.expectedGarmentCount;
          if (!pending.length && !expectedChanged) {
            return items.map((item) => this.toStaffDto(resultByKey.get(item.requestKey)));
          }

          const actualCount = await tx.garment.count({ where: { orderId } }) + pending.length;
          if (dto.expectedGarmentCount !== undefined && dto.expectedGarmentCount < actualCount) {
            throw new BadRequestException('期望件数不能小于本单实际建档件数');
          }
          const now = new Date();
          const sequenceRow = await tx.washOrder.update({
            where: { id: orderId },
            data: {
              ...(pending.length ? { garmentSequence: { increment: pending.length } } : {}),
              ...(expectedChanged ? { expectedGarmentCount: dto.expectedGarmentCount } : {}),
              garmentRevision: { increment: 1 },
              garmentReviewStatus: 'pending',
              garmentReviewedBy: null,
              garmentReviewedAt: null,
            },
            select: { garmentSequence: true },
          });
          const start = sequenceRow.garmentSequence - pending.length + 1;
          for (let i = 0; i < pending.length; i++) {
            const item = pending[i];
            const created = await tx.garment.create({
              data: {
                garmentNo: `${order.orderNo}-${String(start + i).padStart(2, '0')}`,
                orderId,
                requestKey: item.requestKey,
                requestHash: item.requestHash,
                category: item.category,
                desc: item.desc,
                photoUrls: item.photoUrls.length ? item.photoUrls : undefined,
                photoAudit: item.photoUrls.length
                  ? item.photoUrls.map((url) => ({ url, purpose: 'intake', staffId, uploadedAt: now.toISOString() }))
                  : undefined,
                statusNote: null,
                statusUpdatedAt: now,
                createdBy: staffId,
                updatedBy: staffId,
              },
            });
            resultByKey.set(item.requestKey, created);
          }
          return items.map((item) => this.toStaffDto(resultByKey.get(item.requestKey)));
        });
      } catch (error: any) {
        const target = Array.isArray(error?.meta?.target) ? error.meta.target.join(',') : String(error?.meta?.target || '');
        if (error?.code === 'P2002' && target.includes('requestKey')) {
          // 并发请求已提交时，按原参数读取并复用；内容不同或跨订单仍明确返回 409。
          const existing = await this.prisma.garment.findMany({ where: { requestKey: { in: requestKeys } } });
          this.assertRequestReuse(items, existing, orderId);
          if (existing.length === items.length) {
            const byKey = new Map(existing.map(garment => [garment.requestKey, garment]));
            return items.map(item => this.toStaffDto(byKey.get(item.requestKey)));
          }
          return this.createForOrder(orderId, dto, staffId);
        }
        throw error;
      }
    }

    // 最后一次 await 后不再让出执行权，内存路径与数据库事务保持同样的检查和写入顺序。
    const order = await this.orders.getOrderMeta(orderId);
    this.assertCanIntake(order);
    const existing = [...this.mem.values()].filter((garment) => requestKeys.includes(garment.requestKey));
    this.assertRequestReuse(items, existing, orderId);
    const resultByKey = new Map(existing.map((garment) => [garment.requestKey, garment]));
    const pending = items.filter((item) => !resultByKey.has(item.requestKey));
    const expectedChanged = dto.expectedGarmentCount !== undefined && dto.expectedGarmentCount !== (order.expectedGarmentCount ?? null);
    if (!pending.length && !expectedChanged) {
      return items.map((item) => this.toStaffDto(resultByKey.get(item.requestKey)));
    }

    const orderRows = [...this.mem.values()].filter((garment) => garment.orderId === orderId);
    const actualCount = orderRows.length + pending.length;
    if (dto.expectedGarmentCount !== undefined && dto.expectedGarmentCount < actualCount) {
      throw new BadRequestException('期望件数不能小于本单实际建档件数');
    }
    const now = new Date();
    let sequence = Number(order.garmentSequence ?? orderRows.length);
    for (const item of pending) {
      sequence += 1;
      this.memSeq += 1;
      const garment = {
        id: `gm-${this.memSeq}`,
        garmentNo: `${order.orderNo}-${String(sequence).padStart(2, '0')}`,
        orderId,
        requestKey: item.requestKey,
        requestHash: item.requestHash,
        category: item.category,
        desc: item.desc,
        photoUrls: item.photoUrls,
        photoAudit: item.photoUrls.map((url) => ({ url, purpose: 'intake', staffId, uploadedAt: now.toISOString() })),
        status: 'received',
        statusNote: null,
        internalNote: null,
        statusUpdatedAt: now.toISOString(),
        version: 1,
        createdBy: staffId,
        updatedBy: staffId,
        labelStatus: 'pending',
        statusLogs: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      this.mem.set(garment.id, garment);
      resultByKey.set(item.requestKey, garment);
    }
    order.garmentSequence = sequence;
    if (expectedChanged) order.expectedGarmentCount = dto.expectedGarmentCount;
    order.garmentRevision = Number(order.garmentRevision || 0) + 1;
    order.garmentReviewStatus = 'pending';
    order.garmentReviewedBy = null;
    order.garmentReviewedAt = null;
    order.garments = [...this.mem.values()].filter((garment) => garment.orderId === orderId);
    return items.map((item) => this.toStaffDto(resultByKey.get(item.requestKey)));
  }

  /** 门店：补拍/更新衣物资料；资料变更同时递增衣物版本与订单复核版本。 */
  async updateGarment(id: string, dto: UpdateGarmentDto, staffId: string) {
    if (this.prisma.enabled) {
      const located = await this.prisma.garment.findUnique({ where: { id }, select: { id: true, orderId: true } });
      if (!located) throw new NotFoundException('衣物不存在');
      return this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM WashOrder WHERE id = ${located.orderId} FOR UPDATE`;
        const order = await tx.washOrder.findUnique({ where: { id: located.orderId } });
        this.assertOrderOpen(order);
        const current = await tx.garment.findUnique({
          where: { id },
          include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        if (!current) throw new NotFoundException('衣物不存在');
        this.assertVersion(current, dto.expectedVersion);
        const change = this.buildGarmentChange(current, dto, staffId);
        if (!change.changed) return this.toStaffDto(current);

        const { count } = await tx.garment.updateMany({
          where: { id, version: current.version },
          data: { ...change.data, version: { increment: 1 }, updatedBy: staffId },
        });
        if (!count) throw new ConflictException('衣物档案已变化，请刷新后重试');
        await tx.washOrder.update({
          where: { id: current.orderId },
          data: {
            garmentRevision: { increment: 1 },
            garmentReviewStatus: 'pending',
            garmentReviewedBy: null,
            garmentReviewedAt: null,
          },
        });
        const updated = await tx.garment.findUnique({
          where: { id },
          include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        return this.toStaffDto(updated);
      });
    }

    const current = this.mem.get(id);
    if (!current) throw new NotFoundException('衣物不存在');
    const order = await this.orders.getOrderMeta(current.orderId);
    this.assertOrderOpen(order);
    this.assertVersion(current, dto.expectedVersion);
    const change = this.buildGarmentChange(current, dto, staffId);
    if (!change.changed) return this.toStaffDto(current);
    Object.assign(current, change.data, {
      version: Number(current.version || 1) + 1,
      updatedBy: staffId,
      updatedAt: new Date().toISOString(),
    });
    order.garmentRevision = Number(order.garmentRevision || 0) + 1;
    order.garmentReviewStatus = 'pending';
    order.garmentReviewedBy = null;
    order.garmentReviewedAt = null;
    return this.toStaffDto(current);
  }

  async getReviewState(orderId: string) {
    const order = await this.orders.getOrderMeta(orderId);
    if (!order) throw new NotFoundException('订单不存在');
    return { orderId, ...this.reviewStateFromOrder(order) };
  }

  /** 衣物工作区：一个响应提供件数、状态汇总、有效复核及门店 DTO。 */
  async getWorkspace(orderId: string) {
    const order = await this.orders.getOrderMeta(orderId);
    if (!order) throw new NotFoundException('订单不存在');
    const items = await this.listStaffByOrder(orderId);
    const summary: Record<string, number> = { received: 0, washing: 0, qc: 0, packing: 0, done: 0, exception: 0 };
    for (const item of items) summary[item.status] = (summary[item.status] || 0) + 1;
    return {
      orderId,
      orderStatus: order.status,
      expectedCount: order.expectedGarmentCount ?? null,
      actualCount: items.length,
      revision: Number(order.garmentRevision || 0),
      summary,
      review: this.reviewStateFromOrder(order),
      items,
    };
  }

  /** 整单建档完整性复核；revision 可选以兼容旧小程序，Web 应传当前 revision。 */
  async reviewOrder(orderId: string, staffId: string, revision?: number) {
    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM WashOrder WHERE id = ${orderId} FOR UPDATE`;
        const order = await tx.washOrder.findUnique({ where: { id: orderId } });
        if (!order) throw new NotFoundException('订单不存在');
        const rows = await tx.garment.findMany({
          where: { orderId },
          orderBy: { createdAt: 'asc' },
          include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        this.assertReviewable(order, rows, revision);
        const now = new Date();
        const updated = await tx.washOrder.update({
          where: { id: orderId },
          data: {
            garmentReviewStatus: 'reviewed',
            garmentReviewedBy: staffId,
            garmentReviewedAt: now,
            garmentReviewedRevision: order.garmentRevision,
          },
        });
        const garments = rows.map((garment) => this.toStaffDto(garment));
        return {
          orderId,
          ...this.reviewStateFromOrder(updated),
          garmentCount: garments.length,
          garments,
        };
      });
    }

    const order = await this.orders.getOrderMeta(orderId);
    if (!order) throw new NotFoundException('订单不存在');
    const rows = this.memoryList(orderId);
    this.assertReviewable(order, rows, revision);
    const now = new Date().toISOString();
    order.garmentReviewStatus = 'reviewed';
    order.garmentReviewedBy = staffId;
    order.garmentReviewedAt = now;
    order.garmentReviewedRevision = Number(order.garmentRevision || 0);
    const garments = rows.map((garment) => this.toStaffDto(garment));
    return {
      orderId,
      ...this.reviewStateFromOrder(order),
      garmentCount: garments.length,
      garments,
    };
  }

  /** 用户：查看本人订单的衣物清单（归属校验），不返回门店操作字段。 */
  async listMineByOrder(uid: string, orderId: string) {
    const order = await this.orders.getOrderMeta(orderId);
    if (!order) throw new NotFoundException('订单不存在');
    if (order.userId !== uid) throw new ForbiddenException('无权查看该订单');
    return this.listByOrder(orderId);
  }

  /** 用户衣物清单保持普通 DTO。 */
  async listByOrder(orderId: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.garment.findMany({
        where: { orderId },
        orderBy: { createdAt: 'asc' },
      });
      return rows.map((garment) => this.toDto(garment));
    }
    return this.memoryList(orderId).map((garment) => this.toDto(garment));
  }

  /** 门店衣物清单附带 nextStatuses 与状态流水。 */
  async listStaffByOrder(orderId: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.garment.findMany({
        where: { orderId },
        orderBy: { createdAt: 'asc' },
        include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
      });
      return rows.map((garment) => this.toStaffDto(garment));
    }
    return this.memoryList(orderId).map((garment) => this.toStaffDto(garment));
  }

  /** 门店：按衣物码查询（扫码枪录入，附带当前可流转状态） */
  async listOperationalQueue(query: any) {
    const type = String(query.type || '').trim();
    const exceptionStage = String(query.exceptionStage || '').trim();
    if (type && !['all', 'exception', 'review', 'missing', 'count_mismatch', 'overdue'].includes(type)) throw new BadRequestException('待办类型无效');
    if (exceptionStage && !['awaiting_review', 'awaiting_customer', 'unresolved_long', 'resolved'].includes(exceptionStage)) throw new BadRequestException('异常处理阶段无效');
    if (query.storeId) throw new BadRequestException('暂不支持指定门店查询，仅返回当前门店数据');
    const parsePage = (value: any, fallback: number, max = Number.MAX_SAFE_INTEGER) => {
      if (value === undefined || value === '') return fallback;
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) throw new BadRequestException('分页参数无效');
      return parsed;
    };
    const page = parsePage(query.page, 1);
    const pageSize = parsePage(query.pageSize, 30, 100);
    const orderStatus = String(query.orderStatus || '').trim();
    if (orderStatus && !Object.prototype.hasOwnProperty.call(OrdersService.TRANSITIONS, orderStatus)) throw new BadRequestException('订单状态无效');
    const now = Date.now();
    const configuredSla = Number(process.env.GARMENT_SLA_HOURS || 48);
    const slaHours = Number.isFinite(configuredSla) && configuredSla > 0 ? configuredSla : 48;
    const warningHours = 6;
    const slaMs = slaHours * 3600000;
    let rows: any[];
    if (this.prisma.enabled) {
      const garments = await this.prisma.garment.findMany({ where: { status: 'exception' }, include: { order: { select: { id: true, orderNo: true, status: true, createdAt: true, expectedGarmentCount: true, garmentReviewStatus: true, garmentRevision: true, garmentReviewedRevision: true, customerProfileId: true, userId: true } }, statusLogs: { orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { statusUpdatedAt: 'asc' } });
      const orders = await this.prisma.washOrder.findMany({ where: { status: { notIn: ['completed', 'cancelled', 'pending_pay', 'pending_pickup'], ...(orderStatus ? { equals: orderStatus } : {}) } }, include: { garments: { select: { id: true, status: true } } }, orderBy: { createdAt: 'asc' } });
      const exceptional = garments.filter((garment: any) => !orderStatus || garment.order.status === orderStatus).map((garment: any) => {
        const unresolvedHours = Math.max(0, Math.floor((now - new Date(garment.statusUpdatedAt || garment.createdAt).getTime()) / 3600000));
        const stage = garment.exceptionStage === 'resolved' ? 'resolved' : unresolvedHours >= 72 ? 'unresolved_long' : (garment.exceptionStage || 'awaiting_review');
        return { id: `exception:${garment.id}`, taskType: 'exception', status: stage, stage, stageText: ({ awaiting_review: '待复检', awaiting_customer: '待顾客确认', unresolved_long: '长期未解决', resolved: '已解决' } as any)[stage], createdAt: garment.statusUpdatedAt, garment: this.toStaffDto(garment), order: garment.order, owner: garment.exceptionOwner || garment.statusLogs[0]?.staffId || null, result: garment.exceptionResult || null, resolvedAt: garment.exceptionResolvedAt || null, unresolvedHours };
      });
      const queue: any[] = [...exceptional];
      for (const order of orders as any[]) {
        const actual = order.garments.length;
        if (!actual) queue.push({ id: `missing:${order.id}`, taskType: 'missing', status: 'open', createdAt: order.createdAt, order, title: '待建档', detail: '订单尚无衣物档案' });
        else if (order.garmentReviewStatus !== 'reviewed' || Number(order.garmentReviewedRevision || 0) !== Number(order.garmentRevision || 0)) queue.push({ id: `review:${order.id}`, taskType: 'review', status: 'open', createdAt: order.createdAt, order, title: '待复核', detail: '衣物档案尚未完成当前版本复核' });
        if (order.expectedGarmentCount != null && Number(order.expectedGarmentCount) !== actual) queue.push({ id: `count:${order.id}`, taskType: 'count_mismatch', status: 'open', createdAt: order.createdAt, order, title: '件数不符', detail: `应收 ${order.expectedGarmentCount} 件，已建档 ${actual} 件` });
        const remainingMs = new Date(order.createdAt).getTime() + slaMs - now;
        if (remainingMs <= warningHours * 3600000) queue.push({ id: `overdue:${order.id}`, taskType: 'overdue', status: remainingMs < 0 ? 'overdue' : 'due_soon', createdAt: order.createdAt, slaHours, slaBasis: 'order_created_at_provisional', dueAt: new Date(new Date(order.createdAt).getTime() + slaMs).toISOString(), remainingHours: Math.ceil(remainingMs / 3600000), order, title: remainingMs < 0 ? '已超时' : '即将超时', detail: `剩余 ${Math.ceil(remainingMs / 3600000)} 小时` });
      }
      rows = queue;
    } else {
      // 不使用 listForStaff(undefined, true)：该接口只返回已关闭订单且有分页上限，
      // 待办需要完整订单集合并按队列自身规则过滤。
      const orders = await this.orders.listForOperations();
      const queue: any[] = [];
      for (const order of orders as any[]) {
        if (orderStatus && order.status !== orderStatus) continue;
        const garments = this.memoryList(order.id);
        const operational = !['pending_pay', 'pending_pickup', 'completed', 'cancelled'].includes(order.status);
        for (const garment of garments.filter(row => row.status === 'exception')) {
          const unresolvedHours = Math.max(0, Math.floor((now - new Date(garment.statusUpdatedAt || garment.createdAt).getTime()) / 3600000));
          const stage = garment.exceptionStage === 'resolved' ? 'resolved' : unresolvedHours >= 72 ? 'unresolved_long' : (garment.exceptionStage || 'awaiting_review');
          queue.push({ id: `exception:${garment.id}`, taskType: 'exception', status: stage, stage, stageText: ({ awaiting_review: '待复检', awaiting_customer: '待顾客确认', unresolved_long: '长期未解决', resolved: '已解决' } as any)[stage], createdAt: garment.statusUpdatedAt, owner: garment.exceptionOwner || null, result: garment.exceptionResult || null, resolvedAt: garment.exceptionResolvedAt || null, unresolvedHours, garment: this.toStaffDto(garment), order });
        }
        if (operational && !garments.length) queue.push({ id: `missing:${order.id}`, taskType: 'missing', status: 'open', createdAt: order.createdAt, order, title: '待建档' });
        if (operational && garments.length && (order.garmentReviewStatus !== 'reviewed' || Number(order.garmentReviewedRevision || 0) !== Number(order.garmentRevision || 0))) queue.push({ id: `review:${order.id}`, taskType: 'review', status: 'open', createdAt: order.createdAt, order, title: '待复核' });
        if (operational && order.expectedGarmentCount != null && Number(order.expectedGarmentCount) !== garments.length) queue.push({ id: `count:${order.id}`, taskType: 'count_mismatch', status: 'open', createdAt: order.createdAt, order, title: '件数不符', detail: `应收 ${order.expectedGarmentCount} 件，已建档 ${garments.length} 件` });
        const remainingMs = new Date(order.createdAt).getTime() + slaMs - now;
        if (operational && remainingMs <= warningHours * 3600000) queue.push({ id: `overdue:${order.id}`, taskType: 'overdue', status: remainingMs < 0 ? 'overdue' : 'due_soon', createdAt: order.createdAt, slaHours, slaBasis: 'order_created_at_provisional', dueAt: new Date(new Date(order.createdAt).getTime() + slaMs).toISOString(), remainingHours: Math.ceil(remainingMs / 3600000), order, title: remainingMs < 0 ? '已超时' : '即将超时' });
      }
      rows = queue;
    }
      if (type && type !== 'all') rows = rows.filter(row => row.taskType === type);
      if (exceptionStage) rows = rows.filter(row => row.taskType === 'exception' && row.stage === exceptionStage);
      else rows = rows.filter(row => row.taskType !== 'exception' || row.stage !== 'resolved');
      rows.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize, totalPages: Math.ceil(rows.length / pageSize), slaHours, warningHours, slaBasis: 'order_created_at_provisional', storeScope: 'current_store' };
  }

  async resolveException(id: string, input: any, staffId: string) {
    const owner = String(input.owner || staffId || '').trim();
    const result = String(input.result || '').trim();
    const stage = String(input.stage || 'awaiting_review');
    const expectedVersion = Number(input.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) throw new BadRequestException('expectedVersion 必须为正整数');
    if (!['awaiting_review', 'awaiting_customer', 'unresolved_long', 'resolved'].includes(stage)) throw new BadRequestException('异常处理阶段无效');
    if (!owner || owner.length > 100) throw new BadRequestException('责任人必填且不超过100字');
    if (!result || result.length > 500) throw new BadRequestException('处理结果必填且不超过500字');
    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx: any) => {
        const located = await tx.garment.findUnique({ where: { id }, select: { orderId: true } });
        if (!located) throw new NotFoundException('衣物不存在');
        await tx.$queryRaw`SELECT id FROM WashOrder WHERE id = ${located.orderId} FOR UPDATE`;
        const order = await tx.washOrder.findUnique({ where: { id: located.orderId } });
        this.assertCanIntake(order);
        const current = await tx.garment.findUnique({ where: { id }, include: { statusLogs: { orderBy: { createdAt: 'asc' } } } });
        if (!current || current.status !== 'exception') throw new BadRequestException('仅可处理异常状态衣物');
        if (expectedVersion !== current.version) throw new ConflictException('衣物版本已变化，请刷新后重试');
        const nextVersion = current.version + 1;
        const resolvedAt = stage === 'resolved' ? new Date() : null;
        const changed = await tx.garment.updateMany({ where: { id, status: 'exception', version: expectedVersion }, data: { exceptionOwner: owner, exceptionStage: stage, exceptionResult: result, exceptionResolvedAt: resolvedAt, version: { increment: 1 }, updatedBy: staffId } });
        if (!changed.count) throw new ConflictException('衣物状态或版本已变化，请刷新后重试');
        await tx.garmentExceptionLog.create({ data: { garmentId: id, actor: staffId, owner, stage, result, resolvedAt, version: nextVersion } });
        const updated = await tx.garment.findUnique({ where: { id }, include: { statusLogs: { orderBy: { createdAt: 'asc' } } } });
        return this.toStaffDto(updated);
      });
    }
    const garment = this.mem.get(id);
    if (!garment || garment.status !== 'exception') throw new BadRequestException('仅可处理异常状态衣物');
    const order = await this.orders.getOrderMeta(garment.orderId);
    this.assertCanIntake(order);
    if (expectedVersion !== Number(garment.version || 1)) throw new ConflictException('衣物版本已变化，请刷新后重试');
    const now = new Date().toISOString();
    const nextVersion = Number(garment.version || 1) + 1;
    const resolvedAt = stage === 'resolved' ? now : null;
    Object.assign(garment, { exceptionOwner: owner, exceptionStage: stage, exceptionResult: result, exceptionResolvedAt: resolvedAt, version: nextVersion, updatedBy: staffId, updatedAt: now });
    garment.exceptionLogs = garment.exceptionLogs || [];
    garment.exceptionLogs.push({ id: `gel-${id}-${garment.exceptionLogs.length + 1}`, actor: staffId, owner, stage, result, resolvedAt, version: nextVersion, createdAt: now });
    return this.toStaffDto(garment);
  }

  async getExceptionHistory(id: string) {
    if (this.prisma.enabled) {
      const garment = await this.prisma.garment.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!garment) throw new NotFoundException('衣物不存在');
      const logs = await this.prisma.garmentExceptionLog.findMany({ where: { garmentId: id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
      return logs.map((log: any) => this.exceptionLogDto(log));
    }
    const garment = this.mem.get(id);
    if (!garment) throw new NotFoundException('衣物不存在');
    return (garment.exceptionLogs || []).map((log: any) => this.exceptionLogDto(log));
  }

  private exceptionLogDto(log: any) {
    return { id: log.id, actor: log.actor, owner: log.owner, stage: log.stage, result: log.result, resolvedAt: this.iso(log.resolvedAt), version: Number(log.version), createdAt: this.iso(log.createdAt) };
  }

  async findByNo(garmentNo: string) {
    const key = (garmentNo || '').trim();
    if (!key) throw new BadRequestException('请输入衣物码');
    const garment = this.prisma.enabled
      ? await this.prisma.garment.findUnique({
          where: { garmentNo: key },
          include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
        })
      : [...this.mem.values()].find((row) => row.garmentNo === key) ?? null;
    if (!garment) throw new NotFoundException('衣物不存在');
    return this.toStaffDto(garment);
  }

  /** 门店：写内部备注。不是档案/状态变更：不加 version、不动订单 garmentRevision，已完结订单也可记。 */
  async saveInternalNote(id: string, note: string | undefined, staffId = 'key') {
    const internalNote = (note ?? '').trim() || null;
    if (internalNote && internalNote.length > 500) throw new BadRequestException('内部备注不能超过 500 字');
    if (this.prisma.enabled) {
      const { count } = await this.prisma.garment.updateMany({
        where: { id },
        data: { internalNote, updatedBy: staffId },
      });
      if (!count) throw new NotFoundException('衣物不存在');
      const garment = await this.prisma.garment.findUnique({
        where: { id },
        include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
      });
      return this.toStaffDto(garment);
    }
    const current = this.mem.get(id);
    if (!current) throw new NotFoundException('衣物不存在');
    current.internalNote = internalNote;
    current.updatedBy = staffId;
    current.updatedAt = new Date().toISOString();
    return this.toStaffDto(current);
  }

  async markLabelsPrinted(ids: string[], staffId = 'key') {
    const unique = [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id || '').trim()).filter(Boolean))];
    if (!unique.length || unique.length > 100) throw new BadRequestException('请选择1至100件衣物');
    if (this.prisma.enabled) {
      const rows = await this.prisma.garment.findMany({ where: { id: { in: unique } }, select: { id: true, labelStatus: true } });
      if (rows.length !== unique.length) throw new NotFoundException('部分衣物档案不存在');
      await Promise.all(rows.map(row => this.prisma.garment.update({ where: { id: row.id }, data: { labelStatus: row.labelStatus === 'pending' ? 'printed' : 'reprinted', updatedBy: staffId } })));
      return this.prisma.garment.findMany({ where: { id: { in: unique } }, select: { id: true, labelStatus: true } });
    }
    const result = unique.map(id => {
      const row = this.mem.get(id); if (!row) throw new NotFoundException('部分衣物档案不存在');
      row.labelStatus = row.labelStatus === 'pending' ? 'printed' : 'reprinted'; row.updatedBy = staffId; return { id, labelStatus: row.labelStatus };
    });
    return result;
  }

  /** 门店：条件推进衣物状态并写状态流水；重复目标状态幂等返回。 */
  async advance(id: string, target: string, expectedVersion?: number, note?: string, staffId = 'key') {
    const statusNote = note?.trim() || null;
    if (note && note.length > 500) throw new BadRequestException('状态备注不能超过 500 字');
    if (this.prisma.enabled) {
      const located = await this.prisma.garment.findUnique({ where: { id }, select: { id: true, orderId: true } });
      if (!located) throw new NotFoundException('衣物不存在');
      return this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM WashOrder WHERE id = ${located.orderId} FOR UPDATE`;
        const order = await tx.washOrder.findUnique({ where: { id: located.orderId } });
        this.assertCanIntake(order);
        const current = await tx.garment.findUnique({
          where: { id },
          include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        if (!current) throw new NotFoundException('衣物不存在');
        if (current.status === target) return this.toStaffDto(current);
        this.assertVersion(current, expectedVersion);
        if (target === 'washing') this.assertReviewedForWashing(order);
        this.assertTransition(current.status, target, statusNote);
        const now = new Date();
        const { count } = await tx.garment.updateMany({
          where: { id, status: current.status, version: current.version },
          data: {
            status: target,
            statusNote,
            ...(target === 'exception' ? { exceptionOwner: null, exceptionStage: 'awaiting_review', exceptionResult: null, exceptionResolvedAt: null } : {}),
            statusUpdatedAt: now,
            updatedBy: staffId,
            version: { increment: 1 },
          },
        });
        if (!count) throw new ConflictException('衣物状态或版本已变化，请刷新后重试');
        await tx.garmentStatusLog.create({
          data: { garmentId: id, fromStatus: current.status, toStatus: target, note: statusNote, staffId },
        });
        const updated = await tx.garment.findUnique({
          where: { id },
          include: { statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        return this.toStaffDto(updated);
      });
    }

    const current = this.mem.get(id);
    if (!current) throw new NotFoundException('衣物不存在');
    const order = await this.orders.getOrderMeta(current.orderId);
    this.assertCanIntake(order);
    if (current.status === target) return this.toStaffDto(current);
    this.assertVersion(current, expectedVersion);
    if (target === 'washing') this.assertReviewedForWashing(order);
    this.assertTransition(current.status, target, statusNote);
    const fromStatus = current.status;
    const now = new Date().toISOString();
    Object.assign(current, {
      status: target,
      statusNote,
      ...(target === 'exception' ? { exceptionOwner: null, exceptionStage: 'awaiting_review', exceptionResult: null, exceptionResolvedAt: null } : {}),
      statusUpdatedAt: now,
      updatedBy: staffId,
      version: Number(current.version || 1) + 1,
      updatedAt: now,
    });
    current.statusLogs = current.statusLogs || [];
    current.statusLogs.push({
      id: `gsl-${current.id}-${current.statusLogs.length + 1}`,
      garmentId: id,
      fromStatus,
      toStatus: target,
      note: statusNote,
      staffId,
      createdAt: now,
    });
    return this.toStaffDto(current);
  }

  private normalizeCreateItems(dto: CreateGarmentsDto) {
    const seen = new Set<string>();
    return dto.items.map((item) => {
      const requestKey = item.requestKey.trim();
      if (!requestKey) throw new BadRequestException('每件衣物必须填写有效的 requestKey');
      if (seen.has(requestKey)) throw new BadRequestException('同一批次内 requestKey 不能重复');
      seen.add(requestKey);
      const category = item.category.trim();
      if (!category) throw new BadRequestException('衣物品类不能为空');
      const desc = item.desc?.trim() || null;
      const photoUrls = item.photoUrls ?? [];
      const requestHash = createHash('sha256').update(JSON.stringify({ category, desc, photoUrls })).digest('hex');
      return { requestKey, category, desc, photoUrls, requestHash };
    });
  }

  private assertRequestReuse(items: ReturnType<GarmentsService['normalizeCreateItems']>, existing: any[], orderId: string) {
    const byKey = new Map(items.map((item) => [item.requestKey, item]));
    for (const garment of existing) {
      const item = byKey.get(garment.requestKey);
      if (!item) continue;
      if (garment.orderId !== orderId) throw new ConflictException('建档请求编号已用于其他订单');
      if (garment.requestHash !== item.requestHash) throw new ConflictException('建档请求编号已用于不同的衣物内容');
    }
  }

  private assertCanIntake(order: any) {
    if (!order) throw new NotFoundException('订单不存在');
    if (['pending_pay', 'pending_pickup', 'completed', 'cancelled'].includes(order.status)) {
      throw new BadRequestException('订单未收衣或已结束，不能建档衣物');
    }
  }

  private assertOrderOpen(order: any) {
    if (!order) throw new NotFoundException('订单不存在');
    if (['completed', 'cancelled'].includes(order.status)) {
      throw new BadRequestException('订单已完成或取消，不能修改衣物');
    }
  }

  private assertVersion(garment: any, expectedVersion?: number) {
    if (expectedVersion !== undefined && (!Number.isInteger(expectedVersion) || expectedVersion < 1 || expectedVersion !== Number(garment.version || 1))) {
      throw new ConflictException('衣物版本已变化，请刷新后重试');
    }
  }

  private assertReviewedForWashing(order: any) {
    const revision = Number(order.garmentRevision || 0);
    if (order.garmentReviewStatus !== 'reviewed' || Number(order.garmentReviewedRevision || 0) !== revision) {
      throw new BadRequestException('衣物档案尚未复核或复核后又有修改，请重新复核');
    }
  }

  private assertTransition(fromStatus: string, target: string, note: string | null) {
    if (target === 'exception' && !note) throw new BadRequestException('标记异常必须填写状态备注');
    const allowed = GarmentsService.TRANSITIONS[fromStatus] ?? [];
    if (!allowed.includes(target)) {
      const from = GarmentsService.STATUS_TEXT[fromStatus] || fromStatus;
      const to = GarmentsService.STATUS_TEXT[target] || target;
      throw new BadRequestException(`「${from}」不能流转到「${to}」`);
    }
  }

  private buildGarmentChange(current: any, dto: UpdateGarmentDto, staffId: string) {
    const category = dto.category === undefined ? current.category : dto.category.trim();
    if (!category) throw new BadRequestException('衣物品类不能为空');
    const desc = dto.desc === undefined ? current.desc ?? null : dto.desc.trim() || null;
    const newPhotos = dto.photoUrls ?? [];
    const oldPhotos = Array.isArray(current.photoUrls) ? current.photoUrls : [];
    if (oldPhotos.length + newPhotos.length > 9) throw new BadRequestException('每件衣物照片总数最多 9 张');
    const changed = category !== current.category || desc !== (current.desc ?? null) || newPhotos.length > 0;
    const now = new Date();
    const data: any = {};
    if (category !== current.category) data.category = category;
    if (desc !== (current.desc ?? null)) data.desc = desc;
    if (newPhotos.length) {
      data.photoUrls = [...oldPhotos, ...newPhotos];
      data.photoAudit = [
        ...(Array.isArray(current.photoAudit) ? current.photoAudit : []),
        ...newPhotos.map((url) => ({ url, purpose: dto.purpose || 'rephoto', staffId, uploadedAt: now.toISOString() })),
      ];
    }
    return { changed, data };
  }

  private assertReviewable(order: any, garments: any[], revision?: number) {
    if (['completed', 'cancelled'].includes(order.status)) throw new BadRequestException('订单已结束，不能复核建档');
    const currentRevision = Number(order.garmentRevision || 0);
    if (revision !== undefined && revision !== currentRevision) {
      throw new ConflictException('衣物档案版本已变化，请刷新后重新复核');
    }
    if (!garments.length) throw new BadRequestException('订单尚无衣物档案，不能复核');
    if (order.expectedGarmentCount != null && Number(order.expectedGarmentCount) !== garments.length) {
      throw new BadRequestException(`建档件数 ${garments.length} 与期望件数 ${order.expectedGarmentCount} 不一致`);
    }
    if (garments.some((garment) => garment.status === 'exception')) {
      throw new BadRequestException('存在异常衣物，请先处理异常后再复核');
    }
  }

  private reviewStateFromOrder(order: any) {
    const revision = Number(order.garmentRevision || 0);
    const reviewedRevision = Number(order.garmentReviewedRevision || 0);
    const reviewed = order.garmentReviewStatus === 'reviewed' && reviewedRevision === revision;
    return {
      garmentReviewStatus: reviewed ? 'reviewed' : 'pending',
      garmentReviewedBy: reviewed ? order.garmentReviewedBy ?? null : null,
      garmentReviewedAt: reviewed ? this.iso(order.garmentReviewedAt) : null,
      revision,
      reviewedRevision,
    };
  }

  private memoryList(orderId: string) {
    return [...this.mem.values()]
      .filter((garment) => garment.orderId === orderId)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }

  private iso(value: any) {
    if (!value) return null;
    return value instanceof Date ? value.toISOString() : value;
  }

  private toDto(garment: any) {
    const dto: any = {
      id: garment.id,
      garmentNo: garment.garmentNo,
      orderId: garment.orderId,
      category: garment.category,
      desc: garment.desc ?? null,
      photoUrls: garment.photoUrls ?? [],
      photoAudit: Array.isArray(garment.photoAudit) ? garment.photoAudit : [],
      status: garment.status,
      statusText: GarmentsService.STATUS_TEXT[garment.status] || garment.status,
      statusUpdatedAt: this.iso(garment.statusUpdatedAt ?? garment.updatedAt ?? garment.createdAt),
      version: Number(garment.version || 1),
      labelStatus: garment.labelStatus,
      createdAt: this.iso(garment.createdAt),
      updatedAt: this.iso(garment.updatedAt ?? garment.createdAt),
    };
    return dto;
  }

  private toStaffDto(garment: any) {
    const next = GarmentsService.TRANSITIONS[garment.status] ?? [];
    const statusLogs = Array.isArray(garment.statusLogs) ? garment.statusLogs.map((log: any) => ({
      id: log.id,
      fromStatus: log.fromStatus,
      toStatus: log.toStatus,
      fromStatusText: GarmentsService.STATUS_TEXT[log.fromStatus] || log.fromStatus,
      toStatusText: GarmentsService.STATUS_TEXT[log.toStatus] || log.toStatus,
      note: log.note ?? null,
      staffId: log.staffId ?? null,
      createdAt: this.iso(log.createdAt ?? log.at),
    })) : [];
    return {
      ...this.toDto(garment),
      requestKey: garment.requestKey ?? null,
      requestHash: garment.requestHash ?? null,
      statusNote: garment.statusNote ?? null,
      internalNote: garment.internalNote ?? null, // 仅门店端 DTO 输出；顾客端 toDto 不含
      exceptionOwner: garment.exceptionOwner ?? null,
      exceptionStage: garment.exceptionStage || 'awaiting_review',
      exceptionResult: garment.exceptionResult ?? null,
      exceptionResolvedAt: this.iso(garment.exceptionResolvedAt),
      createdBy: garment.createdBy ?? null,
      updatedBy: garment.updatedBy ?? null,
      statusLogs,
      nextStatuses: next.map((status) => ({
        status,
        statusText: GarmentsService.STATUS_TEXT[status] || status,
      })),
    };
  }
}
