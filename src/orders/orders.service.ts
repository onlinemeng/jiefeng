import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { AddressesService } from '../addresses/addresses.service';
import { DiscountsService } from '../discounts/discounts.service';
import { MembersService } from '../members/members.service';
import { CustomerProfilesService } from '../members/customer-profiles.service';
import { MarketingService } from '../marketing/marketing.service';
import { MemberAccountService } from '../marketing/member-account.service';
import { AuthService } from '../auth/auth.service';
import { CreateOrderDto } from './create-order.dto';
import { CreateStaffOrderDto, RecordStaffPaymentDto, StaffRefundDto } from './create-staff-order.dto';

/**
 * 洗护订单
 * 安全原则：价格一律由服务端按当前商品表核算，绝不信任客户端传入金额。
 * 支付未接入前，订单创建后为 pending_pay/unpaid；开发环境提供 mock-pay 便于联调全流程。
 */
@Injectable()
export class OrdersService {
  /** 内存模式订单存储（仅未配置 DATABASE_URL 时） */
  private readonly memOrders = new Map<string, any>();
  private memSeq = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly addresses: AddressesService,
    private readonly discounts: DiscountsService,
    private readonly members: MembersService,
    private readonly marketing: MarketingService,
    private readonly auth: AuthService,
    private readonly customerProfiles: CustomerProfilesService,
    private readonly memberAccounts: MemberAccountService,
  ) {}

  async create(uid: string, dto: CreateOrderDto) {
    // 服务端重新核算：按当前商品价目
    const products = await this.catalog.listProducts();
    const priceMap = new Map(products.map((p) => [String(p.id), p]));

    const items = dto.items.map((it) => {
      const p = priceMap.get(String(it.productId));
      if (!p) throw new BadRequestException(`商品不存在或已下架：${it.productId}`);
      return {
        productId: String(p.id),
        nameSnap: p.name,
        imageSnap: (p as any).image || null,
        priceSnapFen: p.priceFen,
        qty: it.qty,
      };
    });

    // 上门取送必须带取衣时段和地址
    if (dto.pickupType === 'home') {
      if (!dto.pickupSlot) throw new BadRequestException('请选择取衣时段');
      if (!dto.addressId) throw new BadRequestException('请选择取衣地址');
    }
    // 地址快照存进订单：后续用户改地址不影响历史订单
    let addressSnap: any = null;
    if (dto.addressId) {
      const addr = await this.addresses.getOwned(uid, dto.addressId);
      addressSnap = {
        contact: addr.contact,
        phone: addr.phone,
        region: addr.region,
        detail: addr.detail,
      };
    }

    const goodsFen = items.reduce((s, it) => s + it.priceSnapFen * it.qty, 0);
    // 取送费：服务端权威核算。到店自送免费；上门取送非会员收费，会员免费（减免额记 deliveryFreeFen）
    const { feeFen: deliveryFen, waivedFen: deliveryFreeFen } =
      await this.members.computeDelivery(uid, dto.pickupType);
    // 优惠券（金额券）：归属/状态/门槛/有效期由服务端校验，面额取服务端快照；
    // 抵扣不超过商品金额（不抵取送费）。团购券不参与结算（独立线下核销）。
    let couponFen = 0;
    let couponTitle: string | null = null;
    if (dto.discountCouponId) {
      const coupon = await this.discounts.validateForOrder(uid, dto.discountCouponId, goodsFen);
      couponFen = Math.min(coupon.amountFen, goodsFen);
      couponTitle = coupon.title;
    }
    const payableFen = goodsFen + deliveryFen - couponFen;

    if (this.prisma.enabled) {
      const order = await this.prisma.$transaction(async (tx) => {
        const o = await tx.washOrder.create({
          data: {
            orderNo: this.genOrderNo(),
            userId: uid,
            status: 'pending_pay',
            pickupType: dto.pickupType,
            deliveryType: dto.pickupType,
            addressId: dto.addressId ?? null,
            addressSnap: addressSnap ?? undefined,
            goodsFen,
            deliveryFen,
            deliveryFreeFen,
            couponFen,
            payableFen,
            // 时段文案暂存 etaText；后续时段表上线后迁移到 pickupSlotId
            etaText: dto.pickupSlot ?? null,
            remark: dto.remark?.trim() || null,
            items: { create: items },
            statusLogs: { create: { status: 'pending_pay' } },
          },
          include: { items: true, statusLogs: true },
        });
        // 同事务条件更新标记券已用（仅 active 可更新），防并发复用；失败则整单回滚
        if (dto.discountCouponId) {
          await this.discounts.markUsedForOrder(dto.discountCouponId, o.id, tx);
        }
        return o;
      });
      const dtoOut = this.toDto(order);
      dtoOut.couponTitle = couponTitle;
      return dtoOut;
    }

    // 订单号必须在自增之前取：genOrderNo 读的是 memSeq + 1，与线下建单路径保持同一语义，否则紧随其后的线下订单会撞号。
    const memOrderNo = this.genOrderNo();
    this.memSeq += 1;
    const order = {
      id: `mo-${this.memSeq}`,
      orderNo: memOrderNo,
      userId: uid,
      status: 'pending_pay',
      payStatus: 'unpaid',
      pickupType: dto.pickupType,
      goodsFen,
      deliveryFen,
      deliveryFreeFen,
      couponFen,
      couponTitle,
      payableFen,
      paidFen: 0,
      etaText: dto.pickupSlot || null,
      addressSnap,
      remark: dto.remark || null,
      garmentSequence: 0,
      garmentRevision: 0,
      garmentReviewedRevision: 0,
      expectedGarmentCount: null,
      garmentReviewStatus: 'pending',
      garmentReviewedBy: null,
      garmentReviewedAt: null,
      garments: [],
      createdAt: new Date().toISOString(),
      items,
      statusLogs: [{ status: 'pending_pay', at: new Date().toISOString() }],
    };
    // 先标记券成功再落订单，避免订单落了券没扣（内存模式无事务，按此顺序保证一致性）
    if (dto.discountCouponId) {
      await this.discounts.markUsedForOrder(dto.discountCouponId, order.id);
    }
    this.memOrders.set(order.id, order);
    return this.toDto(order);
  }

  /** 订单元信息（供其他模块做归属/状态校验，双模） */
  async getOrderMeta(id: string): Promise<any | null> {
    if (this.prisma.enabled) return this.prisma.washOrder.findUnique({ where: { id } });
    // 衣物模块仅在内存隔离模式补充本单衣物与复核字段；正式数据库仍由 Prisma 持久化。
    return this.memOrders.get(id) ?? null;
  }

  /**
   * 兼容地址快照字段上线前创建的订单：快照为空时按订单地址 ID 回读仍存在的本人地址。
   * 仅用于展示，不回写订单；历史地址可能已被用户修改，因此不能保证等于下单当时内容。
   */
  private async withAddressSnapshots(orders: any[]) {
    const missing = orders.filter((o) => !o.addressSnap && o.addressId && o.userId);
    if (!missing.length) return orders;

    const addressMap = new Map<string, any>();
    if (this.prisma.enabled) {
      const ids = [...new Set(missing.map((o) => String(o.addressId)))];
      const rows = await this.prisma.address.findMany({
        where: { id: { in: ids } },
        select: { id: true, userId: true, contact: true, phone: true, region: true, detail: true },
      });
      for (const address of rows) addressMap.set(`${address.userId}:${address.id}`, address);
    } else {
      await Promise.all(missing.map(async (o) => {
        try {
          const address = await this.addresses.getOwned(o.userId, o.addressId);
          addressMap.set(`${o.userId}:${o.addressId}`, address);
        } catch {
          // 地址已删除或无权访问时继续兼容展示空值。
        }
      }));
    }

    return orders.map((o) => {
      if (o.addressSnap || !o.addressId) return o;
      const address = addressMap.get(`${o.userId}:${o.addressId}`);
      if (!address || address.userId !== o.userId) return o;
      return {
        ...o,
        addressSnap: {
          contact: address.contact,
          phone: address.phone,
          region: address.region,
          detail: address.detail,
        },
      };
    });
  }

  /** 我的订单列表（新的在前） */
  async listMine(uid: string) {
    if (this.prisma.enabled) {
      const rows = await this.prisma.washOrder.findMany({
        where: { userId: uid },
        orderBy: { createdAt: 'desc' },
        include: { items: true },
        take: 50,
      });
      return (await this.withAddressSnapshots(rows)).map((r) => this.toDto(r));
    }
    const rows = [...this.memOrders.values()]
      .filter((o) => o.userId === uid)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return (await this.withAddressSnapshots(rows)).map((o) => this.toDto(o));
  }

  /** 订单详情（仅限本人） */
  async getMine(uid: string, id: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({
          where: { id },
          include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } },
        })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (order.userId !== uid) throw new ForbiddenException('无权查看该订单');
    const [withAddress] = await this.withAddressSnapshots([await this.withPayChannel(order)]);
    return this.toDto(withAddress);
  }

  /** 数据库模式从支付流水回填渠道，保证刷新后仍显示「会员卡余额支付」。 */
  private async withPayChannel(order: any) {
    if (!this.prisma.enabled || order.payChannel || order.payStatus === 'unpaid') return order;
    const payment = await this.prisma.paymentRecord.findFirst({
      where: { orderId: order.id, scene: 'order', status: { in: ['paid', 'refunded'] } },
      orderBy: { createdAt: 'desc' },
    });
    return { ...order, payChannel: payment?.channel ?? null, offlinePayment: order.customerProfileId && payment ? this.toPaymentDto(payment) : null };
  }

  /**
   * 订单状态机：门店可执行的流转路径。
   * - pending_pay 由支付驱动（mock-pay/微信支付回调），门店不可代操作；
   * - 执行中状态可标记 exception；exception 允许人工纠正到任意后续态或取消；
   * - 到店自送（store）允许 pending_delivery 直接 completed（顾客到店取走）。
   */
  static readonly TRANSITIONS: Record<string, string[]> = {
    pending_pay: [],
    pending_pickup: ['received', 'exception'],
    received: ['washing', 'exception'],
    washing: ['qc', 'exception'],
    qc: ['pending_delivery', 'exception'],
    pending_delivery: ['delivering', 'completed', 'exception'],
    delivering: ['completed', 'exception'],
    completed: [],
    cancelled: [],
    exception: ['received', 'washing', 'qc', 'pending_delivery', 'delivering', 'completed', 'cancelled'],
  };

  /** 店员为线下档案创建洗护订单；同一草稿重试不重复建单。 */
  async createStaffOrder(dto: CreateStaffOrderDto, actor: string) {
    const requestHash = createHash('sha256').update(JSON.stringify({
      actor, profileId: dto.customerProfileId, items: dto.items.map(i => [i.productId, i.qty]),
      pickupType: dto.pickupType, deliveryFen: dto.pickupType === 'home' ? dto.deliveryFen ?? MembersService.HOME_DELIVERY_FEE_FEN : 0,
      pickupSlot: dto.pickupSlot?.trim() || '', contact: dto.contact?.trim() || '',
      phone: String(dto.phone || '').replace(/[\s-]/g, ''), region: dto.region?.trim() || '',
      detail: dto.detail?.trim() || '', remark: dto.remark?.trim() || '',
    })).digest('hex');
    const findExisting = async () => this.prisma.enabled
      ? this.prisma.washOrder.findUnique({ where: { clientRequestId: dto.clientRequestId } })
      : [...this.memOrders.values()].find(o => o.clientRequestId === dto.clientRequestId);
    const returnExisting = async (existing: any) => {
      if (existing.requestHash !== requestHash) throw new ConflictException('本次提交编号已用于其他建单参数，请核对已有订单后重新建单');
      return this.staffFind(existing.id);
    };
    const existing = await findExisting();
    if (existing) return returnExisting(existing);
    const customerProfile = await this.customerProfiles.findById(dto.customerProfileId);
    if (!customerProfile || customerProfile.status !== 'active') throw new NotFoundException('线下顾客档案不存在或已停用');

    const products = await this.catalog.listProducts();
    const priceMap = new Map(products.map((p) => [String(p.id), p]));
    const items = dto.items.map((it) => {
      const product = priceMap.get(String(it.productId));
      if (!product) throw new BadRequestException(`商品不存在或已下架：${it.productId}`);
      return {
        productId: String(product.id), nameSnap: product.name, imageSnap: (product as any).image || null,
        priceSnapFen: product.priceFen, qty: it.qty,
      };
    });
    if (dto.pickupType === 'home') {
      if (!dto.pickupSlot?.trim()) throw new BadRequestException('上门取送订单必须填写预约时段');
      if (!dto.contact?.trim() || !dto.phone?.trim() || !dto.region?.trim() || !dto.detail?.trim()) {
        throw new BadRequestException('上门取送请填写联系人、电话和完整地址');
      }
    }
    const goodsFen = items.reduce((sum, item) => sum + item.priceSnapFen * item.qty, 0);
    const deliveryFen = dto.pickupType === 'home' ? (dto.deliveryFen ?? MembersService.HOME_DELIVERY_FEE_FEN) : 0;
    const payableFen = goodsFen + deliveryFen;
    if (!Number.isSafeInteger(payableFen) || payableFen < 1 || payableFen > 2147483647) throw new BadRequestException('订单金额超出允许范围');
    const phone = String(dto.phone || '').replace(/[\s-]/g, '');
    if (dto.pickupType === 'home' && !/^1\d{10}$/.test(phone)) throw new BadRequestException('请输入有效的 11 位联系人手机号');
    const addressSnap = dto.pickupType === 'home' ? {
      contact: dto.contact!.trim(), phone,
      region: dto.region!.trim(), detail: dto.detail!.trim(),
    } : null;
    const orderNo = this.genOrderNo();
    const now = new Date();
    const data: any = {
      orderNo, userId: null, customerProfileId: dto.customerProfileId,
      source: actor === 'key' ? 'staff_web' : 'staff_miniapp', createdBy: actor,
      clientRequestId: dto.clientRequestId, requestHash,
      status: 'pending_pay', pickupType: dto.pickupType, deliveryType: dto.pickupType,
      garmentSequence: 0, garmentRevision: 0, garmentReviewedRevision: 0, expectedGarmentCount: null,
      garmentReviewStatus: 'pending', garmentReviewedBy: null, garmentReviewedAt: null,
      addressSnap: addressSnap ?? undefined, goodsFen, deliveryFen, deliveryFreeFen: 0,
      couponFen: 0, payableFen, paidFen: 0, payStatus: 'unpaid',
      etaText: dto.pickupType === 'home' ? dto.pickupSlot!.trim() : null,
      remark: dto.remark?.trim() || null, items: { create: items },
      statusLogs: { create: { status: 'pending_pay' } },
    };
    if (this.prisma.enabled) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const order = await this.prisma.washOrder.create({ data, include: { items: true, statusLogs: true } });
          return { ...this.toStaffDto(order), customer: this.toProfileCustomer(customerProfile) };
        } catch (e: any) {
          if (e?.code !== 'P2002') throw e;
          const duplicate = await findExisting();
          if (duplicate) return returnExisting(duplicate);
          data.orderNo = this.genOrderNo();
        }
      }
      throw new ConflictException('订单编号生成冲突，请使用本次提交编号重试');
    }
    // 最后一次 await 后同步检查并写入，阻止内存模式并发重复提交。
    const duplicate = [...this.memOrders.values()].find(o => o.clientRequestId === dto.clientRequestId);
    if (duplicate) return returnExisting(duplicate);
    this.memSeq += 1;
    const id = `mo-${this.memSeq}`;
    const order = { id, ...data, userId: null, createdAt: now.toISOString(), paidAt: null, items, addressSnap, garments: [],
      statusLogs: [{ status: 'pending_pay', at: now.toISOString() }] };
    this.memOrders.set(id, order);
    return { ...this.toStaffDto(order), customer: this.toProfileCustomer(customerProfile) };
  }

  private toProfileCustomer(profile: any) {
    return { id: profile.id, nickname: profile.name, phone: profile.phone, identityType: 'offline_profile' };
  }

  /** Store staff-facing balance quote; payment transaction rechecks the authoritative balance. */
  async getStaffOrderBalance(id: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id }, select: { id: true, customerProfileId: true, source: true, status: true, payStatus: true, payableFen: true } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (!order.customerProfileId || !['staff_web', 'staff_miniapp'].includes(order.source)) throw new BadRequestException('仅线下档案门店代录订单可使用档案余额');
    const balance = await this.memberAccounts.getStaffBalanceForProfile(order.customerProfileId);
    return { ...balance, orderId: id, payableFen: order.payableFen, canPay: order.status === 'pending_pay' && order.payStatus === 'unpaid' && balance.status === 'active' };
  }

  /** Pay a staff-created offline-profile order from its own unified account, atomically and idempotently. */
  async payStaffOrderWithBalance(id: string, actor: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id }, include: { items: true } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (!order.customerProfileId || !['staff_web', 'staff_miniapp'].includes(order.source) || order.userId) throw new BadRequestException('仅独立线下档案的门店代录订单可使用档案余额');
    if (order.payStatus === 'paid') return this.staffFind(id);
    if (order.status !== 'pending_pay' || order.payStatus !== 'unpaid') throw new BadRequestException('当前订单状态不支持余额支付');
    const paidAt = new Date();
    if (this.prisma.enabled) {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const occupied = await tx.washOrder.updateMany({ where: { id, customerProfileId: order.customerProfileId, source: { in: ['staff_web', 'staff_miniapp'] }, status: 'pending_pay', payStatus: 'unpaid', userId: null }, data: { payStatus: 'paying' } });
        if (!occupied.count) throw new ConflictException('订单正在支付或已支付，请刷新查看');
        await this.marketing.deductProfileCards(order.customerProfileId, order.payableFen, tx, `spend:order:${id}`, 'order_spend', id, actor);
        await tx.washOrder.update({ where: { id }, data: { status: 'pending_pickup', payStatus: 'paid', paidFen: order.payableFen, paidAt } });
        const payment = await tx.paymentRecord.create({ data: { orderId: id, scene: 'order', channel: 'stored', amountFen: order.payableFen, status: 'paid', outTradeNo: `STORED-${order.orderNo}`, paidAt, staffId: actor, note: '门店代录：线下顾客档案会员余额支付' } });
        await tx.orderStatusLog.create({ data: { orderId: id, status: 'pending_pickup' } });
        const updated = await tx.washOrder.findUnique({ where: { id }, include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } } });
        return { updated, payment };
      });
      return { ...this.toStaffDto(await this.withPayChannel(result.updated)), payment: this.toPaymentDto(result.payment) };
    }
    throw new BadRequestException('档案余额支付需要数据库，未执行扣款');
  }

  /** 记录实际收到的线下款项；订单、流水和状态日志在数据库事务内原子提交。 */
  async recordStaffPayment(id: string, dto: RecordStaffPaymentDto, actor: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id }, include: { items: true } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (!order.customerProfileId || !['staff_web', 'staff_miniapp'].includes(order.source)) throw new BadRequestException('此入口仅登记关联线下顾客档案的门店代录订单');
    if (order.payStatus === 'paid') throw new BadRequestException('订单已收款，请勿重复登记');
    if (order.payStatus !== 'unpaid' || order.status !== 'pending_pay') throw new BadRequestException('当前订单状态不支持收款登记');
    if (dto.amountFen !== order.payableFen) throw new BadRequestException('收款金额必须与订单应付金额一致');
    const paidAt = new Date();
    const nextStatus = 'pending_pickup';
    if (this.prisma.enabled) {
      const updated = await this.prisma.$transaction(async (tx) => {
        const occupied = await tx.washOrder.updateMany({
          where: { id, customerProfileId: order.customerProfileId, source: { in: ['staff_web', 'staff_miniapp'] }, status: 'pending_pay', payStatus: 'unpaid' },
          data: { status: nextStatus, payStatus: 'paid', paidFen: dto.amountFen, paidAt },
        });
        if (!occupied.count) throw new BadRequestException('订单正在收款或已支付，请刷新查看');
        const payment = await tx.paymentRecord.create({ data: {
          orderId: id, scene: 'order', channel: dto.channel, amountFen: dto.amountFen,
          status: 'paid', outTradeNo: `OFFLINE-${order.orderNo}`, paidAt, staffId: actor, note: dto.note?.trim() || null,
        } });
        await tx.orderStatusLog.create({ data: { orderId: id, status: nextStatus } });
        return { order: await tx.washOrder.findUnique({ where: { id }, include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } } }), payment };
      });
      return { ...this.toStaffDto(await this.withPayChannel(updated.order)), payment: this.toPaymentDto(updated.payment) };
    }
    order.status = nextStatus; order.payStatus = 'paid'; order.paidFen = dto.amountFen; order.paidAt = paidAt.toISOString();
    order.payChannel = dto.channel; this.pushMemLog(order, nextStatus);
    order.offlinePayment = { channel: dto.channel, amountFen: dto.amountFen, status: 'paid', paidAt: paidAt.toISOString(), staffId: actor, note: dto.note?.trim() || null };
    return { ...this.toStaffDto(order), payment: order.offlinePayment };
  }

  private toPaymentDto(payment: any) {
    return { channel: payment.channel, amountFen: payment.amountFen, status: payment.status,
      paidAt: payment.paidAt instanceof Date ? payment.paidAt.toISOString() : payment.paidAt,
      staffId: payment.staffId ?? null, note: payment.note ?? null,
      refundedAt: payment.refundedAt instanceof Date ? payment.refundedAt.toISOString() : payment.refundedAt ?? null,
      refundedBy: payment.refundedBy ?? null, refundNote: payment.refundNote ?? null };
  }

  /** 门店：按订单号或订单 ID 查询（附带当前可流转状态） */
  async staffFind(noOrId: string) {
    const key = (noOrId || '').trim();
    if (!key) throw new BadRequestException('请输入订单号');
    let order: any = null;
    const withLogs = { items: true, statusLogs: { orderBy: { createdAt: 'asc' as const } } };
    if (this.prisma.enabled) {
      order =
        (await this.prisma.washOrder.findUnique({ where: { orderNo: key }, include: withLogs })) ??
        (await this.prisma.washOrder.findUnique({ where: { id: key }, include: withLogs }).catch(() => null));
    } else {
      order =
        [...this.memOrders.values()].find((o) => o.orderNo === key) ??
        this.memOrders.get(key) ??
        null;
    }
    if (!order) throw new NotFoundException('订单不存在');
    const [withAddress] = await this.withAddressSnapshots([await this.withPayChannel(order)]);
    const customer = await this.staffCustomer(withAddress);
    return { ...this.toStaffDto(withAddress), customer };
  }
  /** 待办聚合需要同时读取开放与已关闭订单，不能复用分页门店列表的状态语义。 */
  async listForOperations() {
    const operationalDto = (order: any) => ({
      ...this.toStaffDto(order),
      expectedGarmentCount: order.expectedGarmentCount ?? null,
      garmentRevision: Number(order.garmentRevision || 0),
      garmentReviewStatus: order.garmentReviewStatus || 'pending',
      garmentReviewedRevision: Number(order.garmentReviewedRevision || 0),
    });
    if (this.prisma.enabled) {
      const rows = await this.prisma.washOrder.findMany({
        orderBy: { createdAt: 'asc' },
        include: { items: true },
      });
      return rows.map(operationalDto);
    }
    return [...this.memOrders.values()].map(operationalDto);
  }

  async listForStaff(status?: string, includeClosed = false, query?: any) {
    const where = status
      ? { status }
      : includeClosed
        ? { status: { in: ['completed', 'cancelled'] } }
        : { status: { notIn: ['completed', 'cancelled'] } };
    let items: any[];
    if (this.prisma.enabled) {
      const rows = await this.prisma.washOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: { items: true },
        take: query ? undefined : 50,
      });
      const rowsWithAddress = await this.withAddressSnapshots(rows);
      items = await Promise.all(rowsWithAddress.map(async (r) => ({ ...this.toStaffDto(r), customer: await this.staffCustomer(r) })));
    } else {
      const rows = [...this.memOrders.values()]
        .filter((o) => status ? o.status === status : includeClosed ? ['completed', 'cancelled'].includes(o.status) : !['completed', 'cancelled'].includes(o.status))
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      const limitedRows = query ? rows : rows.slice(0, 50);
      const rowsWithAddress = await this.withAddressSnapshots(limitedRows);
      items = await Promise.all(rowsWithAddress.map(async (o) => ({ ...this.toStaffDto(o), customer: await this.staffCustomer(o) })));
    }
    if (!query) return items;
    const page = Number(query.page || 1);
    const pageSize = Number(query.pageSize || 10);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 10000) {
      throw new BadRequestException('订单分页参数无效');
    }
    const keyword = String(query.keyword || '').trim().toLowerCase();
    const source = String(query.source || '');
    const payStatus = String(query.payStatus || '');
    const pickupType = String(query.pickupType || '');
    const dateFrom = String(query.dateFrom || '');
    const dateTo = String(query.dateTo || '');
    const filtered = items.filter((order) => {
      const customer = order.customer || {};
      const address = order.address && typeof order.address === 'object' ? order.address : {};
      const offline = Boolean(order.customerProfileId || order.source && order.source !== 'miniprogram');
      const searchText = [order.orderNo, order.staffNote, order.etaText, customer.nickname, customer.phone,
        address.contact, address.phone, address.region, address.detail].join(' ').toLowerCase();
      const orderDate = String(order.createdAt || '').slice(0, 10);
      return (!keyword || searchText.includes(keyword))
        && (!source || source === 'wash' || (source === 'offline' ? offline : !offline))
        && (!payStatus || order.payStatus === payStatus)
        && (!pickupType || order.pickupType === pickupType)
        && (!dateFrom || orderDate >= dateFrom) && (!dateTo || orderDate <= dateTo);
    });
    const total = filtered.length;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total, page, pageSize, totalPages: Math.ceil(total / pageSize),
    };
  }

  private async staffCustomer(order: any) {
    if (order.customerProfileId) {
      const profile = await this.customerProfiles.findById(order.customerProfileId);
      return profile ? this.toProfileCustomer(profile) : null;
    }
    return order.userId ? this.auth.findBrief(order.userId) : null;
  }

  async updateStaffNote(id: string, note: string) {
    const value = note.trim();
    if (value.length > 2000) throw new BadRequestException('内部备注不能超过 2000 字');
    if (this.prisma.enabled) {
      const order = await this.prisma.washOrder.findUnique({ where: { id }, select: { id: true } });
      if (!order) throw new NotFoundException('订单不存在');
      const updated = await this.prisma.washOrder.update({
        where: { id },
        data: { staffNote: value || null },
        select: { id: true, staffNote: true },
      });
      return { id: updated.id, staffNote: updated.staffNote };
    }
    const order = this.memOrders.get(id);
    if (!order) throw new NotFoundException('订单不存在');
    order.staffNote = value || null;
    return { id: order.id, staffNote: order.staffNote };
  }

  /** 门店：推进订单状态（非法流转 400） */
  async advanceStatus(id: string, target: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id }, include: { items: true } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');

    const allowed = order.customerProfileId && order.status === 'pending_pay' && order.payStatus === 'unpaid'
      ? ['cancelled'] : OrdersService.TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(target)) {
      const from = STATUS_TEXT[order.status] || order.status;
      const to = STATUS_TEXT[target] || target;
      throw new BadRequestException(`「${from}」不能流转到「${to}」`);
    }
    // 已支付订单不允许直接取消（资金侧必须走退款流程）
    if (target === 'cancelled' && order.payStatus === 'paid') {
      throw new BadRequestException('已支付订单请使用「退款并取消」');
    }

    if (this.prisma.enabled) {
      const updated = await this.prisma.$transaction(async tx => {
        // 与建档/改档共用订单行锁，复核检查与订单推进不能互相穿越。
        await tx.$queryRaw`SELECT id FROM WashOrder WHERE id = ${id} FOR UPDATE`;
        const current = await tx.washOrder.findUnique({ where: { id } });
        if (!current || current.status !== order.status || current.payStatus !== order.payStatus) {
          throw new ConflictException('订单状态已变化，请刷新后操作');
        }
        const garments = await tx.garment.findMany({ where: { orderId: id }, select: { status: true } });
        this.assertGarmentsReady(current, garments, target);
        const { count } = await tx.washOrder.updateMany({
          where: { id, status: order.status, payStatus: order.payStatus },
          data: { status: target, ...(target === 'completed' ? { completedAt: new Date() } : {}) },
        });
        if (!count) throw new ConflictException('订单状态已变化，请刷新后操作');
        await tx.orderStatusLog.create({ data: { orderId: id, status: target } });
        return tx.washOrder.findUnique({ where: { id }, include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } } });
      });
      return this.toStaffDto(updated);
    }
    this.assertGarmentsReady(order, order.garments || [], target);
    order.status = target;
    if (target === 'completed') order.completedAt = new Date().toISOString();
    this.pushMemLog(order, target);
    return this.toStaffDto(order);
  }

  private assertGarmentsReady(order: any, garments: any[], target: string) {
    if (!['washing', 'completed'].includes(target)) return;
    if (!garments.length) throw new BadRequestException('请先完成逐件建档，再推进订单洗护');
    if (target === 'washing') {
      const revision = Number(order.garmentRevision || 0);
      const reviewedRevision = Number(order.garmentReviewedRevision || 0);
      if (order.garmentReviewStatus !== 'reviewed' || reviewedRevision !== revision) {
        throw new BadRequestException('衣物档案尚未复核或复核后又有修改，请重新复核');
      }
    }
    if (target === 'completed' && garments.some(garment => garment.status !== 'done')) {
      throw new BadRequestException('仍有衣物未完成洗护，不能完成整单');
    }
  }

  /**
   * 用户取消订单：仅待支付（未付款）可自助取消；
   * 取消后自动退回本单使用的优惠券。已支付订单须联系门店（退款流程 P1）。
   */
  async cancel(uid: string, id: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id }, include: { items: true } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (order.userId !== uid) throw new ForbiddenException('无权操作该订单');
    if (order.status !== 'pending_pay') {
      throw new BadRequestException(
        order.payStatus === 'paid' ? '已支付订单请联系门店处理取消/退款' : '当前状态不可取消',
      );
    }

    if (this.prisma.enabled) {
      const updated = await this.prisma.$transaction(async (tx) => {
        const o = await tx.washOrder.update({
          where: { id },
          data: { status: 'cancelled', statusLogs: { create: { status: 'cancelled' } } },
          include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        await this.discounts.returnByOrder(id, tx);
        return o;
      });
      return this.toDto(updated);
    }
    order.status = 'cancelled';
    this.pushMemLog(order, 'cancelled');
    await this.discounts.returnByOrder(id);
    return this.toDto(order);
  }

  /**
   * 门店：已支付订单退款并取消。
   * - 仅 payStatus=paid 且订单未终态可退；重复退幂等（已 refunded 直接返回）；
   * - 真实微信退款待商户号接入，当前为账务状态流转（payStatus→refunded）+ 券退回 + PaymentRecord 留痕；
   * - 事务内完成，任一步失败整体回滚。
   */
  async refund(id: string, dto: StaffRefundDto = {}, actor = 'key') {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id }, include: { items: true } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (order.payStatus === 'refunded') return this.toStaffDto(await this.withPayChannel(order)); // 幂等返回保留支付与退款审计
    if (order.payStatus !== 'paid') throw new BadRequestException('订单未支付，无需退款');
    if (['completed', 'cancelled'].includes(order.status)) {
      throw new BadRequestException(`订单${STATUS_TEXT[order.status]}，不可退款`);
    }

    const offline = Boolean(order.customerProfileId);
    if (offline && (dto.offlineRefundConfirmed !== true || !dto.reason?.trim())) {
      throw new BadRequestException('请先实际退还线下款项，再确认退款并填写原因后登记');
    }
    const refundedAt = new Date();
    if (this.prisma.enabled) {
      const updated = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.washOrder.updateMany({
          where: { id, status: order.status, payStatus: 'paid' },
          data: { status: 'cancelled', payStatus: 'refunded' },
        });
        if (!count) throw new ConflictException('订单状态已变化，请刷新后操作');
        await tx.orderStatusLog.create({ data: { orderId: id, status: 'cancelled' } });
        const originalPayment = await tx.paymentRecord.findFirst({
          where: { orderId: id, scene: 'order', status: 'paid' },
          orderBy: { createdAt: 'desc' },
          select: { channel: true },
        });
        await tx.paymentRecord.updateMany({
          where: { orderId: id, scene: 'order', status: 'paid' },
          data: { status: 'refunded', refundedAt, ...(offline ? { refundedBy: actor, refundNote: dto.reason!.trim() } : {}) },
        });
        const paymentChannel = originalPayment?.channel ?? order.payChannel;
        if (paymentChannel === 'stored' && order.userId) {
          await this.marketing.refundStoredOrder(tx, id, order.userId, actor, offline ? dto.reason!.trim() : '门店登记订单退款');
        } else if (paymentChannel === 'stored' && order.customerProfileId) {
          const spend = await tx.memberBalanceLedger.findFirst({ where: { sourceType: 'order_spend', sourceId: id, type: 'spend', status: 'posted' } });
          if (!spend) throw new BadRequestException('找不到档案余额消费流水，退款登记已回滚');
          await this.memberAccounts.refundToAccount(spend.accountId, -spend.deltaFen, spend.id, offline ? dto.reason!.trim() : '门店订单退款', `refund:order:${id}`, actor, tx);
        }
        await this.discounts.returnByOrder(id, tx);
        return tx.washOrder.findUnique({ where: { id }, include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } } });
      });
      return this.toStaffDto(await this.withPayChannel(updated));
    }
    if (offline && order.offlinePayment) Object.assign(order.offlinePayment, { status: 'refunded', refundedAt: refundedAt.toISOString(), refundedBy: actor, refundNote: dto.reason!.trim() });
    order.status = 'cancelled';
    order.payStatus = 'refunded';
    this.pushMemLog(order, 'cancelled');
    await this.discounts.returnByOrder(id);
    return this.toStaffDto(order);
  }

  /**
   * 开发联调用：模拟支付成功。生产环境禁用（微信支付回调才是唯一真实入账入口）。
   */
  async mockPay(uid: string, id: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('生产环境不提供模拟支付');
    }
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (order.userId !== uid) throw new ForbiddenException('无权操作该订单');
    if (order.payStatus === 'paid') return this.toDto(await this.withPayChannel(order));
    if (order.status === 'cancelled') throw new BadRequestException('订单已取消');
    if (order.status !== 'pending_pay') throw new BadRequestException('订单状态不支持支付');

    if (this.prisma.enabled) {
      const updated = await this.prisma.$transaction(async (tx) => {
        // 先原子占用待支付订单；并发重复支付/余额支付竞争时只有一个请求可继续。
        const { count } = await tx.washOrder.updateMany({
          where: { id, userId: uid, status: 'pending_pay', payStatus: 'unpaid' },
          data: { payStatus: 'paying' },
        });
        if (count === 0) throw new BadRequestException('订单正在支付或已支付，请刷新查看');
        const o = await tx.washOrder.update({
          where: { id },
          data: {
            status: 'pending_pickup',
            payStatus: 'paid',
            paidFen: order.payableFen,
            paidAt: new Date(),
            statusLogs: { create: { status: 'pending_pickup' } },
          },
          include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        // 支付流水留痕（mock 通道，真实微信支付回调复用同一结构）
        await tx.paymentRecord.create({
          data: {
            orderId: id,
            scene: 'order',
            channel: 'mock',
            amountFen: order.payableFen,
            status: 'paid',
            outTradeNo: `MOCK-${order.orderNo}`,
            paidAt: new Date(),
          },
        });
        return o;
      });
      await this.awardPointsQuietly(uid, id, order.orderNo, order.payableFen);
      return this.toDto(await this.withPayChannel(updated));
    }
    order.status = 'pending_pickup';
    order.payStatus = 'paid';
    order.payChannel = 'mock';
    order.paidFen = order.payableFen;
    order.paidAt = new Date().toISOString();
    this.pushMemLog(order, 'pending_pickup');
    await this.awardPointsQuietly(uid, id, order.orderNo, order.payableFen);
    return this.toDto(order);
  }

  /**
   * 会员卡余额支付：余额按 FIFO 从 active 储值卡扣除（不足整单拒绝，不做混合支付）。
   * 幂等：已支付直接返回；送积分与微信支付同规则（任一消费均有积分）。
   */
  async payWithStored(uid: string, id: string) {
    const order = this.prisma.enabled
      ? await this.prisma.washOrder.findUnique({ where: { id } })
      : this.memOrders.get(id) ?? null;
    if (!order) throw new NotFoundException('订单不存在');
    if (order.userId !== uid) throw new ForbiddenException('无权操作该订单');
    if (order.payStatus === 'paid') return this.toDto(await this.withPayChannel(order));
    if (order.status === 'cancelled') throw new BadRequestException('订单已取消');
    if (order.status !== 'pending_pay') throw new BadRequestException('订单状态不支持支付');

    if (this.prisma.enabled) {
      const updated = await this.prisma.$transaction(async (tx) => {
        // 先原子占用订单，再扣余额；失败时整个事务回滚，不产生部分扣款。
        const { count } = await tx.washOrder.updateMany({
          where: { id, userId: uid, status: 'pending_pay', payStatus: 'unpaid' },
          data: { payStatus: 'paying' },
        });
        if (count === 0) throw new BadRequestException('订单正在支付或已支付，请刷新查看');
        await this.marketing.deductStoredCards(uid, order.payableFen, tx, `spend:order:${id}`, 'order_spend', id);
        const o = await tx.washOrder.update({
          where: { id },
          data: {
            status: 'pending_pickup',
            payStatus: 'paid',
            paidFen: order.payableFen,
            paidAt: new Date(),
            statusLogs: { create: { status: 'pending_pickup' } },
          },
          include: { items: true, statusLogs: { orderBy: { createdAt: 'asc' } } },
        });
        await tx.paymentRecord.create({
          data: {
            orderId: id,
            scene: 'order',
            channel: 'stored', // 储值余额支付
            amountFen: order.payableFen,
            status: 'paid',
            outTradeNo: `STORED-${order.orderNo}`,
            paidAt: new Date(),
          },
        });
        return o;
      });
      await this.awardPointsQuietly(uid, id, order.orderNo, order.payableFen);
      return this.toDto(await this.withPayChannel(updated));
    }

    await this.marketing.deductStoredCards(uid, order.payableFen, undefined, `spend:order:${id}`, 'order_spend', id);
    order.status = 'pending_pickup';
    order.payStatus = 'paid';
    order.payChannel = 'stored';
    order.paidFen = order.payableFen;
    order.paidAt = new Date().toISOString();
    this.pushMemLog(order, 'pending_pickup');
    await this.awardPointsQuietly(uid, id, order.orderNo, order.payableFen);
    return this.toDto(order);
  }

  /** 消费送积分（静默：送分失败不阻断支付主流程；按 orderId 幂等） */
  private async awardPointsQuietly(uid: string, orderId: string, orderNo: string, paidFen: number) {
    try {
      await this.marketing.awardOrderPoints(uid, orderId, orderNo, paidFen);
    } catch {
      // 积分发放失败仅留日志，订单支付已生效不回滚
    }
  }

  /** 仅供统计服务使用；不暴露为顾客 API。 */
  listForStatistics() {
    return [...this.memOrders.values()].map(order => ({ ...order, items: order.items.map((item: any) => ({ ...item })) }));
  }

  /** 内存模式：追加状态流水（数据库模式由嵌套 create 落 OrderStatusLog） */
  private pushMemLog(order: any, status: string) {
    order.statusLogs = order.statusLogs || [];
    order.statusLogs.push({ status, at: new Date().toISOString() });
  }

  /** 订单号：JF + 中国日期 + 数字随机后缀，兼容现有订单/衣物扫码识别。 */
  private genOrderNo() {
    const d = new Date();
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '');
    const seq = this.prisma.enabled
      ? String(randomInt(100000000000, 999999999999))
      : String(this.memSeq + 1).padStart(3, '0');
    return `JF${ymd}${seq}`;
  }

  /** 对外订单结构：金额保留分单位，由前端转换 */
  private toDto(o: any) {
    const items = (o.items || []).map((it: any) => ({
      productId: it.productId,
      name: it.nameSnap,
      image: it.imageSnap || null,
      priceFen: it.priceSnapFen,
      qty: it.qty,
    }));
    return {
      id: o.id,
      orderNo: o.orderNo,
      status: o.status,
      statusText: STATUS_TEXT[o.status] || o.status,
      payStatus: o.payStatus,
      pickupType: o.pickupType,
      addressId: o.addressId ?? null, // 地址簿 ID 仅用于本人地址回显旧订单；地址内容始终优先使用下单快照
      goodsFen: o.goodsFen,
      deliveryFen: o.deliveryFen,
      deliveryFreeFen: o.deliveryFreeFen ?? 0,
      couponFen: o.couponFen ?? 0,
      couponTitle: o.couponTitle ?? null,
      payableFen: o.payableFen,
      paidFen: o.paidFen,
      payChannel: o.payChannel ?? null, // stored=余额支付 / mock=模拟微信支付（数据库模式由 PaymentRecord 留痕）
      etaText: o.etaText,
      address: o.addressSnap ?? null, // 地址快照（下单时刻）
      remark: o.remark ?? null,
      createdAt: o.createdAt instanceof Date ? o.createdAt.toISOString() : o.createdAt,
      paidAt: o.paidAt ? (o.paidAt instanceof Date ? o.paidAt.toISOString() : o.paidAt) : null,
      timeline: (o.statusLogs || []).map((l: any) => ({
        status: l.status,
        statusText: STATUS_TEXT[l.status] || l.status,
        at: l.at ?? (l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt),
      })),
      itemCount: items.reduce((s: number, it: any) => s + it.qty, 0),
      items,
    };
  }

  /** 门店视图：用户订单字段 + 当前可流转状态（含中文文案）；附带 userId 便于门店开通会员等操作 */
  private toStaffDto(o: any) {
    const next = o.customerProfileId && o.status === 'pending_pay' && o.payStatus === 'unpaid'
      ? ['cancelled'] : OrdersService.TRANSITIONS[o.status] ?? [];
    return {
      ...this.toDto(o),
      userId: o.userId ?? null,
      customerProfileId: o.customerProfileId ?? null,
      source: o.source ?? 'miniprogram',
      createdBy: o.createdBy ?? null,
      payment: o.offlinePayment ?? null,
      staffNote: o.staffNote ?? null,
      nextStatuses: next.map((s) => ({ status: s, statusText: STATUS_TEXT[s] || s })),
    };
  }
}

const STATUS_TEXT: Record<string, string> = {
  pending_pay: '待支付',
  pending_pickup: '待取衣',
  received: '已收衣',
  washing: '洗护中',
  qc: '质检中',
  pending_delivery: '待送回',
  delivering: '送回中',
  completed: '已完成',
  cancelled: '已取消',
  exception: '异常',
};
