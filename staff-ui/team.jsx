// 店员管理页签：授权表单卡 + 店员名单卡（#teamList），根挂 #teamMount（#tab-team 内）。
// 请求、校验、resolveUserId、confirm 仍在 staff.html 经典脚本中；由 jf:team 事件下发 teamView（rows：null 未加载 / [] 空 / 行数组）。
// 授权表单为非受控控件：经典 grantStaff 按 id 读取，成功后自行清空 .value。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

function GrantCard() {
  return <div className="card">
    <label>授权店员（顾客需先登录过一次小程序；可用其订单号定位用户）</label>
    <input id="teamKey" type="text" placeholder="订单号（JF开头）或用户ID" autoComplete="off" />
    <div className="ext-row">
      <input id="teamName" type="text" placeholder="店员姓名，如：小张" maxLength={20} autoComplete="off" />
      <button className="btn-primary" type="button" onClick={() => callLegacy('grantStaff')}>授权</button>
    </div>
    <div className="coupon-meta">授权后，店员在小程序「我的」页会看到「店员工作台」入口；重复授权 = 改名/恢复在职。</div>
  </div>
}

function TeamList({ rows }) {
  return <div className="card">
    <label>店员名单</label>
    <div id="teamList">{rows === null ? <div className="coupon-meta">加载中…</div> : rows.length === 0 ? <div className="coupon-meta">暂无店员，请在上方授权</div>
      : rows.map(member => <div className="notice-row" key={member.id}>
        <span><b>{member.name}</b>{' '}<span className="coupon-meta" style={{ marginTop: 0 }}>{`（${member.userId}）`}</span></span>
        <span className={`status ${member.active ? 'status-active' : 'status-used'}`} style={{ marginTop: 0 }}>{member.active ? '在职' : '已停用'}</span>
        <button className={`mini-btn ${member.active ? 'warn' : 'ok'}`} type="button" onClick={() => callLegacy('toggleStaff', null, member.id, member.active ? 'disabled' : 'active', member.name)}>{member.active ? '停用' : '恢复'}</button>
      </div>)}</div>
  </div>
}

function TeamTab() {
  const [view, setView] = React.useState({ rows: null })
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:team', sync)
    if (typeof window.publishTeam === 'function') window.publishTeam()
    return () => window.removeEventListener('jf:team', sync)
  }, [])
  return <>
    <GrantCard />
    <TeamList rows={view.rows} />
  </>
}

const host = document.getElementById('teamMount')
if (host) createRoot(host).render(<TeamTab />)
