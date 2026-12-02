import { c as i, R as e } from "./styles-BFnsTFwN.mjs";
import { c } from "./button-DA1MhC1_.mjs";
import { c as r } from "./kit-DJVx03Zq.mjs";
import { G as u } from "./order-meta-DYV-PDEH.mjs";
function d({ row: t, index: l, saving: n }) {
  const m = (a) => r("updateGarmentRow", null, t.requestKey, a);
  return /* @__PURE__ */ e.createElement("div", { className: c("g-row", t.uploading > 0 && "is-uploading"), "data-request-key": t.requestKey }, /* @__PURE__ */ e.createElement("div", { className: "g-row-step" }, /* @__PURE__ */ e.createElement("b", { className: "g-step-number" }, l + 1), /* @__PURE__ */ e.createElement("span", null, "单件档案"), /* @__PURE__ */ e.createElement("span", { className: "g-row-state" }, t.rowState), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn warn", disabled: n, onClick: () => r("removeGarmentRow", null, t.requestKey) }, "移除")), /* @__PURE__ */ e.createElement("div", { className: "g-row-top" }, /* @__PURE__ */ e.createElement("label", { className: "g-field" }, /* @__PURE__ */ e.createElement("span", null, "衣物品类"), /* @__PURE__ */ e.createElement("select", { className: "g-cat", disabled: n, value: t.category, onChange: (a) => m({ category: a.target.value }) }, u.map((a) => /* @__PURE__ */ e.createElement("option", { key: a, value: a }, a))))), /* @__PURE__ */ e.createElement("label", { className: "g-field g-desc-field" }, /* @__PURE__ */ e.createElement("span", null, "特征备注 ", /* @__PURE__ */ e.createElement("small", null, "颜色、品牌、污渍或特殊要求")), /* @__PURE__ */ e.createElement("input", { className: "g-desc", type: "text", placeholder: "例如：深蓝色，右袖口有油渍", maxLength: 200, disabled: n, value: t.desc, onChange: (a) => m({ desc: a.target.value }) })), /* @__PURE__ */ e.createElement("div", { className: "g-row-photos" }, /* @__PURE__ */ e.createElement("div", { className: "g-photo-heading" }, /* @__PURE__ */ e.createElement("b", null, "衣物照片"), /* @__PURE__ */ e.createElement("span", { className: c("g-upload-state", t.uploadError && "is-error") }, t.uploadText)), /* @__PURE__ */ e.createElement("label", { className: "mini-btn g-photo-btn" }, "拍照 / 选择照片", /* @__PURE__ */ e.createElement("input", { type: "file", accept: "image/*", capture: "environment", hidden: !0, disabled: n, onChange: (a) => r("uploadGarmentPhoto", null, t.requestKey, a.currentTarget) })), /* @__PURE__ */ e.createElement("div", { className: "g-thumbs" }, t.photoUrls.map((a, s) => /* @__PURE__ */ e.createElement("div", { className: "g-thumb-wrap", key: `${a}-${s}` }, /* @__PURE__ */ e.createElement("img", { src: a, className: "g-thumb", alt: "已上传衣物照片", onClick: () => window.open(a, "_blank", "noopener") }), /* @__PURE__ */ e.createElement("button", { type: "button", className: "g-thumb-remove", onClick: () => r("removeGarmentPhoto", null, t.requestKey, s) }, "删除"))))));
}
function p() {
  const [t, l] = e.useState({ saving: !1, rows: [] });
  return e.useEffect(() => {
    const n = (m) => l(m.detail);
    return window.addEventListener("jf:garment-form", n), typeof window.publishGarmentForm == "function" && window.publishGarmentForm(), () => window.removeEventListener("jf:garment-form", n);
  }, []), t;
}
function E() {
  const t = p();
  return t.rows.map((l, n) => /* @__PURE__ */ e.createElement(d, { key: l.requestKey, row: l, index: n, saving: t.saving }));
}
const o = document.getElementById("gForm");
o && i.createRoot(o).render(/* @__PURE__ */ e.createElement(E, null));
