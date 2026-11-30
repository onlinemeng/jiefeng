// 衣物追踪呈现：建档汇总、流程步骤、复核状态、逐件档案行与操作按钮。
// 建档录入表单（#gForm）、草稿、提交、状态流转、照片上传仍在 staff.html 经典脚本中，由 jf:garment-list 事件下发。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'
import { Button } from './button.jsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

const FLOW_STEPS = [['intake', '1 确认收衣'], ['entry', '2 逐件建档'], ['review', '3 整单复核']]
const SUMMARY_ITEMS = [['washing', '洗护中'], ['qc', '质检'], ['packing', '打包'], ['done', '完成'], ['exception', '异常']]
const when = value => String(value || '').slice(0, 16).replace('T', ' ')

const openPhoto = url => () => window.open(url, '_blank', 'noopener')

function GarmentRow({ garment }) {
  const photos = Array.isArray(garment.photoUrls) ? garment.photoUrls : []
  const logs = Array.isArray(garment.statusLogs) ? garment.statusLogs : []
  const lastLog = logs.length ? logs[logs.length - 1] : null
  const audit = Array.isArray(garment.photoAudit) ? garment.photoAudit : []
  const lastAudit = audit.length ? audit[audit.length - 1] : null
  return <div className="g-item" data-garment-id={garment.id}>
    <div className="g-item-head">
      <span><b>{garment.garmentNo}</b> · {garment.category}{garment.desc ? `（${garment.desc}）` : ''}</span>
      <span className={clsx('status', garment.status === 'done' ? 'status-used' : 'status-active')}>{garment.statusText}</span>
    </div>
    <div className="g-thumbs">
      {photos.map((url, index) => <img key={`${url}-${index}`} src={url} className="g-thumb" alt={`${garment.garmentNo} 衣物照片`} onClick={openPhoto(url)} />)}
      <span className="g-photo-count">照片 {photos.length}/9</span>
    </div>
    <div className="g-audit">档案版本 {garment.version || 1} · 状态更新 {garment.statusUpdatedAt ? when(garment.statusUpdatedAt) : '—'}{garment.statusNote ? ' · 说明：' + garment.statusNote : ''}{lastLog ? ' · 操作：' + (lastLog.staffId || '店员') : ''}</div>
    <div className="g-item-actions">
      <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={() => callLegacy('printGarmentLabels', null, [garment])}>打印水洗唛</Button>
      {/* 补拍：经典脚本 updateGarmentPhotos 负责上传与版本校验，并在结束后复位此 input。 */}
      <label className="mini-btn g-photo-btn jf-photo-btn">补拍 / 更新资料
        <input type="file" accept="image/*" capture="environment" multiple hidden onChange={event => callLegacy('updateGarmentPhotos', null, garment, event.currentTarget)} />
      </label>
      <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={() => callLegacy('showGarmentException', null, garment)}>异常处理历史</Button>
      {(garment.nextStatuses || []).map(next => <Button key={next.status} type="button" variant="outline" size="sm" className={clsx('mini-btn', next.status === 'exception' && 'warn')} onClick={() => callLegacy('advanceGarment', null, garment, next.status, next.statusText)}>→{next.statusText}</Button>)}
    </div>
    {lastAudit ? <div className="g-audit">最近补拍：{lastAudit.uploadedAt ? when(lastAudit.uploadedAt) : ''} · {lastAudit.staffId || '店员'} · {lastAudit.purpose || '补拍'}</div> : null}
  </div>
}

const portal = (node, id) => { const host = document.getElementById(id); return host ? createPortal(node, host) : null }

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态，避免错过首次事件。 */
function useGarmentListView() {
  const [view, setView] = React.useState({ phase: 'idle' })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:garment-list', sync)
    if (typeof window.publishGarmentList === 'function') window.publishGarmentList()
    return () => window.removeEventListener('jf:garment-list', sync)
  }, [])
  return view
}

function GarmentList() {
  const view = useGarmentListView()
  const { phase } = view
  if (phase === 'idle') return null
  if (phase === 'loading') return portal(<div className="g-loading" role="status">正在读取衣物档案…</div>, 'gList')
  if (phase === 'error') return portal(<div className="g-load-error" role="alert">{view.message} <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={() => callLegacy('loadGarments', null, view.orderId)}>重试</Button></div>, 'gList')
  const items = view.items || []
  const summary = view.summary || {}
  return <>
    {portal(<>
      <span><strong>{items.length}</strong> / {view.expected || items.length} 件已建档</span>
      {SUMMARY_ITEMS.map(([key, label]) => <span key={key}>{label} {summary[key] || 0}</span>)}
      <span className="g-revision">档案版本 {view.revision}</span>
    </>, 'gSummary')}
    {portal(FLOW_STEPS.map(([step, label]) => <span key={step} data-step={step} className={view.steps?.[step] || ''}>{label}</span>), 'gFlow')}
    {portal(`建档复核：${view.reviewed ? '已复核' : '待复核'}${view.reviewedAt ? ' · ' + when(view.reviewedAt) : ''}`, 'gReviewState')}
    {portal(items.length ? items.map(garment => <GarmentRow key={garment.id} garment={garment} />) : <div className="g-empty"><b>本单尚未建档</b><span>确认实际收衣件数后，从“添加一件”开始逐件记录品类、特征与照片。</span></div>, 'gList')}
  </>
}

const mount = document.getElementById('garmentListMount')
if (mount) createRoot(mount).render(<GarmentList />)
