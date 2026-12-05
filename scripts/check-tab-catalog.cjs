// Browser regression for the 商品管理页签（catalog）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
const { open } = require('./lib/tab-diag.cjs');
module.exports = async function runTab(target) {
const fs = require('node:fs');
const { productRow: pRow, groupRow: gRow } = require('./lib/catalog-rows.cjs');
  const d = await open('catalog'); const { page, errors, dialogs, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG, setDialogPlan, clearDialogs } = d;
  // JSON-string compare: puppeteer 25 may return arrays from another realm, which defeats deepStrictEqual.
  const CARD_HTML = '<div class="card"><div class="catalog-toolbar"><button class="catalog-subtab active" id="catalogTabProduct">洗衣项目</button><button class="catalog-subtab" id="catalogTabGroup">团购 / 套餐</button><button class="btn-gold catalog-new" id="catalogNewBtn">+ 新增洗衣项目</button></div>'
    + '<div class="catalog-filter-bar" id="catalogFilterBar"><div class="catalog-cat-pills" role="group" aria-label="洗衣项目分类筛选"><button type="button" data-catalog-cat="all" class="user-segment-pill active">全部分类</button><button type="button" data-catalog-cat="干洗" class="user-segment-pill">干洗</button><button type="button" data-catalog-cat="水洗" class="user-segment-pill">水洗</button><button type="button" data-catalog-cat="熨烫" class="user-segment-pill">熨烫</button><button type="button" data-catalog-cat="鞋包" class="user-segment-pill">鞋包</button><button type="button" data-catalog-cat="家纺" class="user-segment-pill">家纺</button></div><input id="catalogSearch" class="catalog-search-input" type="search" maxlength="60" placeholder="搜索商品名称或简介…" value=""></div>'
    + '<div id="catalogList"><div class="coupon-meta">加载中…</div></div>'
    + '<div class="catalog-form hidden" id="productForm"><div class="sec-title" id="productFormTitle">新增洗衣项目</div><div class="catalog-grid"><div><label>分类（必选）</label><select id="pCategory"><option>干洗</option><option>水洗</option><option>熨烫</option><option>鞋包</option><option>家纺</option></select></div><div><label>商品名称（必填）</label><input id="pName" maxlength="60" placeholder="如：羽绒服（短款）"></div><div><label>图标 / 图片 URL</label><div class="catalog-image-field"><input id="pImage" maxlength="500" placeholder="emoji 或 /uploads/..."><label class="mini-btn g-photo-btn catalog-upload-btn">上传图片<input id="pImageFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></label></div></div><div><label>价格（元，必填）</label><input id="pPrice" type="number" min="0.01" step="0.01" placeholder="42"></div><div><label>服务周期</label><input id="pCycle" maxlength="50" placeholder="约 3 天"></div><div><label>排序（小在前）</label><input id="pSort" type="number" min="0" step="1" placeholder="1"></div><div class="full"><label>列表简介</label><input id="pDesc" maxlength="300" placeholder="含去渍预处理，高端面料护理"></div><div class="full"><label>服务详情（最多 5000 字）</label><textarea id="pSectionService" maxlength="5000" placeholder="说明服务范围、处理方式与交付标准"></textarea></div><div class="full"><label>洗护流程（最多 5000 字）</label><textarea id="pSectionFlow" maxlength="5000" placeholder="按步骤填写洗护流程，可换行"></textarea></div><div class="full"><label>价格说明（最多 5000 字）</label><textarea id="pSectionPricing" maxlength="5000" placeholder="说明参考价格、可能产生的附加费用及确认方式"></textarea></div><div class="full"><label>不适用与注意事项（最多 5000 字）</label><textarea id="pSectionNotices" maxlength="5000" placeholder="填写不适用范围、风险提示和注意事项"></textarea></div></div><div class="catalog-form-actions"><button class="btn-gold">保存洗衣项目</button><button class="btn-line">取消</button></div></div>'
    + '<div class="catalog-form hidden" id="groupForm"><div class="sec-title" id="groupFormTitle">新增团购 / 套餐</div><div class="catalog-grid"><div><label>套餐名称（必填）</label><input id="gName" maxlength="80" placeholder="如：日常衣物任洗 3 件套餐"></div><div><label>图标 / 图片 URL</label><div class="catalog-image-field"><input id="gImage" maxlength="500" placeholder="emoji 或 /uploads/..."><label class="mini-btn g-photo-btn catalog-upload-btn">上传图片<input id="gImageFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></label></div></div><div><label>售价（元，必填）</label><input id="gPrice" type="number" min="0.01" step="0.01" placeholder="59"></div><div><label>原价（元）</label><input id="gOriginal" type="number" min="0" step="0.01" placeholder="90"></div><div><label>覆盖件数（必填）</label><input id="gPieces" type="number" min="1" step="1" placeholder="3"></div><div><label>有效期至（必填）</label><input id="gValidTo" type="date"></div><div><label>库存（-1 不限，0 售罄）</label><input id="gStock" type="number" min="-1" step="1" placeholder="-1"></div><div><label>每人限购（0 不限）</label><input id="gLimit" type="number" min="0" step="1" placeholder="0"></div><div><label>展示销量</label><input id="gSold" type="number" min="0" step="1" placeholder="0"></div><div><label>排序（小在前）</label><input id="gSort" type="number" min="0" step="1" placeholder="1"></div><div class="full"><label>套餐内容（最多 5000 字）</label><textarea id="gSectionContent" maxlength="5000" placeholder="说明套餐包含项目、件数和服务范围"></textarea></div><div class="full"><label>使用规则（最多 5000 字）</label><textarea id="gSectionRules" maxlength="5000" placeholder="说明有效期、核销方式、使用限制及退款规则"></textarea></div><div class="full"><label>使用门店（最多 5000 字）</label><textarea id="gSectionStores" maxlength="5000" placeholder="填写可使用的门店；留空时使用当前门店信息"></textarea></div><div class="full"><label>旧版券面规则（兼容字段）</label><input id="gRule" maxlength="500" placeholder="旧数据规则会保留，新配置优先使用上方使用规则"></div><div class="full check-line"><input id="gHot" type="checkbox"><span>标记为热卖</span></div></div><div class="catalog-form-actions"><button class="btn-gold">保存团购 / 套餐</button><button class="btn-line">取消</button></div></div>'
    + '</div>';
  const hidden = sel => page.$eval(sel, el => el.classList.contains('hidden'));
  const formsHidden = () => page.evaluate(() => [document.getElementById('productForm').classList.contains('hidden'), document.getElementById('groupForm').classList.contains('hidden')]);
  const vals = ids => page.evaluate(ids => Object.fromEntries(ids.map(id => [id, document.getElementById(id).value])), ids);
  const P_IDS = ['pCategory', 'pName', 'pImage', 'pPrice', 'pCycle', 'pSort', 'pDesc', 'pSectionService', 'pSectionFlow', 'pSectionPricing', 'pSectionNotices'];
  const G_IDS = ['gName', 'gImage', 'gPrice', 'gOriginal', 'gPieces', 'gValidTo', 'gStock', 'gLimit', 'gSold', 'gSort', 'gSectionContent', 'gSectionRules', 'gSectionStores', 'gRule'];
  const setVal = (id, v) => page.$eval('#' + id, (el, x) => { el.value = x; }, v);
  const click = (sel) => page.evaluate(s => document.querySelector(s).click(), sel);
  const clickOps = (row, text) => page.evaluate((r, t) => [...document.querySelectorAll('#catalogList .catalog-row')[r].querySelectorAll('.catalog-ops button')].find(b => b.textContent === t).click(), row, text);
  const waitToasts = n => page.waitForFunction(k => window.toasts.length >= k, {}, n);
  const waitCalls = n => page.waitForFunction(k => window.calls.length >= k, {}, n);
  const lastToast = async (expected) => eq(await page.evaluate(() => window.toasts.slice(-1)), [expected]);
  const toolbar = () => page.evaluate(() => [document.getElementById('catalogTabProduct').className, document.getElementById('catalogTabGroup').className, document.getElementById('catalogNewBtn').textContent]);
  const titles = () => page.evaluate(() => [document.getElementById('productFormTitle').textContent, document.getElementById('groupFormTitle').textContent]);
  const P1 = { id: 'p1', name: '羽绒服 <短款>', image: '/uploads/p1.png', priceFen: 4200, category: '干洗', cycleText: '约 3 天', sort: 1, desc: '含去渍', status: 'on', detailSections: { service: 'S1', flow: 'F1', pricing: 'P1', notices: 'N1' } };
  const P2 = { id: 'p2', name: '衬衫 & 衬裤', image: '👔', priceFen: 1500, category: '水洗', cycleText: '', sort: 0, desc: '', status: 'off' };
  const P3 = { id: 'p3', name: '外套', image: 'https://x.test/y.png', priceFen: 4200, category: '干洗', cycleText: '', sort: 1, desc: '', status: 'weird' };
  const G1 = { id: 'g1', name: '套餐 A', image: '🧼', priceFen: 5900, originalFen: 9000, pieces: 3, validTo: '2027-01-01', stock: -1, perUserLimit: 0, sold: 12, sort: 2, ruleText: '规则 A', status: 'on', hot: true, soldout: false, detailSections: { content: 'C1', rules: 'R1', stores: 'ST1' } };
  const G2 = { id: 'g2', name: '套餐 B', image: '', priceFen: 1900, originalFen: 0, pieces: 1, validTo: '2026-12-31', stock: 0, perUserLimit: 2, sold: 0, sort: 0, ruleText: '', status: 'off', hot: false };
  const G3 = { id: 'g3', name: '套餐 C', image: '🧴', priceFen: 9900, originalFen: 19900, pieces: 5, validTo: '2028-06-30', stock: 5, perUserLimit: 1, sold: 3, sort: 1, ruleText: '', status: 'soldout', hot: false };
  const expP = (p) => ({ icon: /^https?:\/\//.test(String(p.image || '🧺')) || String(p.image || '🧺').indexOf('/uploads/') === 0 ? { img: String(p.image) } : { text: String(p.image || '🧺') }, name: p.name, statusText: { on: '已上架', off: '已下架' }[p.status] || p.status, meta: `${p.category} · ¥${(p.priceFen / 100).toFixed(2)} · ${p.cycleText || '周期未设置'} · 排序 ${p.sort}`, desc: p.desc });
  const expG = (g) => ({ icon: { text: g.image || '🧺' }, name: g.name, statusClass: g.status === 'on' && !g.soldout ? 'status-active' : 'status-used', statusText: { on: '已上架', off: '已下架', soldout: '已售罄' }[g.status] || g.status, hot: !!g.hot, meta1: `¥${(g.priceFen / 100).toFixed(2)} / 原价 ¥${(g.originalFen / 100).toFixed(2)} · ${g.pieces} 件 · 有效期至 ${g.validTo}`, meta2: `库存 ${g.stock === -1 ? '不限' : g.stock} · 限购 ${g.perUserLimit || '不限'} · 销量 ${g.sold} · 排序 ${g.sort}`, rule: g.ruleText });
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    await page.evaluate(PNG => {
      window.toast = (message, ok) => { window.toasts.push([message, ok]); };
      window.realFetch = window.fetch; window.calls = []; window.toasts = []; window.mode = {};
      window.products = [
        { id: 'p1', name: '羽绒服 <短款>', image: '/uploads/p1.png', priceFen: 4200, category: '干洗', cycleText: '约 3 天', sort: 1, desc: '含去渍', status: 'on', detailSections: { service: 'S1', flow: 'F1', pricing: 'P1', notices: 'N1' } },
        { id: 'p2', name: '衬衫 & 衬裤', image: '👔', priceFen: 1500, category: '水洗', cycleText: '', sort: 0, desc: '', status: 'off' },
        { id: 'p3', name: '外套', image: 'https://x.test/y.png', priceFen: 4200, category: '干洗', cycleText: '', sort: 1, desc: '', status: 'weird' }
      ];
      window.groups = [
        { id: 'g1', name: '套餐 A', image: '🧼', priceFen: 5900, originalFen: 9000, pieces: 3, validTo: '2027-01-01', stock: -1, perUserLimit: 0, sold: 12, sort: 2, ruleText: '规则 A', status: 'on', hot: true, soldout: false, detailSections: { content: 'C1', rules: 'R1', stores: 'ST1' } },
        { id: 'g2', name: '套餐 B', image: '', priceFen: 1900, originalFen: 0, pieces: 1, validTo: '2026-12-31', stock: 0, perUserLimit: 2, sold: 0, sort: 0, ruleText: '', status: 'off', hot: false },
        { id: 'g3', name: '套餐 C', image: '🧴', priceFen: 9900, originalFen: 19900, pieces: 5, validTo: '2028-06-30', stock: 5, perUserLimit: 1, sold: 3, sort: 1, ruleText: '', status: 'soldout', hot: false }
      ];
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options) => {
        const u = new URL(String(url)); const p = u.pathname; const m = (options && options.method) || 'GET';
        let mm = p.match(/\/staff\/catalog\/(products|groups)(?:\/([^/]+))?(\/status)?$/);
        if (mm) {
          const kind = mm[1]; const list = kind === 'products' ? window.products : window.groups; const id = mm[2] ? decodeURIComponent(mm[2]) : ''; const it = list.find(x => x.id === id);
          if (m === 'GET') { window.calls.push({ kind, method: 'GET' }); if (window.mode.loadNetFail) return Promise.reject(new Error('boom')); if (window.mode.loadFail) return json({ message: '<b>bad</b> 服务不可用' }, 503); if (window.mode.loadEmpty) return json([]); return json(list); }
          const body = options.body ? JSON.parse(options.body) : {}; window.calls.push({ kind, method: m, id, body });
          if (m === 'PATCH') { if (window.mode.statusFail) return json({ message: '状态更新失败' }, 500); it.status = body.status; it.soldout = body.status === 'soldout'; return json({ name: it.name }); }
          if (m === 'DELETE') { if (window.mode.delFail) return json({ message: '删除失败' }, 500); list.splice(list.indexOf(it), 1); return json({ ok: true }); }
          if (window.mode.saveFail) return json({ message: ['名称重复', 'x'] }, 400);
          if (m === 'POST') { const created = { ...body, id: kind + (list.length + 1), status: 'on' }; list.unshift(created); return json({ name: created.name }); }
          Object.assign(it, body); return json({ name: it.name });
        }
        if (/\/staff\/uploads$/.test(p)) {
          window.calls.push({ kind: 'upload' });
          return json({ url: '/uploads/catalog-up.png' });
        }
        return window.realFetch(url, options);
      };
    }, PNG);
    // Initial structure.
    // React renders the card inside #catalogMount (mount container is not part of the contract): structure must match the pre-React markup.
    assert.equal(await sigOf('#catalogMount'), await sigOfHtml(CARD_HTML));
    check('initial structure signature (toolbar, loading list, two hidden forms)', true);
    // switchTab → GET products → toolbar + rows.
    await page.evaluate(() => switchTab('catalog'));
    await page.waitForFunction(() => document.querySelectorAll('#catalogList .catalog-row').length === 3); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'products', method: 'GET' }]);
    eq(await toolbar(), ['catalog-subtab active', 'catalog-subtab', '+ 新增洗衣项目']);
    eq(await formsHidden(), [true, true]);
    eq(await sigRows('#catalogList > *'), [await sigOfHtml(pRow(expP(P1), true)), await sigOfHtml(pRow(expP(P2), false)), await sigOfHtml(pRow(expP(P3), false))]);
    check('load products: toolbar active/text, rows (escaped name, img vs emoji icon, status class/text incl. unknown, meta + desc line, ops class/text)', true);
    // Category & keyword filter + product image upload.
    await page.click('[data-catalog-cat="水洗"]'); await settled();
    assert.equal(await page.$$eval('#catalogList .catalog-row', ns => ns.length), 1);
    await page.click('[data-catalog-cat="熨烫"]'); await settled();
    assert.equal(await page.$eval('#catalogList', el => el.textContent), '没有符合筛选条件的洗衣项目');
    await page.click('[data-catalog-cat="all"]'); await settled();
    assert.equal(await page.$$eval('#catalogList .catalog-row', ns => ns.length), 3);
    {
      await page.evaluate(() => editProduct('p1')); await settled();
      assert.equal(await page.$eval('#pImagePreview', el => el.getAttribute('src')), '/uploads/p1.png');
      const tmp = require('node:path').join(require('node:os').tmpdir(), 'jf-cat-up.png');
      fs.writeFileSync(tmp, 'pngdata');
      const upHandle = await page.$('#pImageFile');
      await upHandle.uploadFile(tmp);
      fs.unlinkSync(tmp);
      await page.waitForFunction(() => document.getElementById('pImage').value === '/uploads/catalog-up.png');
      assert.equal(await page.$eval('#pImagePreview', el => el.getAttribute('src')), '/uploads/catalog-up.png');
      await page.evaluate(() => cancelCatalogForm());
      await page.evaluate(() => { window.calls = []; window.toasts = []; });
    }
    check('category filter + empty filter hint + product image upload & preview', true);
    // Empty + failure + network states.
    await page.evaluate(() => { window.mode.loadEmpty = true; }); await page.evaluate(() => loadCatalog());
    await page.waitForFunction(() => document.getElementById('catalogList').textContent === '暂无洗衣项目，点击右上角新增');
    eq(await sigRows('#catalogList > *'), ['<div class=coupon-meta>暂无洗衣项目，点击右上角新增</div>']);
    await page.evaluate(() => { window.mode.loadEmpty = false; window.mode.loadFail = true; }); await page.evaluate(() => loadCatalog());
    await page.waitForFunction(() => document.getElementById('catalogList').textContent === '<b>bad</b> 服务不可用');
    eq(await page.evaluate(() => document.getElementById('catalogList').innerHTML), '<div class="coupon-meta">&lt;b&gt;bad&lt;/b&gt; 服务不可用</div>');
    await page.evaluate(() => { window.mode.loadFail = false; window.mode.loadNetFail = true; }); await page.evaluate(() => loadCatalog());
    await page.waitForFunction(() => document.getElementById('catalogList').textContent === 'boom');
    await page.evaluate(() => { window.mode.loadNetFail = false; }); await page.evaluate(() => loadCatalog());
    await page.waitForFunction(() => document.querySelectorAll('#catalogList .catalog-row').length === 3);
    check('list empty / failure (escaped message) / network states', true);
    // Edit product → form shown + filled; cancel → hidden.
    await page.evaluate(() => editProduct('p1')); await settled();
    eq(await formsHidden(), [false, true]); eq(await titles(), ['编辑洗衣项目：羽绒服 <短款>', '新增团购 / 套餐']);
    eq(await vals(P_IDS), { pCategory: '干洗', pName: '羽绒服 <短款>', pImage: '/uploads/p1.png', pPrice: '42.00', pCycle: '约 3 天', pSort: '1', pDesc: '含去渍', pSectionService: 'S1', pSectionFlow: 'F1', pSectionPricing: 'P1', pSectionNotices: 'N1' });
    await click('#productForm .btn-line'); await settled(); eq(await formsHidden(), [true, true]);
    await page.evaluate(() => editProduct('p2')); await settled();
    eq(await vals(['pPrice', 'pSort', 'pSectionService', 'pSectionFlow', 'pSectionNotices']), { pPrice: '15.00', pSort: '0', pSectionService: '', pSectionFlow: '收衣验衣：拍照建档\n分拣质检：确认差异\n专业洗护：按面料分类处理\n整烫包装：质检后包装\n预约送回：上门或到店自取', pSectionNotices: '奢侈品、古董级衣物请先联系客服评估。已严重缩水或破损的衣物可能无法完全恢复，门店会提前告知。' });
    await page.evaluate(() => cancelCatalogForm());
    // New product → defaults.
    await page.evaluate(() => newCatalogItem()); await settled();
    eq(await formsHidden(), [false, true]); eq(await titles(), ['新增洗衣项目', '新增团购 / 套餐']);
    eq(await vals(['pCategory', 'pName', 'pImage', 'pPrice', 'pSort', 'pSectionService', 'pSectionPricing']), { pCategory: '干洗', pName: '', pImage: '🧺', pPrice: '', pSort: '', pSectionService: '', pSectionPricing: '展示价格为单件参考价，特殊材质、工艺或重度污渍可能产生附加费用，经确认后再处理。' });
    check('edit/new product form: show + fill (price/sort conversion, section defaults, fallbacks), cancel hides', true);
    // Save validation toasts.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await page.evaluate(() => saveProduct()); await settled(); await lastToast(['请输入商品名称', false]);
    await setVal('pName', '  新项目  '); await page.evaluate(() => saveProduct()); await settled(); await lastToast(['请输入商品价格', false]);
    await setVal('pPrice', '-1'); await page.evaluate(() => saveProduct()); await settled(); await lastToast(['商品价格格式无效', false]);
    await setVal('pPrice', '0'); await page.evaluate(() => saveProduct()); await settled(); await lastToast(['商品价格必须大于 0', false]);
    await setVal('pPrice', '19.99'); await setVal('pSort', '1.5'); await page.evaluate(() => saveProduct()); await settled(); await lastToast(['排序需为不小于 0 的整数', false]);
    await setVal('pSort', '2');
    assert.equal(await page.evaluate(() => window.calls.length), 0, 'no request while invalid');
    // Save success: POST body, toast, form hidden, reload.
    await page.evaluate(() => { window.toasts = []; });
    await page.$eval('#pCategory', el => { el.value = '水洗'; }); await setVal('pCycle', ' 约 2 天 '); await setVal('pDesc', ' d ');
    await page.evaluate(() => saveProduct()); await waitCalls(2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'products', method: 'POST', id: '', body: { category: '水洗', name: '新项目', image: '🧺', priceFen: 1999, cycleText: '约 2 天', sort: 2, desc: 'd', detailSections: { service: '', flow: '收衣验衣：拍照建档\n分拣质检：确认差异\n专业洗护：按面料分类处理\n整烫包装：质检后包装\n预约送回：上门或到店自取', pricing: '展示价格为单件参考价，特殊材质、工艺或重度污渍可能产生附加费用，经确认后再处理。', notices: '奢侈品、古董级衣物请先联系客服评估。已严重缩水或破损的衣物可能无法完全恢复，门店会提前告知。' } } }, { kind: 'products', method: 'GET' }]);
    await lastToast(['洗衣项目已新增：新项目', true]); eq(await formsHidden(), [true, true]);
    assert.equal(await page.$$eval('#catalogList .catalog-row', ns => ns.length), 4);
    // Edit → PUT; failure array message[0]; network.
    await page.evaluate(() => editProduct('p2')); await settled(); await setVal('pName', '衬衫改');
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.saveFail = true; });
    await page.evaluate(() => saveProduct()); await waitCalls(1); await settled();
    eq(await page.evaluate(() => window.calls[0].method + ' ' + window.calls[0].id), 'PUT p2'); await lastToast(['名称重复', false]);
    eq(await formsHidden(), [false, true], 'failure keeps form');
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.saveFail = false; window.mode.loadNetFail = true; });
    await page.evaluate(() => saveProduct()); await waitCalls(2); await settled();
    eq(await page.evaluate(() => window.calls.map(c => c.method)), ['PUT', 'GET']); await lastToast(['洗衣项目已更新：衬衫改', true]);
    await page.evaluate(() => { window.mode.loadNetFail = false; });
    check('saveProduct: validation toasts (name / required / negative / zero / integer sort), POST body (fen, trimmed, default image, undefined dropped), edit PUT, array failure keeps form, success hides + reloads', true);
    // Product status + delete with confirm both ways.
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.statusFail = true; });
    await page.evaluate(() => setProductStatus('p1', 'off')); await waitCalls(1); await settled(); await lastToast(['状态更新失败', false]);
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.statusFail = false; });
    await page.evaluate(() => setProductStatus('p1', 'off')); await waitCalls(2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'products', method: 'PATCH', id: 'p1', body: { status: 'off' } }, { kind: 'products', method: 'GET' }]); await lastToast(['已下架：羽绒服 <短款>', true]);
    eq(await page.$eval('#catalogList .catalog-row:nth-child(2) .status', el => el.className + '|' + el.textContent), 'status status-used|已下架');
    eq(await page.$$eval('#catalogList .catalog-row:nth-child(2) .catalog-ops button', ns => ns.map(n => n.className + '|' + n.textContent)), ['mini-btn|编辑', 'mini-btn ok|上架', 'mini-btn warn|删除']);
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); clearDialogs(); await setDialogPlan([{ type: 'confirm', action: 'dismiss' }]);
    await page.evaluate(() => deleteProduct('p3')); await settled(); await settled();
    eq(dialogs, ['confirm: 确认删除洗衣项目「外套」？删除后小程序立即不可见。 → dismiss']); assert.equal(await page.evaluate(() => window.calls.length), 0);
    await page.evaluate(() => { window.mode.delFail = true; }); await setDialogPlan([{ action: 'accept' }]);
    await page.evaluate(() => deleteProduct('p3')); await waitCalls(1); await settled(); await lastToast(['删除失败', false]);
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.delFail = false; }); await setDialogPlan([{ action: 'accept' }]);
    await page.evaluate(() => deleteProduct('p3')); await waitCalls(2); await settled();
    eq(await page.evaluate(() => window.calls.map(c => c.method)), ['DELETE', 'GET']); await lastToast(['洗衣项目已删除', true]);
    assert.equal(await page.$$eval('#catalogList .catalog-row', ns => ns.length), 3);
    await page.evaluate(() => deleteProduct('nope')); await settled(); assert.equal(dialogs.length, 3);
    check('setProductStatus failure/success (PATCH body, toast, reload, ops flip); delete confirm dismiss/accept, failure, unknown id no dialog', true);
    // Type switch → GET groups, toolbar, rows; form open gets cancelled.
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); await page.evaluate(() => newCatalogItem());
    await click('#catalogTabGroup');
    await page.waitForFunction(() => window.calls.length === 1 && document.querySelectorAll('#catalogList .catalog-row').length === 3); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'groups', method: 'GET' }]);
    eq(await toolbar(), ['catalog-subtab', 'catalog-subtab active', '+ 新增团购 / 套餐']); eq(await formsHidden(), [true, true]);
    eq(await sigRows('#catalogList > *'), [await sigOfHtml(gRow(expG(G1))), await sigOfHtml(gRow(expG(G2))), await sigOfHtml(gRow(expG(G3)))]);
    await page.evaluate(() => { window.mode.loadEmpty = true; }); await page.evaluate(() => setCatalogType('group'));
    await page.waitForFunction(() => document.getElementById('catalogList').textContent === '暂无团购 / 套餐，点击右上角新增');
    await page.evaluate(() => { window.mode.loadEmpty = false; }); await page.evaluate(() => loadCatalog());
    await page.waitForFunction(() => document.querySelectorAll('#catalogList .catalog-row').length === 3);
    check('group type: toolbar swap, cancels open form, GET groups, rows (hot badge, soldout/on classes, 不限 stock/limit, rule line), empty text', true);
    // New group defaults; edit group fill.
    await page.evaluate(() => newCatalogItem()); await settled();
    const nextYear = await page.evaluate(() => new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10));
    eq(await formsHidden(), [true, false]); eq(await titles(), ['新增洗衣项目', '新增团购 / 套餐']);
    eq(await vals(G_IDS), { gName: '', gImage: '🧼', gPrice: '', gOriginal: '', gPieces: '1', gValidTo: nextYear, gStock: '-1', gLimit: '0', gSold: '0', gSort: '', gSectionContent: '套餐包含 1 件服务。', gSectionRules: '购买后生成团购券，到店或预约取送时出示核销码。每次使用件数及加购费用以门店核验结果为准。', gSectionStores: '', gRule: '' });
    assert.equal(await page.$eval('#gHot', el => el.checked), false);
    await page.evaluate(() => editGroup('g1')); await settled();
    eq(await titles(), ['新增洗衣项目', '编辑团购 / 套餐：套餐 A']);
    eq(await vals(G_IDS), { gName: '套餐 A', gImage: '🧼', gPrice: '59.00', gOriginal: '90.00', gPieces: '3', gValidTo: '2027-01-01', gStock: '-1', gLimit: '0', gSold: '12', gSort: '2', gSectionContent: 'C1', gSectionRules: 'R1', gSectionStores: 'ST1', gRule: '规则 A' });
    assert.equal(await page.$eval('#gHot', el => el.checked), true);
    await page.evaluate(() => editGroup('g2')); await settled();
    eq(await vals(['gSectionContent', 'gSectionRules']), { gSectionContent: '套餐包含 1 件服务。', gSectionRules: '购买后生成团购券，到店或预约取送时出示核销码。每次使用件数及加购费用以门店核验结果为准。' });
    check('group form: new defaults (next-year date, stock -1, limits 0, hot off), edit fill incl. sections/hot/rule, fallbacks', true);
    // saveGroup validation + body.
    await page.evaluate(() => newCatalogItem()); await settled();
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await page.evaluate(() => saveGroup()); await settled(); await lastToast(['请输入套餐名称', false]);
    await setVal('gName', '新套餐'); await page.$eval('#gValidTo', el => { el.value = ''; }); await page.evaluate(() => saveGroup()); await settled(); await lastToast(['请选择有效期', false]);
    await setVal('gValidTo', '2027-02-02'); await setVal('gPrice', 'abc'); await page.evaluate(() => saveGroup()); await settled(); await lastToast(['请输入套餐售价', false]);
    await setVal('gPrice', '29.9'); await setVal('gPieces', '0'); await page.evaluate(() => saveGroup()); await settled(); await lastToast(['覆盖件数需为不小于 1 的整数', false]);
    await setVal('gPieces', '2'); await setVal('gStock', '-2'); await page.evaluate(() => saveGroup()); await settled(); await lastToast(['库存需为不小于 -1 的整数', false]);
    await setVal('gStock', ''); await setVal('gOriginal', '50'); await setVal('gLimit', '3'); await setVal('gSold', ''); await setVal('gSort', '1'); await setVal('gRule', ' 旧规则 '); await page.$eval('#gHot', el => { el.checked = true; });
    await page.evaluate(() => { window.toasts = []; });
    await page.evaluate(() => saveGroup()); await waitCalls(2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'groups', method: 'POST', id: '', body: { name: '新套餐', image: '🧼', priceFen: 2990, originalFen: 5000, pieces: 2, validTo: '2027-02-02', perUserLimit: 3, sort: 1, ruleText: '旧规则', detailSections: { content: '套餐包含 1 件服务。', rules: '购买后生成团购券，到店或预约取送时出示核销码。每次使用件数及加购费用以门店核验结果为准。', stores: '' }, hot: true } }, { kind: 'groups', method: 'GET' }]);
    await lastToast(['团购 / 套餐已新增：新套餐', true]); eq(await formsHidden(), [true, true]);
    check('saveGroup: validation toasts (name / validTo / price / pieces / stock min), POST body (optional undefined dropped, hot)', true);
    // Group status / delete.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await page.evaluate(() => setGroupStatus('g1', 'soldout')); await waitCalls(2); await settled();
    eq(await page.evaluate(() => window.calls[0]), { kind: 'groups', method: 'PATCH', id: 'g1', body: { status: 'soldout' } }); await lastToast(['已标记已售罄：套餐 A', true]);
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); clearDialogs(); await setDialogPlan([{ type: 'confirm', action: 'dismiss' }]);
    await page.evaluate(() => deleteGroup('g2')); await settled(); await settled();
    eq(dialogs, ['confirm: 确认删除团购 / 套餐「套餐 B」？已有购买记录的套餐应下架而不是删除。 → dismiss']); assert.equal(await page.evaluate(() => window.calls.length), 0);
    await setDialogPlan([{ action: 'accept' }]);
    await page.evaluate(() => deleteGroup('g2')); await waitCalls(2); await settled(); await lastToast(['团购 / 套餐已删除', true]);
    check('group status PATCH + toast; delete confirm both ways', true);
    // Screenshots: group list, then product edit form open.
    await page.evaluate(() => setCatalogType('product'));
    await page.waitForFunction(() => document.querySelectorAll('#catalogList .catalog-row').length === 3);
    await page.evaluate(() => editProduct('p1')); await settled(); await settled();
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 }); await settled();
      await shot(width, '#tab-catalog');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
  } catch (e) { await d.exception(e); }
  return d.finish();
};

