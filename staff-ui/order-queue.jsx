// 订单队列呈现：行、分页、加载/空/失败状态。
// 数据请求、筛选、分页算法、选中状态与批量流转仍在 staff.html 经典脚本中，由 jf:order-queue 事件下发视图状态。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { ListState, EmptyState, Pagination, callLegacy, keyboardActivate } from './kit.jsx'
import './styles.css'

const ATTENTION_STATUSES = new Set(['exception', 'refunding'])
const PAY_TEXT = { paid: '已支付', refunded: '已退款' }

const fen = value => (typeof window.fen === 'function' ? window.fen(value) : '¥' + (value / 100).toFixed(2))
const formatAddress = address => {
  if (typeof window.formatOrderAddress === 'function') return window.formatOrderAddress(address)
  return [address?.region, address?.detail].map(value => String(value || '').trim()).filter(Boolean).join('')
}
const orderStatusText = order => {
  const table = typeof ORDER_STATUS_TEXT === 'undefined' ? {} : ORDER_STATUS_TEXT
  return order.statusText || table[order.status] || order.status
}

const openOrder = orderNo => () => callLegacy('loadOrder', 'jf:order-open', orderNo)
const reloadList = () => callLegacy('loadOrderList', 'jf:order-list-reload')

function OrderRow({ order, selected, onSelect }) {
  const customer = order.customer || {}
  const when = (order.createdAt || '').slice(0, 16).replace('T', ' ')
  const isGroup = order.orderType === 'group'
  const attention = ATTENTION_STATUSES.has(order.status)
  const isOffline = Boolean(order.customerProfileId || order.source && order.source !== 'miniprogram')
  const payText = PAY_TEXT[order.payStatus] || '未支付'
  const pickupText = isGroup ? '团购套餐' : order.pickupType === 'home' ? '上门' : '到店'
  const pickupSlotText = order.pickupType === 'home' ? (order.etaText || '未记录预约时段') : ''
  const address = order.address && typeof order.address === 'object' ? order.address : null
  const addressText = formatAddress(address)
  const addressContact = address && address.contact ? String(address.contact).trim() : ''
  const addressPhone = address && address.phone ? String(address.phone).trim() : ''
  const addressSummary = [addressContact ? '联系人：' + addressContact : '', addressPhone ? '电话：' + addressPhone : ''].filter(Boolean).join(' · ')
  const addressFallback = '未填写地址'
  const displayTitle = isGroup ? order.groupName || '团购套餐' : order.orderNo
  const open = openOrder(order.orderNo)
  return <div className={clsx('order-list-row', attention && 'exception', selected && 'selected')} data-order-id={order.id}>
    <input className="order-check" type="checkbox" checked={selected} aria-label={`选中订单 ${order.orderNo || ''}`} onChange={event => onSelect(order.id, event.currentTarget.checked, event)} />
    <div className="order-cell-main" role="link" tabIndex={0} aria-label={`查看订单 ${order.orderNo || ''}`} onClick={open} onKeyDown={keyboardActivate(open)}>
      <span className={`order-type-badge ${isGroup ? 'group' : 'wash'}`}>{isGroup ? '团购' : isOffline ? '门店代录' : '小程序'}</span>
      <b>{displayTitle}{attention ? ' · 异常待处理' : ''}</b>
      <div className="order-cell-sub">{order.orderNo}{isGroup && order.couponCode ? ' · 券码 ' + order.couponCode : ''}</div>
      <div className="order-cell-sub">{customer.nickname || '顾客'}{customer.phone ? ' · ' + customer.phone : ''}</div>
      {pickupSlotText ? <div className="order-cell-sub">预约取衣：{pickupSlotText}</div> : null}
      {order.staffNote ? <div className="order-cell-sub">内部备注：{order.staffNote}</div> : null}
      {isGroup ? null : <div className="order-address-mobile">下单地址：{addressText || addressFallback}{addressSummary ? <><br />{addressSummary}</> : null}</div>}
    </div>
    <span className={clsx('order-status', attention && 'exception-badge')} onClick={open}>{orderStatusText(order)}</span>
    <span onClick={open}>{isGroup ? '团购购买' : `${payText} · ${pickupText}`}</span>
    <span onClick={open}>{Number(order.itemCount) || 0} 件 · {fen(order.payableFen || 0)}</span>
    <span className="order-cell-sub" onClick={open}>{when}</span>
    <div className="order-cell-address" onClick={open}>
      {isGroup
        ? <>有效期至 {order.groupValidTo || '以券面为准'}</>
        : <>{pickupSlotText ? <div>预约：{pickupSlotText}</div> : null}{addressText || addressFallback}{addressSummary ? <div className="order-cell-sub">{addressSummary}</div> : null}</>}
    </div>
  </div>
}

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态，避免错过首次事件。 */
function useOrderQueueView() {
  const [view, setView] = React.useState({ phase: 'idle' })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:order-queue', sync)
    if (typeof window.publishOrderQueue === 'function') window.publishOrderQueue()
    return () => window.removeEventListener('jf:order-queue', sync)
  }, [])
  return view
}

/** 经典脚本 selectOrder(id, checked, event) 依赖 event.stopPropagation()，三个参数必须原样透传。 */
const selectOrder = (id, checked, event) => {
  if (typeof window.selectOrder === 'function') return window.selectOrder(id, checked, event)
  window.dispatchEvent(new CustomEvent('jf:order-select', { detail: { id, checked } }))
  return undefined
}
const changePage = page => callLegacy('loadOrderList', 'jf:order-list-reload', page)

export function OrderQueueList() {
  const view = useOrderQueueView()
  const { phase, rows = [], selected = [] } = view
  const selectedSet = React.useMemo(() => new Set(selected), [selected])
  return <>
    <ListState phase={phase} loadingText="正在加载订单列表…" error={view.message} onRetry={reloadList} />
    {phase === 'ready' && rows.length === 0 ? <EmptyState title="当前没有符合条件的订单" description="调整搜索关键词或筛选条件后重试；新订单也会显示在此处" /> : null}
    {phase === 'ready' && rows.map(order => <OrderRow key={order.id} order={order} selected={selectedSet.has(order.id)} onSelect={selectOrder} />)}
  </>
}

export function OrderQueuePagination() {
  const view = useOrderQueueView()
  if (view.phase !== 'ready') return null
  const { page, totalPages } = view.pagination || {}
  return <Pagination page={page} totalPages={totalPages} onChange={changePage} label="订单列表分页" />
}

const listHost = document.getElementById('orderList')
if (listHost) createRoot(listHost).render(<OrderQueueList />)
const paginationHost = document.getElementById('orderPagination')
if (paginationHost) createRoot(paginationHost).render(<OrderQueuePagination />)
