import { c, R as e } from "./styles-BFnsTFwN.mjs";
import { c as d } from "./button-DA1MhC1_.mjs";
import { c as n } from "./kit-DJVx03Zq.mjs";
const i = [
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
];
function b() {
  const [r, a] = e.useState({ type: "", status: "", closed: !1 });
  return e.useEffect(() => {
    const t = (l) => a(l.detail);
    return window.addEventListener("jf:order-status", t), typeof window.publishOrderStatus == "function" && window.publishOrderStatus(), () => window.removeEventListener("jf:order-status", t);
  }, []), r;
}
const p = (r) => n("setOrderStatusFilter", "jf:order-status-change", r);
function f() {
  const { status: r, closed: a } = b();
  return i.map((t, l) => {
    const s = a ? !!t.closed : !t.closed && t.status === r;
    return /* @__PURE__ */ e.createElement(
      "button",
      {
        key: l,
        type: "button",
        className: d("order-tab", s && "active"),
        "data-status": t.status,
        "data-closed": t.closed ? "true" : void 0,
        "aria-pressed": s,
        onClick: () => p(t.closed ? "closed" : t.status)
      },
      t.label
    );
  });
}
function m() {
  const [r, a] = e.useState({ options: [], target: "", allSelected: !1, busy: !1 });
  return e.useEffect(() => {
    const t = (l) => a(l.detail);
    return window.addEventListener("jf:order-bulk", t), typeof window.publishOrderBulk == "function" && window.publishOrderBulk(), () => window.removeEventListener("jf:order-bulk", t);
  }, []), r;
}
const w = (r) => {
  typeof window.publishOrderBulk == "function" ? window.publishOrderBulk({ target: r }) : window.dispatchEvent(new CustomEvent("jf:order-bulk-target", { detail: { target: r } }));
};
function k() {
  const { options: r, target: a, allSelected: t, busy: l } = m();
  return /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("label", { className: "order-bulk-select-all" }, /* @__PURE__ */ e.createElement("input", { className: "order-check", type: "checkbox", id: "orderSelectAll", checked: t, onChange: (s) => n("toggleOrderSelection", "jf:order-select-all", s.currentTarget.checked) }), "全选本页"), /* @__PURE__ */ e.createElement("select", { id: "orderBulkStatus", "aria-label": "批量推进目标状态", value: a, onChange: (s) => w(s.currentTarget.value) }, /* @__PURE__ */ e.createElement("option", { value: "" }, "批量推进到…"), r.map((s) => /* @__PURE__ */ e.createElement("option", { key: s.value, value: s.value }, s.label))), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", disabled: l, onClick: () => n("bulkAdvanceOrders", "jf:order-bulk-advance") }, l ? "处理中…" : "执行批量流转"), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", onClick: () => n("loadOrderList", "jf:order-list-reload") }, "刷新列表"), /* @__PURE__ */ e.createElement("span", { className: "order-filter-note" }, "团购订单仅查看购买与核销信息，状态变更通过原核销流程处理"));
}
const o = document.getElementById("orderTabs");
o && c.createRoot(o).render(/* @__PURE__ */ e.createElement(f, null));
const u = document.querySelector("#orderListCard .order-bulk");
u && c.createRoot(u).render(/* @__PURE__ */ e.createElement(k, null));
export {
  k as OrderBulkBar,
  f as OrderStatusTabs
};
