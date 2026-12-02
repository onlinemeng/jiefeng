import { c as u, R as e } from "./styles-BFnsTFwN.mjs";
import { c as d } from "./button-DA1MhC1_.mjs";
import { c as a } from "./kit-DJVx03Zq.mjs";
import { O as i } from "./order-meta-DYV-PDEH.mjs";
function m() {
  const [r, n] = e.useState({ type: "", status: "", closed: !1 });
  return e.useEffect(() => {
    const t = (l) => n(l.detail);
    return window.addEventListener("jf:order-status", t), typeof window.publishOrderStatus == "function" && window.publishOrderStatus(), () => window.removeEventListener("jf:order-status", t);
  }, []), r;
}
const f = (r) => a("setOrderStatusFilter", "jf:order-status-change", r);
function p() {
  const { status: r, closed: n } = m();
  return i.map((t, l) => {
    const s = n ? !!t.closed : !t.closed && t.status === r;
    return /* @__PURE__ */ e.createElement(
      "button",
      {
        key: l,
        type: "button",
        className: d("order-tab", s && "active"),
        "data-status": t.status,
        "data-closed": t.closed ? "true" : void 0,
        "aria-pressed": s,
        onClick: () => f(t.closed ? "closed" : t.status)
      },
      t.label
    );
  });
}
function b() {
  const [r, n] = e.useState({ options: [], target: "", allSelected: !1, busy: !1 });
  return e.useEffect(() => {
    const t = (l) => n(l.detail);
    return window.addEventListener("jf:order-bulk", t), typeof window.publishOrderBulk == "function" && window.publishOrderBulk(), () => window.removeEventListener("jf:order-bulk", t);
  }, []), r;
}
const w = (r) => {
  typeof window.publishOrderBulk == "function" ? window.publishOrderBulk({ target: r }) : window.dispatchEvent(new CustomEvent("jf:order-bulk-target", { detail: { target: r } }));
};
function k() {
  const { options: r, target: n, allSelected: t, busy: l } = b();
  return /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("label", { className: "order-bulk-select-all" }, /* @__PURE__ */ e.createElement("input", { className: "order-check", type: "checkbox", id: "orderSelectAll", checked: t, onChange: (s) => a("toggleOrderSelection", "jf:order-select-all", s.currentTarget.checked) }), "全选本页"), /* @__PURE__ */ e.createElement("select", { id: "orderBulkStatus", "aria-label": "批量推进目标状态", value: n, onChange: (s) => w(s.currentTarget.value) }, /* @__PURE__ */ e.createElement("option", { value: "" }, "批量推进到…"), r.map((s) => /* @__PURE__ */ e.createElement("option", { key: s.value, value: s.value }, s.label))), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", disabled: l, onClick: () => a("bulkAdvanceOrders", "jf:order-bulk-advance") }, l ? "处理中…" : "执行批量流转"), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", onClick: () => a("loadOrderList", "jf:order-list-reload") }, "刷新列表"), /* @__PURE__ */ e.createElement("span", { className: "order-filter-note" }, "团购订单仅查看购买与核销信息，状态变更通过原核销流程处理"));
}
const o = document.getElementById("orderTabs");
o && u.createRoot(o).render(/* @__PURE__ */ e.createElement(p, null));
const c = document.querySelector("#orderListCard .order-bulk");
c && u.createRoot(c).render(/* @__PURE__ */ e.createElement(k, null));
export {
  k as OrderBulkBar,
  p as OrderStatusTabs
};
