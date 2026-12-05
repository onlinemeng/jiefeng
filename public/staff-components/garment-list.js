import { c as p, R as t } from "./styles-BFnsTFwN.mjs";
import { r as E } from "./index-CoXBqsO-.mjs";
import { B as c } from "./button-DA1MhC1_.mjs";
import { c as i } from "./kit-DJVx03Zq.mjs";
const h = (e) => String(e || "").slice(0, 16).replace("T", " "), g = (e) => () => window.open(e, "_blank", "noopener");
function f({ garment: e }) {
  const a = Array.isArray(e.photoUrls) ? e.photoUrls : [], n = Array.isArray(e.photoAudit) ? e.photoAudit : [], l = n.length ? n[n.length - 1] : null, r = t.useRef(null), d = async (s) => {
    await i("saveGarmentNote", null, e, r.current?.value, s.currentTarget) && r.current && (r.current.value = e.internalNote || "");
  };
  return /* @__PURE__ */ t.createElement("div", { className: "g-item", "data-garment-id": e.id }, /* @__PURE__ */ t.createElement("div", { className: "g-item-head" }, /* @__PURE__ */ t.createElement("span", null, /* @__PURE__ */ t.createElement("b", null, e.garmentNo), " · ", e.category, e.desc ? `（${e.desc}）` : "")), /* @__PURE__ */ t.createElement("div", { className: "g-thumbs" }, a.map((s, m) => /* @__PURE__ */ t.createElement("img", { key: `${s}-${m}`, src: s, className: "g-thumb", alt: `${e.garmentNo} 衣物照片`, onClick: g(s) })), /* @__PURE__ */ t.createElement("span", { className: "g-photo-count" }, "照片 ", a.length, "/9"), /* @__PURE__ */ t.createElement("span", { className: `status ${e.labelStatus === "printed" || e.labelStatus === "reprinted" ? "status-active" : "status-used"}` }, e.labelStatus === "reprinted" ? "已补打" : e.labelStatus === "printed" ? "已打印" : "待打印")), /* @__PURE__ */ t.createElement("div", { className: "g-item-actions" }, /* @__PURE__ */ t.createElement(c, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => i("printGarmentLabels", null, [e]) }, "打印水洗唛"), /* @__PURE__ */ t.createElement("label", { className: "mini-btn g-photo-btn jf-photo-btn" }, "补拍 / 更新资料", /* @__PURE__ */ t.createElement("input", { type: "file", accept: "image/*", capture: "environment", multiple: !0, hidden: !0, onChange: (s) => i("updateGarmentPhotos", null, e, s.currentTarget) }))), /* @__PURE__ */ t.createElement("div", { className: "g-note" }, /* @__PURE__ */ t.createElement("textarea", { ref: r, className: "g-note-input", maxLength: 500, rows: 2, defaultValue: e.internalNote || "", placeholder: "内部备注（仅后台可见，如污渍位置、顾客嘱咐、交接事项）", "aria-label": `${e.garmentNo} 内部备注` }), /* @__PURE__ */ t.createElement(c, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: d }, "保存备注")), l ? /* @__PURE__ */ t.createElement("div", { className: "g-audit" }, "最近补拍：", l.uploadedAt ? h(l.uploadedAt) : "", " · ", l.staffId || "店员", " · ", l.purpose || "补拍") : null);
}
const o = (e, a) => {
  const n = document.getElementById(a);
  return n ? E.createPortal(e, n) : null;
};
function v() {
  const [e, a] = t.useState({ phase: "idle" });
  return t.useEffect(() => {
    const n = (l) => a(l.detail);
    return window.addEventListener("jf:garment-list", n), typeof window.publishGarmentList == "function" && window.publishGarmentList(), () => window.removeEventListener("jf:garment-list", n);
  }, []), e;
}
function N() {
  const e = v(), { phase: a } = e;
  if (a === "idle") return null;
  if (a === "loading") return o(/* @__PURE__ */ t.createElement("div", { className: "g-loading", role: "status" }, "正在读取衣物档案…"), "gList");
  if (a === "error") return o(/* @__PURE__ */ t.createElement("div", { className: "g-load-error", role: "alert" }, e.message, " ", /* @__PURE__ */ t.createElement(c, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => i("loadGarments", null, e.orderId) }, "重试")), "gList");
  const n = e.items || [];
  return /* @__PURE__ */ t.createElement(t.Fragment, null, o(/* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement("span", null, /* @__PURE__ */ t.createElement("strong", null, n.length), " / ", e.expected || n.length, " 件已建档"), /* @__PURE__ */ t.createElement("span", { className: "g-revision" }, "档案版本 ", e.revision)), "gSummary"), o(n.length ? n.map((l) => /* @__PURE__ */ t.createElement(f, { key: l.id, garment: l })) : /* @__PURE__ */ t.createElement("div", { className: "g-empty" }, /* @__PURE__ */ t.createElement("b", null, "本单尚未建档"), /* @__PURE__ */ t.createElement("span", null, "确认实际收衣件数后，从“添加一件”开始逐件记录品类、特征与照片。")), "gList"));
}
const u = document.getElementById("garmentListMount");
u && p.createRoot(u).render(/* @__PURE__ */ t.createElement(N, null));
