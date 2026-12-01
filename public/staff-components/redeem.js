import { c as d, R as e } from "./styles-BFnsTFwN.mjs";
import { c as a } from "./kit-DJVx03Zq.mjs";
const r = () => a("lookup");
function m() {
  const t = e.useRef(null);
  return e.useLayoutEffect(() => {
    const n = document.getElementById("tab-redeem");
    n && !n.classList.contains("hidden") && t.current && t.current.focus();
  }, []), /* @__PURE__ */ e.createElement("div", { className: "card", id: "workCard" }, /* @__PURE__ */ e.createElement("label", null, "券码 / 二维码（扫码枪扫顾客小程序二维码，或手输券码 JF-Q-XXXXXXXX）"), /* @__PURE__ */ e.createElement("input", { id: "code", ref: t, type: "text", placeholder: "扫码枪录入或手输券码", autoComplete: "off", onKeyDown: (n) => {
    n.key === "Enter" && r();
  } }), /* @__PURE__ */ e.createElement("button", { className: "btn-primary", type: "button", onClick: r }, "查询券"));
}
function i({ coupon: t }) {
  const n = !t || t.used;
  return /* @__PURE__ */ e.createElement("div", { id: "couponCard", className: t ? "card" : "card hidden" }, /* @__PURE__ */ e.createElement("div", { className: "coupon-name", id: "cName" }, t ? t.name : ""), /* @__PURE__ */ e.createElement("div", { className: "coupon-meta", id: "cMeta" }, t ? /* @__PURE__ */ e.createElement(e.Fragment, null, `券号：${t.code}`, /* @__PURE__ */ e.createElement("br", null), `套餐：${t.pieces} 件`, /* @__PURE__ */ e.createElement("br", null), `有效期至：${t.validTo}`, /* @__PURE__ */ e.createElement("br", null), `购买时间：${t.purchasedAt}`) : ""), /* @__PURE__ */ e.createElement("div", { id: "cStatus" }, t ? /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("span", { className: `status ${n ? "status-used" : "status-active"}` }, n ? "已核销/不可用" : "可使用"), t.usedAt ? /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, `核销于 ${t.usedAt}`) : null) : ""), /* @__PURE__ */ e.createElement("button", { id: "redeemBtn", className: n ? "btn-gold hidden" : "btn-gold", type: "button", onClick: () => a("redeem") }, "确认核销"), /* @__PURE__ */ e.createElement("button", { className: "btn-line", type: "button", onClick: () => a("reset") }, "返回重新输入"));
}
function u() {
  const [t, n] = e.useState({ coupon: null });
  return e.useEffect(() => {
    const l = (s) => n(s.detail);
    return window.addEventListener("jf:redeem", l), typeof window.publishRedeem == "function" && window.publishRedeem(), () => window.removeEventListener("jf:redeem", l);
  }, []), /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement(m, null), /* @__PURE__ */ e.createElement(i, { coupon: t.coupon }));
}
const c = document.getElementById("redeemMount");
c && d.createRoot(c).render(/* @__PURE__ */ e.createElement(u, null));
