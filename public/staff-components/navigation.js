import { R as e, c as u } from "./styles-BFnsTFwN.mjs";
import { B as v } from "./button-DA1MhC1_.mjs";
const m = [
  ["redeem", "核销", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z" }), /* @__PURE__ */ e.createElement("path", { d: "M9 9h6m-6 3h6m-6 3h3" }))],
  ["order", "订单", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M7 4h10a2 2 0 0 1 2 2v14H5V6a2 2 0 0 1 2-2z" }), /* @__PURE__ */ e.createElement("path", { d: "M9 4.5h6M8 9h8M8 13h8M8 17h5" }))],
  ["catalog", "商品", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M4 8h16l-1 12H5L4 8zM8 8l4-5 4 5" }), /* @__PURE__ */ e.createElement("path", { d: "M9 12v4m6-4v4" }))],
  ["ext", "外部券", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M3 4h2l2.3 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 2-1.6L21 8H6" }), /* @__PURE__ */ e.createElement("circle", { cx: "10", cy: "20", r: "1" }), /* @__PURE__ */ e.createElement("circle", { cx: "18", cy: "20", r: "1" }))],
  ["member", "用户", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("circle", { cx: "9", cy: "8", r: "3" }), /* @__PURE__ */ e.createElement("path", { d: "M3.5 19.5v-1.2A5.3 5.3 0 0 1 8.8 13h.4a5.3 5.3 0 0 1 5.3 5.3v1.2" }), /* @__PURE__ */ e.createElement("rect", { x: "14.5", y: "6.5", width: "6.5", height: "5", rx: "1" }), /* @__PURE__ */ e.createElement("path", { d: "M14.5 9h6.5" }))],
  ["content", "装修", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" }), /* @__PURE__ */ e.createElement("path", { d: "M4 5.5v15M8 7h8m-8 4h8" }))],
  ["team", "店员", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("circle", { cx: "9", cy: "8", r: "3" }), /* @__PURE__ */ e.createElement("path", { d: "M3.5 20v-1.5A5.5 5.5 0 0 1 9 13h1a5.5 5.5 0 0 1 5.5 5.5V20zM16 5.5a3 3 0 0 1 0 5.8m2.5 2.1A4 4 0 0 1 22 17v2" }))],
  ["stats", "数据", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M4 20V11m5 9V5m5 15v-7m5 7V8" }))],
  ["finance", "财务", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("rect", { x: "3", y: "5", width: "18", height: "14", rx: "2" }), /* @__PURE__ */ e.createElement("path", { d: "M16 12h.01M3 9.5h18M7 14.5h5" }))],
  ["marketing", "营销", /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("path", { d: "M4 15V9l12-4v14zM16 9h3a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3M7 16l1.5 5h3L10 15" }))]
];
function g() {
  const [d, h] = e.useState("redeem"), [c, E] = e.useState({ totalTodo: 0, exception: 0 });
  return e.useEffect(() => {
    const t = (r) => {
      const a = r?.detail?.name || document.querySelector(".tab-btn.active[data-tab]")?.dataset.tab;
      a && h(a);
    }, l = (r) => {
      r?.detail && E(r.detail);
    }, o = (r) => {
      const a = r.detail?.name;
      m.some(([n]) => n === a) && (typeof window.__jfSwitchTab == "function" ? window.__jfSwitchTab(a) : (document.querySelectorAll(".tab-page").forEach((n) => n.classList.add("hidden")), document.getElementById(`tab-${a}`)?.classList.remove("hidden"), document.querySelectorAll(".tab-btn[data-tab]").forEach((n) => {
        const i = n.dataset.tab === a;
        n.classList.toggle("active", i), n.setAttribute("aria-pressed", String(i)), i ? n.setAttribute("aria-current", "page") : n.removeAttribute("aria-current");
      }), window.dispatchEvent(new CustomEvent("jf:tab-change", { detail: { name: a } }))));
    };
    return window.addEventListener("jf:tab-change", t), window.addEventListener("jf:navigate", o), window.addEventListener("jf:order-badges", l), t(), typeof window.publishOrderBadges == "function" && window.publishOrderBadges(), () => {
      window.removeEventListener("jf:tab-change", t), window.removeEventListener("jf:navigate", o), window.removeEventListener("jf:order-badges", l);
    };
  }, []), /* @__PURE__ */ e.createElement("nav", { className: "jf-nav", "aria-label": "后台功能导航" }, m.map(([t, l, o]) => {
    const r = t === "order" && Number(c.totalTodo) > 0 ? c.totalTodo > 99 ? "99+" : String(c.totalTodo) : void 0, a = t === "order" && Number(c.exception) > 0 ? "danger" : void 0;
    return /* @__PURE__ */ e.createElement(v, { key: t, asChild: !0, variant: "ghost", className: "jf-nav-button", "aria-current": d === t ? "page" : void 0 }, /* @__PURE__ */ e.createElement(
      "button",
      {
        type: "button",
        className: `tab-btn${d === t ? " active" : ""}`,
        "data-tab": t,
        "data-badge": r,
        "data-badge-tone": a,
        "aria-pressed": d === t,
        onClick: () => window.dispatchEvent(new CustomEvent("jf:navigate", { detail: { name: t } }))
      },
      /* @__PURE__ */ e.createElement("svg", { "aria-hidden": "true", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round" }, o),
      /* @__PURE__ */ e.createElement("span", null, l)
    ));
  }));
}
const s = document.getElementById("staffNavigationMount");
s && u.createRoot(s).render(/* @__PURE__ */ e.createElement(g, null));
