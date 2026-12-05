import { c as o, R as t } from "./styles-BFnsTFwN.mjs";
import { c as f } from "./kit-DJVx03Zq.mjs";
const v = [
  ["pending_pay", "待支付"],
  ["pending_pickup", "待取衣"],
  ["received", "已收衣"],
  ["washing", "洗护中"],
  ["qc", "质检中"],
  ["pending_delivery", "待送回"],
  ["delivering", "送回中"],
  ["exception", "异常积压"]
];
function i() {
  const [n, a] = t.useState(null);
  return t.useEffect(() => {
    const r = (e) => a(e.detail);
    return window.addEventListener("jf:stats-report", r), typeof window.publishStatsReport == "function" && window.publishStatsReport(), () => window.removeEventListener("jf:stats-report", r);
  }, []), n;
}
const p = /* @__PURE__ */ t.createElement("div", { className: "coupon-meta" }, "暂无数据");
function N() {
  const n = i();
  if (!n) return /* @__PURE__ */ t.createElement("div", { className: "coupon-meta" }, "加载中…");
  const a = Array.isArray(n.statusDist) ? n.statusDist : [], r = new Map(a.map((e) => [e.status, Number(e.count) || 0]));
  return /* @__PURE__ */ t.createElement("div", { className: "stats-funnel-grid", role: "list", "aria-label": "车间各阶段积压订单数" }, v.map(([e, l]) => {
    const s = r.get(e) || 0, c = e === "exception" && s > 0, E = s > 0;
    return /* @__PURE__ */ t.createElement(
      "button",
      {
        key: e,
        type: "button",
        role: "listitem",
        "data-funnel-status": e,
        className: `stats-funnel-item${c ? " is-urgent" : E ? " is-active" : ""}`,
        onClick: () => f("jumpToOrderStatus", null, e)
      },
      /* @__PURE__ */ t.createElement("span", { className: "stats-funnel-label" }, l),
      /* @__PURE__ */ t.createElement("strong", { className: "stats-funnel-count" }, s),
      /* @__PURE__ */ t.createElement("small", { className: "stats-funnel-unit" }, "笔")
    );
  }));
}
function y() {
  const n = i(), a = Array.isArray(n?.trend) ? n.trend.filter((e) => e && e.date) : [];
  if (!n || !a.length) return p;
  const r = Math.max(...a.map((e) => Number(e.revenueFen) || 0), 100);
  return /* @__PURE__ */ t.createElement("div", { className: "trend-bars", role: "list", "aria-label": "近期每日营收趋势" }, a.map((e, l) => {
    const s = Number(e.revenueFen) || 0, c = Math.max(s / r * 100, 4);
    return /* @__PURE__ */ t.createElement("div", { key: `${e.date}-${l}`, className: "trend-bar", role: "listitem", style: { height: `${c}%` }, "aria-label": `${e.date} 营收 ${(s / 100).toFixed(2)} 元`, title: `${e.date} · ${(s / 100).toFixed(2)} 元（${Number(e.orders) || 0} 笔）` }, /* @__PURE__ */ t.createElement("div", { className: "trend-value", "aria-hidden": "true" }, (s / 100).toFixed(0)), /* @__PURE__ */ t.createElement("div", { className: "trend-label", "aria-hidden": "true" }, e.date.slice(5)));
  }));
}
function b() {
  const n = i(), a = Array.isArray(n?.topProducts) ? n.topProducts.filter((r) => r && r.name) : [];
  return !n || !a.length ? p : /* @__PURE__ */ t.createElement("div", { role: "list", "aria-label": "热门商品 TOP 5" }, a.map((r, e) => /* @__PURE__ */ t.createElement("div", { key: `${r.name}-${e}`, role: "listitem", className: "product-item" }, /* @__PURE__ */ t.createElement("div", { className: "product-rank", "aria-hidden": "true" }, e + 1), /* @__PURE__ */ t.createElement("div", { className: "product-name" }, r.name), /* @__PURE__ */ t.createElement("div", { className: "product-qty" }, Number(r.totalQty) || 0, " 件"))));
}
const u = document.getElementById("statusFunnel");
u && o.createRoot(u).render(/* @__PURE__ */ t.createElement(N, null));
const d = document.getElementById("trendChart");
d && o.createRoot(d).render(/* @__PURE__ */ t.createElement(y, null));
const m = document.getElementById("topProducts");
m && o.createRoot(m).render(/* @__PURE__ */ t.createElement(b, null));
