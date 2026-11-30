// 数据看板趋势与热门商品呈现。数据仍由 staff.html loadStats 请求，经 jf:stats-report 事件下发。
import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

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

function TrendChart() {
  const report = useStatsReport()
  const trend = Array.isArray(report?.trend) ? report.trend.filter(item => item && item.date) : []
  if (!report || !trend.length) return EMPTY
  const maxRevenue = Math.max(...trend.map(item => Number(item.revenueFen) || 0), 100)
  return <div className="trend-bars" role="list" aria-label="近期每日营收趋势">
    {trend.map((item, index) => {
      const revenueFen = Number(item.revenueFen) || 0
      const percent = Math.max((revenueFen / maxRevenue) * 100, 4)
      return <div key={`${item.date}-${index}`} className="trend-bar" role="listitem" style={{ height: `${percent}%` }} aria-label={`${item.date} 营收 ${(revenueFen / 100).toFixed(2)} 元`} title={`${item.date} · ${(revenueFen / 100).toFixed(2)} 元`}>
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

const trendHost = document.getElementById('trendChart')
if (trendHost) createRoot(trendHost).render(<TrendChart />)
const productsHost = document.getElementById('topProducts')
if (productsHost) createRoot(productsHost).render(<TopProducts />)
