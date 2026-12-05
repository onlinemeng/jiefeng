// 商品管理页签：工具条（类型页签 + 新增按钮）/ #catalogList / 洗衣项目编辑表单 #productForm / 团购套餐编辑表单 #groupForm，根挂 #catalogMount（#tab-catalog 内单张 .card）。
// 请求、校验（分 / 整数换算）、状态变更与删除的 confirm 仍在 staff.html 经典脚本中；由 jf:catalog 事件下发 catalogView
//（type；phase = loading / ready / error；rows = null / [] / 行数组；error；form = '' / 'productForm' / 'groupForm' + formSeq；productTitle / groupTitle）。
// 表单控件均为非受控：经典 newCatalogItem / editProduct / editGroup 先按 id 写 .value / .checked，再 publish form；保存时按 id 读取。
// 行数据（meta 文案 / status class / icon 种类）在经典侧算好；按钮经 callLegacy 原样调用 editXxx / setXxxStatus / deleteXxx。
// id / class / 子元素顺序与迁移前一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

const PRODUCT_CATEGORIES = [
  ['', '全部分类'],
  ['干洗', '干洗'],
  ['水洗', '水洗'],
  ['熨烫', '熨烫'],
  ['鞋包', '鞋包'],
  ['家纺', '家纺'],
]

function Toolbar({ view }) {
  const product = view.type === 'product'
  return <div className="catalog-toolbar">
    <button className={'catalog-subtab' + (product ? ' active' : '')} id="catalogTabProduct" onClick={() => callLegacy('setCatalogType', null, 'product')}>洗衣项目</button>
    <button className={'catalog-subtab' + (product ? '' : ' active')} id="catalogTabGroup" onClick={() => callLegacy('setCatalogType', null, 'group')}>团购 / 套餐</button>
    <button className="btn-gold catalog-new" id="catalogNewBtn" onClick={() => callLegacy('newCatalogItem')}>{product ? '+ 新增洗衣项目' : '+ 新增团购 / 套餐'}</button>
  </div>
}

function FilterBar({ view }) {
  const product = view.type === 'product'
  const activeCat = view.category || ''
  return <div className="catalog-filter-bar" id="catalogFilterBar">
    {product ? <div className="catalog-cat-pills" role="group" aria-label="洗衣项目分类筛选">
      {PRODUCT_CATEGORIES.map(([cat, label]) => <button
        key={cat || 'all'}
        type="button"
        data-catalog-cat={cat || 'all'}
        className={'user-segment-pill' + (activeCat === cat ? ' active' : '')}
        onClick={() => callLegacy('setCatalogCategory', null, cat)}
      >{label}</button>)}
    </div> : null}
    <input
      id="catalogSearch"
      className="catalog-search-input"
      type="search"
      maxLength={60}
      placeholder={product ? '搜索商品名称或简介…' : '搜索套餐名称或规则…'}
      value={view.query || ''}
      onChange={e => callLegacy('setCatalogQuery', null, e.target.value)}
    />
  </div>
}

function Icon({ icon }) {
  return <div className="catalog-icon">{icon.img ? <img src={icon.img} alt="商品图" /> : icon.text}</div>
}

function ProductRow({ p }) {
  return <div className="catalog-row">
    <Icon icon={p.icon} />
    <div className="catalog-main">
      <div className="catalog-title"><span>{p.name}</span><span className={'status ' + (p.on ? 'status-active' : 'status-used')} style={{ marginTop: 0 }}>{p.statusText}</span></div>
      <div className="catalog-meta">{p.meta}{p.desc ? [<br key="br" />, p.desc] : null}</div>
    </div>
    <div className="catalog-ops">
      <button className="mini-btn" onClick={() => callLegacy('editProduct', null, p.id)}>编辑</button>
      <button className={'mini-btn' + (p.on ? '' : ' ok')} onClick={() => callLegacy('setProductStatus', null, p.id, p.on ? 'off' : 'on')}>{p.on ? '下架' : '上架'}</button>
      <button className="mini-btn warn" onClick={() => callLegacy('deleteProduct', null, p.id)}>删除</button>
    </div>
  </div>
}

function GroupRow({ g }) {
  return <div className="catalog-row">
    <Icon icon={g.icon} />
    <div className="catalog-main">
      <div className="catalog-title"><span>{g.name}</span><span className={'status ' + g.statusClass} style={{ marginTop: 0 }}>{g.statusText}</span>{g.hot ? <span className="status status-active" style={{ marginTop: 0 }}>热卖</span> : null}</div>
      <div className="catalog-meta">{g.meta1}<br />{g.meta2}{g.rule ? [<br key="br" />, g.rule] : null}</div>
    </div>
    <div className="catalog-ops">
      <button className="mini-btn" onClick={() => callLegacy('editGroup', null, g.id)}>编辑</button>
      <button className="mini-btn ok" onClick={() => callLegacy('setGroupStatus', null, g.id, 'on')}>上架</button>
      <button className="mini-btn" onClick={() => callLegacy('setGroupStatus', null, g.id, 'soldout')}>售罄</button>
      <button className="mini-btn warn" onClick={() => callLegacy('setGroupStatus', null, g.id, 'off')}>下架</button>
      <button className="mini-btn warn" onClick={() => callLegacy('deleteGroup', null, g.id)}>删除</button>
    </div>
  </div>
}

function CatalogList({ view }) {
  let content
  if (view.phase === 'loading') content = <div className="coupon-meta">加载中…</div>
  else if (view.phase === 'error') content = <div className="coupon-meta">{view.error}</div>
  else {
    const rows = view.rows || []
    const filtered = Boolean(view.category || (view.query && view.query.trim()))
    if (view.type === 'product') content = rows.length ? rows.map(p => <ProductRow key={p.id} p={p} />) : <div className="coupon-meta">{filtered ? '没有符合筛选条件的洗衣项目' : '暂无洗衣项目，点击右上角新增'}</div>
    else content = rows.length ? rows.map(g => <GroupRow key={g.id} g={g} />) : <div className="coupon-meta">{filtered ? '没有符合筛选条件的团购 / 套餐' : '暂无团购 / 套餐，点击右上角新增'}</div>
  }
  return <div id="catalogList">{content}</div>
}

function ProductForm({ view }) {
  const formClass = 'catalog-form' + (view.form === 'productForm' ? '' : ' hidden')
  return <div className={formClass} id="productForm">
    <div className="sec-title" id="productFormTitle">{view.productTitle}</div>
    <div className="catalog-grid">
      <div><label>分类（必选）</label><select id="pCategory"><option>干洗</option><option>水洗</option><option>熨烫</option><option>鞋包</option><option>家纺</option></select></div>
      <div><label>商品名称（必填）</label><input id="pName" maxLength="60" placeholder="如：羽绒服（短款）" /></div>
      <div>
        <label>图标 / 图片 URL</label>
        <div className="catalog-image-field">
          <input id="pImage" maxLength="500" placeholder="emoji 或 /uploads/..." onInput={e => callLegacy('previewCatalogImage', null, 'product', e.target.value)} />
          <label className="mini-btn g-photo-btn catalog-upload-btn">上传图片<input id="pImageFile" type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => callLegacy('uploadCatalogImage', null, 'pImage', e.target)} /></label>
        </div>
        {view.productImgPreview ? <img id="pImagePreview" className="catalog-img-preview" src={view.productImgPreview} alt="商品图片预览" /> : null}
      </div>
      <div><label>价格（元，必填）</label><input id="pPrice" type="number" min="0.01" step="0.01" placeholder="42" /></div>
      <div><label>服务周期</label><input id="pCycle" maxLength="50" placeholder="约 3 天" /></div>
      <div><label>排序（小在前）</label><input id="pSort" type="number" min="0" step="1" placeholder="1" /></div>
      <div className="full"><label>列表简介</label><input id="pDesc" maxLength="300" placeholder="含去渍预处理，高端面料护理" /></div>
      <div className="full"><label>服务详情（最多 5000 字）</label><textarea id="pSectionService" maxLength="5000" placeholder="说明服务范围、处理方式与交付标准" /></div>
      <div className="full"><label>洗护流程（最多 5000 字）</label><textarea id="pSectionFlow" maxLength="5000" placeholder="按步骤填写洗护流程，可换行" /></div>
      <div className="full"><label>价格说明（最多 5000 字）</label><textarea id="pSectionPricing" maxLength="5000" placeholder="说明参考价格、可能产生的附加费用及确认方式" /></div>
      <div className="full"><label>不适用与注意事项（最多 5000 字）</label><textarea id="pSectionNotices" maxLength="5000" placeholder="填写不适用范围、风险提示和注意事项" /></div>
    </div>
    <div className="catalog-form-actions">
      <button className="btn-gold" onClick={() => callLegacy('saveProduct')}>保存洗衣项目</button>
      <button className="btn-line" onClick={() => callLegacy('cancelCatalogForm')}>取消</button>
    </div>
  </div>
}

function GroupForm({ view }) {
  const formClass = 'catalog-form' + (view.form === 'groupForm' ? '' : ' hidden')
  return <div className={formClass} id="groupForm">
    <div className="sec-title" id="groupFormTitle">{view.groupTitle}</div>
    <div className="catalog-grid">
      <div><label>套餐名称（必填）</label><input id="gName" maxLength="80" placeholder="如：日常衣物任洗 3 件套餐" /></div>
      <div>
        <label>图标 / 图片 URL</label>
        <div className="catalog-image-field">
          <input id="gImage" maxLength="500" placeholder="emoji 或 /uploads/..." onInput={e => callLegacy('previewCatalogImage', null, 'group', e.target.value)} />
          <label className="mini-btn g-photo-btn catalog-upload-btn">上传图片<input id="gImageFile" type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => callLegacy('uploadCatalogImage', null, 'gImage', e.target)} /></label>
        </div>
        {view.groupImgPreview ? <img id="gImagePreview" className="catalog-img-preview" src={view.groupImgPreview} alt="套餐图片预览" /> : null}
      </div>
      <div><label>售价（元，必填）</label><input id="gPrice" type="number" min="0.01" step="0.01" placeholder="59" /></div>
      <div><label>原价（元）</label><input id="gOriginal" type="number" min="0" step="0.01" placeholder="90" /></div>
      <div><label>覆盖件数（必填）</label><input id="gPieces" type="number" min="1" step="1" placeholder="3" /></div>
      <div><label>有效期至（必填）</label><input id="gValidTo" type="date" /></div>
      <div><label>库存（-1 不限，0 售罄）</label><input id="gStock" type="number" min="-1" step="1" placeholder="-1" /></div>
      <div><label>每人限购（0 不限）</label><input id="gLimit" type="number" min="0" step="1" placeholder="0" /></div>
      <div><label>展示销量</label><input id="gSold" type="number" min="0" step="1" placeholder="0" /></div>
      <div><label>排序（小在前）</label><input id="gSort" type="number" min="0" step="1" placeholder="1" /></div>
      <div className="full"><label>套餐内容（最多 5000 字）</label><textarea id="gSectionContent" maxLength="5000" placeholder="说明套餐包含项目、件数和服务范围" /></div>
      <div className="full"><label>使用规则（最多 5000 字）</label><textarea id="gSectionRules" maxLength="5000" placeholder="说明有效期、核销方式、使用限制及退款规则" /></div>
      <div className="full"><label>使用门店（最多 5000 字）</label><textarea id="gSectionStores" maxLength="5000" placeholder="填写可使用的门店；留空时使用当前门店信息" /></div>
      <div className="full"><label>旧版券面规则（兼容字段）</label><input id="gRule" maxLength="500" placeholder="旧数据规则会保留，新配置优先使用上方使用规则" /></div>
      <div className="full check-line"><input id="gHot" type="checkbox" /><span>标记为热卖</span></div>
    </div>
    <div className="catalog-form-actions">
      <button className="btn-gold" onClick={() => callLegacy('saveGroup')}>保存团购 / 套餐</button>
      <button className="btn-line" onClick={() => callLegacy('cancelCatalogForm')}>取消</button>
    </div>
  </div>
}

const INITIAL = { type: 'product', phase: 'loading', rows: null, error: '', form: '', formSeq: 0, productTitle: '新增洗衣项目', groupTitle: '新增团购 / 套餐', category: '', query: '', productImgPreview: '', groupImgPreview: '' }

function CatalogTab() {
  const [view, setView] = React.useState(INITIAL)
  React.useEffect(() => {
    const sync = e => setView(e.detail)
    window.addEventListener('jf:catalog', sync)
    if (typeof window.publishCatalog === 'function') window.publishCatalog()
    return () => window.removeEventListener('jf:catalog', sync)
  }, [])
  // 经典 showCatalogForm 的 scrollIntoView 挪到这里：布局提交后表单已可见（经典在 React 提交前调用会滚到隐藏元素）。
  React.useLayoutEffect(() => {
    if (!view.form) return
    const el = document.getElementById(view.form)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [view.formSeq])
  return <div className="card">
    <Toolbar view={view} />
    <FilterBar view={view} />
    <CatalogList view={view} />
    <ProductForm view={view} />
    <GroupForm view={view} />
  </div>
}

const host = document.getElementById('catalogMount')
if (host) createRoot(host).render(<CatalogTab />)
