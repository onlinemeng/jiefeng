import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const metrics = [
  ['stOrders', '今日订单', '笔'],
  ['stRevenue', '今日收入', '元'],
  ['stAvg', '客单价', '元'],
  ['stItems', '洗护件数', '件'],
]

function StatsKpi() {
  const [values, setValues] = React.useState(() => Object.fromEntries(metrics.map(([id]) => [id, document.getElementById(id)?.textContent || '--'])))

  React.useEffect(() => {
    const elements = metrics.map(([id]) => document.getElementById(id)).filter(Boolean)
    const sync = () => setValues(Object.fromEntries(metrics.map(([id]) => [id, document.getElementById(id)?.textContent || '--'])))
    const observer = new MutationObserver(sync)
    elements.forEach(element => observer.observe(element, { childList: true, characterData: true, subtree: true }))
    sync()
    return () => observer.disconnect()
  }, [])

  return <section className="jf-stats-grid" aria-label="今日经营指标" aria-live="polite">
    {metrics.map(([id, label, unit]) => <article className="jf-stat-card" key={id}>
      <h3 className="jf-stat-label">{label}</h3>
      <p className="jf-stat-value" aria-label={`${label} ${values[id] ?? '--'}${unit}`}>{values[id] ?? '--'}</p>
      <span className="jf-stat-sub">{unit}</span>
    </article>)}
  </section>
}

const legacyGrid = document.querySelector('#tab-stats > .stats-grid')
if (legacyGrid) {
  const host = document.createElement('div')
  host.id = 'statsKpiMount'
  const dataBridge = document.createElement('div')
  dataBridge.id = 'statsKpiDataBridge'
  dataBridge.hidden = true
  legacyGrid.replaceWith(host, dataBridge)
  dataBridge.append(legacyGrid)
  createRoot(host).render(<StatsKpi />)
}
