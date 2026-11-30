import { c as d, R as t } from "./styles-DrLtljP8.mjs";
import { c as p, B as a } from "./button-BoxJBLrW.mjs";
import { L as E, E as f, c as i } from "./kit-CnjmDKXD.mjs";
const g = { exception: "异常衣物", review: "待复核", missing: "待建档", count_mismatch: "件数不符", overdue: "即将超时" }, u = (e) => typeof window.formatProfileTime == "function" ? window.formatProfileTime(e) : String(e || "—"), T = (e) => (typeof ORDER_STATUS_TEXT > "u" ? {} : ORDER_STATUS_TEXT)[e] || e || "", m = (...e) => i("loadGarmentQueue", "jf:garment-queue-reload", ...e);
function y({ task: e }) {
  const n = e.taskType === "exception", r = () => i("openGarmentOrder", "jf:order-open", e.order?.orderNo || e.order?.id);
  return /* @__PURE__ */ t.createElement("div", { className: p("ops-task", "jf-ops-task"), "data-task-type": e.taskType || "" }, /* @__PURE__ */ t.createElement("div", null, /* @__PURE__ */ t.createElement("b", null, e.stageText || e.title || g[e.taskType] || e.taskType), /* @__PURE__ */ t.createElement("small", null, e.garment?.garmentNo || e.order?.orderNo || "", " · ", T(e.order?.status)), e.detail || e.garment?.statusNote ? /* @__PURE__ */ t.createElement("p", null, e.detail || e.garment?.statusNote) : null, n ? /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement("small", null, "责任人 ", e.owner || "未分配", " · 已持续 ", Number(e.unresolvedHours || 0), " 小时", e.resolvedAt ? " · 解决于 " + u(e.resolvedAt) : ""), /* @__PURE__ */ t.createElement("p", null, e.result || "暂无处理结果")) : null), /* @__PURE__ */ t.createElement("div", { className: "ops-task-actions" }, n ? /* @__PURE__ */ t.createElement(a, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => i("showGarmentException", "jf:garment-exception-open", e.garment) }, "处理 / 历史") : null, /* @__PURE__ */ t.createElement(a, { type: "button", variant: "outline", size: "sm", className: "mini-btn ok", onClick: r }, "查看", n ? "衣物" : "订单"), /* @__PURE__ */ t.createElement("small", null, e.createdAt ? u(e.createdAt) : "")));
}
function w({ page: e, total: n, totalPages: r }) {
  return r > 1 ? /* @__PURE__ */ t.createElement("div", { className: "online-ledger-pagination", "aria-label": "洗护待办分页" }, /* @__PURE__ */ t.createElement("span", null, "共 ", n, " 项 · 第 ", e, "/", r, " 页"), /* @__PURE__ */ t.createElement("div", null, /* @__PURE__ */ t.createElement(a, { type: "button", variant: "outline", size: "sm", className: "btn-line", disabled: e <= 1, onClick: () => m(e - 1) }, "上一页"), /* @__PURE__ */ t.createElement(a, { type: "button", variant: "outline", size: "sm", className: "btn-line", disabled: e >= r, onClick: () => m(e + 1) }, "下一页"))) : null;
}
function v() {
  const [e, n] = t.useState({ phase: "idle" });
  return t.useEffect(() => {
    const r = (o) => n(o.detail);
    return window.addEventListener("jf:garment-queue", r), typeof window.publishGarmentQueue == "function" && window.publishGarmentQueue(), () => window.removeEventListener("jf:garment-queue", r);
  }, []), e;
}
function b() {
  const e = v(), { phase: n, tasks: r = [] } = e, o = e.page || 1;
  return /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement(E, { phase: n, loadingText: "正在汇总洗护待办…", error: e.message, onRetry: () => m(o) }), n === "ready" && r.length === 0 ? /* @__PURE__ */ t.createElement(f, { title: "当前没有符合条件的待办任务" }) : null, n === "ready" ? r.map((l, s) => /* @__PURE__ */ t.createElement(y, { key: l.id || `${l.taskType}-${l.garment?.id || l.order?.orderNo}-${s}`, task: l })) : null, n === "ready" ? /* @__PURE__ */ t.createElement(w, { page: e.page, total: e.total, totalPages: e.totalPages }) : null);
}
const c = document.getElementById("garmentQueueList");
c && d.createRoot(c).render(/* @__PURE__ */ t.createElement(b, null));
