// Browser regression for the 店员管理页签（team）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
const { open } = require('./lib/tab-diag.cjs');
module.exports = async function runTab(target) {
  const d = await open('team'); const { page, errors, dialogs, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG } = d;   let dismissNext = false; 
  page.on('dialog', async d => { dialogs.push(d.message()); try { if (dismissNext) await d.dismiss(); else await d.accept(); } catch {} });
  const CARDS_HTML = '<div class="card"><label>授权店员（顾客需先登录过一次小程序；可用其订单号定位用户）</label><input id="teamKey" type="text" placeholder="订单号（JF开头）或用户ID" autocomplete="off"><div class="ext-row"><input id="teamName" type="text" placeholder="店员姓名，如：小张" maxlength="20" autocomplete="off"><button class="btn-primary" type="button">授权</button></div><div class="coupon-meta">授权后，店员在小程序「我的」页会看到「店员工作台」入口；重复授权 = 改名/恢复在职。</div></div>'
    + '<div class="card"><label>店员名单</label><div id="teamList"><div class="coupon-meta">加载中…</div></div></div>';
  const rowsSig = () => page.$$eval('#teamList .notice-row', ns => ns.map(n => n.innerHTML.replace(/ style="[^"]*"/g, '').replace(/ type="button"/g, '')));
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    // Fixture before switching tab (switchTab('team') → loadTeam).
    await page.evaluate(() => {
      window.toast = (message, ok) => { window.toasts.push([message, ok]); };
      window.realFetch = window.fetch; window.calls = []; window.toasts = []; window.mode = {};
      window.team = [{ id: 's1', name: '小张', userId: 'uid-100', status: 'active' }, { id: 's2', name: '李四', userId: 'uid-200', status: 'disabled' }];
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options) => {
        const u = new URL(String(url)); const p = u.pathname; const m = options && options.method;
        if (/\/staff\/team$/.test(p)) {
          if (m === 'POST') { const b = JSON.parse(options.body); window.calls.push({ kind: 'grant', body: b }); if (window.mode.grantFail) return json({ message: ['用户不存在', 'x'] }, 404); const hit = window.team.find(t => t.userId === b.userId); if (hit) hit.name = b.name, hit.status = 'active'; else window.team.push({ id: 's' + (window.team.length + 1), name: b.name, userId: b.userId, status: 'active' }); return json({ name: b.name }); }
          window.calls.push({ kind: 'load' }); if (window.mode.netFail) return Promise.reject(new Error('boom')); if (window.mode.loadFail) return json({ message: '无权限' }, 403); if (window.mode.empty) return json([]); return json(window.team);
        }
        const m1 = p.match(/\/staff\/team\/([^/]+)\/status$/);
        if (m1) { const b = JSON.parse(options.body); window.calls.push({ kind: 'toggle', id: decodeURIComponent(m1[1]), body: b }); if (window.mode.toggleFail) return json({ message: '操作失败' }, 500); if (window.mode.toggleNetFail) return Promise.reject(new Error('boom')); window.team.find(t => t.id === decodeURIComponent(m1[1])).status = b.status; return json({ ok: true }); }
        if (/\/staff\/orders\/[^/]+$/.test(p)) { window.calls.push({ kind: 'order', id: decodeURIComponent(p.split('/').pop()) }); if (window.mode.orderFail) return json({ message: '订单不存在' }, 404); return json({ userId: 'uid-' + decodeURIComponent(p.split('/').pop()).slice(-3) }); }
        return window.realFetch(url, options);
      };
    });
    assert.equal(await page.$eval('#teamList', el => el.innerHTML), '<div class="coupon-meta">加载中…</div>');
    // Rendered by React inside #teamMount: structure must match the pre-React markup.
    assert.equal(await sigOf('#teamMount'), await sigOfHtml(CARDS_HTML));
    await page.evaluate(() => switchTab('team'));
    await page.waitForFunction(() => document.querySelectorAll('#teamList .notice-row').length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'load' }]);
    assert.deepEqual(await rowsSig(), [
      '<span><b>小张</b> <span class="coupon-meta">（uid-100）</span></span><span class="status status-active">在职</span><button class="mini-btn warn">停用</button>',
      '<span><b>李四</b> <span class="coupon-meta">（uid-200）</span></span><span class="status status-used">已停用</span><button class="mini-btn ok">恢复</button>'
    ]);
    eq(await page.$$eval('#teamList .notice-row > span:nth-of-type(2)', ns => ns.map(n => n.style.marginTop)), ['0px', '0px']);
    check('structure (2 cards), initial 加载中…, switchTab loads list: row markup / status class / button class+text', true);
    // Toggle: confirm text, dismiss → nothing; accept → POST, toast, reload; failure toasts keep list.
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); dialogs.length = 0; dismissNext = true;
    await page.click('#teamList .notice-row:nth-child(1) .mini-btn'); await settled(); await settled();
    assert.deepEqual(dialogs, ['确认停用店员「小张」？停用后其立即无法使用店员工作台。']);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    dismissNext = false;
    await page.click('#teamList .notice-row:nth-child(1) .mini-btn');
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'toggle', id: 's1', body: { status: 'disabled' } }, { kind: 'load' }]);
    eq(await page.evaluate(() => window.toasts), [['已停用：小张', true]]);
    assert.deepEqual(await rowsSig(), [
      '<span><b>小张</b> <span class="coupon-meta">（uid-100）</span></span><span class="status status-used">已停用</span><button class="mini-btn ok">恢复</button>',
      '<span><b>李四</b> <span class="coupon-meta">（uid-200）</span></span><span class="status status-used">已停用</span><button class="mini-btn ok">恢复</button>'
    ]);
    dialogs.length = 0;
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.toggleFail = true; });
    await page.click('#teamList .notice-row:nth-child(2) .mini-btn');
    await page.waitForFunction(() => window.toasts.length === 1); await settled();
    assert.deepEqual(dialogs, ['确认恢复店员「李四」？']);
    eq(await page.evaluate(() => window.calls), [{ kind: 'toggle', id: 's2', body: { status: 'active' } }]);
    eq(await page.evaluate(() => window.toasts), [['操作失败', false]]);
    assert.equal(await page.$$eval('#teamList .notice-row .status-used', ns => ns.length), 2, 'failure keeps list');
    await page.evaluate(() => { window.mode.toggleFail = false; window.mode.toggleNetFail = true; window.toasts = []; window.calls = []; });
    await page.click('#teamList .notice-row:nth-child(2) .mini-btn');
    await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['网络异常', false]]);
    await page.evaluate(() => { window.mode.toggleNetFail = false; });
    check('toggle: confirm text (停用/恢复), dismiss sends nothing, accept → POST + toast + reload, failure/network toasts keep list', true);
    // Grant: 2 validation toasts; order key → resolveUserId; POST body; success clears both + reloads; failure toasts.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await page.click('#tab-team .card .btn-primary');
    await page.$eval('#teamKey', el => { el.value = 'JF-2026-007' });
    await page.click('#tab-team .card .btn-primary'); await settled();
    eq(await page.evaluate(() => window.toasts), [['请输入订单号或用户ID', false], ['请输入店员姓名', false]]);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    await page.$eval('#teamName', el => { el.value = '  王五  ' });
    await page.evaluate(() => { window.mode.grantFail = true; window.toasts = []; });
    await page.click('#tab-team .card .btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'order', id: 'JF-2026-007' }, { kind: 'grant', body: { userId: 'uid-007', name: '王五' } }]);
    eq(await page.evaluate(() => window.toasts), [['用户不存在', false]]);
    assert.equal(await page.$eval('#teamName', el => el.value), '  王五  ', 'failure keeps fields');
    await page.evaluate(() => { window.mode.grantFail = false; window.toasts = []; window.calls = []; });
    await page.click('#tab-team .card .btn-primary');
    await page.waitForFunction(() => document.querySelectorAll('#teamList .notice-row').length === 3); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'order', id: 'JF-2026-007' }, { kind: 'grant', body: { userId: 'uid-007', name: '王五' } }, { kind: 'load' }]);
    eq(await page.evaluate(() => window.toasts), [['已授权店员：王五', true]]);
    eq(await page.evaluate(() => ['#teamKey', '#teamName'].map(s => document.querySelector(s).value)), ['', '']);
    assert.equal(await page.$eval('#teamList .notice-row:nth-child(3)', el => el.textContent), '王五 （uid-007）在职停用');
    // Plain uid (no order lookup) + re-grant existing member renames / reactivates; resolve error toast.
    await page.$eval('#teamKey', el => { el.value = 'uid-200' }); await page.$eval('#teamName', el => { el.value = '李四丰' }); await page.evaluate(() => { window.calls = []; });
    await page.click('#tab-team .card .btn-primary');
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'grant', body: { userId: 'uid-200', name: '李四丰' } }, { kind: 'load' }]);
    assert.equal(await page.$eval('#teamList .notice-row:nth-child(2)', el => el.textContent), '李四丰 （uid-200）在职停用');
    await page.evaluate(() => { window.mode.orderFail = true; window.toasts = []; window.calls = []; });
    await page.$eval('#teamKey', el => { el.value = 'JF-NOPE' }); await page.$eval('#teamName', el => { el.value = '赵六' });
    await page.click('#tab-team .card .btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'order', id: 'JF-NOPE' }]);
    eq(await page.evaluate(() => window.toasts), [['订单不存在', false]]);
    await page.evaluate(() => { window.mode.orderFail = false; });
    check('grant: 2 validation toasts, order key → resolveUserId, POST body trimmed, failure keeps fields, success clears + reloads, plain uid, re-grant renames/reactivates, resolve error', true);
    // Load: empty / failure keeps list / network error keeps list.
    await page.evaluate(() => { window.mode.empty = true; window.toasts = []; loadTeam(); });
    await page.waitForFunction(() => document.getElementById('teamList').textContent === '暂无店员，请在上方授权');
    assert.equal(await page.$eval('#teamList', el => el.innerHTML), '<div class="coupon-meta">暂无店员，请在上方授权</div>');
    await page.evaluate(() => { window.mode.empty = false; window.mode.loadFail = true; window.toasts = []; loadTeam(); });
    await page.waitForFunction(() => window.toasts.length === 1);
    eq(await page.evaluate(() => window.toasts), [['无权限', false]]);
    assert.equal(await page.$eval('#teamList', el => el.textContent), '暂无店员，请在上方授权');
    await page.evaluate(() => { window.mode.loadFail = false; window.mode.netFail = true; window.toasts = []; loadTeam(); });
    await page.waitForFunction(() => window.toasts.length === 1);
    eq(await page.evaluate(() => window.toasts), [['网络异常', false]]);
    await page.evaluate(() => { window.mode.netFail = false; loadTeam(); });
    await page.waitForFunction(() => document.querySelectorAll('#teamList .notice-row').length === 3);
    check('load: empty markup, failure / network toasts keep list', true);
    // Screenshots + overflow.
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 }); await settled();
      await shot(width, '#tab-team');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
  } catch (e) { await d.exception(e); }
  return d.finish();
};

