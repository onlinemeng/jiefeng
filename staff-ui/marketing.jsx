// 营销工具页签：会员日规则 / 发放优惠券 / 推荐有礼 三张卡，根挂 #marketingMount（#tab-marketing 内）。
// 请求、校验、resolveUserId（订单号 → 用户ID）仍在 staff.html 经典脚本中；由 jf:marketing 事件下发 marketingView
//（referralCode：最近一次生成的推荐码；referrals：null 未查询 / [] 暂无 / 文案行数组）。
// 会员日表单、发券表单、推荐码输入均为非受控控件：经典脚本按 id 读写 DOM（loadMemberDay 回填 .value、发放成功后清空 .value），与迁移前一致。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

function MemberDayCard() {
  return <div className="card">
    <div className="sec-title">会员日规则</div>
    <div className="ext-row">
      <span style={{ lineHeight: '38px' }}>每月</span>
      <input id="mdDay" type="number" min="1" max="28" step="1" style={{ maxWidth: '90px' }} />
      <span style={{ lineHeight: '38px' }}>日</span>
      <input id="mdTitle" type="text" maxLength={30} placeholder="会员日名称" />
    </div>
    <label>会员日积分倍率与活动文案</label>
    <div className="ext-row">
      <select id="mdMultiplier" defaultValue="2" aria-label="会员日积分倍率" style={{ width: '165px' }}>
        <option value="1">常规 1 倍（不翻倍）</option>
        <option value="1.5">1.5 倍积分</option>
        <option value="2">2 倍积分（双倍）</option>
        <option value="3">3 倍积分</option>
      </select>
      <input id="mdPoints" type="text" maxLength={100} placeholder="所有会员积分双倍" />
    </div>
    <label>会员日优惠券</label><input id="mdCoupon" type="text" maxLength={150} placeholder="可领1张满100减15会员日券" />
    <label>黑金额外权益</label><input id="mdBlackGold" type="text" maxLength={150} placeholder="黑金会员额外获得1张取送券" />
    <button className="btn-gold" type="button" onClick={() => callLegacy('saveMemberDay')}>保存会员日规则</button>
  </div>
}

function DiscountCard() {
  return <div className="card">
    <div className="sec-title">发放优惠券</div>
    <label>金额券，顾客结算时抵扣商品金额</label>
    <input id="dcUserKey" type="text" placeholder="订单号（JF开头）或用户ID" autoComplete="off" />
    <input id="dcTitle" type="text" placeholder="券标题，如：店庆回馈 · 满100减30" maxLength={30} autoComplete="off" />
    <div className="ext-row">
      <input id="dcAmount" type="number" min="0.01" step="0.01" placeholder="面额（元）" />
      <input id="dcThreshold" type="number" min="0" step="0.01" placeholder="门槛（元，0=无门槛）" />
    </div>
    <div className="ext-row">
      <select id="dcDays" defaultValue="30"><option value="30">30 天有效</option><option value="60">60 天有效</option><option value="90">90 天有效</option></select>
      <button className="btn-primary" type="button" onClick={() => callLegacy('grantDiscount')}>发放</button>
    </div>
  </div>
}

function ReferralCard({ view }) {
  return <div className="card">
    <div className="sec-title">推荐有礼</div>
    <label>生成推荐码（老用户推荐新用户下单，双方得优惠）</label>
    <input id="referralUserKey" type="text" placeholder="订单号（JF开头）或用户ID" autoComplete="off" />
    <button className="btn-primary" type="button" onClick={() => callLegacy('generateReferralCode')}>生成推荐码</button>
    <div id="referralResult" className="coupon-meta">{view.referralCode ? <>
      {'推荐码：'}<b style={{ fontSize: '24px', color: '#16283F', letterSpacing: '2px' }}>{view.referralCode}</b><br />{`分享给好友，好友下单后双方得优惠`}
    </> : ''}</div>
    <button className="btn-line" type="button" onClick={() => callLegacy('queryReferrals')}>查看推荐记录</button>
    <div id="referralList" className="coupon-meta">{view.referrals && view.referrals.length
      ? view.referrals.map((line, index) => <React.Fragment key={index}>{line}{index < view.referrals.length - 1 ? <br /> : null}</React.Fragment>)
      : view.referrals ? '暂无推荐记录' : ''}</div>
  </div>
}

function MarketingTab() {
  const [view, setView] = React.useState({ referralCode: '', referrals: null })
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:marketing', sync)
    if (typeof window.publishMarketing === 'function') window.publishMarketing()
    return () => window.removeEventListener('jf:marketing', sync)
  }, [])
  return <>
    <MemberDayCard />
    <DiscountCard />
    <ReferralCard view={view} />
  </>
}

const host = document.getElementById('marketingMount')
if (host) createRoot(host).render(<MarketingTab />)
