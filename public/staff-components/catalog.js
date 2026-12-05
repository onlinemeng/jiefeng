import { c as i, R as e } from "./styles-BFnsTFwN.mjs";
import { c as l } from "./kit-DJVx03Zq.mjs";
const s = [
  ["", "全部分类"],
  ["干洗", "干洗"],
  ["水洗", "水洗"],
  ["熨烫", "熨烫"],
  ["鞋包", "鞋包"],
  ["家纺", "家纺"]
];
function u({ view: t }) {
  const n = t.type === "product";
  return /* @__PURE__ */ e.createElement("div", { className: "catalog-toolbar" }, /* @__PURE__ */ e.createElement("button", { className: "catalog-subtab" + (n ? " active" : ""), id: "catalogTabProduct", onClick: () => l("setCatalogType", null, "product") }, "洗衣项目"), /* @__PURE__ */ e.createElement("button", { className: "catalog-subtab" + (n ? "" : " active"), id: "catalogTabGroup", onClick: () => l("setCatalogType", null, "group") }, "团购 / 套餐"), /* @__PURE__ */ e.createElement("button", { className: "btn-gold catalog-new", id: "catalogNewBtn", onClick: () => l("newCatalogItem") }, n ? "+ 新增洗衣项目" : "+ 新增团购 / 套餐"));
}
function d({ view: t }) {
  const n = t.type === "product", a = t.category || "";
  return /* @__PURE__ */ e.createElement("div", { className: "catalog-filter-bar", id: "catalogFilterBar" }, n ? /* @__PURE__ */ e.createElement("div", { className: "catalog-cat-pills", role: "group", "aria-label": "洗衣项目分类筛选" }, s.map(([c, r]) => /* @__PURE__ */ e.createElement(
    "button",
    {
      key: c || "all",
      type: "button",
      "data-catalog-cat": c || "all",
      className: "user-segment-pill" + (a === c ? " active" : ""),
      onClick: () => l("setCatalogCategory", null, c)
    },
    r
  ))) : null, /* @__PURE__ */ e.createElement(
    "input",
    {
      id: "catalogSearch",
      className: "catalog-search-input",
      type: "search",
      maxLength: 60,
      placeholder: n ? "搜索商品名称或简介…" : "搜索套餐名称或规则…",
      value: t.query || "",
      onChange: (c) => l("setCatalogQuery", null, c.target.value)
    }
  ));
}
function o({ icon: t }) {
  return /* @__PURE__ */ e.createElement("div", { className: "catalog-icon" }, t.img ? /* @__PURE__ */ e.createElement("img", { src: t.img, alt: "商品图" }) : t.text);
}
function p({ p: t }) {
  return /* @__PURE__ */ e.createElement("div", { className: "catalog-row" }, /* @__PURE__ */ e.createElement(o, { icon: t.icon }), /* @__PURE__ */ e.createElement("div", { className: "catalog-main" }, /* @__PURE__ */ e.createElement("div", { className: "catalog-title" }, /* @__PURE__ */ e.createElement("span", null, t.name), /* @__PURE__ */ e.createElement("span", { className: "status " + (t.on ? "status-active" : "status-used"), style: { marginTop: 0 } }, t.statusText)), /* @__PURE__ */ e.createElement("div", { className: "catalog-meta" }, t.meta, t.desc ? [/* @__PURE__ */ e.createElement("br", { key: "br" }), t.desc] : null)), /* @__PURE__ */ e.createElement("div", { className: "catalog-ops" }, /* @__PURE__ */ e.createElement("button", { className: "mini-btn", onClick: () => l("editProduct", null, t.id) }, "编辑"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn" + (t.on ? "" : " ok"), onClick: () => l("setProductStatus", null, t.id, t.on ? "off" : "on") }, t.on ? "下架" : "上架"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn warn", onClick: () => l("deleteProduct", null, t.id) }, "删除")));
}
function E({ g: t }) {
  return /* @__PURE__ */ e.createElement("div", { className: "catalog-row" }, /* @__PURE__ */ e.createElement(o, { icon: t.icon }), /* @__PURE__ */ e.createElement("div", { className: "catalog-main" }, /* @__PURE__ */ e.createElement("div", { className: "catalog-title" }, /* @__PURE__ */ e.createElement("span", null, t.name), /* @__PURE__ */ e.createElement("span", { className: "status " + t.statusClass, style: { marginTop: 0 } }, t.statusText), t.hot ? /* @__PURE__ */ e.createElement("span", { className: "status status-active", style: { marginTop: 0 } }, "热卖") : null), /* @__PURE__ */ e.createElement("div", { className: "catalog-meta" }, t.meta1, /* @__PURE__ */ e.createElement("br", null), t.meta2, t.rule ? [/* @__PURE__ */ e.createElement("br", { key: "br" }), t.rule] : null)), /* @__PURE__ */ e.createElement("div", { className: "catalog-ops" }, /* @__PURE__ */ e.createElement("button", { className: "mini-btn", onClick: () => l("editGroup", null, t.id) }, "编辑"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn ok", onClick: () => l("setGroupStatus", null, t.id, "on") }, "上架"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn", onClick: () => l("setGroupStatus", null, t.id, "soldout") }, "售罄"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn warn", onClick: () => l("setGroupStatus", null, t.id, "off") }, "下架"), /* @__PURE__ */ e.createElement("button", { className: "mini-btn warn", onClick: () => l("deleteGroup", null, t.id) }, "删除")));
}
function g({ view: t }) {
  let n;
  if (t.phase === "loading") n = /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, "加载中…");
  else if (t.phase === "error") n = /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, t.error);
  else {
    const a = t.rows || [], c = !!(t.category || t.query && t.query.trim());
    t.type === "product" ? n = a.length ? a.map((r) => /* @__PURE__ */ e.createElement(p, { key: r.id, p: r })) : /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, c ? "没有符合筛选条件的洗衣项目" : "暂无洗衣项目，点击右上角新增") : n = a.length ? a.map((r) => /* @__PURE__ */ e.createElement(E, { key: r.id, g: r })) : /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, c ? "没有符合筛选条件的团购 / 套餐" : "暂无团购 / 套餐，点击右上角新增");
  }
  return /* @__PURE__ */ e.createElement("div", { id: "catalogList" }, n);
}
function b({ view: t }) {
  const n = "catalog-form" + (t.form === "productForm" ? "" : " hidden");
  return /* @__PURE__ */ e.createElement("div", { className: n, id: "productForm" }, /* @__PURE__ */ e.createElement("div", { className: "sec-title", id: "productFormTitle" }, t.productTitle), /* @__PURE__ */ e.createElement("div", { className: "catalog-grid" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "分类（必选）"), /* @__PURE__ */ e.createElement("select", { id: "pCategory" }, /* @__PURE__ */ e.createElement("option", null, "干洗"), /* @__PURE__ */ e.createElement("option", null, "水洗"), /* @__PURE__ */ e.createElement("option", null, "熨烫"), /* @__PURE__ */ e.createElement("option", null, "鞋包"), /* @__PURE__ */ e.createElement("option", null, "家纺"))), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "商品名称（必填）"), /* @__PURE__ */ e.createElement("input", { id: "pName", maxLength: "60", placeholder: "如：羽绒服（短款）" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "图标 / 图片 URL"), /* @__PURE__ */ e.createElement("div", { className: "catalog-image-field" }, /* @__PURE__ */ e.createElement("input", { id: "pImage", maxLength: "500", placeholder: "emoji 或 /uploads/...", onInput: (a) => l("previewCatalogImage", null, "product", a.target.value) }), /* @__PURE__ */ e.createElement("label", { className: "mini-btn g-photo-btn catalog-upload-btn" }, "上传图片", /* @__PURE__ */ e.createElement("input", { id: "pImageFile", type: "file", accept: "image/jpeg,image/png,image/webp", hidden: !0, onChange: (a) => l("uploadCatalogImage", null, "pImage", a.target) }))), t.productImgPreview ? /* @__PURE__ */ e.createElement("img", { id: "pImagePreview", className: "catalog-img-preview", src: t.productImgPreview, alt: "商品图片预览" }) : null), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "价格（元，必填）"), /* @__PURE__ */ e.createElement("input", { id: "pPrice", type: "number", min: "0.01", step: "0.01", placeholder: "42" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "服务周期"), /* @__PURE__ */ e.createElement("input", { id: "pCycle", maxLength: "50", placeholder: "约 3 天" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "排序（小在前）"), /* @__PURE__ */ e.createElement("input", { id: "pSort", type: "number", min: "0", step: "1", placeholder: "1" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "列表简介"), /* @__PURE__ */ e.createElement("input", { id: "pDesc", maxLength: "300", placeholder: "含去渍预处理，高端面料护理" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "服务详情（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "pSectionService", maxLength: "5000", placeholder: "说明服务范围、处理方式与交付标准" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "洗护流程（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "pSectionFlow", maxLength: "5000", placeholder: "按步骤填写洗护流程，可换行" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "价格说明（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "pSectionPricing", maxLength: "5000", placeholder: "说明参考价格、可能产生的附加费用及确认方式" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "不适用与注意事项（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "pSectionNotices", maxLength: "5000", placeholder: "填写不适用范围、风险提示和注意事项" }))), /* @__PURE__ */ e.createElement("div", { className: "catalog-form-actions" }, /* @__PURE__ */ e.createElement("button", { className: "btn-gold", onClick: () => l("saveProduct") }, "保存洗衣项目"), /* @__PURE__ */ e.createElement("button", { className: "btn-line", onClick: () => l("cancelCatalogForm") }, "取消")));
}
function v({ view: t }) {
  const n = "catalog-form" + (t.form === "groupForm" ? "" : " hidden");
  return /* @__PURE__ */ e.createElement("div", { className: n, id: "groupForm" }, /* @__PURE__ */ e.createElement("div", { className: "sec-title", id: "groupFormTitle" }, t.groupTitle), /* @__PURE__ */ e.createElement("div", { className: "catalog-grid" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "套餐名称（必填）"), /* @__PURE__ */ e.createElement("input", { id: "gName", maxLength: "80", placeholder: "如：日常衣物任洗 3 件套餐" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "图标 / 图片 URL"), /* @__PURE__ */ e.createElement("div", { className: "catalog-image-field" }, /* @__PURE__ */ e.createElement("input", { id: "gImage", maxLength: "500", placeholder: "emoji 或 /uploads/...", onInput: (a) => l("previewCatalogImage", null, "group", a.target.value) }), /* @__PURE__ */ e.createElement("label", { className: "mini-btn g-photo-btn catalog-upload-btn" }, "上传图片", /* @__PURE__ */ e.createElement("input", { id: "gImageFile", type: "file", accept: "image/jpeg,image/png,image/webp", hidden: !0, onChange: (a) => l("uploadCatalogImage", null, "gImage", a.target) }))), t.groupImgPreview ? /* @__PURE__ */ e.createElement("img", { id: "gImagePreview", className: "catalog-img-preview", src: t.groupImgPreview, alt: "套餐图片预览" }) : null), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "售价（元，必填）"), /* @__PURE__ */ e.createElement("input", { id: "gPrice", type: "number", min: "0.01", step: "0.01", placeholder: "59" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "原价（元）"), /* @__PURE__ */ e.createElement("input", { id: "gOriginal", type: "number", min: "0", step: "0.01", placeholder: "90" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "覆盖件数（必填）"), /* @__PURE__ */ e.createElement("input", { id: "gPieces", type: "number", min: "1", step: "1", placeholder: "3" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "有效期至（必填）"), /* @__PURE__ */ e.createElement("input", { id: "gValidTo", type: "date" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "库存（-1 不限，0 售罄）"), /* @__PURE__ */ e.createElement("input", { id: "gStock", type: "number", min: "-1", step: "1", placeholder: "-1" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "每人限购（0 不限）"), /* @__PURE__ */ e.createElement("input", { id: "gLimit", type: "number", min: "0", step: "1", placeholder: "0" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "展示销量"), /* @__PURE__ */ e.createElement("input", { id: "gSold", type: "number", min: "0", step: "1", placeholder: "0" })), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("label", null, "排序（小在前）"), /* @__PURE__ */ e.createElement("input", { id: "gSort", type: "number", min: "0", step: "1", placeholder: "1" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "套餐内容（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "gSectionContent", maxLength: "5000", placeholder: "说明套餐包含项目、件数和服务范围" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "使用规则（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "gSectionRules", maxLength: "5000", placeholder: "说明有效期、核销方式、使用限制及退款规则" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "使用门店（最多 5000 字）"), /* @__PURE__ */ e.createElement("textarea", { id: "gSectionStores", maxLength: "5000", placeholder: "填写可使用的门店；留空时使用当前门店信息" })), /* @__PURE__ */ e.createElement("div", { className: "full" }, /* @__PURE__ */ e.createElement("label", null, "旧版券面规则（兼容字段）"), /* @__PURE__ */ e.createElement("input", { id: "gRule", maxLength: "500", placeholder: "旧数据规则会保留，新配置优先使用上方使用规则" })), /* @__PURE__ */ e.createElement("div", { className: "full check-line" }, /* @__PURE__ */ e.createElement("input", { id: "gHot", type: "checkbox" }), /* @__PURE__ */ e.createElement("span", null, "标记为热卖"))), /* @__PURE__ */ e.createElement("div", { className: "catalog-form-actions" }, /* @__PURE__ */ e.createElement("button", { className: "btn-gold", onClick: () => l("saveGroup") }, "保存团购 / 套餐"), /* @__PURE__ */ e.createElement("button", { className: "btn-line", onClick: () => l("cancelCatalogForm") }, "取消")));
}
const N = { type: "product", phase: "loading", rows: null, error: "", form: "", formSeq: 0, productTitle: "新增洗衣项目", groupTitle: "新增团购 / 套餐", category: "", query: "", productImgPreview: "", groupImgPreview: "" };
function h() {
  const [t, n] = e.useState(N);
  return e.useEffect(() => {
    const a = (c) => n(c.detail);
    return window.addEventListener("jf:catalog", a), typeof window.publishCatalog == "function" && window.publishCatalog(), () => window.removeEventListener("jf:catalog", a);
  }, []), e.useLayoutEffect(() => {
    if (!t.form) return;
    const a = document.getElementById(t.form);
    a && a.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [t.formSeq]), /* @__PURE__ */ e.createElement("div", { className: "card" }, /* @__PURE__ */ e.createElement(u, { view: t }), /* @__PURE__ */ e.createElement(d, { view: t }), /* @__PURE__ */ e.createElement(g, { view: t }), /* @__PURE__ */ e.createElement(b, { view: t }), /* @__PURE__ */ e.createElement(v, { view: t }));
}
const m = document.getElementById("catalogMount");
m && i.createRoot(m).render(/* @__PURE__ */ e.createElement(h, null));
