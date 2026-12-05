// 线下顾客代录表单（受控控件）。根挂 #offlineOrderFormMount（<details class="offline-order-card"> 内，summary 保留静态）。
// 草稿持久化、幂等 requestKey、校验与请求仍在 staff.html 经典脚本中，由 jf:offline-order-form 事件下发视图状态；
// 控件改动经 updateOfflineField / updateOfflineItemRow 等回写经典脚本。id / class 与迁移前的静态 HTML 一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { callLegacy } from './kit.jsx'
import './styles.css'

const PICKUP_TYPES = [['store', '到店自送（免配送费）'], ['home', '上门取送']]
// 与经典脚本 OFFLINE_SLOT_TIMES 保持一致（经典脚本校验为准）。
const SLOT_TIMES = ['09:00-11:00', '11:00-13:00', '13:00-15:00', '15:00-17:00', '17:00-19:00', '19:00-21:00']
const ADDRESS_FIELDS = [['offlineContact', '联系人'], ['offlinePhone', '联系电话'], ['offlineRegion', '地区'], ['offlineDetail', '详细地址']]

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态。 */
function useOfflineFormView() {
  const [view, setView] = React.useState(null)
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:offline-order-form', sync)
    if (typeof window.publishOfflineForm === 'function') window.publishOfflineForm()
    return () => window.removeEventListener('jf:offline-order-form', sync)
  }, [])
  return view
}

const setField = (id, value) => callLegacy('updateOfflineField', 'jf:offline-order-field', id, value)

function TextField({ id, label, value, locked, textarea, inputProps = {} }) {
  const common = { id, name: id, value, disabled: locked, maxLength: inputProps.maxLength, autoComplete: inputProps.autoComplete, onChange: event => setField(id, event.currentTarget.value) }
  return <div>
    <label htmlFor={id}>{label}</label>
    {textarea ? <textarea {...common} rows={2} /> : <input {...common} type={inputProps.type || 'text'} inputMode={inputProps.inputMode} placeholder={inputProps.placeholder} min={inputProps.min} max={inputProps.max} step={inputProps.step} />}
  </div>
}

function CustomerPicker({ view, locked }) {
  const { search, selectedText } = view
  return <div className="full">
    <label htmlFor="offlineCustomerQuery">顾客档案</label>
    <div className="ext-row">
      <input id="offlineCustomerQuery" type="search" maxLength={80} placeholder="输入姓名、手机号或会员编号" value={view.fields.offlineCustomerQuery} disabled={locked} onChange={event => setField('offlineCustomerQuery', event.currentTarget.value)} />
      <button id="offlineCustomerSearchBtn" className="btn-line" type="button" disabled={locked || search.phase === 'loading'} onClick={() => callLegacy('searchOfflineCustomers', 'jf:offline-customer-search')}>查询档案</button>
    </div>
    <div id="offlineCustomerResults" className="coupon-meta" aria-live="polite">
      {selectedText ? selectedText : search.phase === 'loading' ? '正在查询顾客档案…' : null}
      {!selectedText && search.phase === 'ready' && search.profiles.length === 0 ? '未找到档案，可在此直接建立线下顾客档案。' : null}
      {!selectedText && search.phase === 'ready' && search.profiles.length === 0 ? <div className="offline-inline-profile"><input id="offlineNewCustomerName" maxLength={80} placeholder="新客称呼" /><input id="offlineNewCustomerPhone" inputMode="numeric" maxLength={11} placeholder="11位手机号" /><label><input id="offlineNewCustomerConsent" type="checkbox" /> 已告知并同意建立门店档案</label><button type="button" className="mini-btn ok" disabled={locked} onClick={() => callLegacy('createOfflineProfileInline')}>建档并关联</button></div> : null}
      {!selectedText && search.phase === 'ready' && search.profiles.map((profile, index) => <div key={index} className="offline-customer-choice">
        <span>{[profile.name, profile.phone, profile.memberNo].filter(Boolean).join(' · ')}</span>
        <button type="button" className="mini-btn" disabled={locked} onClick={() => callLegacy('selectOfflineProfile', 'jf:offline-profile-select', index)}>选择</button>
      </div>)}
      {!selectedText && search.phase === 'error' ? <>{search.message} <button type="button" className="mini-btn" disabled={locked} onClick={() => callLegacy('searchOfflineCustomers', 'jf:offline-customer-search')}>重试查询</button></> : null}
    </div>
  </div>
}

function productOptions(item, view) {
  const placeholder = !view.productsLoaded ? '已选商品（正在加载）' : '原商品已下架，请重新选择'
  const missing = item.productId && !view.products.some(product => product.id === item.productId)
  return <>
    <option value="">选择商品</option>
    {view.products.map(product => <option key={product.id} value={product.id}>{product.name} · ¥{(product.priceFen / 100).toFixed(2)}</option>)}
    {missing ? <option value={item.productId}>{placeholder}</option> : null}
  </>
}

function ItemRows({ view, locked }) {
  return <div className="full">
    <label>洗护商品</label>
    <div id="offlineItemRows">
      {view.items.map((item, index) => <div key={index} className="offline-product-row">
        <select aria-label="洗护商品" value={item.productId} disabled={locked} onChange={event => callLegacy('updateOfflineItemRow', 'jf:offline-item-change', index, { productId: event.currentTarget.value })}>{productOptions(item, view)}</select>
        <input type="number" min="1" max="99" step="1" value={item.qty} aria-label="数量" disabled={locked} onChange={event => callLegacy('updateOfflineItemRow', 'jf:offline-item-change', index, { qty: event.currentTarget.value })} />
        <button type="button" className="mini-btn" disabled={locked} aria-label={`移除第 ${index + 1} 项商品`} onClick={() => callLegacy('removeOfflineItemRow', 'jf:offline-item-remove', index)}>移除</button>
      </div>)}
    </div>
    <div className="offline-total" id="offlineTotal">{view.total}</div>
    <button className="mini-btn" type="button" disabled={locked} onClick={() => callLegacy('addOfflineItemRow', 'jf:offline-item-add')}>＋ 添加商品</button>
  </div>
}

function SlotPicker({ view, locked }) {
  const day = view.slotDay
  return <div id="offlineSlotWrap" className={clsx('full', !home(view) && 'hidden')}>
    <label>预约取衣时段</label>
    <input id="offlinePickupSlot" type="hidden" value={view.slot} readOnly disabled={locked} />
    <div className="offline-slot-picker" id="offlineSlotPicker">
      <div className="offline-slot-days" id="offlineSlotDays" role="group" aria-label="预约日期">
        {typeof window.offlineSlotDays === 'function' ? window.offlineSlotDays().map(option => <button key={option.value} type="button" className={clsx('offline-slot-option', option.value === day && 'active')} data-slot-day={option.value} aria-pressed={option.value === day} disabled={locked} onClick={() => callLegacy('selectOfflineSlot', 'jf:offline-slot-select', option.value, null)}>{option.label}</button>) : null}
      </div>
      <div className="offline-slot-times" id="offlineSlotTimes" role="group" aria-label="预约时段">
        {SLOT_TIMES.map(time => <button key={time} type="button" className={clsx('offline-slot-option', time === view.slotTime && 'active')} data-slot-time={time} aria-pressed={time === view.slotTime} disabled={locked} onClick={() => callLegacy('selectOfflineSlot', 'jf:offline-slot-select', null, time)}>{time}</button>)}
      </div>
      <div className="offline-slot-summary" id="offlineSlotSummary" aria-live="polite">{view.slot ? `已预约：${view.slot}` : '请选择取衣日期与时段'}</div>
    </div>
  </div>
}

const home = view => view.pickupType === 'home'

function AddressPicker({ view, locked }) {
  const { address } = view
  return <div id="offlineAddressPickerWrap" className={clsx('full', !(home(view) && view.profileSelected) && 'hidden')}>
    <label htmlFor="offlineProfileAddressSelect">引用线下会员地址簿</label>
    <div id="offlineProfileAddressPicker" className="offline-address-picker">
      {address.phase === 'loading' ? <span className="coupon-meta">正在加载该档案的地址簿…</span> : null}
      {address.phase === 'empty' ? <span className="coupon-meta">该档案暂无地址，请在下方手工填写。</span> : null}
      {address.phase === 'ready' ? <select id="offlineProfileAddressSelect" aria-label="选择线下会员常用地址" value={address.selected || ''} disabled={locked} onChange={event => callLegacy('selectOfflineAddress', 'jf:offline-address-select', { id: event.currentTarget.value }, view.profileId)}>
        <option value="">请选择常用地址</option>
        {address.options.map(option => <option key={option.id} value={option.id}>{option.contact} · {option.phone} · {option.region} {option.detail}{option.isDefault ? '（默认）' : ''}</option>)}
      </select> : null}
      {address.phase === 'error' ? <>{`地址簿加载失败：${address.message}`} <button type="button" className="mini-btn" disabled={locked} onClick={() => callLegacy('loadOfflineProfileAddressOptions', 'jf:offline-address-retry', address.profileId)}>重试</button></> : null}
    </div>
    <p className="member-field-note">仅读取当前所选线下档案的地址；选择后自动回填，也可继续手工修改。</p>
  </div>
}

function OfflineOrderForm({ view }) {
  const locked = view.locked
  const isHome = home(view)
  return <>
    <div className="coupon-meta" style={{ marginTop: 0 }}>仅关联独立线下顾客档案，不关联微信用户。新客可原地建档；支持建单时完成现金或扫码收款。</div>
    <div className="offline-order-grid">
      <CustomerPicker view={view} locked={locked} />
      <ItemRows view={view} locked={locked} />
      <div>
        <label htmlFor="offlinePickupType">取送方式</label>
        <select id="offlinePickupType" value={view.pickupType} disabled={locked} onChange={event => callLegacy('setOfflinePickupType', 'jf:offline-pickup-type', event.currentTarget.value)}>
          {PICKUP_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div id="offlineDeliveryWrap" className={clsx(!isHome && 'hidden')}>
        <label htmlFor="offlineDeliveryFen">上门费（元，默认 5，可改为 0）</label>
        <input id="offlineDeliveryFen" type="number" min="0" max="10000" step="0.01" value={view.fields.offlineDeliveryFen} disabled={locked} onChange={event => setField('offlineDeliveryFen', event.currentTarget.value)} />
      </div>
      <SlotPicker view={view} locked={locked} />
      <AddressPicker view={view} locked={locked} />
      {ADDRESS_FIELDS.map(([id, label]) => <div key={id} id={`${id}Wrap`} className={clsx(!isHome && 'hidden')}>
        <TextField id={id} label={label} value={view.fields[id]} locked={locked} inputProps={id === 'offlinePhone' ? { type: 'tel', inputMode: 'numeric', maxLength: 11, autoComplete: 'tel' } : { maxLength: id === 'offlineDetail' ? 200 : 100 }} />
      </div>)}
      <div className="full"><TextField textarea id="offlineRemark" label="顾客备注（选填）" value={view.fields.offlineRemark} locked={locked} inputProps={{ maxLength: 200 }} /></div>
    </div>
    <button className="btn-primary" id="createOfflineOrderBtn" type="button" disabled={view.creating} onClick={() => callLegacy('createOfflineOrder', 'jf:offline-order-create')}>{view.creating ? '正在创建…' : view.hasKey ? '重试原请求' : '创建待支付订单'}</button>
    <label className="offline-quick-pay"><input id="offlineQuickPay" type="checkbox" disabled={view.creating} onChange={event => { const select = document.getElementById('offlineQuickPayChannel'); if (select) select.disabled = !event.currentTarget.checked }} /> 建单后立即登记实收款</label>
    <select id="offlineQuickPayChannel" aria-label="收款方式" disabled><option value="cash">现金</option><option value="wechat_offline">微信扫码</option><option value="alipay_offline">支付宝扫码</option><option value="other_offline">其他线下收款</option></select>
    <button className="mini-btn warn" id="resetOfflineDraftBtn" type="button" hidden={!view.hasKey} onClick={() => callLegacy('resetOfflineDraft', 'jf:offline-draft-reset')}>放弃失败请求草稿并重新生成编号</button>
    <div id="offlineOrderHint" className="coupon-meta" aria-live="polite">{view.hint.text}{view.hint.retryProducts ? <> <button type="button" className="mini-btn" onClick={() => callLegacy('loadOfflineProducts', 'jf:offline-products-retry')}>重试加载商品</button></> : null}</div>
  </>
}

function OfflineOrderFormShell() {
  const view = useOfflineFormView()
  if (!view || !view.fields) return null
  return <OfflineOrderForm view={view} />
}

const host = document.getElementById('offlineOrderFormMount')
if (host) createRoot(host).render(<OfflineOrderFormShell />)
