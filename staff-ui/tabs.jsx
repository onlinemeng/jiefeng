import React from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from './button.jsx'
import './styles.css'

const workspaces = [
  ['online', '线上微信用户', '全量小程序用户 · 会员等级 · 储值积分'],
  ['offline', '线下门店用户', '全量建档客户 · 独立余额 · 服务标签'],
  ['rules', '会员与积分规则', '等级门槛 · 积分倍率 · 客群标签'],
]

function MemberWorkspaceTabs() {
  const initial = (() => {
    try {
      const saved = sessionStorage.getItem('jf_member_workspace') || 'online'
      return workspaces.some(([id]) => id === saved) ? saved : 'online'
    } catch { return 'online' }
  })()
  const [active, setActive] = React.useState(initial)
  React.useEffect(() => {
    const onRequest = event => {
      const name = event.detail?.name
      if (!workspaces.some(([id]) => id === name)) return
      if (typeof window.__jfSwitchMemberWorkspace === 'function') window.__jfSwitchMemberWorkspace(name)
      else {
        setActive(name)
        ['online', 'offline', 'rules'].forEach(key => document.getElementById(`memberWorkspace${key[0].toUpperCase()}${key.slice(1)}`)?.classList.toggle('hidden', key !== name))
        try { sessionStorage.setItem('jf_member_workspace', name) } catch {}
      }
    }
    const sync = event => {
      const name = event?.detail?.name || document.querySelector('[data-member-tab][aria-selected="true"]')?.dataset.memberTab
      if (workspaces.some(([id]) => id === name)) setActive(name)
    }
    window.addEventListener('jf:member-workspace-change', sync)
    window.addEventListener('jf:member-workspace-request', onRequest)
    document.querySelector('#memberWorkspaceTabsMount > nav.member-workspace-tabs')?.remove()
    sync()
    return () => { window.removeEventListener('jf:member-workspace-change', sync); window.removeEventListener('jf:member-workspace-request', onRequest) }
  }, [])
  return <nav className="jf-member-tabs" aria-label="用户工作区" role="tablist">
    {workspaces.map(([id, title, description]) => <Button key={id} asChild variant="ghost" className="jf-member-tab" aria-selected={active === id}>
      <button type="button" role="tab" data-member-tab={id} className={active === id ? 'active' : ''} aria-selected={active === id} tabIndex={active === id ? 0 : -1} onKeyDown={event => {
        const index = workspaces.findIndex(([workspaceId]) => workspaceId === id)
        const nextIndex = event.key === 'ArrowRight' ? (index + 1) % workspaces.length : event.key === 'ArrowLeft' ? (index - 1 + workspaces.length) % workspaces.length : -1
        if (nextIndex >= 0) {
          event.preventDefault()
          const next = workspaces[nextIndex][0]
          document.querySelector(`[data-member-tab="${next}"]`)?.focus()
          window.dispatchEvent(new CustomEvent('jf:member-workspace-request', { detail: { name: next } }))
        }
      }} onClick={() => window.dispatchEvent(new CustomEvent('jf:member-workspace-request', { detail: { name: id } }))}>
        <b>{title}</b><small>{description}</small>
      </button>
    </Button>)}
  </nav>
}

const mount = document.getElementById('memberWorkspaceTabsMount')
if (mount) createRoot(mount).render(<MemberWorkspaceTabs />)
