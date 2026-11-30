// 通用呈现组件：列表状态、分页。业务请求与状态机仍在 staff.html 的经典脚本中。
import React from 'react'
import { Button } from './button.jsx'
import { clsx } from 'clsx'

/** 调用经典脚本的全局函数声明，所有参数原样透传；缺失时派发同名事件兜底（事件 detail 仅携带第一个参数）。 */
export function callLegacy(name, fallbackEvent, ...args) {
  const handler = window[name]
  if (typeof handler === 'function') return handler(...args)
  if (fallbackEvent) window.dispatchEvent(new CustomEvent(fallbackEvent, { detail: args[0] }))
  return undefined
}

/** Enter / Space 触发与点击相同的动作，供非按钮的可聚焦元素使用。 */
export function keyboardActivate(onActivate) {
  return event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onActivate(event)
    }
  }
}

/** 列表的加载 / 空 / 失败状态。沿用 .order-loading / .order-empty / .order-error 样式契约。 */
export function ListState({ phase, loadingText = '正在加载…', empty = null, error = null, onRetry, retryLabel = '重试' }) {
  if (phase === 'loading') return <div className="order-loading" role="status">{loadingText}</div>
  if (phase === 'error') return <div className="order-error" role="alert">
    <span>{error || '网络异常，加载失败'}</span>
    <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={onRetry}>{retryLabel}</Button>
  </div>
  if (phase === 'ready' && empty) return empty
  return null
}

export const EmptyState = ({ title, description }) => <div className="order-empty">
  <div><b className="order-empty-title">{title}</b>{description ? <span>{description}</span> : null}</div>
</div>

/** 页码集合：首末页 + 当前页前后各 2 页，保持升序。 */
export function paginationRange(page, totalPages) {
  const pages = new Set([1, totalPages])
  for (let number = Math.max(1, page - 2); number <= Math.min(totalPages, page + 2); number += 1) pages.add(number)
  return [...pages].sort((a, b) => a - b)
}

export function Pagination({ page, totalPages, onChange, label = '分页' }) {
  if (!totalPages) return null
  const pages = paginationRange(page, totalPages)
  return <nav className="order-pagination" aria-label={label}>
    <Button type="button" variant="outline" size="sm" className="mini-btn" disabled={page <= 1} onClick={() => onChange(page - 1)}>上一页</Button>
    {pages.map((number, index) => {
      const active = number === page
      const previous = pages[index - 1]
      return <React.Fragment key={number}>
        {previous && number - previous > 1 ? <span className="order-page-ellipsis" aria-hidden="true">…</span> : null}
        <button type="button" className={clsx('order-page-button', active && 'active')} aria-current={active ? 'page' : undefined} aria-label={`第 ${number} 页`} onClick={() => { if (!active) onChange(number) }}>{number}</button>
      </React.Fragment>
    })}
    <Button type="button" variant="outline" size="sm" className="mini-btn" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>下一页</Button>
  </nav>
}
