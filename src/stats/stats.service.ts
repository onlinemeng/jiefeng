import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';

/**
 * 运营数据统计（双模：Prisma / 内存）。
 * today/trend 按创建日期统计已收款订单；热门商品按所有订单明细统计。
 */
@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService, private readonly orders: OrdersService) {}

  private dateKey(date: Date | string) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date(date));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  private dateAtOffset(date: string, offset: number) {
    const [year, month, day] = date.split('-').map(Number);
    const value = new Date(Date.UTC(year, month - 1, day + offset));
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
  }

  private startOfBeijingDay(date: string) {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day) - 8 * 60 * 60 * 1000);
  }

  private isPaid(order: any) {
    return order.payStatus === 'paid';
  }

  private isOffline(order: any) {
    return Boolean(order.customerProfileId) || ['staff_web', 'staff_miniapp'].includes(order.source);
  }

  private sourceBreakdown(orders: any[]) {
    const result: Record<string, { orders: number; revenueFen: number }> = {
      online: { orders: 0, revenueFen: 0 },
      offline: { orders: 0, revenueFen: 0 },
    };
    for (const order of orders) {
      if (!this.isPaid(order)) continue;
      const source = this.isOffline(order) ? 'offline' : 'online';
      result[source].orders += 1;
      result[source].revenueFen += order.paidFen || 0;
    }
    return result;
  }

  /** 今日实时数据 */
  async getToday() {
    const today = this.dateKey(new Date());
    const todayStart = this.startOfBeijingDay(today);
    const tomorrowStart = this.startOfBeijingDay(this.dateAtOffset(today, 1));

    if (this.prisma.enabled) {
      const orders = await this.prisma.washOrder.findMany({
        where: { createdAt: { gte: todayStart, lt: tomorrowStart }, payStatus: 'paid' },
        select: { id: true, paidFen: true, items: { select: { qty: true } } },
      });
      const totalOrders = orders.length;
      const totalRevenueFen = orders.reduce((sum, order) => sum + order.paidFen, 0);
      const totalItems = orders.reduce((sum, order) => sum + order.items.reduce((itemSum, item) => itemSum + item.qty, 0), 0);
      return {
        date: today,
        totalOrders,
        totalRevenueFen,
        avgOrderValueFen: totalOrders ? Math.round(totalRevenueFen / totalOrders) : 0,
        totalItems,
      };
    }

    const orders = this.orders.listForStatistics().filter((order) =>
      this.dateKey(order.createdAt) === today && this.isPaid(order),
    );
    const totalOrders = orders.length;
    const totalRevenueFen = orders.reduce((sum, order) => sum + (order.paidFen || 0), 0);
    const totalItems = orders.reduce((sum, order) => sum + (order.items || []).reduce((itemSum: number, item: any) => itemSum + item.qty, 0), 0);
    return {
      date: today,
      totalOrders,
      totalRevenueFen,
      avgOrderValueFen: totalOrders ? Math.round(totalRevenueFen / totalOrders) : 0,
      totalItems,
    };
  }

  /** 近 N 日趋势（默认 7 天） */
  async getTrend(days = 7) {
    const today = this.dateKey(new Date());
    const firstDay = this.dateAtOffset(today, -days + 1);
    const startDate = this.startOfBeijingDay(firstDay);
    const endDate = this.startOfBeijingDay(this.dateAtOffset(today, 1));
    const dailyMap = new Map<string, { orders: number; revenueFen: number }>();
    for (let i = 0; i < days; i++) {
      dailyMap.set(this.dateAtOffset(firstDay, i), { orders: 0, revenueFen: 0 });
    }

    if (this.prisma.enabled) {
      const orders = await this.prisma.washOrder.findMany({
        where: { createdAt: { gte: startDate, lt: endDate }, payStatus: 'paid' },
        select: { createdAt: true, paidFen: true },
      });
      for (const order of orders) {
        const entry = dailyMap.get(this.dateKey(order.createdAt));
        if (entry) {
          entry.orders += 1;
          entry.revenueFen += order.paidFen;
        }
      }
    } else {
      for (const order of this.orders.listForStatistics()) {
        if (!this.isPaid(order)) continue;
        const entry = dailyMap.get(this.dateKey(order.createdAt));
        if (entry) {
          entry.orders += 1;
          entry.revenueFen += order.paidFen || 0;
        }
      }
    }

    return Array.from(dailyMap.entries()).map(([date, data]) => ({ date, ...data }));
  }

  /** 热门商品 TOP N；仅统计有效订单明细（排除已取消与已退款订单），反映真实有效服务热度。 */
  async getTopProducts(limit = 5) {
    if (this.prisma.enabled) {
      const items = await this.prisma.orderItem.groupBy({
        by: ['productId', 'nameSnap'],
        where: {
          order: {
            status: { not: 'cancelled' },
            payStatus: { not: 'refunded' },
          },
        },
        _sum: { qty: true },
        orderBy: { _sum: { qty: 'desc' } },
        take: limit,
      });
      return items.map((item) => ({
        productId: item.productId,
        name: item.nameSnap,
        totalQty: item._sum.qty || 0,
      }));
    }

    const totals = new Map<string, { productId: string; name: string; totalQty: number }>();
    for (const order of this.orders.listForStatistics()) {
      if (order.status === 'cancelled' || order.payStatus === 'refunded') continue;
      for (const item of order.items || []) {
        const key = `${item.productId}:${item.nameSnap}`;
        const current = totals.get(key) || { productId: item.productId, name: item.nameSnap, totalQty: 0 };
        current.totalQty += item.qty || 0;
        totals.set(key, current);
      }
    }
    return Array.from(totals.values()).sort((a, b) => b.totalQty - a.totalQty).slice(0, limit);
  }

  /** 订单状态分布 */
  async getStatusDistribution() {
    if (this.prisma.enabled) {
      const groups = await this.prisma.washOrder.groupBy({ by: ['status'], _count: { id: true } });
      return groups.map((group) => ({ status: group.status, count: group._count.id }));
    }
    const totals = new Map<string, number>();
    for (const order of this.orders.listForStatistics()) {
      totals.set(order.status, (totals.get(order.status) || 0) + 1);
    }
    return Array.from(totals, ([status, count]) => ({ status, count }));
  }

  /** 门店待处理订单角标计数（供导航与订单页签轻量轮询） */
  async getBadges() {
    const dist = await this.getStatusDistribution();
    const map = new Map(dist.map((row) => [row.status, row.count]));
    const pendingPay = map.get('pending_pay') || 0;
    const pendingPickup = map.get('pending_pickup') || 0;
    const exception = map.get('exception') || 0;
    const pendingDelivery = map.get('pending_delivery') || 0;
    return {
      pendingPay,
      pendingPickup,
      exception,
      pendingDelivery,
      totalTodo: pendingPay + pendingPickup + exception,
    };
  }

  /** 完整看板数据 */
  async getDashboard(days = 7) {
    const safeDays = Math.min(Math.max(Number(days) || 7, 1), 30);
    const [today, trend, topProducts, statusDist] = await Promise.all([
      this.getToday(), this.getTrend(safeDays), this.getTopProducts(5), this.getStatusDistribution(),
    ]);
    const allOrders = this.prisma.enabled
      ? await this.prisma.washOrder.findMany({
          where: { createdAt: { gte: this.startOfBeijingDay(today.date), lt: this.startOfBeijingDay(this.dateAtOffset(today.date, 1)) } },
          select: { source: true, customerProfileId: true, payStatus: true, paidFen: true },
        })
      : this.orders.listForStatistics().filter((order) => this.dateKey(order.createdAt) === today.date);
    return {
      today, trend, topProducts, statusDist, trendDays: safeDays,
      sourceBreakdown: this.sourceBreakdown(allOrders),
      sourceBreakdownNote: '来源按是否关联线下顾客档案/门店代录来源区分；收入与订单数仅计已收款，已退款和未收款不计。today/trend 按北京时间创建日期统计；热门商品排除已取消与已退款订单。',
    };
  }
}
