// 建档录入表单：逐件档案行（品类、特征备注、照片上传与缩略图）。根直接挂在 #gForm。
// 行状态、草稿持久化、照片上传、提交与幂等 requestKey 仍在 staff.html 经典脚本中，由 jf:garment-form 事件下发；
// 输入为受控控件，改动经 updateGarmentRow 回写经典脚本并即时持久化草稿。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

// 与经典脚本 G_CATEGORIES 保持一致；品类合法性由经典脚本兜底（不在列表内的草稿回落到首项）。
const CATEGORIES = ['外套', '上衣', '裤装', '裙服', '家纺', '鞋包', '配饰', '其他']

function GarmentRow({ row, index, saving }) {
  const update = patch => callLegacy('updateGarmentRow', null, row.requestKey, patch)
  return <div className={clsx('g-row', row.uploading > 0 && 'is-uploading')} data-request-key={row.requestKey}>
    <div className="g-row-step">
      <b className="g-step-number">{index + 1}</b>
      <span>单件档案</span>
      <span className="g-row-state">{row.rowState}</span>
      <button type="button" className="mini-btn warn" disabled={saving} onClick={() => callLegacy('removeGarmentRow', null, row.requestKey)}>移除</button>
    </div>
    <div className="g-row-top">
      <label className="g-field">
        <span>衣物品类</span>
        <select className="g-cat" disabled={saving} value={row.category} onChange={event => update({ category: event.target.value })}>
          {CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
        </select>
      </label>
    </div>
    <label className="g-field g-desc-field">
      <span>特征备注 <small>颜色、品牌、污渍或特殊要求</small></span>
      <input className="g-desc" type="text" placeholder="例如：深蓝色，右袖口有油渍" maxLength={200} disabled={saving} value={row.desc} onChange={event => update({ desc: event.target.value })} />
    </label>
    <div className="g-row-photos">
      <div className="g-photo-heading"><b>衣物照片</b><span className={clsx('g-upload-state', row.uploadError && 'is-error')}>{row.uploadText}</span></div>
      {/* 文件输入无法受控：经典脚本读取 input.files 并在结束后复位 input.value。 */}
      <label className="mini-btn g-photo-btn">拍照 / 选择照片<input type="file" accept="image/*" capture="environment" hidden disabled={saving} onChange={event => callLegacy('uploadGarmentPhoto', null, row.requestKey, event.currentTarget)} /></label>
      <div className="g-thumbs">
        {row.photoUrls.map((url, photoIndex) => <div className="g-thumb-wrap" key={`${url}-${photoIndex}`}>
          <img src={url} className="g-thumb" alt="已上传衣物照片" onClick={() => window.open(url, '_blank', 'noopener')} />
          <button type="button" className="g-thumb-remove" onClick={() => callLegacy('removeGarmentPhoto', null, row.requestKey, photoIndex)}>删除</button>
        </div>)}
      </div>
    </div>
  </div>
}

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态，避免错过首次事件。 */
function useGarmentFormView() {
  const [view, setView] = React.useState({ saving: false, rows: [] })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:garment-form', sync)
    if (typeof window.publishGarmentForm === 'function') window.publishGarmentForm()
    return () => window.removeEventListener('jf:garment-form', sync)
  }, [])
  return view
}

function GarmentForm() {
  const view = useGarmentFormView()
  // 行以 requestKey 为键：草稿刷新恢复后编号不变，照片上传中重渲染不会丢失 input 引用。
  return view.rows.map((row, index) => <GarmentRow key={row.requestKey} row={row} index={index} saving={view.saving} />)
}

const mount = document.getElementById('gForm')
if (mount) createRoot(mount).render(<GarmentForm />)
