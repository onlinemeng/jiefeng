import { c as h, R as t } from "./styles-BFnsTFwN.mjs";
import { r as g } from "./index-CoXBqsO-.mjs";
import { B as m, c as d } from "./button-CK6qc6Um.mjs";
import { c } from "./kit-Dta6O4uZ.mjs";
const v = [["intake", "1 确认收衣"], ["entry", "2 逐件建档"], ["review", "3 整单复核"]], w = [["washing", "洗护中"], ["qc", "质检"], ["packing", "打包"], ["done", "完成"], ["exception", "异常"]], u = (e) => String(e || "").slice(0, 16).replace("T", " "), y = (e) => () => window.open(e, "_blank", "noopener");
function f({ garment: e }) {
  const l = Array.isArray(e.photoUrls) ? e.photoUrls : [], s = Array.isArray(e.statusLogs) ? e.statusLogs : [], i = s.length ? s[s.length - 1] : null, n = Array.isArray(e.photoAudit) ? e.photoAudit : [], o = n.length ? n[n.length - 1] : null;
  return /* @__PURE__ */ t.createElement("div", { className: "g-item", "data-garment-id": e.id }, /* @__PURE__ */ t.createElement("div", { className: "g-item-head" }, /* @__PURE__ */ t.createElement("span", null, /* @__PURE__ */ t.createElement("b", null, e.garmentNo), " · ", e.category, e.desc ? `（${e.desc}）` : ""), /* @__PURE__ */ t.createElement("span", { className: d("status", e.status === "done" ? "status-used" : "status-active") }, e.statusText)), /* @__PURE__ */ t.createElement("div", { className: "g-thumbs" }, l.map((a, E) => /* @__PURE__ */ t.createElement("img", { key: `${a}-${E}`, src: a, className: "g-thumb", alt: `${e.garmentNo} 衣物照片`, onClick: y(a) })), /* @__PURE__ */ t.createElement("span", { className: "g-photo-count" }, "照片 ", l.length, "/9")), /* @__PURE__ */ t.createElement("div", { className: "g-audit" }, "档案版本 ", e.version || 1, " · 状态更新 ", e.statusUpdatedAt ? u(e.statusUpdatedAt) : "—", e.statusNote ? " · 说明：" + e.statusNote : "", i ? " · 操作：" + (i.staffId || "店员") : ""), /* @__PURE__ */ t.createElement("div", { className: "g-item-actions" }, /* @__PURE__ */ t.createElement(m, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => c("printGarmentLabels", null, [e]) }, "打印水洗唛"), /* @__PURE__ */ t.createElement("label", { className: "mini-btn g-photo-btn jf-photo-btn" }, "补拍 / 更新资料", /* @__PURE__ */ t.createElement("input", { type: "file", accept: "image/*", capture: "environment", multiple: !0, hidden: !0, onChange: (a) => c("updateGarmentPhotos", null, e, a.currentTarget) })), /* @__PURE__ */ t.createElement(m, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => c("showGarmentException", null, e) }, "异常处理历史"), (e.nextStatuses || []).map((a) => /* @__PURE__ */ t.createElement(m, { key: a.status, type: "button", variant: "outline", size: "sm", className: d("mini-btn", a.status === "exception" && "warn"), onClick: () => c("advanceGarment", null, e, a.status, a.statusText) }, "→", a.statusText))), o ? /* @__PURE__ */ t.createElement("div", { className: "g-audit" }, "最近补拍：", o.uploadedAt ? u(o.uploadedAt) : "", " · ", o.staffId || "店员", " · ", o.purpose || "补拍") : null);
}
const r = (e, l) => {
  const s = document.getElementById(l);
  return s ? g.createPortal(e, s) : null;
};
function N() {
  const [e, l] = t.useState({ phase: "idle" });
  return t.useEffect(() => {
    const s = (i) => l(i.detail);
    return window.addEventListener("jf:garment-list", s), typeof window.publishGarmentList == "function" && window.publishGarmentList(), () => window.removeEventListener("jf:garment-list", s);
  }, []), e;
}
function b() {
  const e = N(), { phase: l } = e;
  if (l === "idle") return null;
  if (l === "loading") return r(/* @__PURE__ */ t.createElement("div", { className: "g-loading", role: "status" }, "正在读取衣物档案…"), "gList");
  if (l === "error") return r(/* @__PURE__ */ t.createElement("div", { className: "g-load-error", role: "alert" }, e.message, " ", /* @__PURE__ */ t.createElement(m, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => c("loadGarments", null, e.orderId) }, "重试")), "gList");
  const s = e.items || [], i = e.summary || {};
  return /* @__PURE__ */ t.createElement(t.Fragment, null, r(/* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement("span", null, /* @__PURE__ */ t.createElement("strong", null, s.length), " / ", e.expected || s.length, " 件已建档"), w.map(([n, o]) => /* @__PURE__ */ t.createElement("span", { key: n }, o, " ", i[n] || 0)), /* @__PURE__ */ t.createElement("span", { className: "g-revision" }, "档案版本 ", e.revision)), "gSummary"), r(v.map(([n, o]) => /* @__PURE__ */ t.createElement("span", { key: n, "data-step": n, className: e.steps?.[n] || "" }, o)), "gFlow"), r(`建档复核：${e.reviewed ? "已复核" : "待复核"}${e.reviewedAt ? " · " + u(e.reviewedAt) : ""}`, "gReviewState"), r(s.length ? s.map((n) => /* @__PURE__ */ t.createElement(f, { key: n.id, garment: n })) : /* @__PURE__ */ t.createElement("div", { className: "g-empty" }, /* @__PURE__ */ t.createElement("b", null, "本单尚未建档"), /* @__PURE__ */ t.createElement("span", null, "确认实际收衣件数后，从“添加一件”开始逐件记录品类、特征与照片。")), "gList"));
}
const p = document.getElementById("garmentListMount");
p && h.createRoot(p).render(/* @__PURE__ */ t.createElement(b, null));
