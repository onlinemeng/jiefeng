// Browser regression for the 团购券核销页签（redeem）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
const { open } = require('./lib/tab-diag.cjs');
module.exports = async function runTab(target) {
  const d = await open('redeem'); const { page, errors, dialogs, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG, setDialogPlan, clearDialogs } = d;// Structural signature: tag + sorted attributes (inline on* handlers excluded — React uses delegation; type=button excluded — React adds it, no <form> here) + non-whitespace text.
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    await page.waitForFunction(() => !document.getElementById('tab-redeem').classList.contains('hidden'));
    await settled();
    // Init focus: landing on redeem focuses #code (classic did it synchronously in init).
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'code');
    const CARDS_HTML = '<div class="card" id="workCard"><label>券码 / 二维码（扫码枪扫顾客小程序二维码，或手输券码 JF-Q-XXXXXXXX）</label><input id="code" type="text" placeholder="扫码枪录入或手输券码" autocomplete="off"><button class="btn-primary" type="button">查询券</button></div><div class="card hidden" id="couponCard"><div class="coupon-name" id="cName"></div><div class="coupon-meta" id="cMeta"></div><div id="cStatus"></div><button class="btn-gold hidden" id="redeemBtn" type="button">确认核销</button><button class="btn-line" type="button">返回重新输入</button></div>';
    // React renders the two cards inside #redeemMount (mount container is not part of the contract): structure must match the pre-React markup.
    assert.equal(await sigOf('#redeemMount'), await sigOfHtml(CARDS_HTML));
    assert.equal(await page.$eval('#redeemBtn', el => el.id), 'redeemBtn');
    check('initial structure (work card / hidden coupon card), init focus on #code', true);
    // Fixture.
    await page.evaluate(() => {
      window.toast = (message, ok) => { window.toasts.push([message, ok]); };
      window.realFetch = window.fetch; window.calls = []; window.toasts = []; window.mode = {};
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.coupons = {
        'JF-Q-1': { code: 'JF-Q-1', name: '床品四件套 <团购>', pieces: 3, validTo: '2027-01-31', purchasedAt: '2026-11-01T08:00:00.000Z', status: 'active', usedAt: null },
        'JF-Q-2': { code: 'JF-Q-2', name: '已用券', pieces: 1, validTo: '2026-12-31', purchasedAt: '', status: 'used', usedAt: '2026-11-20T06:30:00.000Z' },
        QRX: { code: 'JF-Q-9', name: '二维码券', pieces: 2, validTo: '2027-02-28', purchasedAt: '2026-11-10T08:00:00.000Z', status: 'active', usedAt: null }
      };
      window.fetch = (url, options) => {
        const u = new URL(String(url)); const p = u.pathname; const m = options && options.method;
        if (/\/staff\/coupons\/lookup-qr$/.test(p)) { window.calls.push({ kind: 'lookup-qr', body: JSON.parse(options.body) }); if (window.mode.lookupFail) return json({ message: '二维码已失效' }, 410); return json(window.coupons.QRX); }
        if (/\/staff\/coupons\/redeem-qr$/.test(p)) { window.calls.push({ kind: 'redeem-qr', body: JSON.parse(options.body) }); if (window.mode.redeemFail) return json({ message: '核销失败：券状态已变化' }, 409); if (window.mode.hold) return new Promise(resolve => { window.release = () => resolve(json({ ok: true, name: '二维码券' })); }); return json({ ok: true, name: '二维码券' }); }
        const m1 = p.match(/\/staff\/coupons\/([^/]+)\/redeem$/);
        if (m1) { window.calls.push({ kind: 'redeem', code: decodeURIComponent(m1[1]), method: m }); if (window.mode.redeemFail) return json({ message: '核销失败：券状态已变化' }, 409); return json({ ok: true, name: window.coupons[decodeURIComponent(m1[1])].name }); }
        const m2 = p.match(/\/staff\/coupons\/([^/]+)$/);
        if (m2) { window.calls.push({ kind: 'lookup', code: decodeURIComponent(m2[1]), method: m || 'GET' }); if (window.mode.netFail) return Promise.reject(new Error('boom')); if (window.mode.lookupFail) return json({ message: '券不存在或不可用' }, 404); return json(window.coupons[decodeURIComponent(m2[1])] || { code: m2[1], name: '未知', pieces: 0, validTo: '', purchasedAt: '', status: 'active' }); }
        return window.realFetch(url, options);
      };
    });
    // Empty lookup → toast, no request.
    await page.click('#workCard .btn-primary'); await settled();
    eq(await page.evaluate(() => window.toasts), [['请扫码或输入券码', false]]);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    // Code path lookup via button.
    await page.type('#code', 'JF-Q-1'); await page.click('#workCard .btn-primary');
    await page.waitForFunction(() => !document.getElementById('couponCard').classList.contains('hidden')); await settled();
    eq(await page.evaluate(() => window.calls.at(-1)), { kind: 'lookup', code: 'JF-Q-1', method: 'GET' });
    assert.equal(await page.$eval('#cName', el => el.textContent), '床品四件套 <团购>');
    assert.equal(await page.$eval('#cMeta', el => el.innerHTML), '券号：JF-Q-1<br>套餐：3 件<br>有效期至：2027-01-31<br>购买时间：2026-11-01');
    assert.equal(await page.$eval('#cStatus', el => el.innerHTML), '<span class="status status-active">可使用</span>');
    assert.equal(await page.$eval('#redeemBtn', el => el.classList.contains('hidden') + '|' + el.textContent), 'false|确认核销');
    assert.equal(await page.evaluate(() => currentCode + '|' + currentPayload), 'JF-Q-1|');
    check('empty input toast; code lookup: request, card visible, name escaped, meta <br>, status, button', true);
    // QR path via Enter key.
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JFQ1.abc-def'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('cName').textContent === '二维码券'); await settled();
    eq(await page.evaluate(() => window.calls.at(-1)), { kind: 'lookup-qr', body: { payload: 'JFQ1.abc-def' } });
    assert.equal(await page.$eval('#cMeta', el => el.innerHTML), '券号：JF-Q-9<br>套餐：2 件<br>有效期至：2027-02-28<br>购买时间：2026-11-10');
    assert.equal(await page.evaluate(() => currentCode + '|' + currentPayload), 'JF-Q-9|JFQ1.abc-def');
    check('QR payload via Enter key → POST lookup-qr, card updated, payload remembered', true);
    // Used coupon: button hidden, used status + usedAt.
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JF-Q-2'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('cName').textContent === '已用券'); await settled();
    assert.equal(await page.$eval('#cStatus', el => el.innerHTML), '<span class="status status-used">已核销/不可用</span><div class="coupon-meta">核销于 2026-11-20 06:30</div>');
    assert.equal(await page.$eval('#redeemBtn', el => el.classList.contains('hidden')), true);
    assert.equal(await page.$eval('#cMeta', el => el.innerHTML), '券号：JF-Q-2<br>套餐：1 件<br>有效期至：2026-12-31<br>购买时间：');
    check('used coupon: status-used + usedAt, redeem button hidden, empty purchasedAt', true);
    // Lookup failure keeps previous card; network failure toast.
    await page.evaluate(() => { window.mode.lookupFail = true; window.toasts = []; });
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JF-Q-3'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['券不存在或不可用', false]]);
    assert.equal(await page.$eval('#cName', el => el.textContent), '已用券');
    assert.equal(await page.evaluate(() => currentCode), 'JF-Q-2');
    await page.evaluate(() => { window.mode.lookupFail = false; window.mode.netFail = true; window.toasts = []; });
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JF-Q-4'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.toasts.length === 1);
    eq(await page.evaluate(() => window.toasts), [['网络异常', false]]);
    await page.evaluate(() => { window.mode.netFail = false; });
    // QR lookup failure.
    await page.evaluate(() => { window.mode.lookupFail = true; window.toasts = []; });
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JFQ1.dead'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.toasts.length === 1);
    eq(await page.evaluate(() => window.toasts), [['二维码已失效', false]]);
    await page.evaluate(() => { window.mode.lookupFail = false; });
    // 返回重新输入 → card hidden, state cleared, code input untouched.
    await page.click('#couponCard .btn-line');
    assert.equal(await page.$eval('#couponCard', el => el.classList.contains('hidden')), true);
    assert.equal(await page.evaluate(() => currentCode + '|' + currentPayload), '|');
    assert.equal(await page.$eval('#code', el => el.value), 'JFQ1.dead');
    check('lookup failures keep previous card + toast; network error toast; 返回重新输入 hides card and clears state', true);
    // Redeem cancel → no request; busy guard blocks re-entry while confirm is open and while request is in flight; accept → POST by code, toast, card hidden, input cleared + focused.
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JF-Q-1'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('cName').textContent === '床品四件套 <团购>'); await settled();
    await page.evaluate(() => { window.calls = []; window.toasts = []; }); clearDialogs(); await setDialogPlan([{ action: 'hold' }]);
    await page.click('#redeemBtn');
    await page.waitForSelector('#jfDialogRoot .jf-dialog');
    await page.evaluate(() => { redeem(); redeem(); }); // 确认框开启期间重复触发不得排队第二个确认框
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('jfDialogRoot').hidden && !redeemBusy); await settled();
    assert.deepEqual(dialogs, ['confirm: 确认核销该券？核销后不可恢复。 → hold']);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    await page.click('#redeemBtn');
    await page.waitForFunction(() => document.getElementById('couponCard').classList.contains('hidden')); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'redeem', code: 'JF-Q-1', method: 'POST' }]);
    eq(await page.evaluate(() => window.toasts), [['核销成功：床品四件套 <团购>', true]]);
    assert.equal(await page.$eval('#code', el => el.value), '');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'code');
    assert.equal(await page.evaluate(() => currentCode + '|' + currentPayload), '|');
    check('redeem: cancel + busy guard while confirm open send nothing; accept → POST /redeem, success toast, card hidden, input cleared + refocused', true);
    // QR redeem path; failure toast keeps card; in-flight hold ignores duplicate redeem().
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JFQ1.abc-def'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('cName').textContent === '二维码券'); await settled();
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.redeemFail = true; });
    await page.click('#redeemBtn');
    await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'redeem-qr', body: { payload: 'JFQ1.abc-def' } }]);
    eq(await page.evaluate(() => window.toasts), [['核销失败：券状态已变化', false]]);
    assert.equal(await page.$eval('#couponCard', el => el.classList.contains('hidden')), false);
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.redeemFail = false; window.mode.hold = true; });
    await page.click('#redeemBtn');
    await page.waitForFunction(() => window.calls.length === 1);
    await page.evaluate(() => redeem()); // 请求飞行期间重复调用不发第二次请求
    assert.equal(await page.evaluate(() => window.calls.length), 1);
    assert.equal(await page.$eval('#couponCard', el => el.classList.contains('hidden')), false);
    await page.evaluate(() => window.release());
    await page.waitForFunction(() => document.getElementById('couponCard').classList.contains('hidden')); await settled();
    eq(await page.evaluate(() => window.toasts), [['核销成功：二维码券', true]]);
    await page.evaluate(() => { window.mode.hold = false; });
    check('QR redeem → POST redeem-qr with payload; failure toast keeps card; success hides card', true);
    // Screenshots + overflow (active coupon).
    await page.$eval('#code', el => { el.value = ''; }); await page.type('#code', 'JF-Q-1'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('couponCard').classList.contains('hidden')); await settled();
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 }); await settled();
      await shot(width, '#tab-redeem');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
    // Stored-key reload: init → showWork runs before React mounts (no #code yet) — must not throw, and React focuses #code after mount.
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('#code');
    await new Promise(r => setTimeout(r, 300));
        await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'code');
    assert.equal(await page.$eval('#couponCard', el => el.classList.contains('hidden')), true);
    check('reload with stored key: no throw in init, #code focused after React mount, coupon card hidden', true);
  } catch (e) { await d.exception(e); }
  return d.finish();
};

