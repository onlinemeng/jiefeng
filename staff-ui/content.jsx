// 首页装修页签：门店信息卡 / Banner 卡 / 公告卡 / 页面内容卡，根挂 #contentMount（#tab-content 内）。
// 请求、校验、confirm 与发布仍在 staff.html 经典脚本中；由 jf:content 事件下发 contentView
//（version：#ctVersion 文案；avatar：null 尚未加载 / '' 无头像 / URL；banners、notices：null 尚未加载 / [] / 数组）。
// 门店信息与页面内容输入、公告输入均为非受控控件：经典 loadContent / publishNotices / addNotice 按 id 读写 .value。
// Banner 行输入非受控（defaultValue），onInput 回写经典 updateBannerField；上传期间经典直接改 input.disabled / .value。
// 公告文案沿用经典 innerHTML 语义（原版即按 HTML 渲染），未在此处改变行为。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

function BrandCard({ view }) {
  const avatar = view.avatar // null = 尚未加载：保持初始标记（空 src、无 style）
  return <div className="card">
    <div className="sec-title">门店信息</div>
    <div id="ctVersion" className="coupon-meta">{view.version}</div>
    <div className="brand-grid">
      <div className="brand-avatar-box">
        <label>门店头像</label>
        <img id="brandAvatarPreview" className="brand-avatar" src={avatar === null ? '' : (avatar || undefined)} alt="门店头像" style={avatar === null ? undefined : { display: avatar ? 'block' : 'none' }} />
        <label className="mini-btn g-photo-btn" style={{ marginTop: '10px' }}>上传头像
          <input type="file" accept="image/*" hidden onChange={e => callLegacy('uploadBrandAvatar', null, e.target)} />
        </label>{' '}
        <button className="mini-btn warn" type="button" onClick={() => callLegacy('clearBrandAvatar')}>移除头像</button>
      </div>
      <div className="brand-fields">
        <label>门店名称（≤20字，必填）</label>
        <input id="brandName" type="text" placeholder="如：洁丰洗衣" maxLength="20" autoComplete="off" />
        <label>分店名（≤20字，必填）</label>
        <input id="brandStore" type="text" placeholder="如：望京店" maxLength="20" autoComplete="off" />
        <label>营业时间（≤20字，必填）</label>
        <input id="brandHours" type="text" placeholder="如：9:00-21:00" maxLength="20" autoComplete="off" />
        <label>营业状态</label>
        <select id="brandIsOpen">
          <option value="1">营业中</option>
          <option value="0">已打烊</option>
        </select>
        <div className="coupon-meta">提示：头像为可选项；未上传时小程序端显示默认文字 Logo。</div>
      </div>
    </div>
    <label>门店地址（≤100字，必填，小程序「门店」分区展示）</label>
    <input id="storeAddress" type="text" placeholder="如：朝阳区望京街道xx路12号" maxLength="100" autoComplete="off" />
    <label>门店电话（≤30字，必填）</label>
    <input id="storePhone" type="text" placeholder="如：010-xxxx xxxx" maxLength="30" autoComplete="off" />
  </div>
}

function BannerRow({ b, i }) {
  return <div className="banner-row">
    <div className="banner-row-top">
      <span className="coupon-meta" style={{ marginTop: 0 }}>{`Banner #${i + 1}`}</span>
      <label className="mini-btn g-photo-btn">上传图片<input type="file" accept="image/*" hidden onChange={e => callLegacy('uploadBannerImage', null, i, e.target)} /></label>
      <button type="button" className="mini-btn warn" onClick={() => callLegacy('removeBanner', null, i)}>删除</button>
    </div>
    <input className="b-title" type="text" placeholder="标题（≤30字，必填）" maxLength="30" defaultValue={b.title} onInput={e => callLegacy('updateBannerField', null, i, 'title', e.target.value)} />
    <input className="b-sub" type="text" placeholder="副标题（≤60字，选填）" maxLength="60" defaultValue={b.subtitle} onInput={e => callLegacy('updateBannerField', null, i, 'subtitle', e.target.value)} />
    {b.image ? <img className="banner-cover" src={b.image} alt="banner" /> : <div className="banner-cover-empty">未配置图片（小程序端显示渐变+文字占位）</div>}
  </div>
}

function BannerCard({ view }) {
  const list = view.banners
  return <div className="card">
    <div className="sec-title">首页 Banner（最多 5 条）</div>
    <div id="ctBanners">{list && list.length === 0 ? <div className="coupon-meta">暂无 Banner，点击下方添加</div> : (list || []).map((b, i) => <BannerRow key={b.id != null ? b.id : i} b={b} i={i} />)}</div>
    <button className="btn-line" type="button" onClick={() => callLegacy('addBanner')}>+ 添加 Banner</button>
  </div>
}

function NoticeCard({ view }) {
  const list = view.notices
  return <div className="card">
    <div className="sec-title">首页公告（最多 5 条，小程序首页轮播展示）</div>
    <div id="ctNotices">{list && list.length === 0 ? <div className="coupon-meta">暂无公告</div> : (list || []).map((n, i) => <div className="notice-row" key={n.id != null ? n.id : i}><span dangerouslySetInnerHTML={{ __html: n.text }} /><button className="mini-btn warn" onClick={() => callLegacy('removeNotice', null, i)}>删除</button></div>)}</div>
    <div className="ext-row">
      <input id="ctText" type="text" placeholder="新公告内容（≤100字）" maxLength="100" autoComplete="off" />
      <button className="btn-primary" onClick={() => callLegacy('addNotice')}>添加</button>
    </div>
  </div>
}

function PageDoc({ titleId, contentId, titlePlaceholder, contentPlaceholder }) {
  const name = titleId.slice(2, 4)
  const label = { Sa: '服务协议', Pp: '隐私政策', Ab: '关于我们' }[name]
  return <div className="page-doc-block">
    <label>{label}标题（≤30字，必填）</label>
    <input id={titleId} type="text" placeholder={titlePlaceholder} maxLength="30" autoComplete="off" />
    <label>{label}正文（≤5000字，支持换行，必填）</label>
    <textarea id={contentId} rows="6" placeholder={contentPlaceholder} maxLength="5000" />
  </div>
}

function PagesCard() {
  return <div className="card">
    <div className="sec-title">页面内容（小程序「我的」入口）</div>
    <PageDoc titleId="pgSaTitle" contentId="pgSaContent" titlePlaceholder="服务协议" contentPlaceholder="服务协议正文..." />
    <PageDoc titleId="pgPpTitle" contentId="pgPpContent" titlePlaceholder="隐私政策" contentPlaceholder="隐私政策正文..." />
    <PageDoc titleId="pgAbTitle" contentId="pgAbContent" titlePlaceholder="关于我们" contentPlaceholder="关于我们正文..." />
    <button className="btn-gold" onClick={() => callLegacy('publishNotices')}>发布装修配置</button>
  </div>
}

function ContentTab() {
  const [view, setView] = React.useState({ version: '', avatar: null, banners: null, notices: null })
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:content', sync)
    if (typeof window.publishContent === 'function') window.publishContent()
    return () => window.removeEventListener('jf:content', sync)
  }, [])
  return <>
    <BrandCard view={view} />
    <BannerCard view={view} />
    <NoticeCard view={view} />
    <PagesCard />
  </>
}

const host = document.getElementById('contentMount')
if (host) createRoot(host).render(<ContentTab />)
