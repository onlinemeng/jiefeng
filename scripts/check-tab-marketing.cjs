// Browser regression for the 营销工具页签（marketing：会员日 / 发券 / 推荐有礼）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
const { open } = require('./lib/tab-diag.cjs');
module.exports = async function runTab(target) {
  const d = await open('marketing'); const { page, errors, dialogs, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG } = d;   
  const CARDS_HTML = '<div class="card"><div class="sec-title">会员日规则</div><div class="ext-row"><span style="line-height:38px">每月</span><input id="mdDay" type="number" min="1" max="28" step="1" style="max-width:90px"><span style="line-height:38px">日</span><input id="mdTitle" type="text" maxlength="30" placeholder="会员日名称"></div><label>会员日积分倍率与活动文案</label><div class="ext-row"><select id="mdMultiplier" aria-label="会员日积分倍率" style="width:165px"><option value="1">常规 1 倍（不翻倍）</option><option value="1.5">1.5 倍积分</option><option value="2" selected>2 倍积分（双倍）</option><option value="3">3 倍积分</option></select><input id="mdPoints" type="text" maxlength="100" placeholder="所有会员积分双倍"></div><label>会员日优惠券</label><input id="mdCoupon" type="text" maxlength="150" placeholder="可领1张满100减15会员日券"><label>黑金额外权益</label><input id="mdBlackGold" type="text" maxlength="150" placeholder="黑金会员额外获得1张取送券"><button class="btn-gold" type="button">保存会员日规则</button></div>'
    + '<div class="card"><div class="sec-title">发放优惠券</div><label>金额券，顾客结算时抵扣商品金额</label><input id="dcUserKey" type="text" placeholder="订单号（JF开头）或用户ID" autocomplete="off"><input id="dcTitle" type="text" placeholder="券标题，如：店庆回馈 · 满100减30" maxlength="30" autocomplete="off"><div class="ext-row"><input id="dcAmount" type="number" min="0.01" step="0.01" placeholder="面额（元）"><input id="dcThreshold" type="number" min="0" step="0.01" placeholder="门槛（元，0=无门槛）"></div><div class="ext-row"><select id="dcDays"><option value="30" selected>30 天有效</option><option value="60">60 天有效</option><option value="90">90 天有效</option></select><button class="btn-primary" type="button">发放</button></div></div>'
    + '<div class="card"><div class="sec-title">推荐有礼</div><label>生成推荐码（老用户推荐新用户下单，双方得优惠）</label><input id="referralUserKey" type="text" placeholder="订单号（JF开头）或用户ID" autocomplete="off"><button class="btn-primary" type="button">生成推荐码</button><div id="referralResult" class="coupon-meta"></div><button class="btn-line" type="button">查看推荐记录</button><div id="referralList" class="coupon-meta"></div></div>';
  const mdValues = () => page.evaluate(() => ['mdDay', 'mdTitle', 'mdMultiplier', 'mdPoints', 'mdCoupon', 'mdBlackGold'].map(id => document.getElementById(id).value));
  const click = (card, sel) => page.evaluate((c, s) => document.querySelectorAll('#tab-marketing .card')[c].querySelector(s).click(), card, sel);
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    // Fixture before switching tab (switchTab('marketing') → loadMemberDay).
    await page.evaluate(() => {
      window.toast = (message, ok) => { window.toasts.push([message, ok]); };
      window.realFetch = window.fetch; window.calls = []; window.toasts = []; window.mode = {}; window.memberDay = { day: 18, title: '会员日', pointsMultiplier: 2, pointsText: '积分双倍', couponText: '满100减15', blackGoldText: '送取送券' };
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options) => {
        const u = new URL(String(url)); const p = u.pathname; const m = options && options.method;
        if (/\/staff\/marketing\/member-day$/.test(p)) {
          if (m === 'PUT') { window.calls.push({ kind: 'md-save', body: JSON.parse(options.body) }); if (window.mode.mdSaveFail) return json({ message: ['会员日日期须在 1-28', 'x'] }, 400); window.memberDay = JSON.parse(options.body); return json(window.memberDay); }
          window.calls.push({ kind: 'md-load' }); if (window.mode.mdLoadFail) return json({ message: '会员日加载失败' }, 503); return json(window.memberDay);
        }
        if (/\/staff\/orders\/[^/]+$/.test(p)) { window.calls.push({ kind: 'order', id: decodeURIComponent(p.split('/').pop()) }); if (window.mode.orderFail) return json({ message: '订单不存在' }, 404); if (window.mode.orderOffline) return json({ userId: null }); return json({ userId: 'uid-' + decodeURIComponent(p.split('/').pop()).slice(-3) }); }
        if (/\/staff\/discounts\/grant$/.test(p)) { window.calls.push({ kind: 'grant', body: JSON.parse(options.body) }); if (window.mode.grantFail) return json({ message: ['用户不存在', 'x'] }, 404); return json({ title: JSON.parse(options.body).title }); }
        if (/\/staff\/marketing\/referral-code$/.test(p)) { window.calls.push({ kind: 'ref-code', body: JSON.parse(options.body) }); if (window.mode.refFail) return json({ message: '生成失败' }, 500); return json({ code: 'JF-REF-ABCDEFG' }); }
        const m1 = p.match(/\/staff\/marketing\/referrals\/([^/]+)$/);
        if (m1) { window.calls.push({ kind: 'ref-list', uid: decodeURIComponent(m1[1]) }); if (window.mode.refListFail) return json({ message: '查询失败' }, 503); if (window.mode.refListEmpty) return json([]); return json([{ newUserId: 'user-000123', rewardStatus: 'awarded', createdAt: '2026-11-01T00:00:00.000Z' }, { newUserId: 'user-999987', rewardStatus: 'pending', createdAt: '2026-11-20T00:00:00.000Z' }]); }
        return window.realFetch(url, options);
      };
    });
    // Tab switch → loadMemberDay fills the form.
    await page.evaluate(() => switchTab('marketing'));
    await page.waitForFunction(() => document.getElementById('mdTitle').value === '会员日'); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'md-load' }]);
    assert.deepEqual(await mdValues(), ['18', '会员日', '2', '积分双倍', '满100减15', '送取送券']);
    // Three cards are rendered by React inside #marketingMount: structure must match the pre-React markup.
    assert.equal(await sigOf('#marketingMount'), await sigOfHtml(CARDS_HTML));
    assert.equal(await page.$eval('#dcDays', el => el.value), '30');
    assert.equal(await page.evaluate(() => { const b = document.querySelectorAll('#tab-marketing .card')[0].querySelector('button'); return b.className + '|' + b.textContent; }), 'btn-gold|保存会员日规则');
    check('structure (3 cards), switchTab loads member day into form, dcDays default 30', true);
    // Member day save: PUT body trimmed, success toast; failure toast message[0]; load failure toast.
    await page.$eval('#mdDay', el => { el.value = '26'; }); await page.$eval('#mdTitle', el => { el.value = '  黑金日  ' }); await page.select('#mdMultiplier', '3'); await page.$eval('#mdPoints', el => { el.value = '' });
    await click(0, '.btn-gold'); await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.calls[1]), { kind: 'md-save', body: { day: 26, title: '黑金日', pointsMultiplier: 3, pointsText: '', couponText: '满100减15', blackGoldText: '送取送券' } });
    eq(await page.evaluate(() => window.toasts), [['会员日规则已保存', true]]);
    await page.evaluate(() => { window.mode.mdSaveFail = true; window.toasts = []; });
    await click(0, '.btn-gold'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['会员日日期须在 1-28', false]]);
    assert.deepEqual(await mdValues(), ['26', '  黑金日  ', '3', '', '满100减15', '送取送券']);
    await page.evaluate(() => { window.mode.mdSaveFail = false; window.mode.mdLoadFail = true; window.toasts = []; loadMemberDay(); });
    await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['会员日加载失败', false]]);
    assert.deepEqual(await mdValues(), ['26', '  黑金日  ', '3', '', '满100减15', '送取送券'], 'failed load keeps current values');
    await page.evaluate(() => { window.mode.mdLoadFail = false; loadMemberDay(); });
    await page.waitForFunction(() => document.getElementById('mdDay').value === '26' && document.getElementById('mdTitle').value === '黑金日');
    check('member day: save PUT body (trimmed, Number), success/failure toasts, load failure keeps values, reload refills', true);
    // Discount grant: 3 validation toasts, no requests.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await click(1, '.btn-primary'); await page.$eval('#dcUserKey', el => { el.value = 'JF-2026-001'; });
    await click(1, '.btn-primary'); await page.$eval('#dcTitle', el => { el.value = ' 店庆回馈 ' }); await page.$eval('#dcAmount', el => { el.value = '-5'; });
    await click(1, '.btn-primary'); await settled();
    eq(await page.evaluate(() => window.toasts), [['请输入订单号或用户ID', false], ['请输入券标题', false], ['请输入正确面额', false]]);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    // Order key → resolveUserId via GET order; threshold empty → 0; days 30; success clears 3 fields.
    await page.$eval('#dcAmount', el => { el.value = '30' }); await page.$eval('#dcThreshold', el => { el.value = '' });
    await click(1, '.btn-primary'); await page.waitForFunction(() => window.calls.length === 2); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'order', id: 'JF-2026-001' }, { kind: 'grant', body: { userId: 'uid-001', title: '店庆回馈', amountFen: 3000, thresholdFen: 0, validDays: 30 } }]);
    eq(await page.evaluate(() => window.toasts.at(-1)), ['已发放：店庆回馈', true]);
    eq(await page.evaluate(() => ['dcUserKey', 'dcTitle', 'dcAmount', 'dcThreshold', 'dcDays'].map(id => document.getElementById(id).value)), ['JF-2026-001', '', '', '', '30']);
    // Plain user id → no order lookup; days 90; threshold set; failure toast message[0]; offline order → resolve error toast.
    await page.$eval('#dcUserKey', el => { el.value = 'user-abc' }); await page.$eval('#dcTitle', el => { el.value = '满200减40' }); await page.$eval('#dcAmount', el => { el.value = '40' }); await page.$eval('#dcThreshold', el => { el.value = '200' }); await page.select('#dcDays', '90');
    await page.evaluate(() => { window.calls = []; window.toasts = []; window.mode.grantFail = true; });
    await click(1, '.btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'grant', body: { userId: 'user-abc', title: '满200减40', amountFen: 4000, thresholdFen: 20000, validDays: 90 } }]);
    eq(await page.evaluate(() => window.toasts), [['用户不存在', false]]);
    assert.equal(await page.$eval('#dcTitle', el => el.value), '满200减40', 'failure keeps fields');
    await page.evaluate(() => { window.mode.grantFail = false; window.mode.orderFail = true; window.toasts = []; window.calls = []; });
    await page.$eval('#dcUserKey', el => { el.value = 'JF-NOPE' }); await click(1, '.btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'order', id: 'JF-NOPE' }]);
    eq(await page.evaluate(() => window.toasts), [['订单不存在', false]]);
    await page.evaluate(() => { window.mode.orderFail = false; window.mode.orderOffline = true; window.toasts = []; });
    await click(1, '.btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['该订单关联的是独立线下顾客档案，不支持微信用户权益操作', false]]);
    await page.evaluate(() => { window.mode.orderOffline = false; });
    check('discount: 3 validation toasts, order key → resolveUserId, body (fen/threshold 0/days), success clears 3 fields, plain uid, failure toasts', true);
    // Referral code: empty toast; order key → POST {userId}; result markup; failure keeps previous; resolve error.
    await page.evaluate(() => { window.calls = []; window.toasts = []; });
    await click(2, '.btn-primary');
    eq(await page.evaluate(() => window.toasts), [['请输入订单号或用户ID', false]]);
    await page.$eval('#referralUserKey', el => { el.value = 'JF-2026-002' });
    await click(2, '.btn-primary'); await page.waitForFunction(() => document.getElementById('referralResult').textContent.includes('JF-REF-ABCDEFG')); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'order', id: 'JF-2026-002' }, { kind: 'ref-code', body: { userId: 'uid-002' } }]);
    // 内联 style 经 CSSOM 序列化后写法不同（#16283F → rgb(22, 40, 63)），比结构 + 计算样式。
    assert.equal(await page.$eval('#referralResult', el => el.innerHTML.replace(/ style="[^"]*"/, '')), '推荐码：<b>JF-REF-ABCDEFG</b><br>分享给好友，好友下单后双方得优惠');
    eq(await page.$eval('#referralResult b', el => { const s = getComputedStyle(el); return [s.fontSize, s.color, s.letterSpacing, s.fontWeight]; }), ['24px', 'rgb(22, 40, 63)', '2px', '700']);
    await page.evaluate(() => { window.mode.refFail = true; window.toasts = []; window.calls = []; });
    await click(2, '.btn-primary'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['生成失败', false]]);
    assert.ok((await page.$eval('#referralResult', el => el.innerHTML)).includes('JF-REF-ABCDEFG'));
    await page.evaluate(() => { window.mode.refFail = false; window.mode.orderFail = true; window.toasts = []; });
    await click(2, '.btn-primary'); await page.waitForFunction(() => window.toasts.length === 1);
    eq(await page.evaluate(() => window.toasts), [['订单不存在', false]]);
    await page.evaluate(() => { window.mode.orderFail = false; });
    check('referral code: empty toast, order key → POST userId, result markup, failure keeps result, resolve error toast', true);
    // Referral list: plain uid → GET list; markup lines; empty; failure toast keeps previous.
    await page.$eval('#referralUserKey', el => { el.value = 'user-abc' }); await page.evaluate(() => { window.toasts = []; window.calls = []; });
    await click(2, '.btn-line'); await page.waitForFunction(() => document.getElementById('referralList').textContent.includes('000123')); await settled();
    eq(await page.evaluate(() => window.calls), [{ kind: 'ref-list', uid: 'user-abc' }]);
    assert.equal(await page.$eval('#referralList', el => el.innerHTML), '推荐 000123 · 已奖励 · 2026-11-01<br>推荐 999987 · 待奖励 · 2026-11-20');
    await page.evaluate(() => { window.mode.refListEmpty = true; });
    await click(2, '.btn-line'); await page.waitForFunction(() => document.getElementById('referralList').textContent === '暂无推荐记录');
    await page.evaluate(() => { window.mode.refListEmpty = false; window.mode.refListFail = true; window.toasts = []; });
    await click(2, '.btn-line'); await page.waitForFunction(() => window.toasts.length === 1); await settled();
    eq(await page.evaluate(() => window.toasts), [['查询失败', false]]);
    assert.equal(await page.$eval('#referralList', el => el.textContent), '暂无推荐记录');
    await page.evaluate(() => { window.mode.refListFail = false; });
    await click(2, '.btn-line'); await page.waitForFunction(() => document.getElementById('referralList').textContent.includes('999987'));
    await click(2, '.btn-primary'); await page.waitForFunction(() => document.getElementById('referralResult').textContent.includes('JF-REF-ABCDEFG'));
    await settled();
    check('referral list: lines markup, empty text, failure keeps previous', true);
    // Screenshots + overflow.
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 }); await settled();
      await shot(width, '#tab-marketing');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
  } catch (e) { await d.exception(e); }
  return d.finish();
};

