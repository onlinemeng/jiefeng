// 数据看板趋势、车间履约漏斗与热门商品呈现。数据仍由 staff.html loadStats 请求，经 jf:stats-report 事件下发。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

const FUNNEL_STAGES = [
  ['pending_pay', '待支付'],
  ['pending_pickup', '待取衣'],
  ['received', '已收衣'],
  ['washing', '洗护中'],
  ['qc', '质检中'],
  ['pending_delivery', '待送回'],
  ['delivering', '送回中'],
  ['exception', '异常积压'],
]

function useStatsReport() {
  const [report, setReport] = React.useState(null)
  React.useEffect(() => {
    const sync = event => setReport(event.detail)
    window.addEventListener('jf:stats-report', sync)
    if (typeof window.publishStatsReport === 'function') window.publishStatsReport()
    return () => window.removeEventListener('jf:stats-report', sync)
  }, [])
  return report
}

const EMPTY = <div className="coupon-meta">暂无数据</div>

function StatusFunnel() {
  const report = useStatsReport()
  if (!report) return <div className="coupon-meta">加载中…</div>
  const dist = Array.isArray(report.statusDist) ? report.statusDist : []
  const countMap = new Map(dist.map(item => [item.status, Number(item.count) || 0]))
  return <div className="stats-funnel-grid" role="list" aria-label="车间各阶段积压订单数">
    {FUNNEL_STAGES.map(([status, label]) => {
      const count = countMap.get(status) || 0
      const urgent = status === 'exception' && count > 0
      const active = count > 0
      return <button
        key={status}
        type="button"
        role="listitem"
        data-funnel-status={status}
        className={`stats-funnel-item${urgent ? ' is-urgent' : active ? ' is-active' : ''}`}
        onClick={() => callLegacy('jumpToOrderStatus', null, status)}
      >
        <span className="stats-funnel-label">{label}</span>
        <strong className="stats-funnel-count">{count}</strong>
        <small className="stats-funnel-unit">笔</small>
      </button>
    })}
  </div>
}

function TrendChart() {
  const report = useStatsReport()
  const trend = Array.isArray(report?.trend) ? report.trend.filter(item => item && item.date) : []
  if (!report || !trend.length) return EMPTY
  const maxRevenue = Math.max(...trend.map(item => Number(item.revenueFen) || 0), 100)
  return <div className="trend-bars" role="list" aria-label="近期每日营收趋势">
    {trend.map((item, index) => {
      const revenueFen = Number(item.revenueFen) || 0
      const percent = Math.max((revenueFen / maxRevenue) * 100, 4)
      return <div key={`${item.date}-${index}`} className="trend-bar" role="listitem" style={{ height: `${percent}%` }} aria-label={`${item.date} 营收 ${(revenueFen / 100).toFixed(2)} 元`} title={`${item.date} · ${(revenueFen / 100).toFixed(2)} 元（${Number(item.orders) || 0} 笔）`}>
        <div className="trend-value" aria-hidden="true">{(revenueFen / 100).toFixed(0)}</div>
        <div className="trend-label" aria-hidden="true">{item.date.slice(5)}</div>
      </div>
    })}
  </div>
}

function TopProducts() {
  const report = useStatsReport()
  const products = Array.isArray(report?.topProducts) ? report.topProducts.filter(item => item && item.name) : []
  if (!report || !products.length) return EMPTY
  return <div role="list" aria-label="热门商品 TOP 5">
    {products.map((product, index) => <div key={`${product.name}-${index}`} role="listitem" className="product-item">
      <div className="product-rank" aria-hidden="true">{index + 1}</div>
      <div className="product-name">{product.name}</div>
      <div className="product-qty">{Number(product.totalQty) || 0} 件</div>
    </div>)}
  </div>
}

const funnelHost = document.getElementById('statusFunnel')
if (funnelHost) createRoot(funnelHost).render(<StatusFunnel />)
const trendHost = document.getElementById('trendChart')
if (trendHost) createRoot(trendHost).render(<TrendChart />)
const productsHost = document.getElementById('topProducts')
if (productsHost) createRoot(productsHost).render(<TopProducts />)
