// 线下余额面板：账户头部 / 充值表单 / 余额流水（筛选 + 表格 + 分页），根挂 #profileBalancePanel 本身（#customerProfilesCard 内）。
// 面板 hidden 仍由经典脚本切 class（hideCustomerProfileDetails / showCustomerProfileDetails）；请求、幂等键、校验仍在 staff.html 经典脚本中，
// 由 jf:member-balance 事件下发视图状态（balanceView），行数据（金额 / 类型文案 / 来源 / 操作人）在经典侧算好。
// 流水筛选下拉与充值表单为非受控控件：值保留在 DOM，经典脚本按 id / data-* 读取（与迁移前一致，既有回归脚本的直接赋值也继续有效）。
// id / class / 子元素顺序与迁移前的 innerHTML 一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

// 与经典脚本 ONLINE_LEDGER_TYPES 保持一致（经典脚本若调整需同步）。
const LEDGER_TYPES = { opening: '期初余额', recharge: '充值', spend: '消费', refund: '退款', grant: '赠送', adjust: '人工调整', reversal: '冲正' }
const PAGE_SIZE_OPTIONS = [['10', '10 条'], ['20', '20 条'], ['50', '50 条']]
const money = fen => (typeof window.balanceMoney === 'function' ? window.balanceMoney(fen) : '¥' + (Number(fen || 0) / 100).toFixed(2))
const Options = ({ list }) => list.map(([value, text]) => <option key={value} value={value}>{text}</option>)

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态。 */
function useView(event, publish) {
  const [view, setView] = React.useState(null)
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener(event, sync)
    if (typeof window[publish] === 'function') window[publish]()
    return () => window.removeEventListener(event, sync)
  }, [])
  return view
}

const CloseButton = () => <button className="member-close-button" type="button" onClick={() => callLegacy('hideCustomerProfileDetails', 'jf:member-balance-close')} aria-label="关闭余额详情">×</button>
const Head = ({ title, note }) => <div className="member-detail-head"><div><h3>{title}</h3><p className="member-field-note">{note}</p></div><CloseButton /></div>
const ledger = (...args) => callLegacy('loadOfflineBalanceLedger', 'jf:member-balance-ledger', ...args)

function RechargeForm({ view }) {
  const { profileId, name, memberNo, rechargeKey, rechargeReadOnly, rechargeBusy } = view
  if (rechargeReadOnly) return <div className="member-boundary-note"><strong>档案已停用</strong><span>可查看历史余额与流水，但不能新增充值。恢复档案后方可继续业务。</span></div>
  return <div className="customer-profile-form" data-profile-recharge={profileId} data-idempotency-key={rechargeKey}>
    <label>实收金额（元）</label><input data-recharge-amount="" type="number" min="0.01" max="5000" step="0.01" placeholder="1 至 5000 元" />
    <label>收款渠道</label><select data-recharge-channel=""><option value="cash">现金</option><option value="wechat_offline">微信线下支付</option><option value="alipay_offline">支付宝线下支付</option><option value="other_offline">其他线下方式</option></select>
    <label>实际收款说明</label><input data-recharge-note="" maxLength={200} placeholder="例如：柜台现金收款 / 交易参考号" />
    <label className="profile-consent"><input data-recharge-confirm="" type="checkbox" /><span>我已确认门店实际收到上述款项；此操作只登记余额，不会调用支付或退款渠道</span></label>
    <div className="ext-row">
      <button className="btn-primary" type="button" disabled={rechargeBusy} onClick={() => callLegacy('submitProfileRecharge', null, profileId, name, memberNo)}>{rechargeBusy ? '入账中…' : '确认实收并入账'}</button>
      <button className="btn-line" type="button" disabled={rechargeBusy} onClick={() => callLegacy('loadProfileBalance', 'jf:member-profile-balance', profileId, name, memberNo)}>刷新</button>
    </div>
  </div>
}

function LedgerResults({ ledger: ledgerView, profileId }) {
  if (ledgerView.phase === 'loading') return <div className="order-loading">正在查询余额流水…</div>
  if (ledgerView.phase === 'error') return <div className="order-error"><span>{ledgerView.message}</span><button className="mini-btn" type="button" onClick={() => ledger(profileId, ledgerView.requestedPage)}>重试</button></div>
  if (ledgerView.phase !== 'ready') return null
  const rows = ledgerView.rows || []
  return <>
    {rows.length ? <div className="online-ledger-table-wrap"><table className="online-ledger-table offline-ledger-table"><thead><tr><th>变动金额</th><th>变动类型</th><th>变动前 → 变动后</th><th>关联订单 / 备注</th><th>操作人</th><th>变动时间</th></tr></thead><tbody>
      {rows.map((row, index) => <tr key={index}>
        <td><span className={`online-ledger-delta ${row.deltaClass}`}>{row.delta}</span></td>
        <td><b>{row.type}</b>{row.status ? <small>{row.status}</small> : null}</td>
        <td><b>{row.range}</b></td>
        <td><b>{row.source}</b><small>{row.note}</small></td>
        <td><b>{row.operator}</b><small>{row.operatorId}</small></td>
        <td>{row.time}</td>
      </tr>)}
    </tbody></table></div> : <div className="order-empty">{ledgerView.total ? '当前页没有记录，请返回上一页。' : '此线下会员暂无符合条件的余额流水。'}</div>}
    <div className="online-ledger-pagination"><span>{`共 ${ledgerView.total} 条 · 第 ${ledgerView.totalPages ? ledgerView.page : 0}/${ledgerView.totalPages} 页 · 每页 ${ledgerView.pageSize} 条`}</span><div>
      <button className="btn-line" type="button" disabled={ledgerView.page <= 1 || !ledgerView.totalPages} onClick={() => ledger(profileId, Math.max(1, ledgerView.page - 1))}>上一页</button>
      <button className="btn-line" type="button" disabled={ledgerView.page >= ledgerView.totalPages} onClick={() => ledger(profileId, ledgerView.page + 1)}>下一页</button>
    </div></div>
  </>
}

function BalancePanel({ view }) {
  const { profileId, name, memberNo, account, ledger: ledgerView } = view
  if (!view.open) return null
  if (view.phase === 'loading') return <>
    <Head title={`${name} · ${memberNo}`} note="线下独立余额账户" />
    <div className="coupon-meta">正在读取账户与流水…</div>
  </>
  if (view.phase === 'error') return <>
    <div className="sec-title">{`${name} · 统一会员余额`}</div>
    <div className="coupon-meta">{view.message}</div><button className="mini-btn" type="button" onClick={() => callLegacy('loadProfileBalance', 'jf:member-profile-balance', profileId)}>重试</button>
  </>
  if (view.phase === 'noaccount') return <>
    <div className="sec-title">{`${name} · ${memberNo} · 统一会员余额`}</div>
    <div className="coupon-meta">账户尚未开户。首次充值将建立独立线下余额账户，不会关联或合并微信身份。</div>
    <RechargeForm view={view} />
  </>
  if (view.phase !== 'ready' || !account) return null
  return <>
    <Head title={`${name} · ${memberNo}`} note={<>当前余额 <b>{money(account.currentBalanceFen)}</b>{` · 账户${account.status === 'active' ? '正常' : '不可用'} · 版本 ${Number(account.version) || 0}`}</>} />
    <div className="member-boundary-note"><strong>线下独立账本</strong><span>仅展示此 CustomerProfile 有效链接账户的流水，不按手机号查询或合并线上会员资产。充值仅在门店实际收款后登记。</span></div>
    <RechargeForm view={view} />
    <div className="member-detail-head offline-ledger-heading"><div><h3>会员余额流水</h3><p className="member-field-note">充值、消费、退款与调整的完整账务记录</p></div><div className="ext-row">
      <select id="offlineLedgerType" aria-label="流水类型" onChange={() => ledger(profileId, 1)}><option value="">全部类型</option><Options list={Object.entries(LEDGER_TYPES)} /></select>
      <select id="offlineLedgerPageSize" aria-label="每页流水数" defaultValue="10" onChange={() => ledger(profileId, 1)}><Options list={PAGE_SIZE_OPTIONS} /></select>
    </div></div>
    <div id="offlineBalanceLedgerList" aria-live="polite"><LedgerResults ledger={ledgerView} profileId={profileId} /></div>
  </>
}

function BalanceShell() {
  const view = useView('jf:member-balance', 'publishBalance')
  return view ? <BalancePanel view={view} /> : null
}

const host = document.getElementById('profileBalancePanel')
if (host) createRoot(host).render(<BalanceShell />)
