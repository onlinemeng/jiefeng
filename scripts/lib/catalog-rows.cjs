// Expected catalog rows as real HTML (classic markup, on* handlers omitted); check-catalog.cjs normalizes them with the same WALK as the page.
const icon = i => i.img ? `<img src="${i.img}" alt="商品图">` : i.text;
exports.productRow = (p, on) =>
  `<div class="catalog-row">` +
  `<div class="catalog-icon">${icon(p.icon)}</div>` +
  `<div class="catalog-main"><div class="catalog-title"><span>${p.name}</span>` +
  `<span class="status ${on ? 'status-active' : 'status-used'}" style="margin-top:0">${p.statusText}</span></div>` +
  `<div class="catalog-meta">${p.meta}${p.desc ? '<br>' + p.desc : ''}</div></div>` +
  `<div class="catalog-ops">` +
  `<button class="mini-btn">编辑</button>` +
  `<button class="mini-btn ${on ? '' : 'ok'}">${on ? '下架' : '上架'}</button>` +
  `<button class="mini-btn warn">删除</button>` +
  `</div></div>`;
exports.groupRow = (g) =>
  `<div class="catalog-row">` +
  `<div class="catalog-icon">${icon(g.icon)}</div>` +
  `<div class="catalog-main"><div class="catalog-title"><span>${g.name}</span>` +
  `<span class="status ${g.statusClass}" style="margin-top:0">${g.statusText}</span>${g.hot ? '<span class="status status-active" style="margin-top:0">热卖</span>' : ''}</div>` +
  `<div class="catalog-meta">${g.meta1}<br>${g.meta2}${g.rule ? '<br>' + g.rule : ''}</div></div>` +
  `<div class="catalog-ops">` +
  `<button class="mini-btn">编辑</button>` +
  `<button class="mini-btn ok">上架</button>` +
  `<button class="mini-btn">售罄</button>` +
  `<button class="mini-btn warn">下架</button>` +
  `<button class="mini-btn warn">删除</button>` +
  `</div></div>`;
