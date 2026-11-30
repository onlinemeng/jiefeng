import { R as n } from "./styles-DrLtljP8.mjs";
import { B as s, c as m } from "./button-BoxJBLrW.mjs";
function p(e, t, ...a) {
  const r = window[e];
  if (typeof r == "function") return r(...a);
  t && window.dispatchEvent(new CustomEvent(t, { detail: a[0] }));
}
function v(e) {
  return (t) => {
    (t.key === "Enter" || t.key === " ") && (t.preventDefault(), e(t));
  };
}
function y({ phase: e, loadingText: t = "正在加载…", empty: a = null, error: r = null, onRetry: l, retryLabel: i = "重试" }) {
  return e === "loading" ? /* @__PURE__ */ n.createElement("div", { className: "order-loading", role: "status" }, t) : e === "error" ? /* @__PURE__ */ n.createElement("div", { className: "order-error", role: "alert" }, /* @__PURE__ */ n.createElement("span", null, r || "网络异常，加载失败"), /* @__PURE__ */ n.createElement(s, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: l }, i)) : e === "ready" && a ? a : null;
}
const b = ({ title: e, description: t }) => /* @__PURE__ */ n.createElement("div", { className: "order-empty" }, /* @__PURE__ */ n.createElement("div", null, /* @__PURE__ */ n.createElement("b", { className: "order-empty-title" }, e), t ? /* @__PURE__ */ n.createElement("span", null, t) : null));
function d(e, t) {
  const a = /* @__PURE__ */ new Set([1, t]);
  for (let r = Math.max(1, e - 2); r <= Math.min(t, e + 2); r += 1) a.add(r);
  return [...a].sort((r, l) => r - l);
}
function N({ page: e, totalPages: t, onChange: a, label: r = "分页" }) {
  if (!t) return null;
  const l = d(e, t);
  return /* @__PURE__ */ n.createElement("nav", { className: "order-pagination", "aria-label": r }, /* @__PURE__ */ n.createElement(s, { type: "button", variant: "outline", size: "sm", className: "mini-btn", disabled: e <= 1, onClick: () => a(e - 1) }, "上一页"), l.map((i, u) => {
    const o = i === e, c = l[u - 1];
    return /* @__PURE__ */ n.createElement(n.Fragment, { key: i }, c && i - c > 1 ? /* @__PURE__ */ n.createElement("span", { className: "order-page-ellipsis", "aria-hidden": "true" }, "…") : null, /* @__PURE__ */ n.createElement("button", { type: "button", className: m("order-page-button", o && "active"), "aria-current": o ? "page" : void 0, "aria-label": `第 ${i} 页`, onClick: () => {
      o || a(i);
    } }, i));
  }), /* @__PURE__ */ n.createElement(s, { type: "button", variant: "outline", size: "sm", className: "mini-btn", disabled: e >= t, onClick: () => a(e + 1) }, "下一页"));
}
export {
  b as E,
  y as L,
  N as P,
  p as c,
  v as k
};
