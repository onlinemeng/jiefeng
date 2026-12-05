import { c as f, R as t } from "./styles-BFnsTFwN.mjs";
import { c as m } from "./button-DA1MhC1_.mjs";
import { c as a } from "./kit-DJVx03Zq.mjs";
import { O as w } from "./order-meta-DYV-PDEH.mjs";
function b() {
  const [r, s] = t.useState({ type: "", status: "", closed: !1 });
  return t.useEffect(() => {
    const n = (e) => s(e.detail);
    return window.addEventListener("jf:order-status", n), typeof window.publishOrderStatus == "function" && window.publishOrderStatus(), () => window.removeEventListener("jf:order-status", n);
  }, []), r;
}
const g = (r) => a("setOrderStatusFilter", "jf:order-status-change", r);
function E() {
  const [r, s] = t.useState({});
  return t.useEffect(() => {
    const n = (e) => {
      e?.detail && s(e.detail);
    };
    return window.addEventListener("jf:order-badges", n), typeof window.publishOrderBadges == "function" && window.publishOrderBadges(), () => window.removeEventListener("jf:order-badges", n);
  }, []), r;
}
const k = {
  exception: "exception",
  pending_pay: "pendingPay",
  pending_pickup: "pendingPickup",
  pending_delivery: "pendingDelivery"
};
function v() {
  const { status: r, closed: s } = b(), n = E();
  return w.map((e, o) => {
    const d = s ? !!e.closed : !e.closed && e.status === r, c = k[e.status], l = c ? Number(n[c] || 0) : 0, p = l > 0 ? l > 99 ? "99+" : String(l) : void 0;
    return /* @__PURE__ */ t.createElement(
      "button",
      {
        key: o,
        type: "button",
        className: m("order-tab", d && "active"),
        "data-status": e.status,
        "data-closed": e.closed ? "true" : void 0,
        "data-badge": p,
        "aria-pressed": d,
        onClick: () => g(e.closed ? "closed" : e.status)
      },
      e.label
    );
  });
}
function y() {
  const [r, s] = t.useState({ options: [], target: "", allSelected: !1, busy: !1 });
  return t.useEffect(() => {
    const n = (e) => s(e.detail);
    return window.addEventListener("jf:order-bulk", n), typeof window.publishOrderBulk == "function" && window.publishOrderBulk(), () => window.removeEventListener("jf:order-bulk", n);
  }, []), r;
}
const S = (r) => {
  typeof window.publishOrderBulk == "function" ? window.publishOrderBulk({ target: r }) : window.dispatchEvent(new CustomEvent("jf:order-bulk-target", { detail: { target: r } }));
};
function O() {
  const { options: r, target: s, allSelected: n, busy: e } = y();
  return /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement("label", { className: "order-bulk-select-all" }, /* @__PURE__ */ t.createElement("input", { className: "order-check", type: "checkbox", id: "orderSelectAll", checked: n, onChange: (o) => a("toggleOrderSelection", "jf:order-select-all", o.currentTarget.checked) }), "全选本页"), /* @__PURE__ */ t.createElement("select", { id: "orderBulkStatus", "aria-label": "批量推进目标状态", value: s, onChange: (o) => S(o.currentTarget.value) }, /* @__PURE__ */ t.createElement("option", { value: "" }, "批量推进到…"), r.map((o) => /* @__PURE__ */ t.createElement("option", { key: o.value, value: o.value }, o.label))), /* @__PURE__ */ t.createElement("button", { type: "button", className: "mini-btn", disabled: e, onClick: () => a("bulkAdvanceOrders", "jf:order-bulk-advance") }, e ? "处理中…" : "执行批量流转"), /* @__PURE__ */ t.createElement("button", { type: "button", className: "mini-btn", onClick: () => a("loadOrderList", "jf:order-list-reload") }, "刷新列表"), /* @__PURE__ */ t.createElement("span", { className: "order-filter-note" }, "团购订单仅查看购买与核销信息，状态变更通过原核销流程处理"));
}
const i = document.getElementById("orderTabs");
i && f.createRoot(i).render(/* @__PURE__ */ t.createElement(v, null));
const u = document.querySelector("#orderListCard .order-bulk");
u && f.createRoot(u).render(/* @__PURE__ */ t.createElement(O, null));
export {
  O as OrderBulkBar,
  v as OrderStatusTabs
};
