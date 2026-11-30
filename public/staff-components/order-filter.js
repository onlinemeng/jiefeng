import { c as p, R as r } from "./styles-BFnsTFwN.mjs";
import { B as w } from "./button-CK6qc6Um.mjs";
const f = ["orderNo", "orderTypeFilter", "orderPayFilter", "orderPickupFilter", "orderDateFrom", "orderDateTo"];
function m(e) {
  return e.tagName === "SELECT" ? { id: e.id, label: e.getAttribute("aria-label"), value: e.value, options: [...e.options].map((t) => ({ value: t.value, label: t.textContent })) } : { id: e.id, label: e.getAttribute("aria-label") || e.previousElementSibling?.textContent, type: e.type, placeholder: e.placeholder, value: e.value, autocomplete: e.autocomplete };
}
function E({ control: e }) {
  const { id: t, label: u, value: s, options: d, type: n, placeholder: c, autocomplete: i } = e, l = { id: t, "aria-label": u, className: "jf-control", defaultValue: s, autoComplete: i };
  return d ? /* @__PURE__ */ r.createElement("select", { ...l, onChange: (o) => {
    t === "orderTypeFilter" ? window.setOrderTypeFilter ? window.setOrderTypeFilter(o.currentTarget.value) : window.dispatchEvent(new CustomEvent("jf:order-type-change", { detail: { value: o.currentTarget.value } })) : window.loadOrderList ? window.loadOrderList(1) : window.dispatchEvent(new CustomEvent("jf:order-list-reload", { detail: { page: 1 } }));
  } }, d.map((o) => /* @__PURE__ */ r.createElement("option", { key: o.value, value: o.value }, o.label))) : t === "orderNo" ? /* @__PURE__ */ r.createElement("input", { ...l, type: n, placeholder: c, autoComplete: i, onInput: () => {
    window.scheduleOrderListReload ? window.scheduleOrderListReload() : window.dispatchEvent(new CustomEvent("jf:order-list-reload", { detail: { debounce: !0 } }));
  }, onKeyDown: (o) => {
    o.key === "Enter" && (window.lookupOrder ? window.lookupOrder() : window.dispatchEvent(new CustomEvent("jf:order-lookup")));
  } }) : /* @__PURE__ */ r.createElement("input", { ...l, type: n, onChange: () => {
    window.loadOrderList ? window.loadOrderList(1) : window.dispatchEvent(new CustomEvent("jf:order-list-reload", { detail: { page: 1 } }));
  } });
}
function v({ controls: e }) {
  return /* @__PURE__ */ r.createElement(r.Fragment, null, e.map((t) => /* @__PURE__ */ r.createElement(E, { key: t.id, control: t })), /* @__PURE__ */ r.createElement(w, { className: "jf-filter-submit", type: "button", onClick: () => {
    window.lookupOrder ? window.lookupOrder() : window.dispatchEvent(new CustomEvent("jf:order-lookup"));
  } }, "查询订单"));
}
const a = document.querySelector("#tab-order .order-toolbar");
if (a) {
  const e = f.map((t) => document.getElementById(t)).filter(Boolean).map(m);
  a.classList.add("jf-order-toolbar"), p.createRoot(a).render(/* @__PURE__ */ r.createElement(v, { controls: e }));
}
