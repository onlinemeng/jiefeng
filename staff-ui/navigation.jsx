import React from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from './button.jsx'
import './styles.css'

const destinations = [
  ['redeem', '核销', <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M9 9h6m-6 3h6m-6 3h3"/></>],
  ['order', '订单', <><path d="M7 4h10a2 2 0 0 1 2 2v14H5V6a2 2 0 0 1 2-2z"/><path d="M9 4.5h6M8 9h8M8 13h8M8 17h5"/></>],
  ['catalog', '商品', <><path d="M4 8h16l-1 12H5L4 8zM8 8l4-5 4 5"/><path d="M9 12v4m6-4v4"/></>],
  ['ext', '外部券', <><path d="M3 4h2l2.3 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>],
  ['member', '用户', <><circle cx="9" cy="8" r="3"/><path d="M3.5 19.5v-1.2A5.3 5.3 0 0 1 8.8 13h.4a5.3 5.3 0 0 1 5.3 5.3v1.2"/><rect x="14.5" y="6.5" width="6.5" height="5" rx="1"/><path d="M14.5 9h6.5"/></>],
  ['content', '装修', <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15M8 7h8m-8 4h8"/></>],
  ['team', '店员', <><circle cx="9" cy="8" r="3"/><path d="M3.5 20v-1.5A5.5 5.5 0 0 1 9 13h1a5.5 5.5 0 0 1 5.5 5.5V20zM16 5.5a3 3 0 0 1 0 5.8m2.5 2.1A4 4 0 0 1 22 17v2"/></>],
  ['stats', '数据', <><path d="M4 20V11m5 9V5m5 15v-7m5 7V8"/></>],
  ['finance', '财务', <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M16 12h.01M3 9.5h18M7 14.5h5"/></>],
  ['marketing', '营销', <><path d="M4 15V9l12-4v14zM16 9h3a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3M7 16l1.5 5h3L10 15"/></>],
]

function AppNavigation() {
  const [active, setActive] = React.useState('redeem')
  const [badges, setBadges] = React.useState({ totalTodo: 0, exception: 0 })
  React.useEffect(() => {
    const sync = (event) => {
      const current = event?.detail?.name || document.querySelector('.tab-btn.active[data-tab]')?.dataset.tab
      if (current) setActive(current)
    }
    const syncBadges = (event) => {
      if (event?.detail) setBadges(event.detail)
    }
    const onRequest = event => {
      const name = event.detail?.name
      if (!destinations.some(([id]) => id === name)) return
      if (typeof window.__jfSwitchTab === 'function') window.__jfSwitchTab(name)
      else {
        document.querySelectorAll('.tab-page').forEach(page => page.classList.add('hidden'))
        document.getElementById(`tab-${name}`)?.classList.remove('hidden')
        document.querySelectorAll('.tab-btn[data-tab]').forEach(button => {
          const selected = button.dataset.tab === name
          button.classList.toggle('active', selected)
          button.setAttribute('aria-pressed', String(selected))
          if (selected) button.setAttribute('aria-current', 'page')
          else button.removeAttribute('aria-current')
        })
        window.dispatchEvent(new CustomEvent('jf:tab-change', { detail: { name } }))
      }
    }
    window.addEventListener('jf:tab-change', sync)
    window.addEventListener('jf:navigate', onRequest)
    window.addEventListener('jf:order-badges', syncBadges)
    sync()
    if (typeof window.publishOrderBadges === 'function') window.publishOrderBadges()
    return () => {
      window.removeEventListener('jf:tab-change', sync)
      window.removeEventListener('jf:navigate', onRequest)
      window.removeEventListener('jf:order-badges', syncBadges)
    }
  }, [])

  return <nav className="jf-nav" aria-label="后台功能导航">
    {destinations.map(([id, label, icon]) => {
      const orderTodo = id === 'order' && Number(badges.totalTodo) > 0
        ? (badges.totalTodo > 99 ? '99+' : String(badges.totalTodo))
        : undefined
      const badgeTone = id === 'order' && Number(badges.exception) > 0 ? 'danger' : undefined
      return <Button key={id} asChild variant="ghost" className="jf-nav-button" aria-current={active === id ? 'page' : undefined}>
        <button
          type="button"
          className={`tab-btn${active === id ? ' active' : ''}`}
          data-tab={id}
          data-badge={orderTodo}
          data-badge-tone={badgeTone}
          aria-pressed={active === id}
          onClick={() => window.dispatchEvent(new CustomEvent('jf:navigate', { detail: { name: id } }))}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
          <span>{label}</span>
        </button>
      </Button>
    })}
  </nav>
}

const mount = document.getElementById('staffNavigationMount')
if (mount) createRoot(mount).render(<AppNavigation />)
