// 财务中心页签：双口径收支总览 + 渠道扎帐、统一资金流水与 CSV 导出、预收款负债池与一键账本核验。
// 遵循渐进式架构：请求与状态机留在 staff.html 经典脚本，经 jf:finance 事件下发 financeView，所有按钮经 callLegacy 回调。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy, ListState, EmptyState, Pagination } from './kit.jsx'
import './styles.css'

const SUB_TABS = [
  ['overview', '收支总览与渠道扎帐'],
  ['ledger', '全渠道资金流水'],
  ['liabilities', '预收负债与账本核验'],
]

const PRESETS = [
  ['today', '今日'],
  ['yesterday', '昨日'],
  ['7d', '近 7 天'],
  ['month', '本月'],
]

const CATEGORIES = [
  ['', '全部业务'],
  ['wash_order', '洗护订单'],
  ['recharge', '储值充值'],
  ['group_coupon', '自营团购券'],
  ['balance_ops', '余额发卡/调账'],
]

const DIRECTIONS = [
  ['', '全部性质'],
  ['in', '资金实收'],
  ['out', '资金退款'],
  ['consume', '耗卡消费'],
  ['grant', '退回/手工入账'],
]

const CHANNELS = [
  ['', '全部渠道'],
  ['wxpay', '小程序微信支付'],
  ['cash', '门店现金'],
  ['wechat_offline', '门店微信扫码'],
  ['alipay_offline', '门店支付宝扫码'],
  ['other_offline', '刷卡 / 其他线下'],
  ['stored', '会员储值余额'],
  ['staff_ops', '门店手工登记'],
]

const yuan = (fen = 0) => (Number(fen || 0) / 100).toFixed(2)
const bjTime = iso => {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso))
  } catch (e) {
    return String(iso).slice(0, 16).replace('T', ' ')
  }
}

function useFinanceView() {
  const [view, setView] = React.useState(null)
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:finance', sync)
    if (typeof window.publishFinance === 'function') window.publishFinance()
    return () => window.removeEventListener('jf:finance', sync)
  }, [])
  return view
}

function PinGate({ view }) {
  const inputRef = React.useRef(null)
  React.useEffect(() => {
    if (inputRef.current) inputRef.current.focus()
  }, [])
  const submit = e => {
    if (e) e.preventDefault()
    callLegacy('unlockFinancePin', null, inputRef.current ? inputRef.current.value : '')
  }
  return <div className="card fin-pin-card" id="financePinCard">
    <div className="member-card-title">
      <div><span className="member-eyebrow">FINANCE ACCESS</span><h3>财务口令验证</h3></div>
      <span className="member-domain-label">受保护</span>
    </div>
    <p className="member-field-note">当前工作台已启用独立财务口令保护（环境变量 FINANCE_PIN）。验证通过后仅在当前浏览器标签页内有效。</p>
    <form className="fin-pin-row" onSubmit={submit}>
      <input
        ref={inputRef}
        id="financePinInput"
        type="password"
        placeholder="输入财务查看口令"
        autoComplete="off"
      />
      <button type="submit" className="btn-primary" disabled={view.pinChecking}>
        {view.pinChecking ? '验证中…' : '解锁财务中心'}
      </button>
    </form>
    {view.pinError ? <div className="fin-pin-error" role="alert">{view.pinError}</div> : null}
  </div>
}

function DateRangeBar({ view, onRefresh }) {
  return <div className="card fin-filter-bar">
    <div className="fin-preset-group" role="group" aria-label="快捷时间范围">
      {PRESETS.map(([key, label]) => <button
        key={key}
        type="button"
        className={`mini-btn fin-preset-btn${view.preset === key ? ' active' : ''}`}
        onClick={() => callLegacy('setFinancePreset', null, key)}
      >{label}</button>)}
    </div>
    <div className="fin-date-inputs">
      <input
        id="finStartAt"
        type="date"
        aria-label="开始日期"
        value={view.startAt}
        onChange={e => callLegacy('setFinanceDate', null, 'startAt', e.currentTarget.value)}
      />
      <span className="fin-date-sep">至</span>
      <input
        id="finEndAt"
        type="date"
        aria-label="结束日期"
        value={view.endAt}
        onChange={e => callLegacy('setFinanceDate', null, 'endAt', e.currentTarget.value)}
      />
      <button type="button" className="mini-btn" onClick={onRefresh}>刷新数据</button>
    </div>
  </div>
}

function OverviewPanel({ view }) {
  const ov = view.overview
  const cash = ov?.cash || {}
  const ful = ov?.fulfillment || {}
  const channels = ov?.channels || []
  const daily = ov?.daily || []
  const cashChannels = channels.filter(c => c.isCash)
  const cashInSum = cashChannels.reduce((s, c) => s + c.inFen, 0)
  const cashOutSum = cashChannels.reduce((s, c) => s + c.outFen, 0)
  const cashNetSum = cashChannels.reduce((s, c) => s + c.netFen, 0)
  const maxDaily = Math.max(...daily.map(d => Math.max(Math.abs(d.netCashFen || 0), d.cashInFen || 0, 100)), 100)

  return <>
    <DateRangeBar view={view} onRefresh={() => callLegacy('loadFinanceOverview')} />
    <ListState
      phase={view.overviewPhase}
      loadingText="正在核算区间财务总览…"
      error={view.overviewError}
      onRetry={() => callLegacy('loadFinanceOverview')}
    />
    {view.overviewPhase === 'ready' && ov ? <>
      <div className="fin-dual-grid">
        <section className="card fin-kpi-panel fin-kpi-cash" id="financeCashPanel" aria-label="资金实收口径">
          <div className="member-card-title">
            <div><span className="member-eyebrow">CASH BASIS · 对钱箱与商户号</span><h3>资金实收口径</h3></div>
            <span className="fin-pill fin-pill-gold">真金白银现金流</span>
          </div>
          <div className="fin-hero-metric">
            <span className="fin-hero-label">期间实收净额</span>
            <strong className="fin-hero-num" id="finNetCash">¥{yuan(cash.netInFen)}</strong>
            <span className="fin-hero-sub">实收总额 ¥{yuan(cash.grossInFen)}（{cash.txCount || 0} 笔） − 现金退款 ¥{yuan(cash.refundOutFen)}（{cash.refundCount || 0} 笔）</span>
          </div>
          <div className="fin-sub-metrics">
            <div className="fin-sub-item"><span>洗护订单直收</span><b>¥{yuan(cash.orderCashInFen)}</b></div>
            <div className="fin-sub-item"><span>线上会员储值实收</span><b>¥{yuan(cash.onlineRechargeInFen)}</b></div>
            <div className="fin-sub-item"><span>线下档案充值实收</span><b>¥{yuan(cash.offlineRechargeInFen)}</b></div>
            <div className="fin-sub-item"><span>自营团购售券实收</span><b>¥{yuan(cash.groupCashInFen)}</b></div>
          </div>
        </section>

        <section className="card fin-kpi-panel" id="financeFulfillPanel" aria-label="履约消卡与营销口径">
          <div className="member-card-title">
            <div><span className="member-eyebrow">FULFILLMENT · 消卡核销与让利</span><h3>履约消卡口径</h3></div>
            <span className="fin-pill">不重复计入现金</span>
          </div>
          <div className="fin-hero-metric">
            <span className="fin-hero-label">会员储值净消耗</span>
            <strong className="fin-hero-num fin-num-brand" id="finNetBalanceSpend">¥{yuan(ful.netBalanceSpendFen)}</strong>
            <span className="fin-hero-sub">储值扣款 ¥{yuan(ful.balanceSpendFen)} − 退回储值 ¥{yuan(ful.balanceRefundFen)}</span>
          </div>
          <div className="fin-sub-metrics">
            <div className="fin-sub-item"><span>自营团购核销</span><b>{ful.groupRedeemedCount || 0} 张（¥{yuan(ful.groupRedeemedFen)}）</b></div>
            <div className="fin-sub-item"><span>美团/抖音核销登记</span><b>{ful.externalVerifiedCount || 0} 笔（美 {ful.meituanVerifiedCount || 0} / 抖 {ful.douyinVerifiedCount || 0}）</b></div>
            <div className="fin-sub-item"><span>储值赠送金发放</span><b>¥{yuan(ful.rechargeBonusFen)}</b></div>
            <div className="fin-sub-item"><span>优惠券抵扣让利</span><b>¥{yuan(ful.discountCouponFen)}</b></div>
          </div>
          {ful.staffGrantCardFen > 0 ? <p className="fin-grant-note">注：期内另有门店手工登记发放线上储值卡 ¥{yuan(ful.staffGrantCardFen)}（含线下收款登记或活动赠送，可在资金流水中核查明细）。</p> : null}
        </section>
      </div>

      <section className="card" id="financeChannelCard">
        <div className="member-card-title">
          <div><span className="member-eyebrow">CHANNEL RECONCILIATION</span><h3>收款渠道扎帐对账表</h3></div>
          <span className="coupon-meta">{ov.range.startAt} 至 {ov.range.endAt}</span>
        </div>
        <div className="fin-table-wrap">
          <table className="fin-table" id="financeChannelTable">
            <thead>
              <tr>
                <th>收款 / 结算渠道</th>
                <th>口径性质</th>
                <th className="num">收款/扣款笔数</th>
                <th className="num">正向发生额</th>
                <th className="num">退款/退回笔数</th>
                <th className="num">冲减退回额</th>
                <th className="num">渠道净额</th>
              </tr>
            </thead>
            <tbody>
              {channels.map(ch => <tr key={ch.channel} className={ch.isCash ? '' : 'fin-row-noncash'}>
                <td><b>{ch.label}</b></td>
                <td><span className={`fin-badge ${ch.isCash ? 'cash' : 'stored'}`}>{ch.isCash ? '现金流' : '预收耗卡'}</span></td>
                <td className="num">{ch.inCount}</td>
                <td className="num">¥{yuan(ch.inFen)}</td>
                <td className="num">{ch.outCount}</td>
                <td className="num">{ch.outFen ? `-¥${yuan(ch.outFen)}` : '¥0.00'}</td>
                <td className="num"><strong>¥{yuan(ch.netFen)}</strong></td>
              </tr>)}
            </tbody>
            <tfoot>
              <tr className="fin-tfoot-row">
                <td colSpan={3}><b>现金流渠道扎帐合计（不含储值余额扣款）</b></td>
                <td className="num"><b>¥{yuan(cashInSum)}</b></td>
                <td className="num">—</td>
                <td className="num"><b>{cashOutSum ? `-¥${yuan(cashOutSum)}` : '¥0.00'}</b></td>
                <td className="num"><strong className="fin-total-highlight">¥{yuan(cashNetSum)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {daily.length > 1 ? <section className="card" id="financeTrendCard">
        <div className="sec-title">区间每日实收净额趋势（{daily.length} 天）</div>
        <div className="trend-bars fin-daily-bars" role="list" aria-label="区间每日实收净额">
          {daily.slice(-31).map(d => {
            const pct = Math.max((Math.max(d.netCashFen, 0) / maxDaily) * 100, 4)
            return <div
              key={d.date}
              className="trend-bar"
              role="listitem"
              style={{ height: `${pct}%` }}
              title={`${d.date} · 实收净额 ¥${yuan(d.netCashFen)}（收 ¥${yuan(d.cashInFen)} / 退 ¥${yuan(d.cashOutFen)} / 耗卡 ¥${yuan(d.balanceSpendFen)}）`}
            >
              <div className="trend-value" aria-hidden="true">{(d.netCashFen / 100).toFixed(0)}</div>
              <div className="trend-label" aria-hidden="true">{d.date.slice(5)}</div>
            </div>
          })}
        </div>
      </section> : null}
    </> : null}
  </>
}

function LedgerPanel({ view }) {
  const data = view.ledger
  const items = data?.items || []
  return <>
    <DateRangeBar view={view} onRefresh={() => callLegacy('loadFinanceLedger', null, 1)} />
    <div className="card fin-ledger-toolbar">
      <div className="fin-ledger-filters">
        <select aria-label="业务归类" value={view.ledgerCategory} onChange={e => callLegacy('setFinanceLedgerFilter', null, 'ledgerCategory', e.currentTarget.value)}>
          {CATEGORIES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
        <select aria-label="资金性质" value={view.ledgerDirection} onChange={e => callLegacy('setFinanceLedgerFilter', null, 'ledgerDirection', e.currentTarget.value)}>
          {DIRECTIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
        <select aria-label="支付渠道" value={view.ledgerChannel} onChange={e => callLegacy('setFinanceLedgerFilter', null, 'ledgerChannel', e.currentTarget.value)}>
          {CHANNELS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
        <input
          id="finLedgerSearch"
          type="text"
          placeholder="搜单号 / 券号 / 顾客 / 备注"
          value={view.ledgerQuery}
          onChange={e => callLegacy('setFinanceLedgerQuery', null, e.currentTarget.value)}
          onKeyDown={e => { if (e.key === 'Enter') callLegacy('loadFinanceLedger', null, 1) }}
        />
        <button type="button" className="mini-btn" onClick={() => callLegacy('loadFinanceLedger', null, 1)}>查询流水</button>
        <button type="button" className="btn-gold fin-export-btn" id="finExportCsvBtn" disabled={view.exportBusy} onClick={() => callLegacy('exportFinanceCsv')}>
          {view.exportBusy ? '导出中…' : '导出 CSV 报表'}
        </button>
      </div>
    </div>

    <div className="card" id="financeLedgerCard">
      <div className="member-card-title">
        <div><span className="member-eyebrow">UNIFIED LEDGER</span><h3>标准化资金与储值流水</h3></div>
        <span className="coupon-meta">共 {data?.total ?? 0} 条记录</span>
      </div>
      <ListState
        phase={view.ledgerPhase}
        loadingText="正在加载资金流水…"
        error={view.ledgerError}
        onRetry={() => callLegacy('loadFinanceLedger', null, view.ledgerPage || 1)}
        empty={!items.length ? <EmptyState title="当前筛选条件下暂无资金流水" description="可调整日期范围或清空筛选条件后重新查询。" /> : null}
      />
      {view.ledgerPhase === 'ready' && items.length ? <>
        <div className="fin-table-wrap">
          <table className="fin-table fin-ledger-table" id="financeLedgerTable">
            <thead>
              <tr>
                <th>发生时间</th>
                <th>业务归类</th>
                <th>性质</th>
                <th>渠道</th>
                <th className="num">金额</th>
                <th>关联单号 / 券号</th>
                <th>交易对象</th>
                <th>经办人</th>
                <th>备注说明</th>
              </tr>
            </thead>
            <tbody>
              {items.map(row => <tr key={row.id}>
                <td className="fin-mono">{bjTime(row.occurredAt)}</td>
                <td>{row.categoryText}</td>
                <td><span className={`fin-dir fin-dir-${row.direction}`}>{row.directionText}</span></td>
                <td>{row.channelText}</td>
                <td className={`num fin-amt ${row.signedFen < 0 ? 'neg' : row.isCash ? 'pos' : 'neutral'}`}>
                  {row.signedFen < 0 ? `-¥${yuan(row.amountFen)}` : `+¥${yuan(row.amountFen)}`}
                </td>
                <td className="fin-mono">
                  {row.orderId
                    ? <button type="button" className="fin-order-link" onClick={() => callLegacy('openFinanceOrder', null, row.orderId)}>{row.refNo}</button>
                    : row.refNo}
                </td>
                <td>{row.subject}</td>
                <td>{row.operatorText}</td>
                <td className="fin-note-cell">{row.note || '—'}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          label="资金流水分页"
          onChange={p => callLegacy('loadFinanceLedger', null, p)}
        />
      </> : null}
    </div>
  </>
}

function LiabilitiesPanel({ view }) {
  const liab = view.liabilities
  const pool = liab?.storedPool || {}
  const cpn = liab?.unredeemedCoupons || {}
  const rec = liab?.lastReconciliation

  return <>
    <ListState
      phase={view.liabilitiesPhase}
      loadingText="正在读取全店预收沉淀池与对账记录…"
      error={view.liabilitiesError}
      onRetry={() => callLegacy('loadFinanceLiabilities')}
    />
    {view.liabilitiesPhase === 'ready' && liab ? <>
      <div className="fin-dual-grid">
        <section className="card fin-kpi-panel" id="financeStoredPoolCard">
          <div className="member-card-title">
            <div><span className="member-eyebrow">PREPAID STORED VALUE</span><h3>未消费会员储值沉淀池</h3></div>
            <span className="fin-pill">预收款负债</span>
          </div>
          <div className="fin-hero-metric">
            <span className="fin-hero-label">全店待消费储值总额</span>
            <strong className="fin-hero-num" id="finStoredPoolTotal">¥{yuan(pool.totalBalanceFen)}</strong>
            <span className="fin-hero-sub">含本金与未消耗赠送金，顾客后续消费时转为耗卡履约</span>
          </div>
          <div className="fin-sub-metrics">
            <div className="fin-sub-item"><span>线上微信会员余额池</span><b>¥{yuan(pool.onlineBalanceFen)}（{pool.onlineAccountCount || 0} 户）</b></div>
            <div className="fin-sub-item"><span>线下顾客档案余额池</span><b>¥{yuan(pool.offlineBalanceFen)}（{pool.offlineAccountCount || 0} 户）</b></div>
          </div>
        </section>

        <section className="card fin-kpi-panel" id="financeCouponPoolCard">
          <div className="member-card-title">
            <div><span className="member-eyebrow">UNREDEEMED COUPONS</span><h3>未核销自营团购券负债</h3></div>
            <span className="fin-pill">待履约套餐</span>
          </div>
          <div className="fin-hero-metric">
            <span className="fin-hero-label">待核销团购券挂账总额</span>
            <strong className="fin-hero-num fin-num-brand" id="finCouponLiabilityTotal">¥{yuan(cpn.totalLiabilityFen)}</strong>
            <span className="fin-hero-sub">仅统计有效期内未使用或预约锁定中的自营套餐券</span>
          </div>
          <div className="fin-sub-metrics">
            <div className="fin-sub-item"><span>待使用有效团购券</span><b>{cpn.activeCount || 0} 张（¥{yuan(cpn.activeFen)}）</b></div>
            <div className="fin-sub-item"><span>订单锁定处理中</span><b>{cpn.lockedCount || 0} 张（¥{yuan(cpn.lockedFen)}）</b></div>
          </div>
        </section>
      </div>

      <section className="card" id="financeReconcileCard">
        <div className="member-card-title">
          <div><span className="member-eyebrow">LEDGER INTEGRITY AUDIT</span><h3>会员余额账本一致性核验</h3></div>
          <button
            type="button"
            className="btn-primary fin-reconcile-btn"
            id="finReconcileBtn"
            disabled={view.reconcileBusy}
            onClick={() => callLegacy('reconcileFinance')}
          >{view.reconcileBusy ? '核验中…' : '立即执行全店账本核验'}</button>
        </div>
        <p className="member-field-note">逐户比对「账户当前余额快照（MemberAccount）」与「不可变流水表累加和（MemberBalanceLedger）」是否 100% 吻合，防范异常篡改或错账。</p>
        {rec ? <div className={`fin-recon-box ${rec.differenceCount ? 'warn' : 'ok'}`} id="financeReconStatus">
          <div>
            <strong>{rec.differenceCount ? `发现 ${rec.differenceCount} 处账实差异（差额 ¥${yuan(rec.differenceFen)}）` : '最近核验结果：全店账实完全相符 ✔'}</strong>
            <div className="coupon-meta">核验账户：{rec.accountCount} 户 · 完成时间：{bjTime(rec.completedAt)}</div>
          </div>
          <span className={`status ${rec.differenceCount ? 'status-used' : 'status-active'}`}>
            {rec.differenceCount ? '存在差异' : '账实相符'}
          </span>
        </div> : <div className="coupon-meta" id="financeReconStatus" style={{ marginTop: 12 }}>尚未执行过全店余额对账，点击右上角按钮可立即核验。</div>}
        {Array.isArray(view.reconcileDiffs) && view.reconcileDiffs.length ? <div className="fin-diff-list">
          {view.reconcileDiffs.map((d, idx) => <div key={idx} className="flow-row">
            <span className="fin-mono">账户 {d.accountId}</span>
            <span>{d.type === 'no_active_identity' ? '无有效身份映射' : `快照 ¥${yuan(d.accountBalanceFen)} vs 流水 ¥${yuan(d.ledgerBalanceFen)}（差 ¥${yuan(d.differenceFen)}）`}</span>
          </div>)}
        </div> : null}
      </section>
    </> : null}
  </>
}

function FinanceApp() {
  const view = useFinanceView()
  if (!view) return null

  if (view.pinRequired && !view.unlocked) {
    return <PinGate view={view} />
  }

  const onTabKeyDown = (e, idx) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + SUB_TABS.length) % SUB_TABS.length
    const [nextKey] = SUB_TABS[nextIdx]
    callLegacy('switchFinanceSubTab', null, nextKey)
    const btn = document.querySelector(`[data-finance-subtab="${nextKey}"]`)
    if (btn) btn.focus()
  }

  return <div id="financeWorkspace">
    <div className="fin-top-row">
      <div className="member-workspace-tabs" role="tablist" aria-label="财务中心视图">
        {SUB_TABS.map(([key, label], idx) => {
          const active = view.subTab === key
          return <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            data-finance-subtab={key}
            className={`member-workspace-tab${active ? ' active' : ''}`}
            onClick={() => callLegacy('switchFinanceSubTab', null, key)}
            onKeyDown={e => onTabKeyDown(e, idx)}
          >{label}</button>
        })}
      </div>
      {view.pinRequired ? <button type="button" className="mini-btn" id="finLockBtn" onClick={() => callLegacy('lockFinancePin')}>锁定财务</button> : null}
    </div>

    {view.subTab === 'overview' ? <OverviewPanel view={view} /> : null}
    {view.subTab === 'ledger' ? <LedgerPanel view={view} /> : null}
    {view.subTab === 'liabilities' ? <LiabilitiesPanel view={view} /> : null}
  </div>
}

const host = document.getElementById('financeMount')
if (host) createRoot(host).render(<FinanceApp />)
