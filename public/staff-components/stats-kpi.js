import { c as m, R as t } from "./styles-BFnsTFwN.mjs";
const l = [
  ["stOrders", "今日订单", "笔"],
  ["stRevenue", "今日收入", "元"],
  ["stAvg", "客单价", "元"],
  ["stItems", "洗护件数", "件"]
];
function i() {
  const [a, s] = t.useState(() => Object.fromEntries(l.map(([e]) => [e, document.getElementById(e)?.textContent || "--"])));
  return t.useEffect(() => {
    const e = l.map(([r]) => document.getElementById(r)).filter(Boolean), n = () => s(Object.fromEntries(l.map(([r]) => [r, document.getElementById(r)?.textContent || "--"]))), c = new MutationObserver(n);
    return e.forEach((r) => c.observe(r, { childList: !0, characterData: !0, subtree: !0 })), n(), () => c.disconnect();
  }, []), /* @__PURE__ */ t.createElement("section", { className: "jf-stats-grid", "aria-label": "今日经营指标", "aria-live": "polite" }, l.map(([e, n, c]) => /* @__PURE__ */ t.createElement("article", { className: "jf-stat-card", key: e }, /* @__PURE__ */ t.createElement("h3", { className: "jf-stat-label" }, n), /* @__PURE__ */ t.createElement("p", { className: "jf-stat-value", "aria-label": `${n} ${a[e] ?? "--"}${c}` }, a[e] ?? "--"), /* @__PURE__ */ t.createElement("span", { className: "jf-stat-sub" }, c))));
}
const o = document.querySelector("#tab-stats > .stats-grid");
if (o) {
  const a = document.createElement("div");
  a.id = "statsKpiMount";
  const s = document.createElement("div");
  s.id = "statsKpiDataBridge", s.hidden = !0, o.replaceWith(a, s), s.append(o), m.createRoot(a).render(/* @__PURE__ */ t.createElement(i, null));
}
