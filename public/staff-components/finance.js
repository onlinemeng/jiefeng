import { c as v, R as e } from "./styles-BFnsTFwN.mjs";
import { c as i, L as E, E as C, P as y } from "./kit-DJVx03Zq.mjs";
const d = [
  ["overview", "收支总览与渠道扎帐"],
  ["ledger", "全渠道资金流水"],
  ["liabilities", "预收负债与账本核验"]
], S = [
  ["today", "今日"],
  ["yesterday", "昨日"],
  ["7d", "近 7 天"],
  ["month", "本月"]
], T = [
  ["", "全部业务"],
  ["wash_order", "洗护订单"],
  ["recharge", "储值充值"],
  ["group_coupon", "自营团购券"],
  ["balance_ops", "余额发卡/调账"]
], R = [
  ["", "全部性质"],
  ["in", "资金实收"],
  ["out", "资金退款"],
  ["consume", "耗卡消费"],
  ["grant", "退回/手工入账"]
], I = [
  ["", "全部渠道"],
  ["wxpay", "小程序微信支付"],
  ["cash", "门店现金"],
  ["wechat_offline", "门店微信扫码"],
  ["alipay_offline", "门店支付宝扫码"],
  ["other_offline", "刷卡 / 其他线下"],
  ["stored", "会员储值余额"],
  ["staff_ops", "门店手工登记"]
], l = (t = 0) => (Number(t || 0) / 100).toFixed(2), p = (t) => {
  if (!t) return "—";
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(t));
  } catch {
    return String(t).slice(0, 16).replace("T", " ");
  }
};
function L() {
  const [t, c] = e.useState(null);
  return e.useEffect(() => {
    const a = (n) => c(n.detail);
    return window.addEventListener("jf:finance", a), typeof window.publishFinance == "function" && window.publishFinance(), () => window.removeEventListener("jf:finance", a);
  }, []), t;
}
function A({ view: t }) {
  const c = e.useRef(null);
  e.useEffect(() => {
    c.current && c.current.focus();
  }, []);
  const a = (n) => {
    n && n.preventDefault(), i("unlockFinancePin", null, c.current ? c.current.value : "");
  };
  return /* @__PURE__ */ e.createElement("div", { className: "card fin-pin-card", id: "financePinCard" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "FINANCE ACCESS"), /* @__PURE__ */ e.createElement("h3", null, "财务口令验证")), /* @__PURE__ */ e.createElement("span", { className: "member-domain-label" }, "受保护")), /* @__PURE__ */ e.createElement("p", { className: "member-field-note" }, "当前工作台已启用独立财务口令保护（环境变量 FINANCE_PIN）。验证通过后仅在当前浏览器标签页内有效。"), /* @__PURE__ */ e.createElement("form", { className: "fin-pin-row", onSubmit: a }, /* @__PURE__ */ e.createElement(
    "input",
    {
      ref: c,
      id: "financePinInput",
      type: "password",
      placeholder: "输入财务查看口令",
      autoComplete: "off"
    }
  ), /* @__PURE__ */ e.createElement("button", { type: "submit", className: "btn-primary", disabled: t.pinChecking }, t.pinChecking ? "验证中…" : "解锁财务中心")), t.pinError ? /* @__PURE__ */ e.createElement("div", { className: "fin-pin-error", role: "alert" }, t.pinError) : null);
}
function N({ view: t, onRefresh: c }) {
  return /* @__PURE__ */ e.createElement("div", { className: "card fin-filter-bar" }, /* @__PURE__ */ e.createElement("div", { className: "fin-preset-group", role: "group", "aria-label": "快捷时间范围" }, S.map(([a, n]) => /* @__PURE__ */ e.createElement(
    "button",
    {
      key: a,
      type: "button",
      className: `mini-btn fin-preset-btn${t.preset === a ? " active" : ""}`,
      onClick: () => i("setFinancePreset", null, a)
    },
    n
  ))), /* @__PURE__ */ e.createElement("div", { className: "fin-date-inputs" }, /* @__PURE__ */ e.createElement(
    "input",
    {
      id: "finStartAt",
      type: "date",
      "aria-label": "开始日期",
      value: t.startAt,
      onChange: (a) => i("setFinanceDate", null, "startAt", a.currentTarget.value)
    }
  ), /* @__PURE__ */ e.createElement("span", { className: "fin-date-sep" }, "至"), /* @__PURE__ */ e.createElement(
    "input",
    {
      id: "finEndAt",
      type: "date",
      "aria-label": "结束日期",
      value: t.endAt,
      onChange: (a) => i("setFinanceDate", null, "endAt", a.currentTarget.value)
    }
  ), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", onClick: c }, "刷新数据")));
}
function k({ view: t }) {
  const c = t.overview, a = c?.cash || {}, n = c?.fulfillment || {}, s = c?.channels || [], m = c?.daily || [], o = s.filter((r) => r.isCash), h = o.reduce((r, u) => r + u.inFen, 0), f = o.reduce((r, u) => r + u.outFen, 0), g = o.reduce((r, u) => r + u.netFen, 0), F = Math.max(...m.map((r) => Math.max(Math.abs(r.netCashFen || 0), r.cashInFen || 0, 100)), 100);
  return /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement(N, { view: t, onRefresh: () => i("loadFinanceOverview") }), /* @__PURE__ */ e.createElement(
    E,
    {
      phase: t.overviewPhase,
      loadingText: "正在核算区间财务总览…",
      error: t.overviewError,
      onRetry: () => i("loadFinanceOverview")
    }
  ), t.overviewPhase === "ready" && c ? /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("div", { className: "fin-dual-grid" }, /* @__PURE__ */ e.createElement("section", { className: "card fin-kpi-panel fin-kpi-cash", id: "financeCashPanel", "aria-label": "资金实收口径" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "CASH BASIS · 对钱箱与商户号"), /* @__PURE__ */ e.createElement("h3", null, "资金实收口径")), /* @__PURE__ */ e.createElement("span", { className: "fin-pill fin-pill-gold" }, "真金白银现金流")), /* @__PURE__ */ e.createElement("div", { className: "fin-hero-metric" }, /* @__PURE__ */ e.createElement("span", { className: "fin-hero-label" }, "期间实收净额"), /* @__PURE__ */ e.createElement("strong", { className: "fin-hero-num", id: "finNetCash" }, "¥", l(a.netInFen)), /* @__PURE__ */ e.createElement("span", { className: "fin-hero-sub" }, "实收总额 ¥", l(a.grossInFen), "（", a.txCount || 0, " 笔） − 现金退款 ¥", l(a.refundOutFen), "（", a.refundCount || 0, " 笔）")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-metrics" }, /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "洗护订单直收"), /* @__PURE__ */ e.createElement("b", null, "¥", l(a.orderCashInFen))), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "线上会员储值实收"), /* @__PURE__ */ e.createElement("b", null, "¥", l(a.onlineRechargeInFen))), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "线下档案充值实收"), /* @__PURE__ */ e.createElement("b", null, "¥", l(a.offlineRechargeInFen))), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "自营团购售券实收"), /* @__PURE__ */ e.createElement("b", null, "¥", l(a.groupCashInFen))))), /* @__PURE__ */ e.createElement("section", { className: "card fin-kpi-panel", id: "financeFulfillPanel", "aria-label": "履约消卡与营销口径" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "FULFILLMENT · 消卡核销与让利"), /* @__PURE__ */ e.createElement("h3", null, "履约消卡口径")), /* @__PURE__ */ e.createElement("span", { className: "fin-pill" }, "不重复计入现金")), /* @__PURE__ */ e.createElement("div", { className: "fin-hero-metric" }, /* @__PURE__ */ e.createElement("span", { className: "fin-hero-label" }, "会员储值净消耗"), /* @__PURE__ */ e.createElement("strong", { className: "fin-hero-num fin-num-brand", id: "finNetBalanceSpend" }, "¥", l(n.netBalanceSpendFen)), /* @__PURE__ */ e.createElement("span", { className: "fin-hero-sub" }, "储值扣款 ¥", l(n.balanceSpendFen), " − 退回储值 ¥", l(n.balanceRefundFen))), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-metrics" }, /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "自营团购核销"), /* @__PURE__ */ e.createElement("b", null, n.groupRedeemedCount || 0, " 张（¥", l(n.groupRedeemedFen), "）")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "美团/抖音核销登记"), /* @__PURE__ */ e.createElement("b", null, n.externalVerifiedCount || 0, " 笔（美 ", n.meituanVerifiedCount || 0, " / 抖 ", n.douyinVerifiedCount || 0, "）")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "储值赠送金发放"), /* @__PURE__ */ e.createElement("b", null, "¥", l(n.rechargeBonusFen))), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "优惠券抵扣让利"), /* @__PURE__ */ e.createElement("b", null, "¥", l(n.discountCouponFen)))), n.staffGrantCardFen > 0 ? /* @__PURE__ */ e.createElement("p", { className: "fin-grant-note" }, "注：期内另有门店手工登记发放线上储值卡 ¥", l(n.staffGrantCardFen), "（含线下收款登记或活动赠送，可在资金流水中核查明细）。") : null)), /* @__PURE__ */ e.createElement("section", { className: "card", id: "financeChannelCard" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "CHANNEL RECONCILIATION"), /* @__PURE__ */ e.createElement("h3", null, "收款渠道扎帐对账表")), /* @__PURE__ */ e.createElement("span", { className: "coupon-meta" }, c.range.startAt, " 至 ", c.range.endAt)), /* @__PURE__ */ e.createElement("div", { className: "fin-table-wrap" }, /* @__PURE__ */ e.createElement("table", { className: "fin-table", id: "financeChannelTable" }, /* @__PURE__ */ e.createElement("thead", null, /* @__PURE__ */ e.createElement("tr", null, /* @__PURE__ */ e.createElement("th", null, "收款 / 结算渠道"), /* @__PURE__ */ e.createElement("th", null, "口径性质"), /* @__PURE__ */ e.createElement("th", { className: "num" }, "收款/扣款笔数"), /* @__PURE__ */ e.createElement("th", { className: "num" }, "正向发生额"), /* @__PURE__ */ e.createElement("th", { className: "num" }, "退款/退回笔数"), /* @__PURE__ */ e.createElement("th", { className: "num" }, "冲减退回额"), /* @__PURE__ */ e.createElement("th", { className: "num" }, "渠道净额"))), /* @__PURE__ */ e.createElement("tbody", null, s.map((r) => /* @__PURE__ */ e.createElement("tr", { key: r.channel, className: r.isCash ? "" : "fin-row-noncash" }, /* @__PURE__ */ e.createElement("td", null, /* @__PURE__ */ e.createElement("b", null, r.label)), /* @__PURE__ */ e.createElement("td", null, /* @__PURE__ */ e.createElement("span", { className: `fin-badge ${r.isCash ? "cash" : "stored"}` }, r.isCash ? "现金流" : "预收耗卡")), /* @__PURE__ */ e.createElement("td", { className: "num" }, r.inCount), /* @__PURE__ */ e.createElement("td", { className: "num" }, "¥", l(r.inFen)), /* @__PURE__ */ e.createElement("td", { className: "num" }, r.outCount), /* @__PURE__ */ e.createElement("td", { className: "num" }, r.outFen ? `-¥${l(r.outFen)}` : "¥0.00"), /* @__PURE__ */ e.createElement("td", { className: "num" }, /* @__PURE__ */ e.createElement("strong", null, "¥", l(r.netFen)))))), /* @__PURE__ */ e.createElement("tfoot", null, /* @__PURE__ */ e.createElement("tr", { className: "fin-tfoot-row" }, /* @__PURE__ */ e.createElement("td", { colSpan: 3 }, /* @__PURE__ */ e.createElement("b", null, "现金流渠道扎帐合计（不含储值余额扣款）")), /* @__PURE__ */ e.createElement("td", { className: "num" }, /* @__PURE__ */ e.createElement("b", null, "¥", l(h))), /* @__PURE__ */ e.createElement("td", { className: "num" }, "—"), /* @__PURE__ */ e.createElement("td", { className: "num" }, /* @__PURE__ */ e.createElement("b", null, f ? `-¥${l(f)}` : "¥0.00")), /* @__PURE__ */ e.createElement("td", { className: "num" }, /* @__PURE__ */ e.createElement("strong", { className: "fin-total-highlight" }, "¥", l(g)))))))), m.length > 1 ? /* @__PURE__ */ e.createElement("section", { className: "card", id: "financeTrendCard" }, /* @__PURE__ */ e.createElement("div", { className: "sec-title" }, "区间每日实收净额趋势（", m.length, " 天）"), /* @__PURE__ */ e.createElement("div", { className: "trend-bars fin-daily-bars", role: "list", "aria-label": "区间每日实收净额" }, m.slice(-31).map((r) => {
    const u = Math.max(Math.max(r.netCashFen, 0) / F * 100, 4);
    return /* @__PURE__ */ e.createElement(
      "div",
      {
        key: r.date,
        className: "trend-bar",
        role: "listitem",
        style: { height: `${u}%` },
        title: `${r.date} · 实收净额 ¥${l(r.netCashFen)}（收 ¥${l(r.cashInFen)} / 退 ¥${l(r.cashOutFen)} / 耗卡 ¥${l(r.balanceSpendFen)}）`
      },
      /* @__PURE__ */ e.createElement("div", { className: "trend-value", "aria-hidden": "true" }, (r.netCashFen / 100).toFixed(0)),
      /* @__PURE__ */ e.createElement("div", { className: "trend-label", "aria-hidden": "true" }, r.date.slice(5))
    );
  }))) : null) : null);
}
function P({ view: t }) {
  const c = t.ledger, a = c?.items || [];
  return /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement(N, { view: t, onRefresh: () => i("loadFinanceLedger", null, 1) }), /* @__PURE__ */ e.createElement("div", { className: "card fin-ledger-toolbar" }, /* @__PURE__ */ e.createElement("div", { className: "fin-ledger-filters" }, /* @__PURE__ */ e.createElement("select", { "aria-label": "业务归类", value: t.ledgerCategory, onChange: (n) => i("setFinanceLedgerFilter", null, "ledgerCategory", n.currentTarget.value) }, T.map(([n, s]) => /* @__PURE__ */ e.createElement("option", { key: n, value: n }, s))), /* @__PURE__ */ e.createElement("select", { "aria-label": "资金性质", value: t.ledgerDirection, onChange: (n) => i("setFinanceLedgerFilter", null, "ledgerDirection", n.currentTarget.value) }, R.map(([n, s]) => /* @__PURE__ */ e.createElement("option", { key: n, value: n }, s))), /* @__PURE__ */ e.createElement("select", { "aria-label": "支付渠道", value: t.ledgerChannel, onChange: (n) => i("setFinanceLedgerFilter", null, "ledgerChannel", n.currentTarget.value) }, I.map(([n, s]) => /* @__PURE__ */ e.createElement("option", { key: n, value: n }, s))), /* @__PURE__ */ e.createElement(
    "input",
    {
      id: "finLedgerSearch",
      type: "text",
      placeholder: "搜单号 / 券号 / 顾客 / 备注",
      value: t.ledgerQuery,
      onChange: (n) => i("setFinanceLedgerQuery", null, n.currentTarget.value),
      onKeyDown: (n) => {
        n.key === "Enter" && i("loadFinanceLedger", null, 1);
      }
    }
  ), /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", onClick: () => i("loadFinanceLedger", null, 1) }, "查询流水"), /* @__PURE__ */ e.createElement("button", { type: "button", className: "btn-gold fin-export-btn", id: "finExportCsvBtn", disabled: t.exportBusy, onClick: () => i("exportFinanceCsv") }, t.exportBusy ? "导出中…" : "导出 CSV 报表"))), /* @__PURE__ */ e.createElement("div", { className: "card", id: "financeLedgerCard" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "UNIFIED LEDGER"), /* @__PURE__ */ e.createElement("h3", null, "标准化资金与储值流水")), /* @__PURE__ */ e.createElement("span", { className: "coupon-meta" }, "共 ", c?.total ?? 0, " 条记录")), /* @__PURE__ */ e.createElement(
    E,
    {
      phase: t.ledgerPhase,
      loadingText: "正在加载资金流水…",
      error: t.ledgerError,
      onRetry: () => i("loadFinanceLedger", null, t.ledgerPage || 1),
      empty: a.length ? null : /* @__PURE__ */ e.createElement(C, { title: "当前筛选条件下暂无资金流水", description: "可调整日期范围或清空筛选条件后重新查询。" })
    }
  ), t.ledgerPhase === "ready" && a.length ? /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("div", { className: "fin-table-wrap" }, /* @__PURE__ */ e.createElement("table", { className: "fin-table fin-ledger-table", id: "financeLedgerTable" }, /* @__PURE__ */ e.createElement("thead", null, /* @__PURE__ */ e.createElement("tr", null, /* @__PURE__ */ e.createElement("th", null, "发生时间"), /* @__PURE__ */ e.createElement("th", null, "业务归类"), /* @__PURE__ */ e.createElement("th", null, "性质"), /* @__PURE__ */ e.createElement("th", null, "渠道"), /* @__PURE__ */ e.createElement("th", { className: "num" }, "金额"), /* @__PURE__ */ e.createElement("th", null, "关联单号 / 券号"), /* @__PURE__ */ e.createElement("th", null, "交易对象"), /* @__PURE__ */ e.createElement("th", null, "经办人"), /* @__PURE__ */ e.createElement("th", null, "备注说明"))), /* @__PURE__ */ e.createElement("tbody", null, a.map((n) => /* @__PURE__ */ e.createElement("tr", { key: n.id }, /* @__PURE__ */ e.createElement("td", { className: "fin-mono" }, p(n.occurredAt)), /* @__PURE__ */ e.createElement("td", null, n.categoryText), /* @__PURE__ */ e.createElement("td", null, /* @__PURE__ */ e.createElement("span", { className: `fin-dir fin-dir-${n.direction}` }, n.directionText)), /* @__PURE__ */ e.createElement("td", null, n.channelText), /* @__PURE__ */ e.createElement("td", { className: `num fin-amt ${n.signedFen < 0 ? "neg" : n.isCash ? "pos" : "neutral"}` }, n.signedFen < 0 ? `-¥${l(n.amountFen)}` : `+¥${l(n.amountFen)}`), /* @__PURE__ */ e.createElement("td", { className: "fin-mono" }, n.orderId ? /* @__PURE__ */ e.createElement("button", { type: "button", className: "fin-order-link", onClick: () => i("openFinanceOrder", null, n.orderId) }, n.refNo) : n.refNo), /* @__PURE__ */ e.createElement("td", null, n.subject), /* @__PURE__ */ e.createElement("td", null, n.operatorText), /* @__PURE__ */ e.createElement("td", { className: "fin-note-cell" }, n.note || "—")))))), /* @__PURE__ */ e.createElement(
    y,
    {
      page: c.page,
      totalPages: c.totalPages,
      label: "资金流水分页",
      onChange: (n) => i("loadFinanceLedger", null, n)
    }
  )) : null));
}
function x({ view: t }) {
  const c = t.liabilities, a = c?.storedPool || {}, n = c?.unredeemedCoupons || {}, s = c?.lastReconciliation;
  return /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement(
    E,
    {
      phase: t.liabilitiesPhase,
      loadingText: "正在读取全店预收沉淀池与对账记录…",
      error: t.liabilitiesError,
      onRetry: () => i("loadFinanceLiabilities")
    }
  ), t.liabilitiesPhase === "ready" && c ? /* @__PURE__ */ e.createElement(e.Fragment, null, /* @__PURE__ */ e.createElement("div", { className: "fin-dual-grid" }, /* @__PURE__ */ e.createElement("section", { className: "card fin-kpi-panel", id: "financeStoredPoolCard" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "PREPAID STORED VALUE"), /* @__PURE__ */ e.createElement("h3", null, "未消费会员储值沉淀池")), /* @__PURE__ */ e.createElement("span", { className: "fin-pill" }, "预收款负债")), /* @__PURE__ */ e.createElement("div", { className: "fin-hero-metric" }, /* @__PURE__ */ e.createElement("span", { className: "fin-hero-label" }, "全店待消费储值总额"), /* @__PURE__ */ e.createElement("strong", { className: "fin-hero-num", id: "finStoredPoolTotal" }, "¥", l(a.totalBalanceFen)), /* @__PURE__ */ e.createElement("span", { className: "fin-hero-sub" }, "含本金与未消耗赠送金，顾客后续消费时转为耗卡履约")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-metrics" }, /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "线上微信会员余额池"), /* @__PURE__ */ e.createElement("b", null, "¥", l(a.onlineBalanceFen), "（", a.onlineAccountCount || 0, " 户）")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "线下顾客档案余额池"), /* @__PURE__ */ e.createElement("b", null, "¥", l(a.offlineBalanceFen), "（", a.offlineAccountCount || 0, " 户）")))), /* @__PURE__ */ e.createElement("section", { className: "card fin-kpi-panel", id: "financeCouponPoolCard" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "UNREDEEMED COUPONS"), /* @__PURE__ */ e.createElement("h3", null, "未核销自营团购券负债")), /* @__PURE__ */ e.createElement("span", { className: "fin-pill" }, "待履约套餐")), /* @__PURE__ */ e.createElement("div", { className: "fin-hero-metric" }, /* @__PURE__ */ e.createElement("span", { className: "fin-hero-label" }, "待核销团购券挂账总额"), /* @__PURE__ */ e.createElement("strong", { className: "fin-hero-num fin-num-brand", id: "finCouponLiabilityTotal" }, "¥", l(n.totalLiabilityFen)), /* @__PURE__ */ e.createElement("span", { className: "fin-hero-sub" }, "仅统计有效期内未使用或预约锁定中的自营套餐券")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-metrics" }, /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "待使用有效团购券"), /* @__PURE__ */ e.createElement("b", null, n.activeCount || 0, " 张（¥", l(n.activeFen), "）")), /* @__PURE__ */ e.createElement("div", { className: "fin-sub-item" }, /* @__PURE__ */ e.createElement("span", null, "订单锁定处理中"), /* @__PURE__ */ e.createElement("b", null, n.lockedCount || 0, " 张（¥", l(n.lockedFen), "）"))))), /* @__PURE__ */ e.createElement("section", { className: "card", id: "financeReconcileCard" }, /* @__PURE__ */ e.createElement("div", { className: "member-card-title" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("span", { className: "member-eyebrow" }, "LEDGER INTEGRITY AUDIT"), /* @__PURE__ */ e.createElement("h3", null, "会员余额账本一致性核验")), /* @__PURE__ */ e.createElement(
    "button",
    {
      type: "button",
      className: "btn-primary fin-reconcile-btn",
      id: "finReconcileBtn",
      disabled: t.reconcileBusy,
      onClick: () => i("reconcileFinance")
    },
    t.reconcileBusy ? "核验中…" : "立即执行全店账本核验"
  )), /* @__PURE__ */ e.createElement("p", { className: "member-field-note" }, "逐户比对「账户当前余额快照（MemberAccount）」与「不可变流水表累加和（MemberBalanceLedger）」是否 100% 吻合，防范异常篡改或错账。"), s ? /* @__PURE__ */ e.createElement("div", { className: `fin-recon-box ${s.differenceCount ? "warn" : "ok"}`, id: "financeReconStatus" }, /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement("strong", null, s.differenceCount ? `发现 ${s.differenceCount} 处账实差异（差额 ¥${l(s.differenceFen)}）` : "最近核验结果：全店账实完全相符 ✔"), /* @__PURE__ */ e.createElement("div", { className: "coupon-meta" }, "核验账户：", s.accountCount, " 户 · 完成时间：", p(s.completedAt))), /* @__PURE__ */ e.createElement("span", { className: `status ${s.differenceCount ? "status-used" : "status-active"}` }, s.differenceCount ? "存在差异" : "账实相符")) : /* @__PURE__ */ e.createElement("div", { className: "coupon-meta", id: "financeReconStatus", style: { marginTop: 12 } }, "尚未执行过全店余额对账，点击右上角按钮可立即核验。"), Array.isArray(t.reconcileDiffs) && t.reconcileDiffs.length ? /* @__PURE__ */ e.createElement("div", { className: "fin-diff-list" }, t.reconcileDiffs.map((m, o) => /* @__PURE__ */ e.createElement("div", { key: o, className: "flow-row" }, /* @__PURE__ */ e.createElement("span", { className: "fin-mono" }, "账户 ", m.accountId), /* @__PURE__ */ e.createElement("span", null, m.type === "no_active_identity" ? "无有效身份映射" : `快照 ¥${l(m.accountBalanceFen)} vs 流水 ¥${l(m.ledgerBalanceFen)}（差 ¥${l(m.differenceFen)}）`)))) : null)) : null);
}
function D() {
  const t = L();
  if (!t) return null;
  if (t.pinRequired && !t.unlocked)
    return /* @__PURE__ */ e.createElement(A, { view: t });
  const c = (a, n) => {
    if (a.key !== "ArrowRight" && a.key !== "ArrowLeft") return;
    a.preventDefault();
    const s = (n + (a.key === "ArrowRight" ? 1 : -1) + d.length) % d.length, [m] = d[s];
    i("switchFinanceSubTab", null, m);
    const o = document.querySelector(`[data-finance-subtab="${m}"]`);
    o && o.focus();
  };
  return /* @__PURE__ */ e.createElement("div", { id: "financeWorkspace" }, /* @__PURE__ */ e.createElement("div", { className: "fin-top-row" }, /* @__PURE__ */ e.createElement("div", { className: "member-workspace-tabs", role: "tablist", "aria-label": "财务中心视图" }, d.map(([a, n], s) => {
    const m = t.subTab === a;
    return /* @__PURE__ */ e.createElement(
      "button",
      {
        key: a,
        type: "button",
        role: "tab",
        "aria-selected": m,
        tabIndex: m ? 0 : -1,
        "data-finance-subtab": a,
        className: `member-workspace-tab${m ? " active" : ""}`,
        onClick: () => i("switchFinanceSubTab", null, a),
        onKeyDown: (o) => c(o, s)
      },
      n
    );
  })), t.pinRequired ? /* @__PURE__ */ e.createElement("button", { type: "button", className: "mini-btn", id: "finLockBtn", onClick: () => i("lockFinancePin") }, "锁定财务") : null), t.subTab === "overview" ? /* @__PURE__ */ e.createElement(k, { view: t }) : null, t.subTab === "ledger" ? /* @__PURE__ */ e.createElement(P, { view: t }) : null, t.subTab === "liabilities" ? /* @__PURE__ */ e.createElement(x, { view: t }) : null);
}
const b = document.getElementById("financeMount");
b && v.createRoot(b).render(/* @__PURE__ */ e.createElement(D, null));
