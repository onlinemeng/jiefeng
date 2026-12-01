import { c as s, R as e } from "./styles-BFnsTFwN.mjs";
import { c as n } from "./kit-DJVx03Zq.mjs";
function r() {
  return /* @__PURE__ */ e.createElement("div", { className: "card", id: "extCard" }, /* @__PURE__ */ e.createElement("label", null, "外部平台券（顾客出示美团/抖音券码，登记后请去平台商户端核销）"), /* @__PURE__ */ e.createElement("div", { className: "ext-row" }, /* @__PURE__ */ e.createElement("select", { id: "extPlatform" }, /* @__PURE__ */ e.createElement("option", { value: "meituan" }, "美团"), /* @__PURE__ */ e.createElement("option", { value: "douyin" }, "抖音")), /* @__PURE__ */ e.createElement("input", { id: "extCode", type: "text", placeholder: "平台券码", autoComplete: "off" })), /* @__PURE__ */ e.createElement("button", { className: "btn-primary", type: "button", onClick: () => n("registerExt") }, "登记券码"), /* @__PURE__ */ e.createElement("button", { className: "btn-line", type: "button", onClick: () => n("toggleExtList") }, "查看登记记录"));
}
function m({ row: t }) {
  return t.ops === "pending" ? /* @__PURE__ */ e.createElement("div", { className: "ext-ops" }, /* @__PURE__ */ e.createElement("button", { className: "mini-btn ok", type: "button", onClick: () => n("verifyExt", null, t.id, "verified") }, "已核销"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn", type: "button", onClick: () => n("verifyExt", null, t.id, "rejected") }, "拒绝"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn warn", type: "button", onClick: () => n("exceptionExt", null, t.id) }, "异常")) : t.ops === "exception" ? /* @__PURE__ */ e.createElement("div", { className: "ext-ops" }, /* @__PURE__ */ e.createElement("button", { className: "mini-btn", type: "button", onClick: () => n("reopenExt", null, t.id) }, "纠正回待核销")) : null;
}
function o({ row: t }) {
  return /* @__PURE__ */ e.createElement("div", { className: "ext-item" }, /* @__PURE__ */ e.createElement("div", { className: "ext-head" }, /* @__PURE__ */ e.createElement("b", null, t.platformText), ` ${t.codeMasked}`, /* @__PURE__ */ e.createElement("span", { className: `status ${t.statusClass}` }, t.statusText)), /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, t.meta), /* @__PURE__ */ e.createElement(m, { row: t }));
}
function u() {
  const [t, i] = e.useState({ listOpen: !1, rows: null });
  return e.useEffect(() => {
    const a = (c) => i(c.detail);
    return window.addEventListener("jf:ext", a), typeof window.publishExt == "function" && window.publishExt(), () => window.removeEventListener("jf:ext", a);
  }, []), /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement(r, null), /* @__PURE__ */ e.createElement("div", { id: "extListCard", className: t.listOpen ? "card" : "card hidden" }, /* @__PURE__ */ e.createElement("div", { id: "extList" }, t.rows && t.rows.length === 0 ? /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, "暂无登记记录") : (t.rows || []).map((a) => /* @__PURE__ */ e.createElement(o, { key: a.id, row: a })))));
}
const l = document.getElementById("extMount");
l && s.createRoot(l).render(/* @__PURE__ */ e.createElement(u, null));
