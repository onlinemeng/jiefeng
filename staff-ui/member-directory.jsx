// 线上会员目录（筛选 + 列表 / 分页 + 详情面板）与线上会员余额流水（筛选 + 汇总 / 表格 / 分页）。
// 根分别挂 #onlineMemberDirectoryCard 与 #onlineBalanceLedgerCard（#memberWorkspaceOnline 内）。
// 请求、序号防抖、导出与重置仍在 staff.html 经典脚本中，由 jf:member-directory / jf:member-ledger 事件下发视图状态。
// 两块筛选条为非受控控件：值保留在 DOM，经典脚本按 id 读取（与迁移前一致，既有回归脚本的直接赋值也继续有效）。
// id / class / 子元素顺序与迁移前的静态 HTML 一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

// 与经典脚本 ONLINE_LEDGER_TYPES 保持一致（经典脚本若调整需同步）。
const LEDGER_TYPES = { opening: '期初余额', recharge: '充值', bonus: '奖励', spend: '消费', refund: '退款', grant: '赠送', adjust: '人工调整', reversal: '冲正' }
const LEVEL_OPTIONS = [['', '全部等级'], ['0', '普通会员'], ['1', '银卡'], ['2', '金卡'], ['3', '黑金']]
const STATUS_OPTIONS = [['', '全部状态'], ['member', '服务有效'], ['non_member', '未开通 / 已过期']]
const PAGE_SIZE_OPTIONS = [['10', '10 条'], ['20', '20 条'], ['50', '50 条']]
const ONLINE_SEGMENTS = [
  ['', '全部用户'],
  ['member', '正式会员'],
  ['stored', '储值用户'],
  ['regular', '普通用户'],
  ['active_30d', '近 30 天活跃'],
]

const formatTime = value => (typeof window.formatProfileTime === 'function' ? window.formatProfileTime(value) : String(value || '—'))
const money = fen => (typeof window.balanceMoney === 'function' ? window.balanceMoney(fen) : '¥' + (Number(fen || 0) / 100).toFixed(2))
const Options = ({ list }) => list.map(([value, text]) => <option key={value} value={value}>{text}</option>)
const RetryButton = ({ onClick }) => <button type="button" className="mini-btn" onClick={onClick}>重试</button>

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

/** 必须原样透传页码：loadOnlineMembers(page) 无参时默认回第 1 页。 */
const searchMembers = (...args) => callLegacy('loadOnlineMembers', 'jf:member-directory-search', ...args)
const loadLedger = (...args) => callLegacy('loadOnlineBalanceLedger', 'jf:member-ledger-search', ...args)
const enterTo = run => event => { if (event.key === 'Enter') run(1) }

function resolveOnlineIdentity(user) {
  const type = user.identityType || ((Number(user.memberLevel || 0) >= 1 || user.status === 'member') ? 'member' : Number(user.balanceFen || 0) > 0 ? 'stored' : 'regular')
  if (type === 'member') return { cls: 'member', text: `正式会员 · ${user.levelName || '会员'}` }
  if (type === 'stored') return { cls: 'stored', text: '储值用户' }
  return { cls: 'regular', text: '普通用户' }
}

function MemberRow({ user }) {
  const active = user.status === 'member'
  const ident = resolveOnlineIdentity(user)
  const balFen = Number(user.balanceFen || 0)
  const ordCnt = Number(user.orderCount || 0)
  return <div className="customer-profile-row">
    <div className="customer-profile-main">
      <b>{user.nickname || '未设置昵称'}</b>
      <span>{user.id} · {user.phone || '未授权手机号'}</span>
      <small>注册 {formatTime(user.createdAt)}{user.lastActiveAt && user.lastActiveAt !== user.createdAt ? ` · 最近活跃 ${formatTime(user.lastActiveAt)}` : ''}</small>
    </div>
    <div>
      <div className="user-badge-row">
        <span className={clsx('user-identity-badge', `is-${ident.cls}`)}>{ident.text}</span>
        <span className={clsx('member-profile-status', !active && 'disabled')}>{active ? '取送服务有效' : '取送未开通/已过期'}</span>
      </div>
      <div className="member-tag-list">
        <span className="member-tag">{user.levelName}</span>
        <span className="member-tag">余额 {money(balFen)}</span>
        <span className="member-tag">{Number(user.points || 0)} 积分</span>
        {ordCnt > 0 ? <span className="member-tag">{ordCnt} 笔订单</span> : null}
      </div>
    </div>
    <div className="ext-row">
      <button type="button" className="mini-btn ok" onClick={() => callLegacy('loadOnlineMemberDetail', 'jf:member-detail-open', user.id)}>用户详情</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('prefillOnlineUserOps', null, user.id)}>权益/储值</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('openUserOrders', null, user.phone || user.id, 'miniprogram')}>查订单</button>
    </div>
  </div>
}

function DirectoryResults({ view }) {
  const { phase, page, items = [] } = view
  return <>
    {phase === 'loading' ? <div className="order-loading" role="status">正在查询线上用户…</div> : null}
    {phase === 'error' ? <div className="order-empty" role="alert">{view.message} <RetryButton onClick={() => searchMembers(page)} /></div> : null}
    {phase === 'ready' && !items.length ? <div className="order-empty">没有找到符合条件的线上微信用户。</div> : null}
    {phase === 'ready' && items.length ? <>
      <div className="user-directory-meta">
        <span className="coupon-meta">共 <b>{view.total}</b> 位微信用户 · 第 {page}/{Math.max(1, view.totalPages)} 页</span>
      </div>
      <div className="member-list-head" aria-hidden="true"><span>用户信息</span><span>身份、资产与权益</span><span>快捷操作</span></div>
      <div className="user-rows-list">
        {items.map(user => <MemberRow key={user.id} user={user} />)}
      </div>
      {view.totalPages > 1 ? <div className="online-ledger-pagination" aria-label="线上会员目录分页">
        <span>第 {page}/{view.totalPages} 页</span>
        <div>
          <button type="button" className="btn-line" disabled={page <= 1} onClick={() => searchMembers(page - 1)}>上一页</button>
          <button type="button" className="btn-line" disabled={page >= view.totalPages} onClick={() => searchMembers(page + 1)}>下一页</button>
        </div>
      </div> : null}
    </> : null}
  </>
}

function DetailPanel({ detail }) {
  const { open, phase, userId, message, data } = detail
  const user = data?.user
  const summary = data?.summary
  return <div id="onlineMemberDetail" className={clsx('member-detail-panel', !open && 'hidden')} aria-live="polite">
    {phase === 'loading' ? <div className="order-loading" role="status">正在读取用户详情…</div> : null}
    {phase === 'error' ? <div className="order-empty" role="alert">{message} <RetryButton onClick={() => callLegacy('loadOnlineMemberDetail', 'jf:member-detail-retry', userId)} /></div> : null}
    {phase === 'ready' && data ? <>
      <div className="member-detail-head">
        <div>
          <h3>{user.nickname || '未设置昵称'} · 线上用户详情</h3>
          <p className="member-field-note">{user.id} · {user.phone || '未授权手机号'} · {user.levelName} · 注册 {formatTime(user.createdAt)}</p>
        </div>
        <button type="button" className="member-close-button" aria-label="关闭用户详情" onClick={() => callLegacy('closeOnlineMemberDetail', 'jf:member-detail-close')}>×</button>
      </div>
      <div className="member-detail-grid">
        <div className="member-detail-item"><span>取送权益状态</span><b>{user.status === 'member' ? '取送服务有效' : '取送未开通 / 已过期'}</b></div>
        <div className="member-detail-item"><span>有效期至</span><b>{user.freePickupUntil ? formatTime(user.freePickupUntil) : '—'}</b></div>
        <div className="member-detail-item"><span>统一余额</span><b>{money(summary.balanceFen)} · {summary.balanceStatus}</b></div>
        <div className="member-detail-item"><span>积分</span><b>{Number(summary.points || 0)} · {summary.pointsRecordCount} 条记录</b></div>
        <div className="member-detail-item"><span>有效储值卡</span><b>{summary.activeStoredCardCount} 张 · {money(summary.activeStoredBalanceFen)}</b></div>
      </div>
      <h4>近期订单与服务状态</h4>
      {(data.recentOrders || []).length ? data.recentOrders.map((order, index) => <div key={order.orderNo || index} className="flow-row">
        <span>{order.orderNo}</span><span>{order.status} · {order.payStatus}</span><span>{money(order.paidFen)}</span><span>{formatTime(order.createdAt)}</span>
        <small>{(order.serviceRecords || []).map(item => `${item.status} ${formatTime(item.createdAt)}`).join(' · ')}</small>
      </div>) : <div className="coupon-meta">暂无近期订单。</div>}
      <h4>储值卡</h4>
      {(data.storedCards || []).length ? data.storedCards.map((card, index) => <div key={index} className="flow-row">
        <span>{money(card.amountFen)} 面值</span><span>余额 {money(card.balanceFen)}</span><span>{card.status}</span><span>{formatTime(card.createdAt)}</span>
      </div>) : <div className="coupon-meta">暂无储值卡。</div>}
      <h4>近期积分记录</h4>
      {(data.pointsRecords || []).length ? data.pointsRecords.map((row, index) => <div key={index} className="flow-row">
        <span>{row.scene}</span><span>{row.delta > 0 ? '+' : ''}{row.delta} 分</span><span>变后 {row.balanceAfter}</span><span>{row.orderNo || row.remark || ''} · {formatTime(row.createdAt)}</span>
      </div>) : <div className="coupon-meta">暂无积分记录。</div>}
    </> : null}
  </div>
}

function DirectoryCard({ view }) {
  const activeSegment = view.segment || ''
  return <>
    <div className="member-card-title"><div><span className="member-eyebrow">ONLINE USER DIRECTORY</span><h3>线上全量微信用户目录与详情</h3></div><span className="member-domain-label">微信 User</span></div>
    <div className="user-segment-bar" role="group" aria-label="线上用户分群">
      {ONLINE_SEGMENTS.map(([seg, label]) => <button
        key={seg || 'all'}
        type="button"
        data-online-segment={seg || 'all'}
        className={clsx('user-segment-pill', activeSegment === seg && 'active')}
        onClick={() => callLegacy('setOnlineMemberSegment', null, seg)}
      >{label}</button>)}
    </div>
    <div className="member-filter-bar">
      <div className="member-filter-search"><label htmlFor="onlineMemberQuery">用户搜索</label><input id="onlineMemberQuery" maxLength={80} placeholder="用户 ID / 昵称 / 手机号 / 订单号(JF)" autoComplete="off" onKeyDown={enterTo(searchMembers)} /></div>
      <div><label htmlFor="onlineMemberLevel">等级</label><select id="onlineMemberLevel"><Options list={LEVEL_OPTIONS} /></select></div>
      <div><label htmlFor="onlineMemberStatus">取送服务状态</label><select id="onlineMemberStatus"><Options list={STATUS_OPTIONS} /></select></div>
      <div><label htmlFor="onlineMemberStart">注册开始</label><input id="onlineMemberStart" type="date" /></div>
      <div><label htmlFor="onlineMemberEnd">注册结束</label><input id="onlineMemberEnd" type="date" /></div>
      <button type="button" className="btn-primary" onClick={() => searchMembers(1)}>查询</button>
    </div>
    <p className="member-field-note">默认展示全部小程序授权用户（含未开卡普通用户与正式会员）。等级按门店配置、近12个月消费及最高单次储值取高；展示时间均为北京时间。</p>
    <div id="onlineMemberDirectory" aria-live="polite">
      {view.phase === 'idle' ? <div className="order-empty">输入条件查询线上用户。此处只显示微信 User，不混入线下档案。</div> : <DirectoryResults view={view} />}
    </div>
    <DetailPanel detail={view.detail} />
  </>
}

function LedgerRow({ row }) {
  const delta = Number(row.deltaFen)
  const order = row.orderNo ? `订单 ${row.orderNo}` : (row.sourceId || row.sourceType || '—')
  return <tr>
    <td><b>{row.nickname || '线上会员'}</b><small>{row.userId || '—'}{row.phone ? <><br />{row.phone}</> : null}</small></td>
    <td><span className={clsx('online-ledger-delta', delta >= 0 ? 'positive' : 'negative')}>{delta > 0 ? '+' : ''}{money(delta)}</span></td>
    <td><b>{LEDGER_TYPES[row.type] || row.type}</b>{row.status !== 'posted' ? <small>{row.status}</small> : null}</td>
    <td><b>{money(row.balanceBeforeFen)} → {money(row.balanceAfterFen)}</b></td>
    <td><b>{order}</b><small>{row.note || '无备注'}</small></td>
    <td><b>{row.operatorName || '系统'}</b><small>{row.operatorId || ''}</small></td>
    <td>{formatTime(row.createdAt)}</td>
  </tr>
}

function LedgerResults({ view }) {
  const { phase, page, items = [] } = view
  return <>
    {phase === 'loading' ? <div className="order-loading" role="status">正在查询余额流水…</div> : null}
    {phase === 'error' ? <div className="order-error" role="alert"><span>{view.message}</span><RetryButton onClick={() => loadLedger(page)} /></div> : null}
    {phase === 'ready' && !items.length ? <>
      <div className="order-empty">{view.total ? '当前页没有记录，请返回上一页。' : '没有符合筛选条件的线上会员余额流水。'}</div>
      {view.totalPages > 1 ? <div className="online-ledger-pagination" aria-label="线上余额流水分页">
        <span>共 {view.total} 条 · 第 {page}/{view.totalPages} 页</span>
        <div><button type="button" className="btn-line" onClick={() => loadLedger(Math.max(1, page - 1))}>上一页</button></div>
      </div> : null}
    </> : null}
    {phase === 'ready' && items.length ? <>
      <div className="online-ledger-table-wrap"><table className="online-ledger-table">
        <thead><tr><th>会员信息</th><th>变动金额</th><th>变动类型</th><th>变动前 → 变动后</th><th>关联订单 / 备注</th><th>操作人</th><th>变动时间</th></tr></thead>
        <tbody>{items.map((row, index) => <LedgerRow key={row.id || index} row={row} />)}</tbody>
      </table></div>
      <div className="online-ledger-pagination" aria-label="线上余额流水分页">
        <span>共 {view.total} 条 · 第 {page}/{view.totalPages} 页 · 每页 {view.pageSize} 条</span>
        <div>
          <button type="button" className="btn-line" disabled={page <= 1} onClick={() => loadLedger(page - 1)}>上一页</button>
          <button type="button" className="btn-line" disabled={page >= view.totalPages} onClick={() => loadLedger(page + 1)}>下一页</button>
        </div>
      </div>
    </> : null}
  </>
}

function LedgerCard({ view }) {
  return <>
    <div className="member-card-title"><div><span className="member-eyebrow">BALANCE LEDGER</span><h3>会员余额流水</h3></div><span className="member-domain-label">线上</span></div>
    <p className="member-field-note">完整记录充值、赠送、消费、退款及人工调整。仅查询线上 User 账户，不按手机号合并线下会员流水。</p>
    <div className="member-filter-bar online-ledger-filters">
      <div className="member-filter-search"><label htmlFor="ledgerMember">会员</label><input id="ledgerMember" maxLength={80} placeholder="用户 ID / 昵称 / 手机号" autoComplete="off" onKeyDown={enterTo(loadLedger)} /></div>
      <div><label htmlFor="ledgerStartAt">开始时间</label><input id="ledgerStartAt" type="datetime-local" /></div>
      <div><label htmlFor="ledgerEndAt">结束时间</label><input id="ledgerEndAt" type="datetime-local" /></div>
      <div><label htmlFor="ledgerType">变动类型</label><select id="ledgerType"><Options list={[['', '全部类型'], ...Object.entries(LEDGER_TYPES)]} /></select></div>
      <div><label htmlFor="ledgerPageSize">每页</label><select id="ledgerPageSize" defaultValue="20" onChange={() => loadLedger(1)}><Options list={PAGE_SIZE_OPTIONS} /></select></div>
      <button type="button" className="btn-primary" onClick={() => loadLedger(1)}>查询</button>
      <button type="button" className="btn-line" onClick={() => callLegacy('exportOnlineBalanceLedger', 'jf:member-ledger-export')}>导出</button>
      <button type="button" className="btn-line" onClick={() => callLegacy('clearOnlineBalanceLedgerFilters', 'jf:member-ledger-reset')}>重置</button>
    </div>
    <div id="onlineLedgerReportSummary" className="coupon-meta" aria-live="polite">{view.summaryText}</div>
    <div id="onlineBalanceLedgerList" aria-live="polite">
      {view.phase === 'idle' ? <div className="order-empty">设置筛选条件后查询余额流水；会员留空可查询全部线上会员。</div> : <LedgerResults view={view} />}
    </div>
  </>
}

function DirectoryShell() {
  const view = useView('jf:member-directory', 'publishOnlineDirectory')
  return view ? <DirectoryCard view={view} /> : null
}
function LedgerShell() {
  const view = useView('jf:member-ledger', 'publishOnlineLedger')
  return view ? <LedgerCard view={view} /> : null
}

const directoryHost = document.getElementById('onlineMemberDirectoryCard')
if (directoryHost) createRoot(directoryHost).render(<DirectoryShell />)
const ledgerHost = document.getElementById('onlineBalanceLedgerCard')
if (ledgerHost) createRoot(ledgerHost).render(<LedgerShell />)
