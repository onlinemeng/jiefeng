// 衣物追踪呈现：件数汇总、逐件档案行（照片 / 打印 / 补拍 / 内部备注）。
// 洗护进度以订单状态为准，衣物不再单独流转状态；建档录入表单（#gForm）、草稿、提交、照片上传、备注保存仍在 staff.html 经典脚本中，由 jf:garment-list 事件下发。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { Button } from './button.jsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

const when = value => String(value || '').slice(0, 16).replace('T', ' ')

const openPhoto = url => () => window.open(url, '_blank', 'noopener')

function GarmentRow({ garment }) {
  const photos = Array.isArray(garment.photoUrls) ? garment.photoUrls : []
  const audit = Array.isArray(garment.photoAudit) ? garment.photoAudit : []
  const lastAudit = audit.length ? audit[audit.length - 1] : null
  const noteRef = React.useRef(null)
  const saveNote = async event => {
    const saved = await callLegacy('saveGarmentNote', null, garment, noteRef.current?.value, event.currentTarget)
    if (saved && noteRef.current) noteRef.current.value = garment.internalNote || ''
  }
  return <div className="g-item" data-garment-id={garment.id}>
    <div className="g-item-head">
      <span><b>{garment.garmentNo}</b> · {garment.category}{garment.desc ? `（${garment.desc}）` : ''}</span>
    </div>
    <div className="g-thumbs">
      {photos.map((url, index) => <img key={`${url}-${index}`} src={url} className="g-thumb" alt={`${garment.garmentNo} 衣物照片`} onClick={openPhoto(url)} />)}
      <span className="g-photo-count">照片 {photos.length}/9</span>
      <span className={`status ${garment.labelStatus === 'printed' || garment.labelStatus === 'reprinted' ? 'status-active' : 'status-used'}`}>{garment.labelStatus === 'reprinted' ? '已补打' : garment.labelStatus === 'printed' ? '已打印' : '待打印'}</span>
    </div>
    <div className="g-item-actions">
      <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={() => callLegacy('printGarmentLabels', null, [garment])}>打印水洗唛</Button>
      {/* 补拍：经典脚本 updateGarmentPhotos 负责上传与版本校验，并在结束后复位此 input。 */}
      <label className="mini-btn g-photo-btn jf-photo-btn">补拍 / 更新资料
        <input type="file" accept="image/*" capture="environment" multiple hidden onChange={event => callLegacy('updateGarmentPhotos', null, garment, event.currentTarget)} />
      </label>
    </div>
    {/* 内部备注：非受控（值留 DOM，经典按行原位更新），仅后台可见。 */}
    <div className="g-note">
      <textarea ref={noteRef} className="g-note-input" maxLength={500} rows={2} defaultValue={garment.internalNote || ''} placeholder="内部备注（仅后台可见，如污渍位置、顾客嘱咐、交接事项）" aria-label={`${garment.garmentNo} 内部备注`} />
      <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={saveNote}>保存备注</Button>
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
  return <>
    {portal(<>
      <span><strong>{items.length}</strong> / {view.expected || items.length} 件已建档</span>
      <span className="g-revision">档案版本 {view.revision}</span>
    </>, 'gSummary')}
    {portal(items.length ? items.map(garment => <GarmentRow key={garment.id} garment={garment} />) : <div className="g-empty"><b>本单尚未建档</b><span>确认实际收衣件数后，从“添加一件”开始逐件记录品类、特征与照片。</span></div>, 'gList')}
  </>
}

const mount = document.getElementById('garmentListMount')
if (mount) createRoot(mount).render(<GarmentList />)
