// 异常处理面板：头部、跟进记录表单、处理历史。根直接挂在 #garmentExceptionPanel。
// 打开/关闭（含 .hidden 切换）、保存请求、历史读取与过期判断（exceptionPanelSeq）仍在 staff.html 经典脚本中，
// 由 jf:exception-panel 事件下发视图状态；表单为非受控控件，提交时从 DOM 读值交给经典脚本。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

const STAGES = [['awaiting_review', '待复检'], ['awaiting_customer', '待顾客确认'], ['unresolved_long', '长期未解决'], ['resolved', '已解决']]
const stageText = stage => STAGES.find(([key]) => key === stage)?.[1] || stage
const profileTime = value => callLegacy('formatProfileTime', null, value)

function History({ history }) {
  if (history.phase === 'loading') return history.message || '正在读取处理历史…'
  if (history.phase === 'error') return history.message
  const rows = history.rows || []
  if (!rows.length) return <p className="coupon-meta">暂无跟进记录。</p>
  return rows.map((row, index) => <div className="ops-task" key={`${row.createdAt}-${index}`}>
    <div>
      <b>{stageText(row.stage)}</b>
      <p>{row.result}</p>
      <small>处理人 {row.staffId || row.actor || row.operatorId || '—'} · 责任人 {row.owner} · {profileTime(row.createdAt)}{row.resolvedAt ? ' · 解决于 ' + profileTime(row.resolvedAt) : ''}</small>
    </div>
  </div>)
}

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态，避免错过首次事件。 */
function useExceptionPanelView() {
  const [view, setView] = React.useState({ phase: 'closed' })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:exception-panel', sync)
    if (typeof window.publishExceptionPanel === 'function') window.publishExceptionPanel()
    return () => window.removeEventListener('jf:exception-panel', sync)
  }, [])
  return view
}

function GarmentExceptionPanel() {
  const view = useExceptionPanelView()
  if (view.phase !== 'open') return null
  const { garment, writable, history } = view
  // seq 每次打开递增：同一衣物保存后重新打开时整体重挂载，非受控表单回到服务端最新值。
  return <div key={view.seq}>
    <div className="member-detail-head">
      <h3>异常处理 · {garment.garmentNo}</h3>
      <button type="button" className="member-close-button" aria-label="关闭处理面板" onClick={() => callLegacy('closeGarmentException', 'jf:exception-panel-close')}>×</button>
    </div>
    <p className="member-field-note">版本 {Number(garment.version)} · {garment.statusText}。保存跟进后，衣物仍须在订单详情中按可用步骤流转。{writable ? '' : ' 当前仅可查看历史。'}</p>
    <form id="exceptionResolutionForm" className="member-editor" onSubmit={event => {
      event.preventDefault()
      const fields = event.currentTarget.elements
      callLegacy('submitGarmentException', null, garment, { owner: fields.exceptionOwner.value.trim(), result: fields.exceptionResult.value.trim(), stage: fields.exceptionStage.value })
    }}>
      <div className="member-form-grid">
        <div>
          <label htmlFor="exceptionOwner">责任人</label>
          <input id="exceptionOwner" name="exceptionOwner" maxLength={100} required defaultValue={garment.exceptionOwner || ''} />
        </div>
        <div>
          <label htmlFor="exceptionStage">处理阶段</label>
          <select id="exceptionStage" name="exceptionStage" defaultValue={garment.exceptionStage || 'awaiting_review'}>
            {STAGES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="ops-form-wide">
          <label htmlFor="exceptionResult">处理结果 / 跟进说明</label>
          <textarea id="exceptionResult" name="exceptionResult" maxLength={500} required rows={3} defaultValue={garment.exceptionResult || ''} />
        </div>
      </div>
      <p id="exceptionSaveError" className="form-error" role="alert">{view.saveError || ''}</p>
      <div className="member-form-actions">
        <button className="btn-primary" type="submit" disabled={view.saving || !writable}>保存处理记录</button>
      </div>
    </form>
    <h4>处理历史</h4>
    <div id="exceptionHistory"><History history={history} /></div>
  </div>
}

const mount = document.getElementById('garmentExceptionPanel')
if (mount) createRoot(mount).render(<GarmentExceptionPanel />)
