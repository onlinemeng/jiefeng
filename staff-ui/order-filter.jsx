import React from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from './button.jsx'
import './styles.css'

const controlIds = ['orderNo', 'orderTypeFilter', 'orderPayFilter', 'orderPickupFilter', 'orderDateFrom', 'orderDateTo']

function readControl(element) {
  if (element.tagName === 'SELECT') {
    return { id: element.id, label: element.getAttribute('aria-label'), value: element.value, options: [...element.options].map(option => ({ value: option.value, label: option.textContent })) }
  }
  return { id: element.id, label: element.getAttribute('aria-label') || element.previousElementSibling?.textContent, type: element.type, placeholder: element.placeholder, value: element.value, autocomplete: element.autocomplete }
}

function FilterControl({ control }) {
  const { id, label, value, options, type, placeholder, autocomplete } = control
  const props = { id, 'aria-label': label, className: 'jf-control', defaultValue: value, autoComplete: autocomplete }
  if (options) return <select {...props} onChange={event => {
    if (id === 'orderTypeFilter') {
      if (window.setOrderTypeFilter) window.setOrderTypeFilter(event.currentTarget.value)
      else window.dispatchEvent(new CustomEvent('jf:order-type-change', { detail: { value: event.currentTarget.value } }))
    } else if (window.loadOrderList) window.loadOrderList(1)
    else window.dispatchEvent(new CustomEvent('jf:order-list-reload', { detail: { page: 1 } }))
  }}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
  if (id === 'orderNo') return <input {...props} type={type} placeholder={placeholder} autoComplete={autocomplete} onInput={() => {
    if (window.scheduleOrderListReload) window.scheduleOrderListReload()
    else window.dispatchEvent(new CustomEvent('jf:order-list-reload', { detail: { debounce: true } }))
  }} onKeyDown={event => { if (event.key === 'Enter') {
    if (window.lookupOrder) window.lookupOrder()
    else window.dispatchEvent(new CustomEvent('jf:order-lookup'))
  } }} />
  return <input {...props} type={type} onChange={() => {
    if (window.loadOrderList) window.loadOrderList(1)
    else window.dispatchEvent(new CustomEvent('jf:order-list-reload', { detail: { page: 1 } }))
  }} />
}

function OrderFilter({ controls }) {
  return <>
    {controls.map(control => <FilterControl key={control.id} control={control} />)}
    <Button className="jf-filter-submit" type="button" onClick={() => {
      if (window.lookupOrder) window.lookupOrder()
      else window.dispatchEvent(new CustomEvent('jf:order-lookup'))
    }}>查询订单</Button>
  </>
}

const mount = document.querySelector('#tab-order .order-toolbar')
if (mount) {
  const controls = controlIds.map(id => document.getElementById(id)).filter(Boolean).map(readControl)
  mount.classList.add('jf-order-toolbar')
  createRoot(mount).render(<OrderFilter controls={controls} />)
}
