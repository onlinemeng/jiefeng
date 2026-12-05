// 订单详情呈现：标题、元信息、状态、时间轴、状态推进/收款/退款操作区。
// 查询、状态流转、收款、退款、备注保存仍在 staff.html 经典脚本中，由 jf:order-detail 事件下发订单数据。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

const PAY_CHANNEL_TEXT = { cash: '现金', wechat_offline: '微信线下支付', alipay_offline: '支付宝线下支付', other_offline: '其他线下方式', stored: '会员余额' }
const ATTENTION = new Set(['exception', 'refunding'])
const TERMINAL = new Set(['completed', 'cancelled'])
const GROUP_TERMINAL = new Set(['used', 'refunded', 'expired'])
const ATTENTION_OR_TERMINAL = 'exception-badge'

const fen = value => (typeof window.fen === 'function' ? window.fen(value) : '¥' + (value / 100).toFixed(2))
const when = value => String(value || '').slice(0, 16).replace('T', ' ')
const formatAddress = address => (typeof window.formatOrderAddress === 'function' ? window.formatOrderAddress(address) : '')
const isOfflineOrder = order => Boolean(order.customerProfileId || order.source && order.source !== 'miniprogram')

function FeeBreakdown({ order }) {
  if (typeof order.goodsFen !== 'number') return null
  const parts = [`商品小计 ${fen(order.goodsFen)}`]
  const deliv = Number(order.deliveryFen || 0)
  const waived = Number(order.deliveryFreeFen || 0)
  const coupon = Number(order.couponFen || 0)
  if (deliv > 0) parts.push(`取送费 +${fen(deliv)}`)
  else if (waived > 0) parts.push(`取送费 ¥0.00（会员减免 -${fen(waived)}）`)
  else parts.push(order.pickupType === 'home' ? '上门免配送费' : '到店免配送费')
  if (coupon > 0) parts.push(`优惠券抵扣 -${fen(coupon)}${order.couponTitle ? `（${order.couponTitle}）` : ''}`)
  return <>费用构成：{parts.join(' · ')}<br /></>
}

function OrderMeta({ order, isGroupOrder, offline }) {
  const customer = order.customer || {}
  const channel = PAY_CHANNEL_TEXT[order.payment?.channel || order.payChannel] || order.payment?.channel || order.payChannel || '未收款'
  const addressText = formatAddress(order.address)
  const customerText = customer.phone
    ? <>{customer.nickname || '顾客'} <a href={`tel:${customer.phone}`} style={{ color: '#16283F' }}>📞 {customer.phone}</a></>
    : <>{customer.nickname || ''}{customer.nickname ? `（${customer.id || order.userId || ''}）` : customer.id || order.userId || '顾客信息未提供'}</>
  return <>
    订单类型：{isGroupOrder ? '小程序团购订单' : offline ? '门店代录洗护订单' : '小程序洗护订单'}<br />
    顾客：{customerText}<br />
    {!isGroupOrder && offline ? <>
      来源：{order.source || '门店代录'} · 创建人：{order.createdBy || '未记录'}<br />
      收款方式：{channel}<br />
      {order.payment ? <>
        原实收：{fen(order.payment.amountFen)} · 收款时间：{when(order.payment.paidAt)} · 收款店员：{order.payment.staffId || '未记录'}<br />
        收款说明：{order.payment.note || '无'}<br />
        {order.payment.status === 'refunded' ? <>退款时间：{when(order.payment.refundedAt)} · 退款店员：{order.payment.refundedBy || '未记录'}<br />退款原因：{order.payment.refundNote || '无'}<br /></> : null}
      </> : null}
    </> : null}
    {isGroupOrder ? <>
      团购套餐：{order.groupName || '团购套餐'}<br />
      套餐内容：{Number(order.itemCount) || 1} 件 · 有效期至 {order.groupValidTo || '以券面为准'}<br />
      购买渠道：{order.payChannel === 'stored' ? '会员卡余额' : order.payChannel === 'wxpay' ? '微信支付' : '记录未标明'}<br />
    </> : <>
      取送：{order.pickupType === 'home' ? '上门取送' : '到店自送'}<br />
      {order.pickupType === 'home' ? <div><b>预约取衣：</b>{order.etaText ? order.etaText : '未记录预约时段'}</div> : null}
      {order.pickupType === 'home' ? <div className="order-detail-address"><b>下单地址：</b>{addressText ? addressText : '未填写地址'}{order.address?.contact ? ' · 联系人：' + order.address.contact : ''}{order.address?.phone ? ' · 电话：' + order.address.phone : ''}</div> : null}
      <FeeBreakdown order={order} />
    </>}
    金额：{fen(order.payableFen)}（{order.payStatus === 'paid' ? '已支付' : order.payStatus === 'refunded' ? '已退款' : '未支付'}）<br />
    {isGroupOrder && order.couponCode ? <>团购券码：{order.couponCode}<br /></> : null}
    {isGroupOrder && order.usedAt ? <>核销时间：{when(order.usedAt)}<br /></> : null}
    {order.remark ? <>顾客下单备注：{order.remark}<br /></> : null}
    下单：{when(order.createdAt)}
  </>
}

/** 操作按钮文案：按目标状态用动词短句（用户决定，2026-12-02）；异常态下的按钮是"恢复到某状态"，前缀不同。未命中的状态回退服务端 statusText。 */
const ADVANCE_LABELS = {
  received: '确认收衣',
  washing: '开始洗护',
  qc: '送质检',
  pending_delivery: '质检完成 · 待送回',
  delivering: '安排送衣',
  completed: '完成订单',
  cancelled: '取消订单',
  exception: '标记异常',
}
const advanceLabel = (order, next) => order.status === 'exception' && next.status !== 'exception' ? `恢复：${next.statusText}` : (ADVANCE_LABELS[next.status] || next.statusText)

/** 状态推进与资金操作：只渲染服务端给出的可选项，非法流转仍由服务端兜底。 */
function OrderActions({ order, isGroupOrder, offline }) {
  const terminal = TERMINAL.has(order.status)
  // 余额摘要由经典脚本查询后直接写入 #staffBalanceSummary / #staffBalancePayBtn。
  // 必须等这两个节点挂载后再查：经典 loadOrder 派发事件时 React 尚未提交 DOM，在那里调用会因节点不存在而静默跳过，页面永远停在“正在查询”。
  const balanceBox = offline && order.payStatus === 'unpaid' && order.status === 'pending_pay' && Boolean(order.customerProfileId)
  // 余额摘要与按钮可用性完全由经典脚本 loadStaffOrderBalance / payStaffOrderBalance 通过 DOM 控制。
  // 这里不能渲染 disabled 属性：React 派发点击时只看自己 props 里的 disabled，经典脚本把 DOM 的 disabled 改回 false 后，
  // 按钮看起来可点，但 React 仍按“禁用”丢弃点击（曾导致余额支付按钮点不动）。
  React.useLayoutEffect(() => {
    if (!balanceBox) return
    const button = document.getElementById('staffBalancePayBtn')
    if (!document.getElementById('staffBalanceSummary')) return
    if (button) button.disabled = true
    callLegacy('loadStaffOrderBalance', null, order.id)
  }, [balanceBox, order.id])
  return <>
    {(order.nextStatuses || []).map(next => <button key={next.status} type="button" className={next.status === 'exception' || next.status === 'cancelled' ? 'btn-line' : 'btn-gold'} onClick={() => callLegacy('advanceOrder', null, next.status, next.statusText)}>{advanceLabel(order, next)}</button>)}
    {offline && order.payStatus === 'unpaid' && order.status === 'pending_pay' ? <>
      {order.customerProfileId ? <div className="offline-payment-box">
        <b>会员余额支付</b>
        <div className="muted" style={{ margin: '8px 0' }} id="staffBalanceSummary">正在查询档案余额…</div>
        <button type="button" className="btn-gold" id="staffBalancePayBtn" aria-label="会员余额支付" onClick={() => callLegacy('payStaffOrderBalance', null, order.id)}>余额支付</button>
      </div> : null}
      <div className="offline-payment-box">
        <label>登记实际线下收款</label>
        <div className="ext-row">
          <select id="offlinePayChannel"><option value="cash">现金</option><option value="wechat_offline">微信线下支付</option><option value="alipay_offline">支付宝线下支付</option><option value="other_offline">其他线下方式</option></select>
          <input id="offlinePayAmount" type="number" min="0.01" step="0.01" defaultValue={(Number(order.payableFen || 0) / 100).toFixed(2)} aria-label="实收金额" />
        </div>
        <input id="offlinePayNote" maxLength={100} placeholder="收款说明（选填）" />
        <button type="button" className="btn-primary" id="offlinePaySubmit" onClick={() => callLegacy('recordOfflinePayment', null)}>确认已收款</button>
        <div className="coupon-meta">仅在顾客实际完成支付后登记，金额须与应付金额一致。</div>
      </div>
    </> : null}
    {order.payStatus === 'paid' && !terminal && !isGroupOrder ? <>
      <button type="button" className="btn-line" onClick={() => callLegacy('refundOrder', null)}>{offline ? '登记已线下退款' : '退款并取消'}</button>
      <div className="coupon-meta">{offline ? '请先实际退还顾客款项，再填写原因登记。此操作只记录退款，不发起资金退还。' : '当前仅更新系统账务状态并退回优惠券，尚未接入微信原路退款。'}</div>
    </> : null}
    {order.payStatus === 'refunded' ? <div className="coupon-meta">已退款 {fen(order.paidFen)}</div> : null}
    {offline && order.items?.length ? <button type="button" className="btn-line" onClick={() => callLegacy('printCustomerReceipt', null, order)}>打印顾客收衣小票</button> : null}
  </>
}

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前订单，避免错过首次事件。 */
function useOrderDetailView() {
  const [view, setView] = React.useState({ seq: 0, order: null })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:order-detail', sync)
    if (typeof window.publishOrderDetail === 'function') window.publishOrderDetail()
    return () => window.removeEventListener('jf:order-detail', sync)
  }, [])
  return view
}

const portal = (node, id) => { const host = document.getElementById(id); return host ? createPortal(node, host) : null }

function OrderDetail() {
  const view = useOrderDetailView()
  const order = view.order
  // seq 每次发布递增：同一订单重新加载时整体重挂载，保证收款输入框等非受控控件回到初始值。
  if (!order) return null
  return <React.Fragment key={view.seq}>
    {portal(`${order.orderNo} · ${itemText(order, isGroup(order))}`, 'oTitle')}
    {portal(<OrderMeta key="meta" order={order} isGroupOrder={isGroup(order)} offline={isOfflineOrder(order)} />, 'oMeta')}
    {portal(<span className={clsx('status', statusClass(order))}>{order.statusText}</span>, 'oStatus')}
    {portal(<Timeline key="timeline" order={order} />, 'oTimeline')}
    {portal(<OrderActions key="actions" order={order} isGroupOrder={isGroup(order)} offline={isOfflineOrder(order)} />, 'oActions')}
  </React.Fragment>
}

const isGroup = order => order.orderType === 'group'
const itemText = (order, group) => group
  ? `${order.groupName || '团购套餐'} · 券码 ${order.couponCode || ''}`
  : (order.items || []).map(item => `${item.name}×${Number(item.qty || 0)}`).join('、')
const statusClass = order => ATTENTION.has(order.status) ? ATTENTION_OR_TERMINAL : TERMINAL.has(order.status) || isGroup(order) && GROUP_TERMINAL.has(order.status) ? 'status-used' : 'status-active'
function Timeline({ order }) {
  const steps = isGroup(order)
    ? [<span key="buy">购买成功 · {when(order.purchasedAt || order.createdAt)}</span>, ...(order.usedAt ? [<span key="used">{order.statusText} · {when(order.usedAt)}</span>] : [])]
    : (order.timeline || []).map((log, index) => <span key={`${log.at}-${index}`}>{log.statusText} · {when(log.at)}</span>)
  return steps.length ? steps : <span>暂无状态记录</span>
}

const mount = document.getElementById('orderDetailMount')
if (mount) createRoot(mount).render(<OrderDetail />)
