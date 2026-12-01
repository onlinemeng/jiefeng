// 线下会员档案：档案列表（筛选 + 提示 + 行）与「新建线下档案」表单，根挂 #memberProfilesMount（#customerProfilesCard 内）。
// 查询、新建请求、字段校验仍在 staff.html 经典脚本中，由 jf:member-profiles 事件下发视图状态（profilesView）。
// 筛选条与新建表单为非受控控件：值保留在 DOM，经典脚本按 id 读写（与迁移前一致，既有回归脚本的直接赋值也继续有效）。
// #profileDetailPanel / #profileBalancePanel 仍为经典脚本 innerHTML 渲染（后续块迁移），id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

const STATUS_OPTIONS = [['', '全部状态'], ['active', '正常'], ['disabled', '已停用']]

const Options = ({ list }) => list.map(([value, text]) => <option key={value} value={value}>{text}</option>)

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态。 */
function useView(event, publish) {
  const [view, setView] = React.useState(null)
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener(event, sync)
    if (typeof window[publish] === 'function') window[publish]()
    return () => window.removeEventListener(event, sync)
  }, [])
  return view
}

const search = (...args) => callLegacy('searchCustomerProfiles', 'jf:member-profiles-search', ...args)
const openForm = () => callLegacy('showCustomerProfileForm', 'jf:member-profiles-form-open')
const closeForm = () => callLegacy('hideCustomerProfileForm', 'jf:member-profiles-form-close')
const enterTo = run => event => { if (event.key === 'Enter') run() }

function ProfileRow({ profile }) {
  const active = profile.status === 'active'
  const tagIds = JSON.stringify((profile.tags || []).map(a => a.tag.id))
  return <div className="customer-profile-row" data-profile={profile.id} data-name={profile.name} data-member-no={profile.memberNo} data-status={profile.status} data-tag-ids={tagIds}>
    {/* 单个文本节点：与迁移前 innerHTML 的「编号 · 手机号」保持同一文本布局（相邻文本节点会引入亚像素字形偏移）。 */}
    <div className="customer-profile-main"><b>{profile.name}</b><span>{`${profile.memberNo} · ${profile.phone}`}</span><small>{profile.address || '未填写联系地址'}<br />{profile.note || '无服务备注'}</small></div>
    <div>
      <span className={clsx('member-profile-status', !active && 'disabled')}>{active ? '正常' : '已停用'}</span>
      <div className="member-tag-list">{(profile.tags || []).map(a => <span key={a.tag.id} className="member-tag">{`${a.tag.group.name} · ${a.tag.name}`}</span>)}{(profile.tags || []).length ? null : <span className="member-field-note">未分类</span>}</div>
    </div>
    <div className="ext-row">
      <button type="button" className="mini-btn ok" onClick={() => callLegacy('showCustomerProfileDetails', 'jf:member-profile-detail', profile.id)}>详情</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('editCustomerProfile', 'jf:member-profile-edit', profile.id)}>编辑</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('loadProfileBalance', 'jf:member-profile-balance', profile.id)}>余额与充值</button>
    </div>
  </div>
}

function Results({ view }) {
  if (view.phase === 'loading') return '正在查询档案…'
  if (view.phase === 'error') return view.message || '查询失败，请重新查询'
  if (view.phase !== 'ready') return null
  const rows = view.rows || []
  if (!rows.length) return <div className="order-empty">没有找到符合条件的线下档案。<br />可调整筛选条件，或确认手机号后新建档案。</div>
  return rows.map(profile => <ProfileRow key={profile.id} profile={profile} />)
}

function ProfilesCard({ view }) {
  const { formOpen, saving, tagOptions = [] } = view
  // 表单常驻 DOM、仅切换 hidden；经典脚本 showCustomerProfileForm 在 React 提交前 focus 会落在隐藏元素上，故在此补聚焦。
  React.useLayoutEffect(() => { if (formOpen) document.getElementById('profileName')?.focus() }, [formOpen])
  // 标签下拉以 tagSeq 为 key：经典脚本每次 loadCustomerTags 重写选项并丢弃选中值，按序号重建 select 保持同样行为（key 必须是原始值）。
  const tagSelectKey = view.tagSeq || 0
  return <>
    <div className="member-card-title"><div><span className="member-eyebrow">CUSTOMER DIRECTORY</span><h3>档案列表</h3></div><button className="btn-primary member-create-button" type="button" onClick={openForm}>＋ 新建线下档案</button></div>
    <div className="member-filter-bar">
      <div className="member-filter-search"><label htmlFor="profileSearch">搜索档案</label><input id="profileSearch" type="search" placeholder="姓名 / 手机号 / 会员编号" autoComplete="off" maxLength={80} onKeyDown={enterTo(search)} /></div>
      <div><label htmlFor="profileStatusFilter">档案状态</label><select id="profileStatusFilter" onChange={search}><Options list={STATUS_OPTIONS} /></select></div>
      <div><label htmlFor="profileTagFilter">客群标签</label><select id="profileTagFilter" key={tagSelectKey} onChange={search}><option value="">全部标签</option>{tagOptions.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></div>
      <button className="btn-primary" type="button" onClick={search}>查询</button>
    </div>
    <div id="profileSearchHint" className="member-list-caption" aria-live="polite">{view.hint}</div>
    <div id="customerProfileForm" className={clsx('member-editor', !formOpen && 'hidden')}>
      <div className="member-editor-head"><h3>新建线下会员档案</h3><button type="button" className="member-close-button" onClick={closeForm} aria-label="关闭新建档案">×</button></div>
      <div className="member-form-grid">
        <div><label htmlFor="profileName">顾客称呼 <span>必填</span></label><input id="profileName" maxLength={80} placeholder="请输入顾客称呼" /></div>
        <div><label htmlFor="profilePhone">手机号 <span>必填</span></label><input id="profilePhone" type="tel" inputMode="numeric" maxLength={11} placeholder="11 位手机号" /></div>
        <div className="full"><label htmlFor="profileAddress">联系地址 <span>选填</span></label><input id="profileAddress" maxLength={200} placeholder="记录顾客联系或取送地址，具体订单仍以订单地址快照为准" /></div>
        <div className="full"><label htmlFor="profileNote">服务备注 <span>选填</span></label><input id="profileNote" maxLength={200} placeholder="记录门店服务偏好，不填写证件、支付等敏感信息" /></div>
      </div>
      <label className="profile-consent"><input id="profileConsent" type="checkbox" /><span>已告知顾客手机号将用于门店会员档案，并获得其同意</span></label>
      <div className="member-form-actions"><button className="btn-line" type="button" onClick={closeForm}>取消</button><button className="btn-primary" type="button" disabled={saving} onClick={() => callLegacy('createCustomerProfile', 'jf:member-profiles-create')}>{saving ? '保存中…' : '保存档案'}</button></div>
    </div>
    <div className="member-list-head" aria-hidden="true"><span>会员信息</span><span>状态与标签</span><span>操作</span></div>
    <div id="customerProfileResults" aria-live="polite"><Results view={view} /></div>
  </>
}

function ProfilesShell() {
  const view = useView('jf:member-profiles', 'publishProfiles')
  return view ? <ProfilesCard view={view} /> : null
}

const host = document.getElementById('memberProfilesMount')
if (host) createRoot(host).render(<ProfilesShell />)
