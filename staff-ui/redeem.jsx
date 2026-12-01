// 团购券核销页签：券码输入卡（#workCard）+ 券详情卡（#couponCard），根挂 #redeemMount（#tab-redeem 内）。
// 请求、券码 / 二维码两路判断、confirm 与状态（currentCode / currentPayload）仍在 staff.html 经典脚本中，
// 由 jf:redeem 事件下发 redeemView（coupon = null 或 { name, code, pieces, validTo, purchasedAt, used, usedAt }）。
// 券码输入为非受控控件：值留在 DOM，经典 lookup() 按 id 读取；核销成功后经典脚本自行清空并重新聚焦该输入框。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

const lookup = () => callLegacy('lookup')

function WorkCard() {
  const inputRef = React.useRef(null)
  // 迁移前 init → showWork 在经典脚本解析时同步 focus('#code')，那时 React 尚未挂载；这里在挂载后补一次（仅当落在核销页）。
  React.useLayoutEffect(() => {
    const tab = document.getElementById('tab-redeem')
    if (tab && !tab.classList.contains('hidden') && inputRef.current) inputRef.current.focus()
  }, [])
  return <div className="card" id="workCard">
    <label>券码 / 二维码（扫码枪扫顾客小程序二维码，或手输券码 JF-Q-XXXXXXXX）</label>
    <input id="code" ref={inputRef} type="text" placeholder="扫码枪录入或手输券码" autoComplete="off" onKeyDown={event => { if (event.key === 'Enter') lookup() }} />
    <button className="btn-primary" type="button" onClick={lookup}>查询券</button>
  </div>
}

function CouponCard({ coupon }) {
  const used = !coupon || coupon.used
  return <div id="couponCard" className={coupon ? 'card' : 'card hidden'}>
    <div className="coupon-name" id="cName">{coupon ? coupon.name : ''}</div>
    <div className="coupon-meta" id="cMeta">{coupon ? <>
      {`券号：${coupon.code}`}<br />{`套餐：${coupon.pieces} 件`}<br />{`有效期至：${coupon.validTo}`}<br />{`购买时间：${coupon.purchasedAt}`}
    </> : ''}</div>
    <div id="cStatus">{coupon ? <>
      <span className={`status ${used ? 'status-used' : 'status-active'}`}>{used ? '已核销/不可用' : '可使用'}</span>
      {coupon.usedAt ? <div className="coupon-meta">{`核销于 ${coupon.usedAt}`}</div> : null}
    </> : ''}</div>
    <button id="redeemBtn" className={used ? 'btn-gold hidden' : 'btn-gold'} type="button" onClick={() => callLegacy('redeem')}>确认核销</button>
    <button className="btn-line" type="button" onClick={() => callLegacy('reset')}>返回重新输入</button>
  </div>
}

function RedeemTab() {
  const [view, setView] = React.useState({ coupon: null })
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:redeem', sync)
    if (typeof window.publishRedeem === 'function') window.publishRedeem()
    return () => window.removeEventListener('jf:redeem', sync)
  }, [])
  return <>
    <WorkCard />
    <CouponCard coupon={view.coupon} />
  </>
}

const host = document.getElementById('redeemMount')
if (host) createRoot(host).render(<RedeemTab />)
