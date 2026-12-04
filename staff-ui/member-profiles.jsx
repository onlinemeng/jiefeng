// 线下会员档案：档案列表（筛选 + 提示 + 行）与「新建线下档案」表单，根挂 #memberProfilesMount（#customerProfilesCard 内）。
// 查询、新建请求、字段校验仍在 staff.html 经典脚本中，由 jf:member-profiles 事件下发视图状态（profilesView）。
// 筛选条与新建表单为非受控控件：值保留在 DOM，经典脚本按 id 读写（与迁移前一致，既有回归脚本的直接赋值也继续有效）。
// #profileDetailPanel 内部由本文件第二个根渲染（档案详情 + 地址簿 + 编辑表单，见文件末尾）；#profileBalancePanel 仍为经典脚本 innerHTML 渲染（后续块迁移）。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

const STATUS_OPTIONS = [['', '全部状态'], ['active', '正常'], ['disabled', '已停用']]
const OFFLINE_SEGMENTS = [
  ['', '全部门店用户'],
  ['stored', '储值用户'],
  ['regular', '普通建档用户'],
]
const money = fen => (typeof window.balanceMoney === 'function' ? window.balanceMoney(fen) : '¥' + (Number(fen || 0) / 100).toFixed(2))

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
  const balFen = Number(profile.balanceFen || 0)
  const ordCnt = Number(profile.orderCount || 0)
  const isStored = profile.identityType === 'stored' || balFen > 0
  const tagIds = JSON.stringify((profile.tags || []).map(a => a.tag.id))
  return <div className="customer-profile-row" data-profile={profile.id} data-name={profile.name} data-member-no={profile.memberNo} data-status={profile.status} data-tag-ids={tagIds}>
    {/* 单个文本节点：与迁移前 innerHTML 的「编号 · 手机号」保持同一文本布局（相邻文本节点会引入亚像素字形偏移）。 */}
    <div className="customer-profile-main"><b>{profile.name}</b><span>{`${profile.memberNo} · ${profile.phone}`}</span><small>{profile.address || '未填写联系地址'}<br />{profile.note || '无服务备注'}</small></div>
    <div>
      <div className="user-badge-row">
        <span className={clsx('user-identity-badge', isStored ? 'is-stored' : 'is-regular')}>{isStored ? `储值用户 · ${money(balFen)}` : '普通用户'}</span>
        <span className={clsx('member-profile-status', !active && 'disabled')}>{active ? '正常' : '已停用'}</span>
      </div>
      <div className="member-tag-list">
        {ordCnt > 0 ? <span className="member-tag">{`${ordCnt} 笔订单`}</span> : null}
        {(profile.tags || []).map(a => <span key={a.tag.id} className="member-tag">{`${a.tag.group.name} · ${a.tag.name}`}</span>)}
        {(profile.tags || []).length ? null : <span className="member-field-note">未分类</span>}
      </div>
    </div>
    <div className="ext-row">
      <button type="button" className="mini-btn ok" onClick={() => callLegacy('showCustomerProfileDetails', 'jf:member-profile-detail', profile.id)}>详情</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('editCustomerProfile', 'jf:member-profile-edit', profile.id)}>编辑</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('loadProfileBalance', 'jf:member-profile-balance', profile.id)}>余额与充值</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('openUserOrders', null, profile.phone, 'offline')}>查订单</button>
    </div>
  </div>
}

function Results({ view }) {
  if (view.phase === 'loading') return '正在查询门店用户…'
  if (view.phase === 'error') return view.message || '查询失败，请重新查询'
  if (view.phase !== 'ready') return null
  const rows = view.rows || []
  if (!rows.length) return <div className="order-empty">没有找到符合条件的线下用户档案。<br />可调整筛选条件，或确认手机号后新建档案。</div>
  return <div className="user-rows-list">{rows.map(profile => <ProfileRow key={profile.id} profile={profile} />)}</div>
}

function ProfilesCard({ view }) {
  const { formOpen, saving, tagOptions = [], segment = '' } = view
  // 表单常驻 DOM、仅切换 hidden；经典脚本 showCustomerProfileForm 在 React 提交前 focus 会落在隐藏元素上，故在此补聚焦。
  React.useLayoutEffect(() => { if (formOpen) document.getElementById('profileName')?.focus() }, [formOpen])
  // 标签下拉以 tagSeq 为 key：经典脚本每次 loadCustomerTags 重写选项并丢弃选中值，按序号重建 select 保持同样行为（key 必须是原始值）。
  const tagSelectKey = view.tagSeq || 0
  return <>
    <div className="member-card-title"><div><span className="member-eyebrow">OFFLINE USER DIRECTORY</span><h3>全量线下门店用户列表</h3></div><button className="btn-primary member-create-button" type="button" onClick={openForm}>＋ 新建线下用户档案</button></div>
    <div className="user-segment-bar" role="group" aria-label="线下用户分群">
      {OFFLINE_SEGMENTS.map(([seg, label]) => <button
        key={seg || 'all'}
        type="button"
        data-offline-segment={seg || 'all'}
        className={clsx('user-segment-pill', segment === seg && 'active')}
        onClick={() => callLegacy('setProfileSegment', null, seg)}
      >{label}</button>)}
    </div>
    <div className="member-filter-bar">
      <div className="member-filter-search"><label htmlFor="profileSearch">搜索用户</label><input id="profileSearch" type="search" placeholder="姓名 / 手机号 / 档案编号（留空查全部）" autoComplete="off" maxLength={80} onKeyDown={enterTo(search)} /></div>
      <div><label htmlFor="profileStatusFilter">档案状态</label><select id="profileStatusFilter" onChange={search}><Options list={STATUS_OPTIONS} /></select></div>
      <div><label htmlFor="profileTagFilter">客群标签</label><select id="profileTagFilter" key={tagSelectKey} onChange={search}><option value="">全部标签</option>{tagOptions.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></div>
      <button className="btn-primary" type="button" onClick={search}>查询</button>
    </div>
    <div id="profileSearchHint" className="member-list-caption" aria-live="polite">{view.hint}</div>
    <div id="customerProfileForm" className={clsx('member-editor', !formOpen && 'hidden')}>
      <div className="member-editor-head"><h3>新建线下用户档案</h3><button type="button" className="member-close-button" onClick={closeForm} aria-label="关闭新建档案">×</button></div>
      <div className="member-form-grid">
        <div><label htmlFor="profileName">顾客称呼 <span>必填</span></label><input id="profileName" maxLength={80} placeholder="请输入顾客称呼" /></div>
        <div><label htmlFor="profilePhone">手机号 <span>必填</span></label><input id="profilePhone" type="tel" inputMode="numeric" maxLength={11} placeholder="11 位手机号" /></div>
        <div className="full"><label htmlFor="profileAddress">联系地址 <span>选填</span></label><input id="profileAddress" maxLength={200} placeholder="记录顾客联系或取送地址，具体订单仍以订单地址快照为准" /></div>
        <div className="full"><label htmlFor="profileNote">服务备注 <span>选填</span></label><input id="profileNote" maxLength={200} placeholder="记录门店服务偏好，不填写证件、支付等敏感信息" /></div>
      </div>
      <label className="profile-consent"><input id="profileConsent" type="checkbox" /><span>已告知顾客手机号将用于门店用户档案，并获得其同意</span></label>
      <div className="member-form-actions"><button className="btn-line" type="button" onClick={closeForm}>取消</button><button className="btn-primary" type="button" disabled={saving} onClick={() => callLegacy('createCustomerProfile', 'jf:member-profiles-create')}>{saving ? '保存中…' : '保存档案'}</button></div>
    </div>
    <div className="member-list-head" aria-hidden="true"><span>用户信息</span><span>身份、状态与标签</span><span>操作</span></div>
    <div id="customerProfileResults" aria-live="polite"><Results view={view} /></div>
  </>
}

function ProfilesShell() {
  const view = useView('jf:member-profiles', 'publishProfiles')
  return view ? <ProfilesCard view={view} /> : null
}

// ---------- 线下档案详情面板（第 ⑤ 块）----------
// 根挂 #profileDetailPanel 本身：面板 hidden 仍由经典脚本切 class（hideCustomerProfileDetails / loadProfileBalance），
// React 只渲染内部：头部 + 档案信息 + 操作按钮 + #profileAddressBook（地址簿 + #profileAddressEditor 地址表单）+ #profileEditArea（编辑表单）。
// 地址表单与编辑表单为非受控控件（defaultValue 回显），经典脚本提交时按 id / data-field 读 DOM；key 自增保证每次打开都重新回填。
// 与经典脚本内联的档案来源映射保持一致（经典脚本若调整需同步）。
const PROFILE_SOURCES = { staff_web: '网页后台', staff_miniapp: '小程序工作台', import: '历史导入' }
const formatTime = value => (typeof window.formatProfileTime === 'function' ? window.formatProfileTime(value) : String(value || '—'))

function DetailItem({ label, children }) {
  return <div className="member-detail-item"><span>{label}</span><b>{children}</b></div>
}

function AddressForm({ profileId, editor, error, saving }) {
  const existing = editor.existing || {}
  const close = () => callLegacy('closeProfileAddressEditor', 'jf:member-address-editor-close')
  React.useLayoutEffect(() => { document.getElementById('addressContact')?.focus() }, [])
  return <form id="profileAddressForm" className="member-editor" onSubmit={event => { event.preventDefault(); callLegacy('submitCustomerProfileAddress', null, profileId, editor.addressId) }}>
    <div className="member-editor-head"><h3>{editor.addressId ? '编辑常用地址' : '新增常用地址'}</h3><button type="button" className="member-close-button" onClick={close} aria-label="关闭地址表单">×</button></div>
    <div className="member-form-grid">
      <div><label htmlFor="addressContact">联系人</label><input id="addressContact" maxLength={100} autoComplete="name" required defaultValue={existing.contact || ''} /></div>
      <div><label htmlFor="addressPhone">手机号</label><input id="addressPhone" maxLength={20} inputMode="tel" autoComplete="tel" required defaultValue={existing.phone || ''} /></div>
      <div><label htmlFor="addressRegion">所在地区（省 / 市 / 区）</label><input id="addressRegion" maxLength={100} autoComplete="address-level2" required defaultValue={existing.region || ''} /></div>
      <div><label htmlFor="addressDetail">详细地址</label><input id="addressDetail" maxLength={200} autoComplete="street-address" required defaultValue={existing.detail || ''} /></div>
    </div>
    <label className="profile-consent"><input id="addressIsDefault" type="checkbox" defaultChecked={Boolean(existing.isDefault)} disabled={Boolean(existing.isDefault)} /><span>设为默认地址（首个地址自动设为默认）</span></label>
    <p id="addressFormError" className="form-error" role="alert">{error}</p>
    <div className="member-form-actions"><button className="btn-line" type="button" data-address-cancel="" onClick={close}>取消</button><button className="btn-primary" type="submit" disabled={saving}>保存地址</button></div>
  </form>
}

function AddressBook({ view }) {
  const { addresses, writable, addressEditor, addressError, addressSaving } = view
  const profileId = view.profile.id
  const rows = addresses.rows || []
  let body
  if (addresses.phase === 'loading') body = <><h3>常用地址</h3><div className="coupon-meta">正在加载地址簿…</div></>
  else if (addresses.phase === 'error') body = <><h3>常用地址</h3><div className="coupon-meta">{addresses.message} <button className="mini-btn" type="button" onClick={() => callLegacy('loadCustomerProfileAddresses', null, profileId)}>重试</button></div></>
  else body = <>
    <div className="member-detail-head"><h3>常用地址</h3><button className="mini-btn" type="button" data-address-add="" disabled={!writable} onClick={() => callLegacy('editCustomerProfileAddress', null, profileId)}>新增地址</button></div>
    {rows.length ? rows.map((address, index) => <div key={address.id} className="ops-task" data-address-row={index}>
      <div><b>{`${address.contact}${address.isDefault ? ' · 默认地址' : ''}`}</b><small>{address.phone}</small><p>{`${address.region} ${address.detail}`}</p></div>
      <div className="address-actions">
        <button className="mini-btn" type="button" data-address-edit={index} disabled={!writable} onClick={() => callLegacy('editCustomerProfileAddress', null, profileId, address.id)}>编辑</button>
        <button className="mini-btn" type="button" data-address-default={index} disabled={!writable || Boolean(address.isDefault)} onClick={() => callLegacy('setCustomerProfileDefault', null, profileId, address.id)}>设为默认</button>
        <button className="mini-btn" type="button" data-address-delete={index} disabled={!writable} onClick={() => callLegacy('deleteCustomerProfileAddress', null, profileId, address.id)}>删除</button>
      </div>
    </div>) : <div className="coupon-meta">暂无结构化地址。可新增常用地址，历史订单继续使用下单时的地址快照。</div>}
    <div id="profileAddressEditor">{addressEditor ? <AddressForm key={addressEditor.key} profileId={profileId} editor={addressEditor} error={addressError} saving={addressSaving} /> : null}</div>
  </>
  return <div id="profileAddressBook" className="member-detail-edit">{body}</div>
}

function ProfileEditForm({ profile, saving }) {
  const id = profile.id
  React.useLayoutEffect(() => { document.getElementById('editProfileName')?.focus() }, [])
  return <div className="member-detail-edit">
    <div className="member-card-title"><h3>编辑档案</h3><span className="member-domain-label">会员编号不可修改</span></div>
    <div className="member-form-grid">
      <div><label htmlFor="editProfileName">顾客称呼</label><input id="editProfileName" data-field="name" defaultValue={profile.name} maxLength={80} disabled={saving} /></div>
      <div><label htmlFor="editProfilePhone">手机号</label><input id="editProfilePhone" data-field="phone" defaultValue={profile.phone} maxLength={11} inputMode="numeric" disabled={saving} /></div>
      <div><label htmlFor="editProfileStatus">档案状态</label><select id="editProfileStatus" data-field="status" defaultValue={profile.status} disabled={saving}><option value="active">正常</option><option value="disabled">停用</option></select></div>
      <div className="full"><label htmlFor="editProfileAddress">联系地址</label><input id="editProfileAddress" data-field="address" defaultValue={profile.address || ''} maxLength={200} disabled={saving} /></div>
      <div className="full"><label htmlFor="editProfileNote">服务备注</label><input id="editProfileNote" data-field="note" defaultValue={profile.note || ''} maxLength={200} disabled={saving} /></div>
    </div>
    <p className="member-field-note">停用后不再用于新的线下业务；历史档案、余额与订单不会删除。修改资料不会建立微信身份关联。</p>
    <div className="member-form-actions"><button className="btn-line" type="button" disabled={saving} onClick={() => callLegacy('showCustomerProfileDetails', null, id)}>取消</button><button className="btn-primary" type="button" disabled={saving} onClick={() => callLegacy('saveCustomerProfile', 'jf:member-profile-save', id)}>保存修改</button></div>
  </div>
}

function ProfileDetailPanel({ view }) {
  const profile = view.profile
  // 迁移前经典脚本在同步 innerHTML 后 scrollIntoView；React 提交后再滚，seq 每次打开详情自增。
  React.useLayoutEffect(() => { if (view.seq) document.getElementById('profileDetailPanel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [view.seq])
  if (!view.open || !profile) return null
  const status = profile.status === 'active' ? '正常' : '已停用'
  return <>
    <div className="member-detail-head"><div><h3>{`${profile.name} · 档案详情`}</h3><p className="member-field-note">{`${profile.memberNo} · ${status} · 独立线下身份`}</p></div><button className="member-close-button" type="button" onClick={() => callLegacy('hideCustomerProfileDetails', 'jf:member-profile-detail-close')} aria-label="关闭档案详情">×</button></div>
    <div className="member-detail-grid">
      <DetailItem label="顾客称呼">{profile.name}</DetailItem>
      <DetailItem label="手机号">{profile.phone}</DetailItem>
      <DetailItem label="会员编号">{profile.memberNo}</DetailItem>
      <DetailItem label="档案状态">{status}</DetailItem>
      <DetailItem label="档案来源">{PROFILE_SOURCES[profile.source] || '门店维护'}</DetailItem>
      <DetailItem label="联系地址">{profile.address || '未填写'}</DetailItem>
      <DetailItem label="最近更新">{formatTime(profile.updatedAt)}</DetailItem>
    </div>
    <p className="member-field-note">{`服务备注：${profile.note || '无'}`}<br />本详情不读取微信身份、线上积分或线上订单；余额须进入下方独立账户页。</p>
    <div className="member-detail-actions"><button className="btn-primary" type="button" onClick={() => callLegacy('loadProfileBalance', 'jf:member-profile-balance', profile.id)}>查看余额与充值</button><button className="btn-line" type="button" onClick={() => callLegacy('editProfileTags', null, profile.id, profile.name)}>管理标签</button><button className="btn-line" type="button" onClick={() => callLegacy('editCustomerProfile', 'jf:member-profile-edit', profile.id)}>编辑档案</button></div>
    <AddressBook view={view} />
    <div id="profileEditArea">{view.editOpen ? <ProfileEditForm key={view.editKey} profile={profile} saving={view.editSaving} /> : null}</div>
  </>
}

function ProfileDetailShell() {
  const view = useView('jf:member-profile-detail', 'publishProfileDetail')
  return view ? <ProfileDetailPanel view={view} /> : null
}

const host = document.getElementById('memberProfilesMount')
if (host) createRoot(host).render(<ProfilesShell />)
const detailHost = document.getElementById('profileDetailPanel')
if (detailHost) createRoot(detailHost).render(<ProfileDetailShell />)
