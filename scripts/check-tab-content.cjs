// Browser regression for the 首页装修页签（content）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
const { open } = require('./lib/tab-diag.cjs');
module.exports = async function runTab(target) {
  const d = await open('content'); const { page, errors, dialogs, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG } = d;   let plan = [];
  page.on('dialog', async d => { const step = plan.shift() || { action: 'accept' }; dialogs.push(d.type() + ': ' + d.message() + ' → ' + step.action); try { if (step.action === 'dismiss') await d.dismiss(); else await d.accept(step.text || ''); } catch {} });
  // JSON-string compare (eq): puppeteer 25 may return arrays from another realm, which defeats deepStrictEqual.
  const CARDS_HTML = '<div class="card"><div class="sec-title">门店信息</div><div id="ctVersion" class="coupon-meta"></div><div class="brand-grid"><div class="brand-avatar-box"><label>门店头像</label><img id="brandAvatarPreview" class="brand-avatar" src="" alt="门店头像"><label class="mini-btn g-photo-btn" style="margin-top:10px">上传头像\n            <input type="file" accept="image/*" hidden onchange="uploadBrandAvatar(this)"></label><button class="mini-btn warn" type="button" onclick="clearBrandAvatar()">移除头像</button></div><div class="brand-fields"><label>门店名称（≤20字，必填）</label><input id="brandName" type="text" placeholder="如：洁丰洗衣" maxlength="20" autocomplete="off"><label>分店名（≤20字，必填）</label><input id="brandStore" type="text" placeholder="如：望京店" maxlength="20" autocomplete="off"><label>营业时间（≤20字，必填）</label><input id="brandHours" type="text" placeholder="如：9:00-21:00" maxlength="20" autocomplete="off"><label>营业状态</label><select id="brandIsOpen"><option value="1">营业中</option><option value="0">已打烊</option></select><div class="coupon-meta">提示：头像为可选项；未上传时小程序端显示默认文字 Logo。</div></div></div><label>门店地址（≤100字，必填，小程序「门店」分区展示）</label><input id="storeAddress" type="text" placeholder="如：朝阳区望京街道xx路12号" maxlength="100" autocomplete="off"><label>门店电话（≤30字，必填）</label><input id="storePhone" type="text" placeholder="如：010-xxxx xxxx" maxlength="30" autocomplete="off"></div>'
    + '<div class="card"><div class="sec-title">首页 Banner（最多 5 条）</div><div id="ctBanners"></div><button class="btn-line" type="button" onclick="addBanner()">+ 添加 Banner</button></div>'
    + '<div class="card"><div class="sec-title">首页公告（最多 5 条，小程序首页轮播展示）</div><div id="ctNotices"></div><div class="ext-row"><input id="ctText" type="text" placeholder="新公告内容（≤100字）" maxlength="100" autocomplete="off"><button class="btn-primary" onclick="addNotice()">添加</button></div></div>'
    + '<div class="card"><div class="sec-title">页面内容（小程序「我的」入口）</div><div class="page-doc-block"><label>服务协议标题（≤30字，必填）</label><input id="pgSaTitle" type="text" placeholder="服务协议" maxlength="30" autocomplete="off"><label>服务协议正文（≤5000字，支持换行，必填）</label><textarea id="pgSaContent" rows="6" placeholder="服务协议正文..." maxlength="5000"></textarea></div><div class="page-doc-block"><label>隐私政策标题（≤30字，必填）</label><input id="pgPpTitle" type="text" placeholder="隐私政策" maxlength="30" autocomplete="off"><label>隐私政策正文（≤5000字，支持换行，必填）</label><textarea id="pgPpContent" rows="6" placeholder="隐私政策正文..." maxlength="5000"></textarea></div><div class="page-doc-block"><label>关于我们标题（≤30字，必填）</label><input id="pgAbTitle" type="text" placeholder="关于我们" maxlength="30" autocomplete="off"><label>关于我们正文（≤5000字，支持换行，必填）</label><textarea id="pgAbContent" rows="6" placeholder="关于我们正文..." maxlength="5000"></textarea></div><button class="btn-gold" onclick="publishNotices()">发布装修配置</button></div>';
  const vals = () => page.evaluate(() => Object.fromEntries(['brandName', 'brandStore', 'brandHours', 'brandIsOpen', 'storeAddress', 'storePhone', 'pgSaTitle', 'pgSaContent', 'pgPpTitle', 'pgPpContent', 'pgAbTitle', 'pgAbContent'].map(id => [id, document.getElementById(id).value])));
  const avatar = () => page.$eval('#brandAvatarPreview', el => (el.getAttribute('src') || '') + '|' + el.style.display);
  const click = (sel) => page.evaluate(s => document.querySelector(s).click(), sel);
  const setVal = (sel, v) => page.$eval(sel, (el, x) => { el.value = x; }, v);
  // Programmatic value + input event (mimics typing; bypasses maxlength for the too-long case).
  const typeVal = (sel, v) => page.$eval(sel, (el, x) => { el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  // uploadFile (puppeteer 25) sets files and dispatches input + change itself. Uses a real temp file (CDP backend needs a path).
  const fs = require('node:fs');
  const setFile = async (sel, name) => { const f = require('node:path').join(require('node:os').tmpdir(), `jf-tab-${name}.png`); fs.writeFileSync(f, 'fake123'); const h = await page.$(sel); await h.uploadFile(f); fs.unlinkSync(f); };
  const clickAvatarClear = () => page.evaluate(() => clearBrandAvatar());
  const lastToast = async (expected) => eq(await page.evaluate(() => window.toasts.slice(-1)), [expected]);
  const addBanner = () => page.evaluate(() => addBanner());
  const addNotice = () => page.evaluate(() => addNotice());
  const publish = () => page.evaluate(() => publishNotices());
  const waitToasts = n => page.waitForFunction(k => window.toasts.length >= k, {}, n);
  const waitCalls = n => page.waitForFunction(k => window.calls.length >= k, {}, n);
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    await page.evaluate(PNG => {
      window.toast = (message, ok) => { window.toasts.push([message, ok]); };
      window.realFetch = window.fetch; window.calls = []; window.toasts = []; window.mode = {}; window.ups = 0; window.versions = 3;
      window.content = { version: 3, publishedAt: '2026-11-30T10:00:00.000Z', payload: {
        brand: { name: '洁丰洗衣', store: '望京店', openHours: '9:00-21:00', isOpen: false, avatar: PNG },
        store: { address: '朝阳区望京街道xx路12号', phone: '010-1234 5678' },
        banners: [{ id: 2, title: 'He said "hi"', subtitle: 's1', image: PNG }, { id: 1, title: '', subtitle: '', image: '' }],
        notices: [{ id: 1, text: 'n1' }, { id: 2, text: '<b>x</b>' }],
        pages: { serviceAgreement: { title: 'SA', content: 'SA body' }, privacyPolicy: { title: 'PP', content: 'PP body' }, about: { title: 'AB', content: 'AB body' } }
      } };
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options) => {
        const u = new URL(String(url)); const p = u.pathname; const m = options && options.method;
        if (/\/staff\/content\/publish$/.test(p)) {
          window.calls.push({ kind: 'publish', body: JSON.parse(options.body) });
          if (window.mode.pubFail) return json({ message: ['第一条错误', 'x'] }, 400);
          if (window.mode.pubNetFail) return Promise.reject(new Error('boom'));
          window.versions += 1; window.content.version = window.versions; window.content.publishedAt = '2026-12-01T08:00:00.000Z'; return json({ version: window.versions });
        }
        if (/\/staff\/content$/.test(p)) {
          window.calls.push({ kind: 'load' });
          if (window.mode.loadNetFail) return Promise.reject(new Error('boom'));
          if (window.mode.loadFail) return json({ message: '加载失败' }, 503);
          if (window.mode.loadEmpty) return json({ version: 1, payload: {} });
          return json(window.content);
        }
        if (/\/staff\/uploads$/.test(p)) {
          const fd = options.body; window.calls.push({ kind: 'upload', fields: Array.from(fd.keys()), file: { name: fd.get('file').name, size: fd.get('file').size, type: fd.get('file').type }, headers: options.headers && Object.keys(options.headers) });
          if (window.mode.upFail) return json({ message: '上传失败' }, 500);
          window.ups += 1; return json({ url: PNG + '#up' + window.ups });
        }
        return window.realFetch(url, options);
      };
    }, PNG);
    // Initial structure (before load): empty version/lists, avatar img with empty src and no style.
    // React 19 omits empty src on <img> (classic markup had src=""): no visual difference, tolerated here.
    // React renders the four cards inside #contentMount (mount container is not part of the contract).
    assert.equal(await sigOf('#contentMount'), await sigOfHtml(CARDS_HTML.replace(' src=""', '')));
    assert.equal(await avatar(), '|');
    eq(await sigRows('#ctBanners > *'), []); eq(await sigRows('#ctNotices > *'), []);
    check('initial structure signature (4 cards, ids/attrs/children)', true);
    // switchTab → GET → fields, version text, avatar, banner rows, notice rows.
    await page.evaluate(() => switchTab('content'));
    await waitCalls(1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'load' }]);
    eq(await vals(), { brandName: '洁丰洗衣', brandStore: '望京店', brandHours: '9:00-21:00', brandIsOpen: '0', storeAddress: '朝阳区望京街道xx路12号', storePhone: '010-1234 5678', pgSaTitle: 'SA', pgSaContent: 'SA body', pgPpTitle: 'PP', pgPpContent: 'PP body', pgAbTitle: 'AB', pgAbContent: 'AB body' });
    assert.equal(await page.$eval('#ctVersion', el => el.textContent), '当前版本 v3 · 发布于 2026-11-30 10:00');
    assert.equal(await avatar(), PNG + '|block');
    // Expected rows are written in WALK format (tag + sorted attrs, no quotes, no type=button).
    const label = i => `<div class=banner-row-top><span class=coupon-meta style=margin-top:0>Banner #${i}</span><label class=mini-btn g-photo-btn>上传图片<input accept=image/* hidden= type=file></input></label><button class=mini-btn warn>删除</button></div>`;
    const title = v => `<input class=b-title maxlength=30 placeholder=标题（≤30字，必填） type=text value=${v}></input>`;
    const sub = v => `<input class=b-sub maxlength=60 placeholder=副标题（≤60字，选填） type=text value=${v}></input>`;
    const cover = src => `<img alt=banner class=banner-cover src=${src}></img>`;
    const noCover = '<div class=banner-cover-empty>未配置图片（小程序端显示渐变+文字占位）</div>';
    eq(await sigRows('#ctBanners > *'), [
      `<div class=banner-row>${label(1)}${title('He said "hi"')}${sub('s1')}${cover(PNG)}</div>`,
      `<div class=banner-row>${label(2)}${title('')}${sub('')}${noCover}</div>`
    ]);
    // React escapes notice text (intentional change approved by user): markup is shown literally, no <b> element.
    eq(await page.evaluate(() => { const s = document.querySelectorAll('#ctNotices .notice-row')[1].querySelector('span'); return [s.children.length, s.textContent, s.innerHTML]; }), [0, '<b>x</b>', '&lt;b&gt;x&lt;/b&gt;']);
    eq(await sigRows('#ctNotices > *'), ['<div class=notice-row><span>n1</span><button class=mini-btn warn>删除</button></div>', '<div class=notice-row><span><b>x</b></span><button class=mini-btn warn>删除</button></div>']);
    check('load: GET, fields filled, version text, avatar shown, banner rows (escaped value attr / cover vs empty) and notice rows (HTML text kept)', true);
    // Avatar: clear → no src + none; upload failure keeps; upload success → FormData file + preview src; input re-enabled and cleared.
    await clickAvatarClear();
    assert.equal(await avatar(), '|none');
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.upFail = true; });
    await setFile('.brand-avatar-box input[type=file]', 'fail');
    await waitCalls(1); await waitToasts(1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'upload', fields: ['file'], file: { name: 'jf-tab-fail.png', size: 7, type: 'image/png' }, headers: ['x-staff-key'] }]);
    eq(await page.evaluate(() => window.toasts), [['上传失败', false]]);
    assert.equal(await avatar(), '|none');
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.upFail = false; });
    await setFile('.brand-avatar-box input[type=file]', 'ok');
    await waitCalls(1); await waitToasts(1); await settled();
    assert.equal(await page.$eval('.brand-avatar-box input[type=file]', el => el.disabled + '|' + el.value), 'false|');
    assert.equal(await avatar(), PNG + '#up1|block');
    eq(await page.evaluate(() => window.toasts), [['头像已上传，记得点击「发布装修配置」保存', true]]);
    check('avatar: clear → hidden; upload failure toast keeps; upload → FormData file field + headers, preview src, input cleared', true);
    // Banners: add (id 3) → 3 rows; type title via input event → state; upload image for row 3; remove row 1 → renumbered; cap 5.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await addBanner(); await settled();
    eq(await sigRows('#ctBanners > *'), [
      `<div class=banner-row>${label(1)}${title('He said "hi"')}${sub('s1')}${cover(PNG)}</div>`,
      `<div class=banner-row>${label(2)}${title('')}${sub('')}${noCover}</div>`,
      `<div class=banner-row>${label(3)}${title('')}${sub('')}${noCover}</div>`
    ]);
    await page.type('#ctBanners .banner-row:nth-child(3) .b-title', 'New title');
    await page.type('#ctBanners .banner-row:nth-child(3) .b-sub', ' sub ');
    await setFile('#ctBanners .banner-row:nth-child(3) input[type=file]', 'b3');
    await waitCalls(1); await waitToasts(1); await settled();
    assert.equal((await page.evaluate(() => window.calls[0])).file.name, 'jf-tab-b3.png');
    eq(await page.evaluate(() => window.toasts), [['Banner 图已上传，记得点击「发布装修配置」保存', true]]);
    assert.equal(await page.$eval('#ctBanners .banner-row:nth-child(3) .banner-cover', el => el.getAttribute('src')), PNG + '#up2');
    assert.equal(await page.$eval('#ctBanners .banner-row:nth-child(3) .b-title', el => el.value), 'New title');
    await page.evaluate(() => removeBanner(0)); await settled();
    eq(await page.$$eval('#ctBanners > *', ns => ns.map(n => n.querySelector('.coupon-meta').textContent + '|' + n.querySelector('.b-title').value + '|' + n.querySelector('.b-sub').value)), ['Banner #1||', 'Banner #2|New title| sub ']);
    await page.evaluate(() => { window.toasts = []; });
    for (let i = 0; i < 3; i++) await addBanner();
    await addBanner(); await settled();
    assert.equal(await page.$$eval('#ctBanners .banner-row', ns => ns.length), 5);
    eq(await page.evaluate(() => window.toasts), [['Banner 最多 5 条', false]]);
    check('banners: add → #3 row, typed fields kept after image upload re-render, upload FormData, remove renumbers, cap 5 toast', true);
    // Notices: empty toast; add → row + input cleared; cap 5; delete row.
    await page.evaluate(() => { window.toasts = []; });
    await addNotice();
    eq(await page.evaluate(() => window.toasts), [['请输入公告内容', false]]);
    await page.type('#ctText', '  hello notice  ');
    await addNotice(); await settled();
    assert.equal(await page.$eval('#ctText', el => el.value), '');
    eq(await page.$$eval('#ctNotices .notice-row span', ns => ns.map(n => n.textContent)), ['n1', '<b>x</b>', 'hello notice']);
    await page.type('#ctText', 'n4'); await addNotice();
    await page.type('#ctText', 'n5'); await addNotice(); await settled();
    await page.evaluate(() => { window.toasts = []; });
    await page.type('#ctText', 'n6'); await addNotice(); await settled();
    eq(await page.evaluate(() => window.toasts), [['公告最多 5 条', false]]);
    assert.equal(await page.$eval('#ctText', el => el.value), 'n6', 'capped add keeps text');
    await page.evaluate(() => document.querySelectorAll('#ctNotices .notice-row')[1].querySelector('button').click()); await settled();
    eq(await page.$$eval('#ctNotices .notice-row span', ns => ns.map(n => n.textContent)), ['n1', 'hello notice', 'n4', 'n5']);
    check('notices: empty toast, trimmed add clears input, cap 5 keeps text, delete row', true);
    // Publish validation: brand fields, address/phone, banner title, page title/content; confirm dismiss → no request.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await typeVal('#ctBanners .banner-row:nth-child(1) .b-title', 'B1');
    await typeVal('#ctBanners .banner-row:nth-child(3) .b-title', 'B3'); await typeVal('#ctBanners .banner-row:nth-child(4) .b-title', 'B4'); await typeVal('#ctBanners .banner-row:nth-child(5) .b-title', 'B5');
    await setVal('#brandName', '  '); await publish(); await settled();
    await lastToast(['请输入门店名称', false]);
    await setVal('#brandName', '洁丰洗衣'); await setVal('#storeAddress', ''); await publish(); await settled();
    await lastToast(['请输入门店地址', false]);
    await setVal('#storeAddress', '朝阳区望京街道xx路12号'); await setVal('#pgPpContent', ''); await publish(); await settled();
    await lastToast(['请输入隐私政策正文', false]);
    await setVal('#pgPpContent', 'PP body');
    await typeVal('#ctBanners .banner-row:nth-child(3) .b-title', '');
    await publish(); await settled();
    await lastToast(['Banner #3 缺少标题', false]);
    await typeVal('#ctBanners .banner-row:nth-child(3) .b-title', 'x'.repeat(31));
    await publish(); await settled();
    await lastToast(['Banner #3 标题过长', false]);
    await typeVal('#ctBanners .banner-row:nth-child(3) .b-title', 'B3');
    await page.evaluate(() => { window.toasts = []; }); dialogs.length = 0; plan = [{ type: 'confirm', action: 'dismiss' }];
    await publish(); await settled(); await settled();
    eq(dialogs, ['confirm: 确认发布装修配置？包含：门店信息、店铺信息、5 条 Banner、4 条公告、3 个页面内容。发布后小程序立即生效。 → dismiss']);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    check('publish validation toasts (name / address / page body / banner title missing + too long); confirm dismiss → no request', true);
    // Publish failure: array message first; network → 网络异常; success → exact body, toast v4, reload.
    await page.evaluate(() => { window.toasts = []; plan = [{ type: 'confirm', action: 'accept' }]; window.mode.pubFail = true; });
    await publish(); await waitCalls(1); await waitToasts(1); await settled();
    eq(await page.evaluate(() => window.toasts), [['第一条错误', false]]);
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.pubFail = false; window.mode.pubNetFail = true; });
    await publish(); await waitCalls(1); await waitToasts(1); await settled();
    eq(await page.evaluate(() => window.toasts), [['网络异常', false]]);
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.pubNetFail = false; });
    await publish(); await waitCalls(2); await waitToasts(1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'publish', body: {
      brand: { name: '洁丰洗衣', store: '望京店', openHours: '9:00-21:00', isOpen: false, avatar: PNG + '#up1' },
      store: { address: '朝阳区望京街道xx路12号', phone: '010-1234 5678' },
      banners: [{ id: 1, title: 'B1', subtitle: '', image: '' }, { id: 3, title: 'New title', subtitle: 'sub', image: PNG + '#up2' }, { id: 4, title: 'B3', subtitle: '', image: '' }, { id: 5, title: 'B4', subtitle: '', image: '' }, { id: 6, title: 'B5', subtitle: '', image: '' }],
      notices: [{ id: 1, text: 'n1' }, { id: 3, text: 'hello notice' }, { id: 4, text: 'n4' }, { id: 5, text: 'n5' }],
      pages: { serviceAgreement: { title: 'SA', content: 'SA body' }, privacyPolicy: { title: 'PP', content: 'PP body' }, about: { title: 'AB', content: 'AB body' } }
    } }, { kind: 'load' }]);
    eq(await page.evaluate(() => window.toasts), [['已发布 v4', true]]);
    assert.equal(await page.$eval('#ctVersion', el => el.textContent), '当前版本 v4 · 发布于 2026-12-01 08:00', 'reloaded from mock');
    check('publish failure (array message[0]) / network toasts; success → exact body, toast, reload', true);
    // Load failure / network: toast, state untouched; empty payload → placeholders.
    const rowsBefore = await page.$$eval('#ctBanners .banner-row', ns => ns.length);
    await page.evaluate(() => { window.toasts = []; window.mode.loadFail = true; });
    await page.evaluate(() => loadContent()); await waitToasts(1); await settled();
    eq(await page.evaluate(() => window.toasts), [['加载失败', false]]);
    assert.equal(await page.$$eval('#ctBanners .banner-row', ns => ns.length), rowsBefore, 'failure keeps rows');
    await page.evaluate(() => { window.toasts = []; window.mode.loadFail = false; window.mode.loadNetFail = true; });
    await page.evaluate(() => loadContent()); await waitToasts(1); await settled();
    eq(await page.evaluate(() => window.toasts), [['网络异常', false]]);
    await page.evaluate(() => { window.mode.loadNetFail = false; window.mode.loadEmpty = true; });
    await page.evaluate(() => loadContent()); await waitCalls(5); await settled();
    eq(await sigRows('#ctBanners > *'), ['<div class=coupon-meta>暂无 Banner，点击下方添加</div>']);
    eq(await sigRows('#ctNotices > *'), ['<div class=coupon-meta>暂无公告</div>']);
    assert.equal(await avatar(), '|none');
    assert.equal(await page.$eval('#ctVersion', el => el.textContent), '当前版本 v1');
    eq(await vals(), { brandName: '', brandStore: '', brandHours: '', brandIsOpen: '1', storeAddress: '', storePhone: '', pgSaTitle: '', pgSaContent: '', pgPpTitle: '', pgPpContent: '', pgAbTitle: '', pgAbContent: '' });
    check('load failure / network toasts keep state; empty payload → placeholders, avatar hidden, isOpen 1', true);
    // Screenshots: mixed state (avatar, banners with/without image, notices).
    await page.evaluate(PNG => { window.mode.loadEmpty = false; window.content.payload.banners = [{ id: 2, title: '冬季特惠', subtitle: '羽绒服清洗 8 折', image: PNG }, { id: 1, title: '', subtitle: '', image: '' }, { id: 3, title: ' 第二条 ', subtitle: '副标题', image: '' }];
      window.content.payload.notices = [{ id: 1, text: '本周日休息' }, { id: 2, text: '新店开业，全场 9 折' }]; }, PNG);
    await page.evaluate(() => loadContent()); await waitCalls(6); await settled();
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 }); await settled();
      await shot(width, '#tab-content');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
  } catch (e) { await d.exception(e); }
  return d.finish();
};

