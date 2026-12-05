// 线上会员四个查询面板（会员资格 / 线上储值 / 积分明细 / 储值流水）。根挂 #memberQueriesMount（#memberWorkspaceOnline 内）。
// 查询、发放、confirm 确认与 toast 仍在 staff.html 经典脚本中，由 jf:member-queries 事件下发视图状态；
// 输入改动经 updateMemberQueryField 回写经典脚本。id / class 与迁移前的静态 HTML 一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

// 与经典脚本 PR_SCENE / FLOW_STATUS 保持一致（经典脚本若调整文案需同步）。
const PR_SCENE = { order: '消费累计', grant: '门店发放', redeem: '兑换使用', adjust: '人工调整' }
const FLOW_STATUS = { pending: '待支付', paid: '已入账', failed: '已关闭' }
const MEMBER_DAYS = [['30', '30 天'], ['90', '90 天'], ['180', '180 天'], ['365', '365 天']]

const yuan = fen => (fen / 100).toFixed(2)
const dateTime = value => String(value).slice(0, 16).replace('T', ' ')

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态。 */
function useMemberQueryView() {
  const [view, setView] = React.useState(null)
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:member-queries', sync)
    if (typeof window.publishMemberQuery === 'function') window.publishMemberQuery()
    return () => window.removeEventListener('jf:member-queries', sync)
  }, [])
  return view
}

const run = (name, event) => callLegacy(name, event)

function DomainLabel({ text = '线上' }) {
  return <span className="member-domain-label">{text}</span>
}

function CardTitle({ eyebrow, title }) {
  return <div className="member-card-title">
    <div>{eyebrow ? <span className="member-eyebrow">{eyebrow}</span> : null}<h3>{title}</h3></div>
    <DomainLabel />
  </div>
}

function MembershipCard({ view }) {
  return <div className="card" id="memberCard">
    <CardTitle eyebrow="MEMBERSHIP" title="会员资格" />
    <p className="member-field-note">定位方式：用户 ID / 线上订单号（JF 开头）</p>
    <label htmlFor="memberKey">会员标识</label>
    <input id="memberKey" type="text" placeholder="输入用户 ID 或线上订单号" autoComplete="off" value={view.memberKey} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'memberKey', event.currentTarget.value)} />
    <div className="member-inline-fields">
      <div><label htmlFor="memberDays">开通 / 续期时长</label>
        <select id="memberDays" value={view.memberDays} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'memberDays', event.currentTarget.value)}>
          {MEMBER_DAYS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select></div>
      <button type="button" className="btn-primary" onClick={() => run('grantMember', 'jf:member-grant')}>开通 / 续期</button>
    </div>
    <p className="member-field-note">有效期按天累加。等级由线上消费、储值及门店设置按规则计算。</p>
    <div id="memberResult" className="coupon-meta" aria-live="polite">{view.memberResult}</div>
  </div>
}

function StoredCard({ view }) {
  const result = view.storedResult
  return <div className="card">
    <CardTitle eyebrow="STORED VALUE" title="线上会员储值" />
    <label htmlFor="storedKey">会员标识</label>
    <input id="storedKey" type="text" placeholder="用户 ID 或线上订单号" autoComplete="off" value={view.storedKey} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'storedKey', event.currentTarget.value)} />
    <button type="button" className="btn-primary" onClick={() => run('queryStored', 'jf:stored-query')}>查询余额与储值卡</button>
    <div id="storedResult">
      {result ? <>
        <div className="stored-balance">余额 ¥{yuan(result.balanceFen)}</div>
        <div className="coupon-meta">有效储值卡 {result.cardCount} 张 · 用户ID {result.uid}</div>
        {result.cards.length ? <div className="stored-cards">
          {result.cards.map((card, index) => <div key={index} className="flow-row">
            <span className="f-amt">面值 ¥{yuan(card.amountFen)}</span>
            <span>余额 ¥{yuan(card.balanceFen)}</span>
            <span className={`f-st ${card.status === 'active' ? 'paid' : 'failed'}`}>{card.status === 'active' ? '有效' : card.status}</span>
            <span className="f-no">{card.note || ''} · {String(card.createdAt).slice(0, 10)}</span>
          </div>)}
        </div> : <div className="coupon-meta" style={{ marginTop: 8 }}>暂无储值卡</div>}
      </> : null}
    </div>
    <div className="member-operation-divider">
      <label>线下收款 / 活动赠送登记</label>
      <p className="member-field-note">仅用于已确认的业务事实，不能用于线下会员档案充值。</p>
      <div className="member-inline-fields">
        <input id="storedAmount" type="number" min="1" step="0.01" placeholder="金额（元）" autoComplete="off" value={view.storedAmount} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'storedAmount', event.currentTarget.value)} />
        <input id="storedNote" type="text" placeholder="备注（选填）" maxLength={50} autoComplete="off" value={view.storedNote} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'storedNote', event.currentTarget.value)} />
        <button type="button" className="btn-gold" onClick={() => run('issueStored', 'jf:stored-issue')}>发放</button>
      </div>
    </div>
  </div>
}

function PointsCard({ view }) {
  const result = view.pointsResult
  return <div className="card">
    <CardTitle title="积分明细" />
    <p className="member-field-note">查看积分变动、来源及关联线上订单。</p>
    <div className="member-search-row">
      <input id="prUserKey" type="text" placeholder="用户 ID 或线上订单号" autoComplete="off" value={view.prUserKey} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'prUserKey', event.currentTarget.value)} />
      <button type="button" className="btn-primary" onClick={() => run('queryPointsRecords', 'jf:points-records')}>查询明细</button>
    </div>
    <div id="pointsRecordsResult">
      {result ? <>
        <div className="coupon-meta" style={{ marginTop: 10 }}>当前积分：{result.points ?? '--'} 分 · 用户ID {result.uid}</div>
        {result.rows.length ? result.rows.map((row, index) => <div key={index} className="flow-row">
          <span>{dateTime(row.createdAt)}</span>
          <span>{PR_SCENE[row.scene] || row.scene}{row.remark ? ` · ${row.remark}` : ''}</span>
          <span className="f-amt" style={{ color: row.delta > 0 ? '#2B8A3E' : '#C0392B' }}>{row.delta > 0 ? '+' : ''}{row.delta}</span>
          <span>余 {row.balanceAfter}</span>
          {row.orderNo ? <span className="f-no">订单 {row.orderNo}</span> : null}
        </div>) : <div className="coupon-meta" style={{ marginTop: 6 }}>暂无积分明细</div>}
      </> : null}
    </div>
    <div className="member-operation-divider">
      <label>门店积分发放 / 线下兑换扣减</label>
      <p className="member-field-note">按上方用户标识手工补发积分或登记线下积分礼品兑换。</p>
      <div className="member-points-ops">
        <select id="prAdjustMode" aria-label="积分操作类型" value={view.prAdjustMode || 'grant'} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'prAdjustMode', event.currentTarget.value)}>
          <option value="grant">发放积分（+）</option>
          <option value="redeem">兑换扣减（−）</option>
        </select>
        <input id="prAdjustPoints" type="number" min="1" step="1" placeholder="积分数量" autoComplete="off" value={view.prAdjustPoints || ''} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'prAdjustPoints', event.currentTarget.value)} />
        <input id="prAdjustRemark" type="text" maxLength={50} placeholder="备注（选填）" autoComplete="off" value={view.prAdjustRemark || ''} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'prAdjustRemark', event.currentTarget.value)} />
        <button type="button" className="btn-line" id="prAdjustSubmit" onClick={() => run('submitPointsAdjust', 'jf:points-adjust')}>执行变动</button>
      </div>
    </div>
  </div>
}

function FlowCard({ view }) {
  const result = view.flowResult
  return <div className="card">
    <CardTitle title="储值流水" />
    <p className="member-field-note">按用户 ID 筛选；留空查询全部线上储值记录。</p>
    <div className="member-search-row">
      <input id="flowKey" type="text" placeholder="用户 ID（留空查全部）" autoComplete="off" value={view.flowKey} onChange={event => callLegacy('updateMemberQueryField', 'jf:member-query-field', 'flowKey', event.currentTarget.value)} />
      <button type="button" className="btn-primary" onClick={() => run('loadRechargeFlows', 'jf:recharge-flows')}>查询流水</button>
    </div>
    <div id="flowList">
      {result ? (result.rows.length ? result.rows.map((row, index) => <div key={index} className="flow-row">
        <span>{dateTime(row.createdAt)}</span>
        <span className="f-amt">实付 ¥{yuan(row.amountFen)}</span>
        {row.bonusFen > 0 ? <span>赠 ¥{yuan(row.bonusFen)}</span> : null}
        <span>入账 ¥{yuan(row.creditFen)}</span>
        <span className={`f-st ${row.status}`}>{FLOW_STATUS[row.status] || row.status}</span>
        <span className="f-no">{row.outTradeNo}{row.remark ? ` · ${row.remark}` : ''}</span>
      </div>) : <div className="coupon-meta" style={{ marginTop: 10 }}>暂无储值流水</div>) : null}
    </div>
  </div>
}

function MemberQueries({ view }) {
  return <>
    <div className="member-two-column"><MembershipCard view={view} /><StoredCard view={view} /></div>
    <div className="member-two-column"><PointsCard view={view} /><FlowCard view={view} /></div>
  </>
}

function MemberQueriesShell() {
  const view = useMemberQueryView()
  if (!view) return null
  return <MemberQueries view={view} />
}

const host = document.getElementById('memberQueriesMount')
if (host) createRoot(host).render(<MemberQueriesShell />)
