import { c as d, R as a } from "./styles-BFnsTFwN.mjs";
import { B as w } from "./button-DA1MhC1_.mjs";
const r = [
  ["online", "线上微信用户", "全量小程序用户 · 会员等级 · 储值积分"],
  ["offline", "线下门店用户", "全量建档客户 · 独立余额 · 服务标签"],
  ["rules", "会员与积分规则", "等级门槛 · 积分倍率 · 客群标签"]
];
function f() {
  const b = (() => {
    try {
      const e = sessionStorage.getItem("jf_member_workspace") || "online";
      return r.some(([o]) => o === e) ? e : "online";
    } catch {
      return "online";
    }
  })(), [m, l] = a.useState(b);
  return a.useEffect(() => {
    const e = (s) => {
      const t = s.detail?.name;
      if (r.some(([n]) => n === t))
        if (typeof window.__jfSwitchMemberWorkspace == "function") window.__jfSwitchMemberWorkspace(t);
        else {
          l(t).rules.forEach((n) => document.getElementById(`memberWorkspace${n[0].toUpperCase()}${n.slice(1)}`)?.classList.toggle("hidden", n !== t));
          try {
            sessionStorage.setItem("jf_member_workspace", t);
          } catch {
          }
        }
    }, o = (s) => {
      const t = s?.detail?.name || document.querySelector('[data-member-tab][aria-selected="true"]')?.dataset.memberTab;
      r.some(([n]) => n === t) && l(t);
    };
    return window.addEventListener("jf:member-workspace-change", o), window.addEventListener("jf:member-workspace-request", e), document.querySelector("#memberWorkspaceTabsMount > nav.member-workspace-tabs")?.remove(), o(), () => {
      window.removeEventListener("jf:member-workspace-change", o), window.removeEventListener("jf:member-workspace-request", e);
    };
  }, []), /* @__PURE__ */ a.createElement("nav", { className: "jf-member-tabs", "aria-label": "用户工作区", role: "tablist" }, r.map(([e, o, s]) => /* @__PURE__ */ a.createElement(w, { key: e, asChild: !0, variant: "ghost", className: "jf-member-tab", "aria-selected": m === e }, /* @__PURE__ */ a.createElement("button", { type: "button", role: "tab", "data-member-tab": e, className: m === e ? "active" : "", "aria-selected": m === e, tabIndex: m === e ? 0 : -1, onKeyDown: (t) => {
    const n = r.findIndex(([c]) => c === e), i = t.key === "ArrowRight" ? (n + 1) % r.length : t.key === "ArrowLeft" ? (n - 1 + r.length) % r.length : -1;
    if (i >= 0) {
      t.preventDefault();
      const c = r[i][0];
      document.querySelector(`[data-member-tab="${c}"]`)?.focus(), window.dispatchEvent(new CustomEvent("jf:member-workspace-request", { detail: { name: c } }));
    }
  }, onClick: () => window.dispatchEvent(new CustomEvent("jf:member-workspace-request", { detail: { name: e } })) }, /* @__PURE__ */ a.createElement("b", null, o), /* @__PURE__ */ a.createElement("small", null, s)))));
}
const u = document.getElementById("memberWorkspaceTabsMount");
u && d.createRoot(u).render(/* @__PURE__ */ a.createElement(f, null));
