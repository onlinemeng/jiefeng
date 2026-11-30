import { c as i, R as e } from "./styles-BFnsTFwN.mjs";
import { c } from "./button-DA1MhC1_.mjs";
import { c as m } from "./kit-DJVx03Zq.mjs";
const u = ["外套", "上衣", "裤装", "裙服", "家纺", "鞋包", "配饰", "其他"];
function d({ row: t, index: l, saving: n }) {
  const s = (a) => m("updateGarmentRow", null, t.requestKey, a);
  return /* @__PURE__ */ e.createElement("div", { className: c("g-row", t.uploading > 0 && "is-uploading"), "data-request-key": t.requestKey }, /* @__PURE__ */ e.createElement("div", { className: "g-row-step" }, /* @__PURE__ */ e.createElement("b", { className: "g-step-number" }, l + 1), /* @__PURE__ */ e.createElement("span", null, "单件档案"), /* @__PURE__ */ e.createElement("span", { className: "g-row-state" }, t.rowState), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn warn", disabled: n, onClick: () => m("removeGarmentRow", null, t.requestKey) }, "移除")), /* @__PURE__ */ e.createElement("div", { className: "g-row-top" }, /* @__PURE__ */ e.createElement("label", { className: "g-field" }, /* @__PURE__ */ e.createElement("span", null, "衣物品类"), /* @__PURE__ */ e.createElement("select", { className: "g-cat", disabled: n, value: t.category, onChange: (a) => s({ category: a.target.value }) }, u.map((a) => /* @__PURE__ */ e.createElement("option", { key: a, value: a }, a))))), /* @__PURE__ */ e.createElement("label", { className: "g-field g-desc-field" }, /* @__PURE__ */ e.createElement("span", null, "特征备注 ", /* @__PURE__ */ e.createElement("small", null, "颜色、品牌、污渍或特殊要求")), /* @__PURE__ */ e.createElement("input", { className: "g-desc", type: "text", placeholder: "例如：深蓝色，右袖口有油渍", maxLength: 200, disabled: n, value: t.desc, onChange: (a) => s({ desc: a.target.value }) })), /* @__PURE__ */ e.createElement("div", { className: "g-row-photos" }, /* @__PURE__ */ e.createElement("div", { className: "g-photo-heading" }, /* @__PURE__ */ e.createElement("b", null, "衣物照片"), /* @__PURE__ */ e.createElement("span", { className: c("g-upload-state", t.uploadError && "is-error") }, t.uploadText)), /* @__PURE__ */ e.createElement("label", { className: "mini-btn g-photo-btn" }, "拍照 / 选择照片", /* @__PURE__ */ e.createElement("input", { type: "file", accept: "image/*", capture: "environment", hidden: !0, disabled: n, onChange: (a) => m("uploadGarmentPhoto", null, t.requestKey, a.currentTarget) })), /* @__PURE__ */ e.createElement("div", { className: "g-thumbs" }, t.photoUrls.map((a, r) => /* @__PURE__ */ e.createElement("div", { className: "g-thumb-wrap", key: `${a}-${r}` }, /* @__PURE__ */ e.createElement("img", { src: a, className: "g-thumb", alt: "已上传衣物照片", onClick: () => window.open(a, "_blank", "noopener") }), /* @__PURE__ */ e.createElement("button", { type: "button", className: "g-thumb-remove", onClick: () => m("removeGarmentPhoto", null, t.requestKey, r) }, "删除"))))));
}
function p() {
  const [t, l] = e.useState({ saving: !1, rows: [] });
  return e.useEffect(() => {
    const n = (s) => l(s.detail);
    return window.addEventListener("jf:garment-form", n), typeof window.publishGarmentForm == "function" && window.publishGarmentForm(), () => window.removeEventListener("jf:garment-form", n);
  }, []), t;
}
function g() {
  const t = p();
  return t.rows.map((l, n) => /* @__PURE__ */ e.createElement(d, { key: l.requestKey, row: l, index: n, saving: t.saving }));
}
const o = document.getElementById("gForm");
o && i.createRoot(o).render(/* @__PURE__ */ e.createElement(g, null));
