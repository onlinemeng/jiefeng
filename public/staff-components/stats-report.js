import { c, R as t } from "./styles-BFnsTFwN.mjs";
function d() {
  const [a, n] = t.useState(null);
  return t.useEffect(() => {
    const r = (e) => n(e.detail);
    return window.addEventListener("jf:stats-report", r), typeof window.publishStatsReport == "function" && window.publishStatsReport(), () => window.removeEventListener("jf:stats-report", r);
  }, []), a;
}
const i = /* @__PURE__ */ t.createElement("div", { className: "coupon-meta" }, "暂无数据");
function p() {
  const a = d(), n = Array.isArray(a?.trend) ? a.trend.filter((e) => e && e.date) : [];
  if (!a || !n.length) return i;
  const r = Math.max(...n.map((e) => Number(e.revenueFen) || 0), 100);
  return /* @__PURE__ */ t.createElement("div", { className: "trend-bars", role: "list", "aria-label": "近期每日营收趋势" }, n.map((e, u) => {
    const s = Number(e.revenueFen) || 0, m = Math.max(s / r * 100, 4);
    return /* @__PURE__ */ t.createElement("div", { key: `${e.date}-${u}`, className: "trend-bar", role: "listitem", style: { height: `${m}%` }, "aria-label": `${e.date} 营收 ${(s / 100).toFixed(2)} 元`, title: `${e.date} · ${(s / 100).toFixed(2)} 元` }, /* @__PURE__ */ t.createElement("div", { className: "trend-value", "aria-hidden": "true" }, (s / 100).toFixed(0)), /* @__PURE__ */ t.createElement("div", { className: "trend-label", "aria-hidden": "true" }, e.date.slice(5)));
  }));
}
function E() {
  const a = d(), n = Array.isArray(a?.topProducts) ? a.topProducts.filter((r) => r && r.name) : [];
  return !a || !n.length ? i : /* @__PURE__ */ t.createElement("div", { role: "list", "aria-label": "热门商品 TOP 5" }, n.map((r, e) => /* @__PURE__ */ t.createElement("div", { key: `${r.name}-${e}`, role: "listitem", className: "product-item" }, /* @__PURE__ */ t.createElement("div", { className: "product-rank", "aria-hidden": "true" }, e + 1), /* @__PURE__ */ t.createElement("div", { className: "product-name" }, r.name), /* @__PURE__ */ t.createElement("div", { className: "product-qty" }, Number(r.totalQty) || 0, " 件"))));
}
const o = document.getElementById("trendChart");
o && c.createRoot(o).render(/* @__PURE__ */ t.createElement(p, null));
const l = document.getElementById("topProducts");
l && c.createRoot(l).render(/* @__PURE__ */ t.createElement(E, null));
