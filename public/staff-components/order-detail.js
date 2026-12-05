import { c as y, R as t } from "./styles-BFnsTFwN.mjs";
import { r as b } from "./index-CoXBqsO-.mjs";
import { c as h } from "./button-DA1MhC1_.mjs";
import { c as i } from "./kit-DJVx03Zq.mjs";
const g = { cash: "现金", wechat_offline: "微信线下支付", alipay_offline: "支付宝线下支付", other_offline: "其他线下方式", stored: "会员余额" }, N = /* @__PURE__ */ new Set(["exception", "refunding"]), E = /* @__PURE__ */ new Set(["completed", "cancelled"]), T = /* @__PURE__ */ new Set(["used", "refunded", "expired"]), w = "exception-badge", u = (e) => typeof window.fen == "function" ? window.fen(e) : "¥" + (e / 100).toFixed(2), m = (e) => String(e || "").slice(0, 16).replace("T", " "), F = (e) => typeof window.formatOrderAddress == "function" ? window.formatOrderAddress(e) : "", r = (e) => !!(e.customerProfileId || e.source && e.source !== "miniprogram");
function v({ order: e }) {
  if (typeof e.goodsFen != "number") return null;
  const n = [`商品小计 ${u(e.goodsFen)}`], a = Number(e.deliveryFen || 0), l = Number(e.deliveryFreeFen || 0), s = Number(e.couponFen || 0);
  return a > 0 ? n.push(`取送费 +${u(a)}`) : l > 0 ? n.push(`取送费 ¥0.00（会员减免 -${u(l)}）`) : n.push(e.pickupType === "home" ? "上门免配送费" : "到店免配送费"), s > 0 && n.push(`优惠券抵扣 -${u(s)}${e.couponTitle ? `（${e.couponTitle}）` : ""}`), /* @__PURE__ */ t.createElement(t.Fragment, null, "费用构成：", n.join(" · "), /* @__PURE__ */ t.createElement("br", null));
}
function A({ order: e, isGroupOrder: n, offline: a }) {
  const l = e.customer || {}, s = g[e.payment?.channel || e.payChannel] || e.payment?.channel || e.payChannel || "未收款", c = F(e.address), d = l.phone ? /* @__PURE__ */ t.createElement(t.Fragment, null, l.nickname || "顾客", " ", /* @__PURE__ */ t.createElement("a", { href: `tel:${l.phone}`, style: { color: "#16283F" } }, "📞 ", l.phone)) : /* @__PURE__ */ t.createElement(t.Fragment, null, l.nickname || "", l.nickname ? `（${l.id || e.userId || ""}）` : l.id || e.userId || "顾客信息未提供");
  return /* @__PURE__ */ t.createElement(t.Fragment, null, "订单类型：", n ? "小程序团购订单" : a ? "门店代录洗护订单" : "小程序洗护订单", /* @__PURE__ */ t.createElement("br", null), "顾客：", d, /* @__PURE__ */ t.createElement("br", null), !n && a ? /* @__PURE__ */ t.createElement(t.Fragment, null, "来源：", e.source || "门店代录", " · 创建人：", e.createdBy || "未记录", /* @__PURE__ */ t.createElement("br", null), "收款方式：", s, /* @__PURE__ */ t.createElement("br", null), e.payment ? /* @__PURE__ */ t.createElement(t.Fragment, null, "原实收：", u(e.payment.amountFen), " · 收款时间：", m(e.payment.paidAt), " · 收款店员：", e.payment.staffId || "未记录", /* @__PURE__ */ t.createElement("br", null), "收款说明：", e.payment.note || "无", /* @__PURE__ */ t.createElement("br", null), e.payment.status === "refunded" ? /* @__PURE__ */ t.createElement(t.Fragment, null, "退款时间：", m(e.payment.refundedAt), " · 退款店员：", e.payment.refundedBy || "未记录", /* @__PURE__ */ t.createElement("br", null), "退款原因：", e.payment.refundNote || "无", /* @__PURE__ */ t.createElement("br", null)) : null) : null) : null, n ? /* @__PURE__ */ t.createElement(t.Fragment, null, "团购套餐：", e.groupName || "团购套餐", /* @__PURE__ */ t.createElement("br", null), "套餐内容：", Number(e.itemCount) || 1, " 件 · 有效期至 ", e.groupValidTo || "以券面为准", /* @__PURE__ */ t.createElement("br", null), "购买渠道：", e.payChannel === "stored" ? "会员卡余额" : e.payChannel === "wxpay" ? "微信支付" : "记录未标明", /* @__PURE__ */ t.createElement("br", null)) : /* @__PURE__ */ t.createElement(t.Fragment, null, "取送：", e.pickupType === "home" ? "上门取送" : "到店自送", /* @__PURE__ */ t.createElement("br", null), e.pickupType === "home" ? /* @__PURE__ */ t.createElement("div", null, /* @__PURE__ */ t.createElement("b", null, "预约取衣："), e.etaText ? e.etaText : "未记录预约时段") : null, e.pickupType === "home" ? /* @__PURE__ */ t.createElement("div", { className: "order-detail-address" }, /* @__PURE__ */ t.createElement("b", null, "下单地址："), c || "未填写地址", e.address?.contact ? " · 联系人：" + e.address.contact : "", e.address?.phone ? " · 电话：" + e.address.phone : "") : null, /* @__PURE__ */ t.createElement(v, { order: e })), "金额：", u(e.payableFen), "（", e.payStatus === "paid" ? "已支付" : e.payStatus === "refunded" ? "已退款" : "未支付", "）", /* @__PURE__ */ t.createElement("br", null), n && e.couponCode ? /* @__PURE__ */ t.createElement(t.Fragment, null, "团购券码：", e.couponCode, /* @__PURE__ */ t.createElement("br", null)) : null, n && e.usedAt ? /* @__PURE__ */ t.createElement(t.Fragment, null, "核销时间：", m(e.usedAt), /* @__PURE__ */ t.createElement("br", null)) : null, e.remark ? /* @__PURE__ */ t.createElement(t.Fragment, null, "顾客下单备注：", e.remark, /* @__PURE__ */ t.createElement("br", null)) : null, "下单：", m(e.createdAt));
}
const k = {
  received: "确认收衣",
  washing: "开始洗护",
  qc: "送质检",
  pending_delivery: "质检完成 · 待送回",
  delivering: "安排送衣",
  completed: "完成订单",
  cancelled: "取消订单",
  exception: "标记异常"
}, x = (e, n) => e.status === "exception" && n.status !== "exception" ? `恢复：${n.statusText}` : k[n.status] || n.statusText;
function B({ order: e, isGroupOrder: n, offline: a }) {
  const l = E.has(e.status), s = a && e.payStatus === "unpaid" && e.status === "pending_pay" && !!e.customerProfileId;
  return t.useLayoutEffect(() => {
    if (!s) return;
    const c = document.getElementById("staffBalancePayBtn");
    document.getElementById("staffBalanceSummary") && (c && (c.disabled = !0), i("loadStaffOrderBalance", null, e.id));
  }, [s, e.id]), /* @__PURE__ */ t.createElement(t.Fragment, null, (e.nextStatuses || []).map((c) => /* @__PURE__ */ t.createElement("button", { key: c.status, type: "button", className: c.status === "exception" || c.status === "cancelled" ? "btn-line" : "btn-gold", onClick: () => i("advanceOrder", null, c.status, c.statusText) }, x(e, c))), a && e.payStatus === "unpaid" && e.status === "pending_pay" ? /* @__PURE__ */ t.createElement(t.Fragment, null, e.customerProfileId ? /* @__PURE__ */ t.createElement("div", { className: "offline-payment-box" }, /* @__PURE__ */ t.createElement("b", null, "会员余额支付"), /* @__PURE__ */ t.createElement("div", { className: "muted", style: { margin: "8px 0" }, id: "staffBalanceSummary" }, "正在查询档案余额…"), /* @__PURE__ */ t.createElement("button", { type: "button", className: "btn-gold", id: "staffBalancePayBtn", "aria-label": "会员余额支付", onClick: () => i("payStaffOrderBalance", null, e.id) }, "余额支付")) : null, /* @__PURE__ */ t.createElement("div", { className: "offline-payment-box" }, /* @__PURE__ */ t.createElement("label", null, "登记实际线下收款"), /* @__PURE__ */ t.createElement("div", { className: "ext-row" }, /* @__PURE__ */ t.createElement("select", { id: "offlinePayChannel" }, /* @__PURE__ */ t.createElement("option", { value: "cash" }, "现金"), /* @__PURE__ */ t.createElement("option", { value: "wechat_offline" }, "微信线下支付"), /* @__PURE__ */ t.createElement("option", { value: "alipay_offline" }, "支付宝线下支付"), /* @__PURE__ */ t.createElement("option", { value: "other_offline" }, "其他线下方式")), /* @__PURE__ */ t.createElement("input", { id: "offlinePayAmount", type: "number", min: "0.01", step: "0.01", defaultValue: (Number(e.payableFen || 0) / 100).toFixed(2), "aria-label": "实收金额" })), /* @__PURE__ */ t.createElement("input", { id: "offlinePayNote", maxLength: 100, placeholder: "收款说明（选填）" }), /* @__PURE__ */ t.createElement("button", { type: "button", className: "btn-primary", id: "offlinePaySubmit", onClick: () => i("recordOfflinePayment", null) }, "确认已收款"), /* @__PURE__ */ t.createElement("div", { className: "coupon-meta" }, "仅在顾客实际完成支付后登记，金额须与应付金额一致。"))) : null, e.payStatus === "paid" && !l && !n ? /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement("button", { type: "button", className: "btn-line", onClick: () => i("refundOrder", null) }, a ? "登记已线下退款" : "退款并取消"), /* @__PURE__ */ t.createElement("div", { className: "coupon-meta" }, a ? "请先实际退还顾客款项，再填写原因登记。此操作只记录退款，不发起资金退还。" : "当前仅更新系统账务状态并退回优惠券，尚未接入微信原路退款。")) : null, e.payStatus === "refunded" ? /* @__PURE__ */ t.createElement("div", { className: "coupon-meta" }, "已退款 ", u(e.paidFen)) : null, a && e.items?.length ? /* @__PURE__ */ t.createElement("button", { type: "button", className: "btn-line", onClick: () => i("printCustomerReceipt", null, e) }, "打印顾客收衣小票") : null);
}
function S() {
  const [e, n] = t.useState({ seq: 0, order: null });
  return t.useEffect(() => {
    const a = (l) => n(l.detail);
    return window.addEventListener("jf:order-detail", a), typeof window.publishOrderDetail == "function" && window.publishOrderDetail(), () => window.removeEventListener("jf:order-detail", a);
  }, []), e;
}
const o = (e, n) => {
  const a = document.getElementById(n);
  return a ? b.createPortal(e, a) : null;
};
function C() {
  const e = S(), n = e.order;
  return n ? /* @__PURE__ */ t.createElement(t.Fragment, { key: e.seq }, o(`${n.orderNo} · ${O(n, p(n))}`, "oTitle"), o(/* @__PURE__ */ t.createElement(A, { key: "meta", order: n, isGroupOrder: p(n), offline: r(n) }), "oMeta"), o(/* @__PURE__ */ t.createElement("span", { className: h("status", $(n)) }, n.statusText), "oStatus"), o(/* @__PURE__ */ t.createElement(I, { key: "timeline", order: n }), "oTimeline"), o(/* @__PURE__ */ t.createElement(B, { key: "actions", order: n, isGroupOrder: p(n), offline: r(n) }), "oActions")) : null;
}
const p = (e) => e.orderType === "group", O = (e, n) => n ? `${e.groupName || "团购套餐"} · 券码 ${e.couponCode || ""}` : (e.items || []).map((a) => `${a.name}×${Number(a.qty || 0)}`).join("、"), $ = (e) => N.has(e.status) ? w : E.has(e.status) || p(e) && T.has(e.status) ? "status-used" : "status-active";
function I({ order: e }) {
  const n = p(e) ? [/* @__PURE__ */ t.createElement("span", { key: "buy" }, "购买成功 · ", m(e.purchasedAt || e.createdAt)), ...e.usedAt ? [/* @__PURE__ */ t.createElement("span", { key: "used" }, e.statusText, " · ", m(e.usedAt))] : []] : (e.timeline || []).map((a, l) => /* @__PURE__ */ t.createElement("span", { key: `${a.at}-${l}` }, a.statusText, " · ", m(a.at)));
  return n.length ? n : /* @__PURE__ */ t.createElement("span", null, "暂无状态记录");
}
const f = document.getElementById("orderDetailMount");
f && y.createRoot(f).render(/* @__PURE__ */ t.createElement(C, null));
