import { c as u, R as e } from "./styles-BFnsTFwN.mjs";
import { c } from "./kit-DJVx03Zq.mjs";
const s = [["awaiting_review", "待复检"], ["awaiting_customer", "待顾客确认"], ["unresolved_long", "长期未解决"], ["resolved", "已解决"]], p = (t) => s.find(([a]) => a === t)?.[1] || t, o = (t) => c("formatProfileTime", null, t);
function d({ history: t }) {
  if (t.phase === "loading") return t.message || "正在读取处理历史…";
  if (t.phase === "error") return t.message;
  const a = t.rows || [];
  return a.length ? a.map((n, l) => /* @__PURE__ */ e.createElement("div", { className: "ops-task", key: `${n.createdAt}-${l}` }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("b", null, p(n.stage)), /* @__PURE__ */ e.createElement("p", null, n.result), /* @__PURE__ */ e.createElement("small", null, "处理人 ", n.staffId || n.actor || n.operatorId || "—", " · 责任人 ", n.owner, " · ", o(n.createdAt), n.resolvedAt ? " · 解决于 " + o(n.resolvedAt) : "")))) : /* @__PURE__ */ e.createElement("p", { className: "coupon-meta" }, "暂无跟进记录。");
}
function E() {
  const [t, a] = e.useState({ phase: "closed" });
  return e.useEffect(() => {
    const n = (l) => a(l.detail);
    return window.addEventListener("jf:exception-panel", n), typeof window.publishExceptionPanel == "function" && window.publishExceptionPanel(), () => window.removeEventListener("jf:exception-panel", n);
  }, []), t;
}
function f() {
  const t = E();
  if (t.phase !== "open") return null;
  const { garment: a, writable: n, history: l } = t;
  return /* @__PURE__ */ e.createElement("div", { key: t.seq }, /* @__PURE__ */ e.createElement("div", { className: "member-detail-head" }, /* @__PURE__ */ e.createElement("h3", null, "异常处理 · ", a.garmentNo), /* @__PURE__ */ e.createElement("button", { type: "button", className: "member-close-button", "aria-label": "关闭处理面板", onClick: () => c("closeGarmentException", "jf:exception-panel-close") }, "×")), /* @__PURE__ */ e.createElement("p", { className: "member-field-note" }, "版本 ", Number(a.version), " · ", a.statusText, "。保存跟进后，衣物仍须在订单详情中按可用步骤流转。", n ? "" : " 当前仅可查看历史。"), /* @__PURE__ */ e.createElement("form", { id: "exceptionResolutionForm", className: "member-editor", onSubmit: (r) => {
    r.preventDefault();
    const i = r.currentTarget.elements;
    c("submitGarmentException", null, a, { owner: i.exceptionOwner.value.trim(), result: i.exceptionResult.value.trim(), stage: i.exceptionStage.value });
  } }, /* @__PURE__ */ e.createElement("div", { className: "member-form-grid" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", { htmlFor: "exceptionOwner" }, "责任人"), /* @__PURE__ */ e.createElement("input", { id: "exceptionOwner", name: "exceptionOwner", maxLength: 100, required: !0, defaultValue: a.exceptionOwner || "" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", { htmlFor: "exceptionStage" }, "处理阶段"), /* @__PURE__ */ e.createElement("select", { id: "exceptionStage", name: "exceptionStage", defaultValue: a.exceptionStage || "awaiting_review" }, s.map(([r, i]) => /* @__PURE__ */ e.createElement("option", { key: r, value: r }, i)))), /* @__PURE__ */ e.createElement("div", { className: "ops-form-wide" }, /* @__PURE__ */ e.createElement("label", { htmlFor: "exceptionResult" }, "处理结果 / 跟进说明"), /* @__PURE__ */ e.createElement("textarea", { id: "exceptionResult", name: "exceptionResult", maxLength: 500, required: !0, rows: 3, defaultValue: a.exceptionResult || "" }))), /* @__PURE__ */ e.createElement("p", { id: "exceptionSaveError", className: "form-error", role: "alert" }, t.saveError || ""), /* @__PURE__ */ e.createElement("div", { className: "member-form-actions" }, /* @__PURE__ */ e.createElement("button", { className: "btn-primary", type: "submit", disabled: t.saving || !n }, "保存处理记录"))), /* @__PURE__ */ e.createElement("h4", null, "处理历史"), /* @__PURE__ */ e.createElement("div", { id: "exceptionHistory" }, /* @__PURE__ */ e.createElement(d, { history: l })));
}
const m = document.getElementById("garmentExceptionPanel");
m && u.createRoot(m).render(/* @__PURE__ */ e.createElement(f, null));
