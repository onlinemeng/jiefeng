// 外部平台券页签：登记卡（#extCard）+ 记录卡（#extListCard / #extList），根挂 #extMount（#tab-ext 内）。
// 请求、confirm / prompt 分支仍在 staff.html 经典脚本中；由 jf:ext 事件下发 extView
//（listOpen：记录卡是否展开；rows：null 未加载 / [] 暂无 / 行数组，行文案与 status class 在经典侧算好）。
// 登记表单为非受控控件：经典 registerExt 按 id 读取，成功后自行清空 #extCode。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

function RegisterCard() {
  return <div className="card" id="extCard">
    <label>外部平台券（顾客出示美团/抖音券码，登记后请去平台商户端核销）</label>
    <div className="ext-row">
      <select id="extPlatform"><option value="meituan">美团</option><option value="douyin">抖音</option></select>
      <input id="extCode" type="text" placeholder="平台券码" autoComplete="off" />
    </div>
    <div className="ext-row"><input id="extPackageName" type="text" maxLength={100} placeholder="套餐名称，如：羽绒服3件套" /><input id="extAmount" type="number" min="0" step="0.01" placeholder="套餐金额（元）" aria-label="套餐金额" /></div>
    <div className="ext-row"><select id="extStatusFilter" aria-label="券状态筛选" onChange={() => callLegacy('loadExtList')}><option value="">待核销 / 异常</option><option value="verified">已核销</option><option value="rejected">已拒绝</option><option value="all">全部状态</option></select><select id="extPlatformFilter" aria-label="平台筛选" onChange={() => callLegacy('loadExtList')}><option value="">全部平台</option><option value="meituan">美团</option><option value="douyin">抖音</option></select><button type="button" className="mini-btn" onClick={() => callLegacy('exportExtCsv')}>导出 CSV</button></div>
    <button className="btn-primary" type="button" onClick={() => callLegacy('registerExt')}>登记券码</button>
    <button className="btn-line" type="button" onClick={() => callLegacy('toggleExtList')}>查看登记记录</button>
  </div>
}

function ExtOps({ row }) {
  if (row.ops === 'pending') return <div className="ext-ops">
    <button className="mini-btn ok" type="button" onClick={() => callLegacy('verifyExt', null, row.id, 'verified')}>已核销</button>
    <button className="mini-btn" type="button" onClick={() => callLegacy('verifyExt', null, row.id, 'rejected')}>拒绝</button>
    <button className="mini-btn warn" type="button" onClick={() => callLegacy('exceptionExt', null, row.id)}>异常</button>
  </div>
  if (row.ops === 'exception') return <div className="ext-ops"><button className="mini-btn" type="button" onClick={() => callLegacy('reopenExt', null, row.id)}>纠正回待核销</button></div>
  return null
}

function ExtItem({ row }) {
  return <div className="ext-item">
    <div className="ext-head"><b>{row.platformText}</b>{` ${row.codeMasked}`}<span className={`status ${row.statusClass}`}>{row.statusText}</span></div>
    <div className="coupon-meta">{row.meta}</div>
    <ExtOps row={row} />
  </div>
}

function ExtTab() {
  const [view, setView] = React.useState({ listOpen: false, rows: null })
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:ext', sync)
    if (typeof window.publishExt === 'function') window.publishExt()
    return () => window.removeEventListener('jf:ext', sync)
  }, [])
  return <>
    <RegisterCard />
    <div id="extListCard" className={view.listOpen ? 'card' : 'card hidden'}>
      <div id="extList">{view.rows && view.rows.length === 0 ? <div className="coupon-meta">暂无登记记录</div> : (view.rows || []).map(row => <ExtItem key={row.id} row={row} />)}</div>
    </div>
  </>
}

const host = document.getElementById('extMount')
if (host) createRoot(host).render(<ExtTab />)
