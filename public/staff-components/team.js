import { c as i, R as e } from "./styles-BFnsTFwN.mjs";
import { c } from "./kit-DJVx03Zq.mjs";
function o() {
  return /* @__PURE__ */ e.createElement("div", { className: "card" }, /* @__PURE__ */ e.createElement("label", null, "授权店员（顾客需先登录过一次小程序；可用其订单号定位用户）"), /* @__PURE__ */ e.createElement("input", { id: "teamKey", type: "text", placeholder: "订单号（JF开头）或用户ID", autoComplete: "off" }), /* @__PURE__ */ e.createElement("div", { className: "ext-row" }, /* @__PURE__ */ e.createElement("input", { id: "teamName", type: "text", placeholder: "店员姓名，如：小张", maxLength: 20, autoComplete: "off" }), /* @__PURE__ */ e.createElement("button", { className: "btn-primary", type: "button", onClick: () => c("grantStaff") }, "授权")), /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, "授权后，店员在小程序「我的」页会看到「店员工作台」入口；重复授权 = 改名/恢复在职。"));
}
function r({ rows: a }) {
  return /* @__PURE__ */ e.createElement("div", { className: "card" }, /* @__PURE__ */ e.createElement("label", null, "店员名单"), /* @__PURE__ */ e.createElement("div", { id: "teamList" }, a === null ? /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, "加载中…") : a.length === 0 ? /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, "暂无店员，请在上方授权") : a.map((t) => /* @__PURE__ */ e.createElement("div", { className: "notice-row", key: t.id }, /* @__PURE__ */ e.createElement("span", null, /* @__PURE__ */ e.createElement("b", null, t.name), " ", /* @__PURE__ */ e.createElement("span", { className: "coupon-meta", style: { marginTop: 0 } }, `（${t.userId}）`)), /* @__PURE__ */ e.createElement("span", { className: `status ${t.active ? "status-active" : "status-used"}`, style: { marginTop: 0 } }, t.active ? "在职" : "已停用"), /* @__PURE__ */ e.createElement("button", { className: `mini-btn ${t.active ? "warn" : "ok"}`, type: "button", onClick: () => c("toggleStaff", null, t.id, t.active ? "disabled" : "active", t.name) }, t.active ? "停用" : "恢复")))));
}
function m() {
  const [a, t] = e.useState({ rows: null });
  return e.useEffect(() => {
    const n = (s) => t(s.detail);
    return window.addEventListener("jf:team", n), typeof window.publishTeam == "function" && window.publishTeam(), () => window.removeEventListener("jf:team", n);
  }, []), /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement(o, null), /* @__PURE__ */ e.createElement(r, { rows: a.rows }));
}
const l = document.getElementById("teamMount");
l && i.createRoot(l).render(/* @__PURE__ */ e.createElement(m, null));
