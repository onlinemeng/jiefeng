// Browser regression for the 外部平台券页签（ext）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
const { open } = require('./lib/tab-diag.cjs');
module.exports = async function runTab(target) {
  const d = await open('ext'); const { page, errors, dialogs, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG, setDialogPlan, clearDialogs } = d;
  // 对话框计划经 dialog-driver 下发：setDialogPlan([{ action: 'accept'|'dismiss', text }])；dialogs 记录 "confirm|prompt: 文案 → action(text)"。
  const CARDS_HTML = '<div class="card" id="extCard"><label>外部平台券（顾客出示美团/抖音券码，登记后请去平台商户端核销）</label><div class="ext-row"><select id="extPlatform"><option value="meituan">美团</option><option value="douyin">抖音</option></select><input id="extCode" type="text" placeholder="平台券码" autocomplete="off"></div><div class="ext-row"><input id="extPackageName" type="text" maxLength="100" placeholder="套餐名称，如：羽绒服3件套"><input id="extAmount" type="number" min="0" step="0.01" placeholder="套餐金额（元）" aria-label="套餐金额"></div><div class="ext-row"><select id="extStatusFilter" aria-label="券状态筛选"><option value="">待核销 / 异常</option><option value="verified">已核销</option><option value="rejected">已拒绝</option><option value="all">全部状态</option></select><select id="extPlatformFilter" aria-label="平台筛选"><option value="">全部平台</option><option value="meituan">美团</option><option value="douyin">抖音</option></select><button type="button" class="mini-btn">导出 CSV</button></div><button class="btn-primary" type="button">登记券码</button><button class="btn-line" type="button">查看登记记录</button></div><div class="card hidden" id="extListCard"><div id="extList"></div></div>';
  const listHidden = () => page.$eval('#extListCard', el => el.classList.contains('hidden'));
  const rowsSig = () => page.$$eval('#extList .ext-item', ns => ns.map(n => n.innerHTML.replace(/ onclick="[^"]*"/g, '').replace(/ type="button"/g, '')));
  const ops = () => page.$$eval('#extList .ext-ops button', ns => ns.map(n => n.className + '|' + n.textContent));
  const click = (sel) => page.evaluate(s => document.querySelector(s).click(), sel);
  const clickOps = (row, i) => page.evaluate((r, k) => document.querySelectorAll('#extList .ext-item')[r].querySelectorAll('.ext-ops button')[k].click(), row, i);
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    await page.evaluate(() => {
      window.toast = (message, ok) => { window.toasts.push([message, ok]); };
      window.realFetch = window.fetch; window.calls = []; window.toasts = []; window.mode = {};
      window.ext = [
        { id: 'e1', platformText: '美团', codeMasked: 'MT-***-123', status: 'pending', statusText: '待核销', createdAt: '2026-11-28T09:30:00.000Z', orderId: '', exceptionReason: '' },
        { id: 'e2', platformText: '抖音', codeMasked: 'DY-***-456', status: 'exception', statusText: '异常', createdAt: '2026-11-29T10:00:00.000Z', orderId: '', exceptionReason: '平台券码无法识别' },
        { id: 'e3', platformText: '美团', codeMasked: 'MT-***-789', status: 'verified', statusText: '已核销', createdAt: '2026-11-30T08:15:00.000Z', orderId: 'JF-2026-100', exceptionReason: '' }
      ];
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options) => {
        const u = new URL(String(url)); const p = u.pathname; const m = options && options.method;
        if (/\/staff\/external-coupons$/.test(p)) {
          if (m === 'POST') { const b = JSON.parse(options.body); window.calls.push({ kind: 'register', body: b }); if (window.mode.registerFail) return json({ message: ['券码已登记', 'x'] }, 409); const it = { id: 'e' + (window.ext.length + 1), platformText: b.platform === 'meituan' ? '美团' : '抖音', codeMasked: b.code.slice(0, 2) + '-***-' + b.code.slice(-3), status: 'pending', statusText: '待核销', createdAt: '2026-12-01T00:00:00.000Z', orderId: '', exceptionReason: '' }; window.ext.unshift(it); return json({ platformText: it.platformText, codeMasked: it.codeMasked }); }
          window.calls.push({ kind: 'list' }); if (window.mode.netFail) return Promise.reject(new Error('boom')); if (window.mode.listFail) return json({ message: '查询失败' }, 503); if (window.mode.listEmpty) return json([]); return json(window.ext);
        }
        let m1 = p.match(/\/staff\/external-coupons\/([^/]+)\/verify$/);
        if (m1) { const b = JSON.parse(options.body); window.calls.push({ kind: 'verify', id: decodeURIComponent(m1[1]), body: b }); if (window.mode.verifyFail) return json({ message: '状态已变化' }, 409); const it = window.ext.find(x => x.id === decodeURIComponent(m1[1])); it.status = b.result; it.statusText = b.result === 'verified' ? '已核销' : '已拒绝'; it.orderId = b.orderId || ''; return json({ statusText: it.statusText }); }
        m1 = p.match(/\/staff\/external-coupons\/([^/]+)\/exception$/);
        if (m1) { const b = JSON.parse(options.body); window.calls.push({ kind: 'exception', id: decodeURIComponent(m1[1]), body: b }); if (window.mode.exceptionFail) return json({ message: '标记失败' }, 500); const it = window.ext.find(x => x.id === decodeURIComponent(m1[1])); it.status = 'exception'; it.statusText = '异常'; it.exceptionReason = b.reason; return json({ ok: true }); }
        m1 = p.match(/\/staff\/external-coupons\/([^/]+)\/reopen$/);
        if (m1) { window.calls.push({ kind: 'reopen', id: decodeURIComponent(m1[1]), body: JSON.parse(options.body) }); if (window.mode.reopenFail) return json({ message: '重开失败' }, 500); const it = window.ext.find(x => x.id === decodeURIComponent(m1[1])); it.status = 'pending'; it.statusText = '待核销'; it.exceptionReason = ''; return json({ ok: true }); }
        return window.realFetch(url, options);
      };
    });
    // Initial structure: list card hidden, list empty.
    assert.equal(await listHidden(), true); assert.equal(await page.$eval('#extList', el => el.innerHTML), '');
    // Rendered by React inside #extMount: structure must match the pre-React markup.
    assert.equal(await sigOf('#extMount'), await sigOfHtml(CARDS_HTML));
    // Open list → GET → rows markup.
    await page.evaluate(() => switchTab('ext'));
    await click('#extCard .btn-line');
    await page.waitForFunction(() => document.querySelectorAll('#extList .ext-item').length === 3); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'list' }]);
    assert.equal(await listHidden(), false);
    assert.deepEqual(await rowsSig(), [
      '<div class="ext-head"><b>美团</b> MT-***-123<span class="status status-active">待核销</span></div><div class="coupon-meta">套餐 未填写 · ¥0.00 · 登记 2026-11-28 09:30</div><div class="ext-ops"><button class="mini-btn ok">已核销</button><button class="mini-btn">拒绝</button><button class="mini-btn warn">异常</button></div>',
      '<div class="ext-head"><b>抖音</b> DY-***-456<span class="status status-used">异常</span></div><div class="coupon-meta">套餐 未填写 · ¥0.00 · 登记 2026-11-29 10:00 · 原因：平台券码无法识别</div><div class="ext-ops"><button class="mini-btn">纠正回待核销</button></div>',
      '<div class="ext-head"><b>美团</b> MT-***-789<span class="status status-used">已核销</span></div><div class="coupon-meta">套餐 未填写 · ¥0.00 · 登记 2026-11-30 08:15 · 关联订单 JF-2026-100</div>'
    ]);
    check('initial structure, 查看登记记录 → GET + card visible, row markup (status class / meta parts / ops per status)', true);
    // Collapse → hidden without request; reopen → GET again.
    await page.evaluate(() => { window.calls = []; });
    await click('#extCard .btn-line'); assert.equal(await listHidden(), true);
    await click('#extCard .btn-line');
    await page.waitForFunction(() => window.calls.length === 1); await settled();
    assert.equal(await listHidden(), false);
    assert.equal(await page.$$eval('#extList .ext-item', ns => ns.length), 3);
    check('collapse hides without request; reopen reloads', true);
    // Register: empty toast; success toast + clears code + reloads because list open; failure keeps code; douyin platform.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await click('#extCard .btn-primary'); await settled();
    eq(await page.evaluate(() => window.toasts), [['请输入平台券码', false]]);
    await page.$eval('#extCode', el => { el.value = '  MT-NEW-777  ' });
    await page.evaluate(() => { window.mode.registerFail = true; });
    await click('#extCard .btn-primary'); await page.waitForFunction(() => window.toasts.length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'register', body: { platform: 'meituan', code: 'MT-NEW-777' } }]);
    eq(await page.evaluate(() => window.toasts[1]), ['券码已登记', false]);
    assert.equal(await page.$eval('#extCode', el => el.value), '  MT-NEW-777  ');
    await page.evaluate(() => { window.mode.registerFail = false; window.calls = []; window.toasts = []; });
    await page.select('#extPlatform', 'douyin');
    await click('#extCard .btn-primary');
    await page.waitForFunction(() => document.querySelectorAll('#extList .ext-item').length === 4); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'register', body: { platform: 'douyin', code: 'MT-NEW-777' } }, { kind: 'list' }]);
    eq(await page.evaluate(() => window.toasts), [['已登记：抖音 MT-***-777，请去平台商户端核销', true]]);
    assert.equal(await page.$eval('#extCode', el => el.value), '');
    assert.equal(await page.$eval('#extPlatform', el => el.value), 'douyin');
    // With list collapsed, success does not reload.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await click('#extCard .btn-line'); assert.equal(await listHidden(), true);
    await page.$eval('#extCode', el => { el.value = 'DY-888' });
    await click('#extCard .btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'register', body: { platform: 'douyin', code: 'DY-888' } }]);
    assert.equal(await listHidden(), true);
    check('register: validation toast, body (platform/trimmed code), failure keeps code, success toast + clears + reloads only when list open', true);
    // verifyExt verified: confirm dismiss → nothing; confirm accept + prompt dismiss → no orderId; prompt '' → no orderId; prompt ' JF-9 ' → trimmed.
    await click('#extCard .btn-line');
    await page.waitForFunction(() => document.querySelectorAll('#extList .ext-item').length === 5);
    const rowOf = id => page.evaluate(i => window.ext.findIndex(x => x.id === i), id);
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); await setDialogPlan([{ type: 'confirm', action: 'dismiss' }]); clearDialogs();
    await clickOps(await rowOf('e1'), 0); await settled(); await settled();
    assert.deepEqual(dialogs, ['confirm: 请确认已在美团/抖音商户端完成核销。是否关联洗护订单？ → dismiss']);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    await setDialogPlan([{ type: 'confirm', action: 'accept' }, { type: 'prompt', action: 'dismiss' }]); clearDialogs();
    await page.evaluate(() => { window.mode.verifyFail = true; });
    await clickOps(await rowOf('e1'), 0); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    assert.deepEqual(dialogs, ['confirm: 请确认已在美团/抖音商户端完成核销。是否关联洗护订单？ → accept', 'prompt: 关联的洗护订单号（可留空） → dismiss']);
    eq(await page.evaluate(() => window.calls), [{ kind: 'verify', id: 'e1', body: { result: 'verified' } }]);
    eq(await page.evaluate(() => window.toasts), [['状态已变化', false]]);
    await setDialogPlan([{ type: 'confirm', action: 'accept' }, { type: 'prompt', action: 'accept', text: '   ' }]); clearDialogs();
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.verifyFail = false; });
    await clickOps(await rowOf('e1'), 0);
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'verify', id: 'e1', body: { result: 'verified' } }, { kind: 'list' }]);
    eq(await page.evaluate(() => window.toasts), [['已标记：已核销', true]]);
    assert.equal(await page.$eval('#extList .ext-item:nth-child(' + (await rowOf('e1') + 1) + ') .ext-head .status', el => el.className + '|' + el.textContent), 'status status-used|已核销');
    assert.equal(await page.$$eval('#extList .ext-item:nth-child(' + (await rowOf('e1') + 1) + ') .ext-ops', ns => ns.length), 0, 'verified row has no ops');
    await setDialogPlan([{ type: 'confirm', action: 'accept' }, { type: 'prompt', action: 'accept', text: ' JF-2026-9 ' }]); clearDialogs();
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await clickOps(await rowOf('e' + (await page.evaluate(() => window.ext.length))), 0);
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    const lastVerify = await page.evaluate(() => window.calls[0]);
    assert.equal(lastVerify.kind, 'verify'); assert.equal(lastVerify.body.result, 'verified'); assert.equal(lastVerify.body.orderId, 'JF-2026-9');
    check('verify verified: confirm dismiss/prompt dismiss paths, failure toast, success reloads + status, trimmed orderId sent', true);
    // verifyExt rejected: confirm dismiss → nothing; accept → POST; toast + reload.
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); await setDialogPlan([{ type: 'confirm', action: 'dismiss' }]); clearDialogs();
    await clickOps(await rowOf('e4'), 1); await settled(); await settled();
    assert.deepEqual(dialogs, ['confirm: 确认拒绝该券？（如平台验券失败/券已使用） → dismiss']);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    await setDialogPlan([{ type: 'confirm', action: 'accept' }]);
    await clickOps(await rowOf('e4'), 1);
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'verify', id: 'e4', body: { result: 'rejected' } }, { kind: 'list' }]);
    eq(await page.evaluate(() => window.toasts), [['已标记：已拒绝', true]]);
    assert.equal(await page.$eval('#extList .ext-item:nth-child(' + (await rowOf('e4') + 1) + ') .ext-head .status', el => el.className + '|' + el.textContent), 'status status-used|已拒绝');
    check('verify rejected: confirm dismiss → nothing; accept → POST, toast, reload, status', true);
    // Register one more (list open → auto reload) so a pending row exists for the exception step.
    await page.$eval('#extCode', el => { el.value = 'DY-777' }); await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await click('#extCard .btn-primary'); await page.waitForFunction(() => window.calls.length === 2); await settled();
    // exceptionExt: prompt dismiss / empty → nothing; reason trimmed → POST; toast; reload; failure toast.
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); await setDialogPlan([{ type: 'prompt', action: 'dismiss' }]); clearDialogs();
    await clickOps(await rowOf('e6'), 2); await settled(); await settled();
    assert.deepEqual(dialogs, ['prompt: 异常原因（如：平台券码无法识别） → dismiss']);
    await setDialogPlan([{ type: 'prompt', action: 'accept', text: '   ' }]);
    await clickOps(await rowOf('e6'), 2); await settled(); await settled();
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    await setDialogPlan([{ type: 'prompt', action: 'accept', text: ' 系统识别失败 ' }]);
    await page.evaluate(() => { window.mode.exceptionFail = true; });
    await clickOps(await rowOf('e6'), 2); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'exception', id: 'e6', body: { reason: '系统识别失败' } }]);
    eq(await page.evaluate(() => window.toasts), [['标记失败', false]]);
    await setDialogPlan([{ type: 'prompt', action: 'accept', text: ' 系统识别失败 ' }]);
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.exceptionFail = false; });
    await clickOps(await rowOf('e6'), 2);
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.toasts), [['已标记异常', true]]);
    const e4sig = (await rowsSig())[await rowOf('e6')];
    assert.ok(e4sig.includes('<span class="status status-used">异常</span>') && e4sig.includes(' · 原因：系统识别失败</div>') && e4sig.includes('<button class="mini-btn">纠正回待核销</button>'), e4sig);
    check('exception: prompt dismiss/blank → nothing; trimmed reason → POST; failure toast; success toast + reload + reason shown', true);
    // reopenExt: no confirm; POST {} → toast + reload; failure toast.
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.reopenFail = true; }); clearDialogs();
    await clickOps(await rowOf('e2'), 0); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'reopen', id: 'e2', body: {} }]);
    eq(await page.evaluate(() => window.toasts), [['重开失败', false]]);
    assert.equal(await page.$eval('#extList .ext-item:nth-child(' + (await rowOf('e2') + 1) + ') .ext-head .status', el => el.textContent), '异常');
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.reopenFail = false; });
    await clickOps(await rowOf('e2'), 0);
    await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.toasts), [['已纠正回待核销', true]]);
    assert.deepEqual(dialogs, []);
    assert.equal(await page.$eval('#extList .ext-item:nth-child(' + (await rowOf('e2') + 1) + ') .ext-head .status', el => el.className + '|' + el.textContent), 'status status-active|待核销');
    assert.equal((await ops()).filter(x => x.endsWith('|纠正回待核销')).length, 1, 'only the e6 exception row keeps 纠正回待核销');
    // List failure: toast; open list keeps content; empty list markup.
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.listFail = true; });
    await click('#extCard .btn-line'); await click('#extCard .btn-line'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['查询失败', false]]);
    assert.equal(await listHidden(), true, 'failed open keeps card hidden');
    await page.evaluate(() => { window.mode.listFail = false; window.mode.netFail = true; window.toasts = []; });
    await click('#extCard .btn-line'); await page.waitForFunction(() => window.toasts.length === 1);
    eq(await page.evaluate(() => window.toasts), [['网络异常', false]]);
    await page.evaluate(() => { window.mode.netFail = false; window.mode.listEmpty = true; });
    await click('#extCard .btn-line');
    await page.waitForFunction(() => document.getElementById('extList').textContent === '暂无登记记录');
    assert.equal(await page.$eval('#extList', el => el.innerHTML), '<div class="coupon-meta">暂无登记记录</div>');
    check('reopen: no confirm, POST {}, failure/success toasts + reload; list failure/network toasts keep card hidden; empty markup', true);
    // Screenshots + overflow (list with rows).
    await page.evaluate(() => { window.mode.listEmpty = false; });
    await page.evaluate(() => loadExtList());
    await page.waitForFunction(() => document.querySelectorAll('#extList .ext-item').length > 0); await settled();
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 }); await settled();
      await shot(width, '#tab-ext');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
  } catch (e) { await d.exception(e); }
  return d.finish();
};

