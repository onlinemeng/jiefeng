/**
 * 门店端字典单一真源（纯常量，服务端 / 浏览器构建均可 import）：Web 工作台（staff-ui 构建时 import）、服务端接口文案、小程序店员端（GET /api/staff/meta 运行时拉取）共用。
 * 新增 / 修改订单页签、订单类型、衣物品类只改这里，三端自动一致。
 */

/** 洗护 + 团购订单状态中文（接口行上的 statusText 也来自这里）。 */
export const ORDER_STATUS_TEXT: Record<string, string> = {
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
  active: '待使用',
  locked: '已锁定',
  used: '已使用',
  refunding: '退款处理中',
  refunded: '已退款',
  expired: '已过期',
};

/** 订单状态页签：与 Web 经典脚本 11 页签语义一致。closed 不在状态机内，表示 includeClosed。 */
export const ORDER_STATUS_TABS: ReadonlyArray<{ status: string; label: string; closed?: boolean }> = [
  { status: '', label: '进行中' },
  { status: 'exception', label: '异常优先' },
  { status: 'group_active', label: '团购待使用' },
  { status: 'pending_pay', label: '待支付' },
  { status: 'pending_pickup', label: '待取衣' },
  { status: 'received', label: '已收衣' },
  { status: 'washing', label: '洗护中' },
  { status: 'qc', label: '质检中' },
  { status: 'pending_delivery', label: '待送回' },
  { status: 'group_closed', label: '团购已使用/结束' },
  { status: '', label: '已完成/取消', closed: true },
];

/** 订单类型筛选（Web `#orderTypeFilter` 与小程序类型选择器共用）。offline / miniprogram 为洗护订单的来源细分。 */
export const ORDER_TYPES: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: '全部订单类型' },
  { value: 'wash', label: '洗护订单' },
  { value: 'offline', label: '门店代录' },
  { value: 'miniprogram', label: '小程序订单' },
  { value: 'group', label: '团购订单' },
];

/** 衣物品类（收衣建档下拉）。 */
export const GARMENT_CATEGORIES: ReadonlyArray<string> = ['外套', '上衣', '裤装', '裙服', '家纺', '鞋包', '配饰', '其他'];

/** 是否启用衣物级状态流转 / 复核（Web 工作台已下线，28d7b90；小程序按此开关隐藏对应 UI）。 */
export const GARMENT_FLOW_ENABLED = false;

