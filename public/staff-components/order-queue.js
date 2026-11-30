import { c as h, R as t } from "./styles-BFnsTFwN.mjs";
import { c as T } from "./button-CK6qc6Um.mjs";
import { L as x, E as C, P as A, c as m, k as L } from "./kit-Dta6O4uZ.mjs";
const R = /* @__PURE__ */ new Set(["exception", "refunding"]), j = { paid: "已支付", refunded: "已退款" }, P = (e) => typeof window.fen == "function" ? window.fen(e) : "¥" + (e / 100).toFixed(2), F = (e) => typeof window.formatOrderAddress == "function" ? window.formatOrderAddress(e) : [e?.region, e?.detail].map((n) => String(n || "").trim()).filter(Boolean).join(""), _ = (e) => {
  const n = typeof ORDER_STATUS_TEXT > "u" ? {} : ORDER_STATUS_TEXT;
  return e.statusText || n[e.status] || e.status;
}, B = (e) => () => m("loadOrder", "jf:order-open", e), I = () => m("loadOrderList", "jf:order-list-reload");
function Q({ order: e, selected: n, onSelect: s }) {
  const o = e.customer || {}, d = (e.createdAt || "").slice(0, 16).replace("T", " "), a = e.orderType === "group", u = R.has(e.status), S = !!(e.customerProfileId || e.source && e.source !== "miniprogram"), k = j[e.payStatus] || "未支付", O = a ? "团购套餐" : e.pickupType === "home" ? "上门" : "到店", c = e.pickupType === "home" ? e.etaText || "未记录预约时段" : "", l = e.address && typeof e.address == "object" ? e.address : null, p = F(l), f = l && l.contact ? String(l.contact).trim() : "", E = l && l.phone ? String(l.phone).trim() : "", i = [f ? "联系人：" + f : "", E ? "电话：" + E : ""].filter(Boolean).join(" · "), w = "未填写地址", v = a ? e.groupName || "团购套餐" : e.orderNo, r = B(e.orderNo);
  return /* @__PURE__ */ t.createElement("div", { className: T("order-list-row", u && "exception", n && "selected"), "data-order-id": e.id }, /* @__PURE__ */ t.createElement("input", { className: "order-check", type: "checkbox", checked: n, "aria-label": `选中订单 ${e.orderNo || ""}`, onChange: (g) => s(e.id, g.currentTarget.checked, g) }), /* @__PURE__ */ t.createElement("div", { className: "order-cell-main", role: "link", tabIndex: 0, "aria-label": `查看订单 ${e.orderNo || ""}`, onClick: r, onKeyDown: L(r) }, /* @__PURE__ */ t.createElement("span", { className: `order-type-badge ${a ? "group" : "wash"}` }, a ? "团购" : S ? "门店代录" : "小程序"), /* @__PURE__ */ t.createElement("b", null, v, u ? " · 异常待处理" : ""), /* @__PURE__ */ t.createElement("div", { className: "order-cell-sub" }, e.orderNo, a && e.couponCode ? " · 券码 " + e.couponCode : ""), /* @__PURE__ */ t.createElement("div", { className: "order-cell-sub" }, o.nickname || "顾客", o.phone ? " · " + o.phone : ""), c ? /* @__PURE__ */ t.createElement("div", { className: "order-cell-sub" }, "预约取衣：", c) : null, e.staffNote ? /* @__PURE__ */ t.createElement("div", { className: "order-cell-sub" }, "内部备注：", e.staffNote) : null, a ? null : /* @__PURE__ */ t.createElement("div", { className: "order-address-mobile" }, "下单地址：", p || w, i ? /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement("br", null), i) : null)), /* @__PURE__ */ t.createElement("span", { className: T("order-status", u && "exception-badge"), onClick: r }, _(e)), /* @__PURE__ */ t.createElement("span", { onClick: r }, a ? "团购购买" : `${k} · ${O}`), /* @__PURE__ */ t.createElement("span", { onClick: r }, Number(e.itemCount) || 0, " 件 · ", P(e.payableFen || 0)), /* @__PURE__ */ t.createElement("span", { className: "order-cell-sub", onClick: r }, d), /* @__PURE__ */ t.createElement("div", { className: "order-cell-address", onClick: r }, a ? /* @__PURE__ */ t.createElement(t.Fragment, null, "有效期至 ", e.groupValidTo || "以券面为准") : /* @__PURE__ */ t.createElement(t.Fragment, null, c ? /* @__PURE__ */ t.createElement("div", null, "预约：", c) : null, p || w, i ? /* @__PURE__ */ t.createElement("div", { className: "order-cell-sub" }, i) : null)));
}
function N() {
  const [e, n] = t.useState({ phase: "idle" });
  return t.useEffect(() => {
    const s = (o) => n(o.detail);
    return window.addEventListener("jf:order-queue", s), typeof window.publishOrderQueue == "function" && window.publishOrderQueue(), () => window.removeEventListener("jf:order-queue", s);
  }, []), e;
}
const $ = (e, n, s) => {
  if (typeof window.selectOrder == "function") return window.selectOrder(e, n, s);
  window.dispatchEvent(new CustomEvent("jf:order-select", { detail: { id: e, checked: n } }));
}, D = (e) => m("loadOrderList", "jf:order-list-reload", e);
function U() {
  const e = N(), { phase: n, rows: s = [], selected: o = [] } = e, d = t.useMemo(() => new Set(o), [o]);
  return /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement(x, { phase: n, loadingText: "正在加载订单列表…", error: e.message, onRetry: I }), n === "ready" && s.length === 0 ? /* @__PURE__ */ t.createElement(C, { title: "当前没有符合条件的订单", description: "调整搜索关键词或筛选条件后重试；新订单也会显示在此处" }) : null, n === "ready" && s.map((a) => /* @__PURE__ */ t.createElement(Q, { key: a.id, order: a, selected: d.has(a.id), onSelect: $ })));
}
function V() {
  const e = N();
  if (e.phase !== "ready") return null;
  const { page: n, totalPages: s } = e.pagination || {};
  return /* @__PURE__ */ t.createElement(A, { page: n, totalPages: s, onChange: D, label: "订单列表分页" });
}
const y = document.getElementById("orderList");
y && h.createRoot(y).render(/* @__PURE__ */ t.createElement(U, null));
const b = document.getElementById("orderPagination");
b && h.createRoot(b).render(/* @__PURE__ */ t.createElement(V, null));
export {
  U as OrderQueueList,
  V as OrderQueuePagination
};
