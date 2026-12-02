import { c as p, R as e } from "./styles-BFnsTFwN.mjs";
import { r as E } from "./index-CoXBqsO-.mjs";
import { B as c } from "./button-DA1MhC1_.mjs";
import { c as i } from "./kit-DJVx03Zq.mjs";
const g = (t) => String(t || "").slice(0, 16).replace("T", " "), h = (t) => () => window.open(t, "_blank", "noopener");
function f({ garment: t }) {
  const a = Array.isArray(t.photoUrls) ? t.photoUrls : [], n = Array.isArray(t.photoAudit) ? t.photoAudit : [], l = n.length ? n[n.length - 1] : null, s = e.useRef(null), d = async (r) => {
    await i("saveGarmentNote", null, t, s.current?.value, r.currentTarget) && s.current && (s.current.value = t.internalNote || "");
  };
  return /* @__PURE__ */ e.createElement("div", { className: "g-item", "data-garment-id": t.id }, /* @__PURE__ */ e.createElement("div", { className: "g-item-head" }, /* @__PURE__ */ e.createElement("span", null, /* @__PURE__ */ e.createElement("b", null, t.garmentNo), " · ", t.category, t.desc ? `（${t.desc}）` : "")), /* @__PURE__ */ e.createElement("div", { className: "g-thumbs" }, a.map((r, m) => /* @__PURE__ */ e.createElement("img", { key: `${r}-${m}`, src: r, className: "g-thumb", alt: `${t.garmentNo} 衣物照片`, onClick: h(r) })), /* @__PURE__ */ e.createElement("span", { className: "g-photo-count" }, "照片 ", a.length, "/9")), /* @__PURE__ */ e.createElement("div", { className: "g-item-actions" }, /* @__PURE__ */ e.createElement(c, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => i("printGarmentLabels", null, [t]) }, "打印水洗唛"), /* @__PURE__ */ e.createElement("label", { className: "mini-btn g-photo-btn jf-photo-btn" }, "补拍 / 更新资料", /* @__PURE__ */ e.createElement("input", { type: "file", accept: "image/*", capture: "environment", multiple: !0, hidden: !0, onChange: (r) => i("updateGarmentPhotos", null, t, r.currentTarget) }))), /* @__PURE__ */ e.createElement("div", { className: "g-note" }, /* @__PURE__ */ e.createElement("textarea", { ref: s, className: "g-note-input", maxLength: 500, rows: 2, defaultValue: t.internalNote || "", placeholder: "内部备注（仅后台可见，如污渍位置、顾客嘱咐、交接事项）", "aria-label": `${t.garmentNo} 内部备注` }), /* @__PURE__ */ e.createElement(c, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: d }, "保存备注")), l ? /* @__PURE__ */ e.createElement("div", { className: "g-audit" }, "最近补拍：", l.uploadedAt ? g(l.uploadedAt) : "", " · ", l.staffId || "店员", " · ", l.purpose || "补拍") : null);
}
const o = (t, a) => {
  const n = document.getElementById(a);
  return n ? E.createPortal(t, n) : null;
};
function v() {
  const [t, a] = e.useState({ phase: "idle" });
  return e.useEffect(() => {
    const n = (l) => a(l.detail);
    return window.addEventListener("jf:garment-list", n), typeof window.publishGarmentList == "function" && window.publishGarmentList(), () => window.removeEventListener("jf:garment-list", n);
  }, []), t;
}
function N() {
  const t = v(), { phase: a } = t;
  if (a === "idle") return null;
  if (a === "loading") return o(/* @__PURE__ */ e.createElement("div", { className: "g-loading", role: "status" }, "正在读取衣物档案…"), "gList");
  if (a === "error") return o(/* @__PURE__ */ e.createElement("div", { className: "g-load-error", role: "alert" }, t.message, " ", /* @__PURE__ */ e.createElement(c, { type: "button", variant: "outline", size: "sm", className: "mini-btn", onClick: () => i("loadGarments", null, t.orderId) }, "重试")), "gList");
  const n = t.items || [];
  return /* @__PURE__ */ e.createElement(e.Fragment, null, o(/* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("span", null, /* @__PURE__ */ e.createElement("strong", null, n.length), " / ", t.expected || n.length, " 件已建档"), /* @__PURE__ */ e.createElement("span", { className: "g-revision" }, "档案版本 ", t.revision)), "gSummary"), o(n.length ? n.map((l) => /* @__PURE__ */ e.createElement(f, { key: l.id, garment: l })) : /* @__PURE__ */ e.createElement("div", { className: "g-empty" }, /* @__PURE__ */ e.createElement("b", null, "本单尚未建档"), /* @__PURE__ */ e.createElement("span", null, "确认实际收衣件数后，从“添加一件”开始逐件记录品类、特征与照片。")), "gList"));
}
const u = document.getElementById("garmentListMount");
u && p.createRoot(u).render(/* @__PURE__ */ e.createElement(N, null));
