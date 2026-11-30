// 订单工作台工具区：状态页签 + 批量工具条。分别根挂 #orderTabs 与 .order-bulk。
// 筛选状态（orderQueue.filters）、勾选集合、批量流转请求仍在 staff.html 经典脚本中，
// 由 jf:order-status / jf:order-bulk 事件下发视图状态；这里的改动经经典函数回写。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

// 与经典脚本的 11 个状态页签一致；closed 页签不在 nextStatuses 语义内，仅表示 includeClosed。
const STATUS_TABS = [
  { status: '', label: '进行中' },
  { status: 'exception', label: '异常优先' },
  { status: 'group_active', label: '团购待使用' },
  { status: 'pending_pay', label: '待支付' },
  { status: 'pending_pickup', label: '待取衣' },
  { status: 'received', label: '已收衣' },
  { status: 'washing', label: '洗护中' },
  { status: 'qc', label: '质检中' },
  { status: 'pending_delivery', label: '待送回' },
  { status: 'group_closed', label: '团购已使用/结束' },
  { status: '', label: '已完成/取消', closed: true },
]

/** 模块脚本晚于经典脚本执行，挂载后让经典脚本重发当前筛选状态。 */
function useOrderStatus() {
  const [view, setView] = React.useState({ type: '', status: '', closed: false })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:order-status', sync)
    if (typeof window.publishOrderStatus === 'function') window.publishOrderStatus()
    return () => window.removeEventListener('jf:order-status', sync)
  }, [])
  return view
}

const changeStatus = status => callLegacy('setOrderStatusFilter', 'jf:order-status-change', status)

export function OrderStatusTabs() {
  const { status, closed } = useOrderStatus()
  return STATUS_TABS.map((tab, index) => {
    const active = closed ? Boolean(tab.closed) : !tab.closed && tab.status === status
    return <button
      key={index}
      type="button"
      className={clsx('order-tab', active && 'active')}
      data-status={tab.status}
      data-closed={tab.closed ? 'true' : undefined}
      aria-pressed={active}
      onClick={() => changeStatus(tab.closed ? 'closed' : tab.status)}
    >{tab.label}</button>
  })
}

function useOrderBulk() {
  const [view, setView] = React.useState({ options: [], target: '', allSelected: false, busy: false })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:order-bulk', sync)
    if (typeof window.publishOrderBulk === 'function') window.publishOrderBulk()
    return () => window.removeEventListener('jf:order-bulk', sync)
  }, [])
  return view
}

const setBulkTarget = target => {
  if (typeof window.publishOrderBulk === 'function') window.publishOrderBulk({ target })
  else window.dispatchEvent(new CustomEvent('jf:order-bulk-target', { detail: { target } }))
}

export function OrderBulkBar() {
  const { options, target, allSelected, busy } = useOrderBulk()
  return <>
    <label className="order-bulk-select-all">
      <input className="order-check" type="checkbox" id="orderSelectAll" checked={allSelected} onChange={event => callLegacy('toggleOrderSelection', 'jf:order-select-all', event.currentTarget.checked)} />
      全选本页
    </label>
    <select id="orderBulkStatus" aria-label="批量推进目标状态" value={target} onChange={event => setBulkTarget(event.currentTarget.value)}>
      <option value="">批量推进到…</option>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <button type="button" className="mini-btn" disabled={busy} onClick={() => callLegacy('bulkAdvanceOrders', 'jf:order-bulk-advance')}>{busy ? '处理中…' : '执行批量流转'}</button>
    <button type="button" className="mini-btn" onClick={() => callLegacy('loadOrderList', 'jf:order-list-reload')}>刷新列表</button>
    <span className="order-filter-note">团购订单仅查看购买与核销信息，状态变更通过原核销流程处理</span>
  </>
}

const tabsHost = document.getElementById('orderTabs')
if (tabsHost) createRoot(tabsHost).render(<OrderStatusTabs />)
const bulkHost = document.querySelector('#orderListCard .order-bulk')
if (bulkHost) createRoot(bulkHost).render(<OrderBulkBar />)
