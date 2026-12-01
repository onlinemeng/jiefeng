// Browser acceptance against the isolated in-memory --serve endpoint only.
const assert = require('node:assert/strict');
const path = require('node:path');
const puppeteer = require(require.resolve('puppeteer-core', { paths: [path.resolve(__dirname, '..'), 'C:/Users/Admin/.workbuddy/binaries/node/workspace'] }));
const target = new URL(process.argv[2] || '');
assert.ok(['127.0.0.1', 'localhost'].includes(target.hostname), 'Only a local isolated server is allowed');
async function main() {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage(); const errors = [];
  const profilePhone = '136' + String(Date.now()).slice(-8);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    await page.evaluate(() => switchTab('member'));
    await page.waitForFunction(() => Array.isArray(customerTagGroups) && memberLevels.length > 0);
    assert.equal(await page.$eval('#memberWorkspaceOnline', el => el.classList.contains('hidden')), false);
    assert.equal(await page.$('#customerContactRequestsCard'), null);
    // React tabs must drive the existing business switcher and preserve keyboard/ARIA state.
    assert.equal(await page.$$eval('#memberWorkspaceTabsMount [role="tab"]', tabs => tabs.length), 3);
    assert.equal(await page.$eval('#memberWorkspaceTabsMount [data-member-tab="online"]', el => el.getAttribute('aria-selected')), 'true');
    await page.focus('#memberWorkspaceTabsMount [data-member-tab="online"]');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => sessionStorage.getItem('jf_member_workspace') === 'offline');
    assert.equal(await page.$eval('#memberWorkspaceOffline', el => el.classList.contains('hidden')), false);
    assert.equal(await page.$eval('#memberWorkspaceTabsMount [data-member-tab="offline"]', el => el.getAttribute('aria-selected')), 'true');
    await page.click('#memberWorkspaceTabsMount [data-member-tab="rules"]');
    assert.equal(await page.$eval('#memberWorkspaceRules', el => el.classList.contains('hidden')), false);
    assert.equal(await page.$eval('#memberWorkspaceTabsMount [data-member-tab="rules"]', el => el.getAttribute('aria-selected')), 'true');
    await page.evaluate(() => switchMemberWorkspace('offline'));
    assert.equal(await page.$eval('#memberWorkspaceOffline', el => el.classList.contains('hidden')), false);
    await page.evaluate(() => showCustomerProfileForm());
    await page.type('#profileName', '会员改版验收');
    await page.type('#profilePhone', profilePhone);
    await page.type('#profileNote', '偏好工作日取衣');
    await page.click('#profileConsent');
    await page.evaluate(() => createCustomerProfile());
    await page.waitForFunction(() => document.querySelector('#profileDetailPanel h3')?.textContent.includes('会员改版验收'));
    assert.equal(await page.$$eval('.customer-profile-row', rows => rows.length), 1);
    assert.ok((await page.$eval('#profileDetailPanel', el => el.textContent)).includes('网页后台'));
    await page.waitForSelector('[data-address-add]');
    await page.click('[data-address-add]');
    await page.type('#addressContact', '地址验收联系人'); await page.type('#addressPhone', '123');
    await page.type('#addressRegion', '北京市朝阳区'); await page.type('#addressDetail', '地址验收路1号');
    await page.click('#profileAddressForm button[type="submit"]');
    assert.ok((await page.$eval('#addressFormError', el => el.textContent)).includes('11位手机号'));
    await page.$eval('#addressPhone', el => el.value = '138-0000-0011');
    await page.click('#profileAddressForm button[type="submit"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-address-row]').length === 1 && !document.querySelector('#profileAddressForm'));
    assert.ok((await page.$eval('#profileAddressBook', el => el.textContent)).includes('默认地址'));
    await page.click('[data-address-add]');
    await page.type('#addressContact', '地址验收家人'); await page.type('#addressPhone', '13800000012');
    await page.type('#addressRegion', '北京市海淀区'); await page.type('#addressDetail', '地址验收路2号');
    await page.click('#profileAddressForm button[type="submit"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-address-row]').length === 2 && !document.querySelector('#profileAddressForm'));
    await page.click('[data-address-edit="1"]');
    await page.$eval('#addressDetail', el => el.value = '地址验收更新路2号');
    await page.click('#profileAddressForm button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('#profileAddressBook')?.textContent.includes('地址验收更新路2号') && !document.querySelector('#profileAddressForm'));
    await page.click('[data-address-default="1"]');
    await page.waitForFunction(() => document.querySelector('[data-address-row="0"]')?.textContent.includes('地址验收更新路2号'));
    await page.click('[data-address-delete="0"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-address-row]').length === 1);
    assert.ok((await page.$eval('[data-address-row="0"]', el => el.textContent)).includes('默认地址'));
    assert.ok((await page.$eval('[data-address-row="0"]', el => el.textContent)).includes('地址验收路1号'));
    await page.evaluate(() => editCustomerProfile([...customerProfilesCache.keys()][0]));
    await page.$eval('#editProfileNote', el => { el.value = '已更新服务备注'; });
    await page.evaluate(() => saveCustomerProfile([...customerProfilesCache.keys()][0]));
    await page.waitForFunction(() => document.querySelector('#profileDetailPanel')?.textContent.includes('已更新服务备注'));
    await page.select('#profileStatusFilter', 'active');
    await page.waitForFunction(() => document.querySelectorAll('.customer-profile-row').length === 1);
    await page.select('#profileStatusFilter', 'disabled');
    await page.waitForFunction(() => document.querySelector('#customerProfileResults')?.textContent.includes('没有找到'));
    await page.select('#profileStatusFilter', 'active');
    await page.waitForFunction(() => document.querySelectorAll('.customer-profile-row').length === 1);
    await page.evaluate(() => loadProfileBalance([...customerProfilesCache.keys()][0]));
    await page.waitForFunction(() => document.querySelector('[data-profile-recharge]'));
    assert.ok((await page.$eval('#profileBalancePanel', el => el.textContent)).includes('不会关联或合并微信身份'));
    await page.evaluate(() => switchMemberWorkspace('rules'));
    assert.equal(await page.$eval('#memberWorkspaceRules', el => el.classList.contains('hidden')), false);
    // 数据库只读详情使用明确的浏览器响应夹具验证，不将隔离内存误称为真实用户数据。
    await page.evaluate(() => {
      switchMemberWorkspace('online'); window.directoryRealFetch = window.fetch; window.directoryQueries = []; window.directoryErrorOnce = false;
      window.fetch = (url, options) => {
        if (!String(url).includes('/staff/online-members')) return window.directoryRealFetch(url, options);
        const parsed = new URL(String(url)); window.directoryQueries.push(parsed.href);
        if (window.directoryErrorOnce) { window.directoryErrorOnce = false; return Promise.resolve(new Response(JSON.stringify({ message: '专项模拟查询失败' }), { status: 503 })); }
        const user = { id: 'fixture-user', nickname: '<线上目录验收>', phone: '13800000001', memberLevel: 2, levelName: '金卡', status: 'non_member', points: 321, createdAt: '2026-11-25T02:00:00Z' };
        const body = parsed.pathname.endsWith('/fixture-user') ? { user, summary: { balanceFen: 12345, balanceStatus: 'active', points: 321, pointsRecordCount: 8, activeStoredCardCount: 60, activeStoredBalanceFen: 23456 }, storedCards: [{ amountFen: 300000, balanceFen: 23456, status: 'active', createdAt: user.createdAt }], pointsRecords: [{ delta: 10, scene: 'order', remark: '<安全展示>', createdAt: user.createdAt }], recentOrders: [{ orderNo: 'JF-FIXTURE-ONLINE', status: 'washing', payStatus: 'paid', paidFen: 2000, createdAt: user.createdAt, serviceRecords: [] }] } : { items: [user], total: 21, page: Number(parsed.searchParams.get('page') || 1), pageSize: 20, totalPages: 2 };
        return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      };
      document.getElementById('onlineMemberQuery').value = '13800000001'; document.getElementById('onlineMemberLevel').value = '2'; document.getElementById('onlineMemberStart').value = '2026-11-01'; document.getElementById('onlineMemberEnd').value = '2026-11-30';
    });
    await page.evaluate(() => loadOnlineMembers(1));
    assert.ok((await page.$eval('#onlineMemberDirectory', el => el.textContent)).includes('<线上目录验收>'));
    assert.equal(await page.$('#onlineMemberDirectory script'), null);
    await page.evaluate(() => loadOnlineMembers(2));
    assert.ok((await page.$eval('#onlineMemberDirectory', el => el.textContent)).includes('第 2/2 页'));
    const directoryQuery = await page.evaluate(() => { const q = new URL(window.directoryQueries[0]).searchParams; return Object.fromEntries(q); });
    assert.equal(directoryQuery.level, '2'); assert.equal(directoryQuery.startAt, '2026-11-01'); assert.equal(directoryQuery.endAt, '2026-11-30');
    await page.evaluate(() => loadOnlineMemberDetail('fixture-user'));
    const detail = await page.$eval('#onlineMemberDetail', el => el.textContent);
    assert.ok(detail.includes('¥123.45')); assert.ok(detail.includes('60 张')); assert.ok(detail.includes('JF-FIXTURE-ONLINE'));
    await page.evaluate(async () => { window.directoryErrorOnce = true; await loadOnlineMembers(1); });
    assert.ok((await page.$eval('#onlineMemberDirectory', el => el.textContent)).includes('专项模拟查询失败'));
    await page.click('#onlineMemberDirectory button'); await page.waitForFunction(() => document.querySelector('#onlineMemberDirectory')?.textContent.includes('<线上目录验收>'));
    await page.evaluate(() => { window.fetch = window.directoryRealFetch; });
    // 线上四个查询面板（React member-queries）用浏览器响应夹具验证受控输入、订单号解析、结果渲染、发放清空与失败态。
    assert.equal(await page.$eval('#memberQueriesMount', el => el.nextElementSibling?.id), 'onlineMemberDirectoryCard');
    assert.deepEqual(await page.$$eval('#memberQueriesMount > .member-two-column', rows => rows.map(row => [...row.children].map(card => card.id))), [['memberCard', ''], ['', '']]);
    assert.equal(await page.$eval('#memberDays', el => el.value), '90');
    assert.equal(await page.$eval('#memberResult', el => el.textContent), '');
    assert.equal(await page.$eval('#storedResult', el => el.innerHTML), '');
    assert.equal(await page.$eval('#pointsRecordsResult', el => el.innerHTML), '');
    assert.equal(await page.$eval('#flowList', el => el.innerHTML), '');
    await page.evaluate(() => {
      window.mqRealFetch = window.fetch; window.mqCalls = []; window.mqErrorOnce = false; window.mqEmpty = false; window.mqIssued = 0;
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options = {}) => {
        const parsed = new URL(String(url)); const method = options.method || 'GET';
        if (!/\/staff\/(orders\/JF-FIXTURE-GRANT|membership\/grant|marketing\/)/.test(parsed.pathname)) return window.mqRealFetch(url, options);
        const body = options.body ? JSON.parse(options.body) : null;
        window.mqCalls.push({ path: decodeURIComponent(parsed.pathname), search: parsed.search, method, body });
        // 只让“结果接口”失败，模拟积分明细 / 流水 / 余额接口返回错误。
        if (window.mqErrorOnce && (window.mqErrorPattern || /points-records|recharges|stored-overview/).test(parsed.pathname)) { window.mqErrorOnce = false; return json({ message: '专项模拟查询失败' }, 503); }
        if (parsed.pathname.endsWith('/orders/JF-FIXTURE-GRANT')) return json({ userId: 'fixture-user' });
        if (parsed.pathname.endsWith('/membership/grant')) return json({ freePickupUntil: '2027-03-01T00:00:00Z' });
        if (parsed.pathname.endsWith('/stored-cards')) { window.mqIssued += 1; return json({ amountFen: body.amountFen }); }
        if (parsed.pathname.endsWith('/stored-overview/fixture-user')) return json({ balanceFen: window.mqEmpty ? 0 : 25000, cardCount: window.mqEmpty ? 0 : 2 + window.mqIssued, cards: window.mqEmpty ? [] : [
          { amountFen: 20000, balanceFen: 20000, status: 'active', note: '活动赠送', createdAt: '2026-11-01T08:00:00Z' },
          { amountFen: 5000, balanceFen: 5000, status: 'expired', note: '', createdAt: '2026-11-10T08:00:00Z' }
        ] });
        if (parsed.pathname.endsWith('/points/fixture-user')) return json({ points: 321 });
        if (parsed.pathname.endsWith('/points-records/fixture-user')) return json(window.mqEmpty ? [] : [
          { createdAt: '2026-11-20T08:00:00Z', scene: 'order', remark: '订单完成', delta: 10, balanceAfter: 321, orderNo: 'JF-FIXTURE-ONLINE' },
          { createdAt: '2026-11-21T09:30:00Z', scene: 'custom-scene', remark: '<b>安全</b>', delta: -5, balanceAfter: 311, orderNo: null }
        ]);
        if (parsed.pathname.endsWith('/recharges')) return json(window.mqEmpty ? [] : [
          { createdAt: '2026-11-18T10:00:00Z', amountFen: 10000, bonusFen: 500, creditFen: 10500, status: 'paid', outTradeNo: 'WX-FIXTURE-1', remark: '' },
          { createdAt: '2026-11-19T10:00:00Z', amountFen: 20000, bonusFen: 0, creditFen: 20000, status: 'pending', outTradeNo: 'WX-FIXTURE-2', remark: '待确认' }
        ]);
        return window.mqRealFetch(url, options);
      };
    });
    const mqCalls = () => page.evaluate(() => window.mqCalls.splice(0));
    const msg = () => page.$eval('#msg', el => el.textContent);
    const STORED = '#memberQueriesMount > .member-two-column:nth-child(1) > .card:nth-child(2)';
    const POINTS = '#memberQueriesMount > .member-two-column:nth-child(2) > .card:nth-child(1)';
    const FLOW = '#memberQueriesMount > .member-two-column:nth-child(2) > .card:nth-child(2)';
    // 受控输入回写经典脚本状态。
    await page.type('#memberKey', 'JF-FIXTURE-GRANT'); await page.select('#memberDays', '180');
    assert.deepEqual(await page.evaluate(() => [memberQueryView.memberKey, memberQueryView.memberDays]), ['JF-FIXTURE-GRANT', '180']);
    await page.click('#memberCard .btn-primary');
    await page.waitForFunction(() => document.querySelector('#memberResult')?.textContent.includes('有效期至 2027-03-01'));
    assert.deepEqual(await mqCalls(), [
      { path: '/api/staff/orders/JF-FIXTURE-GRANT', search: '', method: 'GET', body: null },
      { path: '/api/staff/membership/grant', search: '', method: 'POST', body: { userId: 'fixture-user', days: 180 } }
    ]);
    assert.equal(await msg(), '会员开通成功');
    await page.click('#memberKey'); await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control'); await page.keyboard.press('Backspace');
    await page.waitForFunction(() => document.querySelector('#memberKey').value === '' && memberQueryView.memberKey === '');
    await page.click('#memberCard .btn-primary');
    assert.equal(await msg(), '请输入订单号或用户ID');
    assert.deepEqual(await mqCalls(), []);
    // 储值余额：余额 / 卡数 / 卡列表，失败时结果区清空。
    await page.type('#storedKey', 'fixture-user');
    await page.click(`${STORED} > .btn-primary`);
    await page.waitForSelector('#storedResult .stored-balance');
    assert.equal(await page.$eval('#storedResult .stored-balance', el => el.textContent), '余额 ¥250.00');
    assert.equal(await page.$eval('#storedResult .coupon-meta', el => el.textContent), '有效储值卡 2 张 · 用户ID fixture-user');
    assert.deepEqual(await page.$$eval('#storedResult .stored-cards .flow-row', rows => rows.map(row => [row.className, [...row.children].map(cell => cell.textContent), [...row.children].map(cell => cell.className)])), [
      ['flow-row', ['面值 ¥200.00', '余额 ¥200.00', '有效', '活动赠送 · 2026-11-01'], ['f-amt', '', 'f-st paid', 'f-no']],
      ['flow-row', ['面值 ¥50.00', '余额 ¥50.00', 'expired', ' · 2026-11-10'], ['f-amt', '', 'f-st failed', 'f-no']]
    ]);
    assert.deepEqual(await mqCalls(), [{ path: '/api/staff/marketing/stored-overview/fixture-user', search: '', method: 'GET', body: null }]);
    // 发放：非法金额不发请求；成功后清空金额 / 备注并重查余额。
    await page.type('#storedAmount', '0'); await page.click('#memberQueriesMount .btn-gold');
    assert.equal(await msg(), '请输入有效的储值金额');
    assert.deepEqual(await mqCalls(), []);
    await page.$eval('#storedAmount', el => el.select()); await page.type('#storedAmount', '50');
    await page.type('#storedNote', '门店活动登记');
    await page.click('#memberQueriesMount .btn-gold');
    await page.waitForFunction(() => document.querySelector('#storedResult')?.textContent.includes('有效储值卡 3 张'));
    assert.equal(await page.$eval('#storedResult .stored-balance', el => el.textContent), '余额 ¥250.00');
    assert.deepEqual(await mqCalls(), [
      { path: '/api/staff/marketing/stored-cards', search: '', method: 'POST', body: { userId: 'fixture-user', amountFen: 5000, note: '门店活动登记' } },
      { path: '/api/staff/marketing/stored-overview/fixture-user', search: '', method: 'GET', body: null }
    ]);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#storedAmount').value, document.querySelector('#storedNote').value]), ['', '']);
    assert.equal(await msg(), '已发放 ¥50.00');
    // 积分明细：头部、正负分颜色、场景回退、订单号与转义。
    await page.type('#prUserKey', 'JF-FIXTURE-GRANT');
    await page.click(`${POINTS} .member-search-row .btn-primary`);
    await page.waitForSelector('#pointsRecordsResult .flow-row:nth-child(3)');
    assert.equal(await page.$eval('#pointsRecordsResult .coupon-meta', el => el.textContent), '当前积分：321 分 · 用户ID fixture-user');
    assert.deepEqual(await page.$$eval('#pointsRecordsResult .flow-row', rows => rows.map(row => [row.children[0].textContent, row.children[1].textContent, row.children[2].textContent, row.children[2].style.color, row.children[3].textContent, row.children[4]?.textContent || ''])), [
      ['2026-11-20 08:00', '消费累计 · 订单完成', '+10', 'rgb(43, 138, 62)', '余 321', '订单 JF-FIXTURE-ONLINE'],
      ['2026-11-21 09:30', 'custom-scene · <b>安全</b>', '-5', 'rgb(192, 57, 43)', '余 311', '']
    ]);
    assert.equal(await page.$('#pointsRecordsResult b'), null);
    assert.deepEqual(await mqCalls(), [
      { path: '/api/staff/orders/JF-FIXTURE-GRANT', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points/fixture-user', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points-records/fixture-user', search: '', method: 'GET', body: null }
    ]);
    // 储值流水：留空查全部；按用户 ID 筛选带 userId；赠送金只在 > 0 时显示。
    await page.click(`${FLOW} .member-search-row .btn-primary`);
    await page.waitForSelector('#flowList .flow-row:nth-child(2)');
    assert.deepEqual(await page.$$eval('#flowList .flow-row', rows => rows.map(row => [...row.children].map(cell => `${cell.textContent}|${cell.className}`))), [
      ['2026-11-18 10:00|', '实付 ¥100.00|f-amt', '赠 ¥5.00|', '入账 ¥105.00|', '已入账|f-st paid', 'WX-FIXTURE-1|f-no'],
      ['2026-11-19 10:00|', '实付 ¥200.00|f-amt', '入账 ¥200.00|', '待支付|f-st pending', 'WX-FIXTURE-2 · 待确认|f-no']
    ]);
    assert.deepEqual(await mqCalls(), [{ path: '/api/staff/marketing/recharges', search: '', method: 'GET', body: null }]);
    await page.type('#flowKey', 'fixture-user');
    await page.click(`${FLOW} .member-search-row .btn-primary`);
    await page.waitForFunction(() => window.mqCalls.length === 1);
    assert.deepEqual(await mqCalls(), [{ path: '/api/staff/marketing/recharges', search: '?userId=fixture-user', method: 'GET', body: null }]);
    // 空结果文案。
    await page.evaluate(() => { window.mqEmpty = true; });
    await page.click(`${POINTS} .member-search-row .btn-primary`);
    await page.waitForFunction(() => document.querySelector('#pointsRecordsResult')?.textContent.includes('暂无积分明细'));
    assert.equal(await page.$$eval('#pointsRecordsResult .flow-row', rows => rows.length), 0);
    await page.click(`${FLOW} .member-search-row .btn-primary`);
    await page.waitForFunction(() => document.querySelector('#flowList')?.textContent.includes('暂无储值流水'));
    await page.click(`${STORED} > .btn-primary`);
    await page.waitForFunction(() => document.querySelector('#storedResult')?.textContent.includes('暂无储值卡') && document.querySelector('#storedResult')?.textContent.includes('余额 ¥0.00'));
    assert.equal(await page.$$eval('#storedResult .flow-row', rows => rows.length), 0);
    await mqCalls();
    // 失败态：结果区清空（视图为 null）并 toast，不残留旧结果。
    for (const [target, selector, field] of [[`${POINTS} .member-search-row .btn-primary`, '#pointsRecordsResult', 'pointsResult'], [`${FLOW} .member-search-row .btn-primary`, '#flowList', 'flowResult'], [`${STORED} > .btn-primary`, '#storedResult', 'storedResult']]) {
      await page.evaluate(() => { window.mqErrorOnce = true; });
      await page.click(target);
      await page.waitForFunction((selector, field) => memberQueryView[field] === null && document.querySelector('#msg')?.textContent === '专项模拟查询失败', {}, selector, field);
      assert.equal(await page.$eval(selector, el => el.innerHTML), '');
    }
    assert.deepEqual(await mqCalls(), [
      { path: '/api/staff/orders/JF-FIXTURE-GRANT', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points/fixture-user', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points-records/fixture-user', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/recharges', search: '?userId=fixture-user', method: 'GET', body: null },
      { path: '/api/staff/marketing/stored-overview/fixture-user', search: '', method: 'GET', body: null }
    ]);
    // 受控输入在失败后仍保留；重复查询成功后恢复结果。
    await page.evaluate(() => { window.mqEmpty = false; });
    await mqCalls();
    await page.click(`${POINTS} .member-search-row .btn-primary`);
    await page.waitForSelector('#pointsRecordsResult .flow-row');
    // 积分总览接口失败同样视为失败（基线只检查明细接口，总览 503 时会把失败响应当成功结果渲染）。
    await page.evaluate(() => { window.mqErrorOnce = true; window.mqErrorPattern = /\/points\/fixture-user$/; });
    await page.click(`${POINTS} .member-search-row .btn-primary`);
    await page.waitForFunction(() => memberQueryView.pointsResult === null && document.querySelector('#msg')?.textContent === '专项模拟查询失败');
    assert.equal(await page.$eval('#pointsRecordsResult', el => el.innerHTML), '');
    assert.deepEqual(await mqCalls(), [
      { path: '/api/staff/orders/JF-FIXTURE-GRANT', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points/fixture-user', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points-records/fixture-user', search: '', method: 'GET', body: null },
      { path: '/api/staff/orders/JF-FIXTURE-GRANT', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points/fixture-user', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points-records/fixture-user', search: '', method: 'GET', body: null }
    ]);
    await page.click(`${STORED} > .btn-primary`);
    await page.waitForSelector('#storedResult .stored-balance');
    assert.equal(await page.$eval('#storedKey', el => el.value), 'fixture-user');
    await page.evaluate(() => { window.fetch = window.mqRealFetch; window.mqEmpty = false; });
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 });
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      assert.ok(dimensions.scroll <= dimensions.view + 1, `Horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
    }
    assert.deepEqual(errors, []);
    console.log('PASS: member workspaces, profile create/detail/edit, address form validation/create/edit/default/delete, online directory fixture filtering/pagination/detail/escaping/retry, online query panels (membership grant, stored balance/issue, points records, recharge flows, empty/failure states, controlled inputs), status filter, offline balance, rules, 1440px/390px responsive layout and no contact-request UI.');
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
