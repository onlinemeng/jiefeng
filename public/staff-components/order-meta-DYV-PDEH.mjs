const s = [
  { status: "", label: "进行中" },
  { status: "exception", label: "异常优先" },
  { status: "group_active", label: "团购待使用" },
  { status: "pending_pay", label: "待支付" },
  { status: "pending_pickup", label: "待取衣" },
  { status: "received", label: "已收衣" },
  { status: "washing", label: "洗护中" },
  { status: "qc", label: "质检中" },
  { status: "pending_delivery", label: "待送回" },
  { status: "group_closed", label: "团购已使用/结束" },
  { status: "", label: "已完成/取消", closed: !0 }
], t = ["外套", "上衣", "裤装", "裙服", "家纺", "鞋包", "配饰", "其他"];
export {
  t as G,
  s as O
};
