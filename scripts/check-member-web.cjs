// Browser acceptance against the isolated in-memory --serve endpoint only.
const assert = require('node:assert/strict');
const path = require('node:path');
const { driveDialogs } = require('./lib/dialog-driver.cjs');
const puppeteer = require(require.resolve('puppeteer-core', { paths: [path.resolve(__dirname, '..'), 'C:/Users/Admin/.workbuddy/binaries/node/workspace'] }));
const target = new URL(process.argv[2] || '');
assert.ok(['127.0.0.1', 'localhost'].includes(target.hostname), 'Only a local isolated server is allowed');
async function main() {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage(); const errors = [];
  const profilePhone = '136' + String(Date.now()).slice(-8);
  page.on('pageerror', error => errors.push(error.message));
  const { dialogs, setDialogPlan, clear: clearDialogs } = driveDialogs(page, { defaultPromptText: '' }); // 确认框默认接受；输入框默认清空（= 不修改名称/颜色）
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    assert.equal(await page.$eval('.tab-btn[data-tab="member"] span', el => el.textContent), '用户');
    await page.evaluate(() => switchTab('member'));
    await page.waitForFunction(() => Array.isArray(customerTagGroups) && memberLevels.length > 0);
    assert.equal(await page.$eval('#tab-member .page-head h2', el => el.textContent), '用户中心');
    assert.deepEqual(await page.$$eval('#memberWorkspaceTabsMount [role="tab"] b', nodes => nodes.map(n => n.textContent)), ['线上微信用户', '线下门店用户', '会员与积分规则']);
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
    // 切入线下门店用户工作区默认自动加载全部已建档用户（无需先手输 2 个字符）。
    await page.waitForFunction(() => profilesView.phase === 'ready' && document.querySelectorAll('#customerProfileResults .customer-profile-row').length >= 2);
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
    // 验证分群胶囊筛选（普通用户 segment=regular）与一键“权益/储值”回填。
    await page.click('[data-online-segment="regular"]');
    await page.waitForFunction(() => onlineDirectoryView.segment === 'regular' && onlineDirectoryView.phase === 'ready' && window.directoryQueries.some(u => u.includes('segment=regular')));
    assert.ok((await page.$eval('#onlineMemberDirectory .user-identity-badge', el => el.textContent)).includes('正式会员'));
    await page.evaluate(() => prefillOnlineUserOps('fixture-user'));
    assert.equal(await page.$eval('#memberKey', el => el.value), 'fixture-user');
    await page.evaluate(() => publishMemberQuery({ memberKey: '', storedKey: '', prUserKey: '', flowKey: '' }));
    await page.evaluate(() => { window.fetch = window.directoryRealFetch; });
    // 线上四个查询面板（React member-queries）用浏览器响应夹具验证受控输入、订单号解析、结果渲染、发放清空与失败态。
    assert.equal(await page.$eval('#onlineMemberDirectoryCard', el => el.nextElementSibling?.id), 'memberQueriesMount');
    assert.equal(await page.$eval('#memberQueriesMount', el => el.nextElementSibling?.id), 'onlineBalanceLedgerCard');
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
        if (parsed.pathname.endsWith('/points/add')) return json({ id: body.userId, points: 351 });
        if (parsed.pathname.endsWith('/points/redeem')) return json({ id: body.userId, points: 331 });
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
    // 发放：非法金额不发请求；确认框开启期间防重入（取消后释放）；成功后清空金额 / 备注并重查余额。
    await page.type('#storedAmount', '0'); await page.click('#memberQueriesMount .btn-gold');
    assert.equal(await msg(), '请输入有效的储值金额');
    assert.deepEqual(await mqCalls(), []);
    await page.$eval('#storedAmount', el => el.select()); await page.type('#storedAmount', '50');
    await page.type('#storedNote', '门店活动登记');
    clearDialogs(); await setDialogPlan([{ action: 'hold' }]);
    await page.click('#memberQueriesMount .btn-gold');
    await page.waitForSelector('#jfDialogRoot .jf-dialog');
    await page.evaluate(() => { issueStored(); issueStored(); }); // 确认框开启期间连点不得排队第二个确认框
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('jfDialogRoot').hidden && !storedIssueBusy);
    assert.deepEqual(dialogs, ['confirm: 确认为该会员发放 ¥50.00 储值卡？ → hold']);
    assert.deepEqual(await mqCalls(), []);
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
    // 积分手工发放与兑换扣减（防重入 + 成功后重查明细 + 清空数量与备注）。
    await mqCalls();
    await page.type('#prAdjustPoints', '30');
    await page.type('#prAdjustRemark', '活动补发');
    clearDialogs(); await setDialogPlan([{ action: 'hold' }]);
    await page.click('#prAdjustSubmit');
    await page.waitForSelector('#jfDialogRoot .jf-dialog');
    await page.evaluate(() => { submitPointsAdjust(); submitPointsAdjust(); });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('jfDialogRoot').hidden && !pointsAdjustBusy);
    assert.deepEqual(await mqCalls(), []);
    await page.click('#prAdjustSubmit');
    await page.waitForFunction(() => document.getElementById('prAdjustPoints').value === '' && document.querySelector('#pointsRecordsResult .flow-row'));
    assert.deepEqual((await mqCalls()).slice(0, 2), [
      { path: '/api/staff/orders/JF-FIXTURE-GRANT', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points/add', search: '', method: 'POST', body: { userId: 'fixture-user', points: 30, remark: '活动补发' } },
    ]);
    await page.evaluate(() => { window.fetch = window.mqRealFetch; window.mqEmpty = false; });
    // 规则工作区（React member-rules）用浏览器响应夹具验证等级配置、积分规则与客群标签。
    await page.click('#memberWorkspaceTabsMount [data-member-tab="rules"]');
    assert.equal(await page.$eval('#memberWorkspaceRules', el => el.classList.contains('hidden')), false);
    await page.waitForSelector('#levelConfig .level-config');
    await page.evaluate(() => {
      window.rwRealFetch = window.fetch; window.rwCalls = []; window.rwErrorOnce = false;
      window.rwLevels = [
        { code: 'normal', name: '普通会员', spendThresholdFen: 0, rechargeThresholdFen: 0, pointsMultiplier: 1, freePickup: '', priority: '标准工期', birthday: '生日月双倍积分', concierge: false },
        { code: 'gold', name: '金卡', spendThresholdFen: 150000, rechargeThresholdFen: 150000, pointsMultiplier: 1.5, freePickup: '满79元免取送费', priority: '48小时优先', birthday: '50元券', concierge: true }
      ];
      window.rwRule = { yuanFen: 1000, points: 10 };
      window.rwTags = [
        { id: 'g1', name: '旺季 <快衣>', status: 'active', tags: [{ id: 't1', name: '加急', color: '#C0392B', status: 'active' }, { id: 't2', name: '停用标', color: '#888888', status: 'disabled' }] },
        { id: 'g2', name: '历史组', status: 'disabled', tags: [] }
      ];
      const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
      window.fetch = (url, options = {}) => {
        const parsed = new URL(String(url)); const method = options.method || 'GET'; const p = parsed.pathname;
        if (!/\/api\/staff\/(member-levels|marketing\/points-rule|customer-tags)/.test(p)) return window.rwRealFetch(url, options);
        const body = options.body ? JSON.parse(options.body) : null;
        window.rwCalls.push({ path: p, search: parsed.search, method, body });
        if (window.rwErrorOnce) { window.rwErrorOnce = false; return json({ message: '专项模拟规则失败' }, 503); }
        if (p.endsWith('/member-levels')) { if (method === 'PUT') window.rwLevels = body.levels; return json(window.rwLevels); }
        if (p.endsWith('/points-rule')) { if (method === 'POST') window.rwRule = { yuanFen: body.yuanFen, points: body.points }; return json(window.rwRule); }
        if (p.endsWith('/customer-tags')) return json(window.rwTags);
        if (p.endsWith('/groups')) { window.rwTags.push({ id: 'g3', name: body.name, status: 'active', tags: [] }); return json(window.rwTags[window.rwTags.length - 1]); }
        const group = window.rwTags.find(g => p.includes(`/groups/${g.id}`));
        if (/\/groups\/[^/]+$/.test(p)) { group.status = body.status; return json(group); }
        if (/\/tags$/.test(p)) { group.tags.push({ id: `t${group.tags.length + 1}-${group.id}`, name: body.name, color: body.color, status: 'active' }); return json(group); }
        const tag = window.rwTags.flatMap(g => g.tags).find(t => p.endsWith(`/${t.id}`));
        if (tag) { Object.assign(tag, body); return json(tag); }
        return window.rwRealFetch(url, options);
      };
      loadMemberLevels(); loadPointsRule(); loadCustomerTags();
    });
    await page.waitForFunction(() => document.querySelectorAll('#levelConfig .level-config').length === 2 && document.querySelectorAll('#customerTagGroups .customer-tag-group').length === 2 && document.querySelector('#pointsRuleNow')?.textContent.includes('每消费 10 元'));
    const rwCalls = () => page.evaluate(() => window.rwCalls.splice(0));
    const rulesType = async (selector, text) => { await page.$eval(selector, el => el.select()); await page.type(selector, text); };
    const POINTS_RULE = '#memberRulesMount > .member-two-column > .card:nth-child(2)';
    assert.deepEqual(await page.$$eval('#memberRulesMount > *', nodes => nodes.map(node => node.className + (node.id ? '#' + node.id : ''))), ['member-two-column', 'card#customerTagsCard']);
    assert.deepEqual(await page.$$eval('#levelConfig .level-config', rows => rows.map(row => [...row.querySelectorAll('input')].map(input => [input.dataset.level, input.dataset.key, input.type, input.dataset.money || '', input.value, input.type === 'checkbox' ? input.checked : '']))), [
      [['0', 'spendThresholdFen', 'number', '1', '0', ''], ['0', 'rechargeThresholdFen', 'number', '1', '0', ''], ['0', 'pointsMultiplier', 'number', '', '1', ''], ['0', 'freePickup', 'text', '', '', ''], ['0', 'priority', 'text', '', '标准工期', ''], ['0', 'birthday', 'text', '', '生日月双倍积分', ''], ['0', 'concierge', 'checkbox', '', 'on', false]],
      [['1', 'spendThresholdFen', 'number', '1', '1500', ''], ['1', 'rechargeThresholdFen', 'number', '1', '1500', ''], ['1', 'pointsMultiplier', 'number', '', '1.5', ''], ['1', 'freePickup', 'text', '', '满79元免取送费', ''], ['1', 'priority', 'text', '', '48小时优先', ''], ['1', 'birthday', 'text', '', '50元券', ''], ['1', 'concierge', 'checkbox', '', 'on', true]]
    ]);
    assert.deepEqual(await page.$$eval('#levelPointsTable tr', rows => rows.map(row => [...row.children].map(cell => cell.textContent))), [['等级', '基础积分', '倍率'], ['普通会员', '按上方消费金额规则', '1倍'], ['金卡', '按上方消费金额规则', '1.5倍']]);
    assert.equal(await page.$eval('#pointsRuleNow', el => el.textContent), '当前规则：每消费 10 元 = 10 积分（不足一档的部分不计）');
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#prYuan').value, document.querySelector('#prPoints').value]), ['10', '10']);
    assert.deepEqual(await page.$$eval('#customerTagGroups .customer-tag-group strong', nodes => nodes.map(node => node.textContent)), ['旺季 <快衣>', '历史组（已停用）']);
    assert.equal(await page.$('#customerTagGroups 快衣'), null);
    assert.equal(await page.$eval('#customerTagGroups .customer-tag-group:nth-child(1) .ext-row button:nth-of-type(1)', el => el.disabled), false);
    assert.equal(await page.$eval('#customerTagGroups .customer-tag-group:nth-child(2) .ext-row button:nth-of-type(1)', el => el.disabled), true);
    assert.equal(await page.$eval('#customerTagGroups .customer-tag-group:nth-child(2) .ext-row button:nth-of-type(2)', el => el.textContent), '启用分组');
    assert.deepEqual(await page.$$eval('#customerTagGroups .customer-tag-group:nth-child(1) .ext-row:nth-child(2) button', nodes => nodes.map(node => [node.textContent, node.style.color, node.style.borderColor])), [['加急', 'rgb(192, 57, 43)', 'rgb(192, 57, 43)'], ['停用标（停用）', 'rgb(136, 136, 136)', 'rgb(136, 136, 136)']]);
    assert.equal(await page.$eval('#customerTagGroups .customer-tag-group:nth-child(2) .ext-row:nth-child(2)', el => el.textContent), '暂无标签');
    assert.deepEqual(await page.$$eval('#profileTagFilter option', nodes => nodes.map(node => node.textContent)), ['全部标签', '旺季 <快衣> · 加急']);
    assert.deepEqual(await rwCalls(), [
      { path: '/api/staff/member-levels', search: '', method: 'GET', body: null },
      { path: '/api/staff/marketing/points-rule', search: '', method: 'GET', body: null },
      { path: '/api/staff/customer-tags', search: '?includeDisabled=true', method: 'GET', body: null }
    ]);
    // 等级配置：受控编辑记录在 levelEdits，保存时按原规则换算（元→分、倍率转数字、文本 trim、勾选布尔），其余字段原样回传。
    await rulesType('#levelConfig [data-level="1"][data-key="spendThresholdFen"]', '1200');
    await rulesType('#levelConfig [data-level="1"][data-key="freePickup"]', ' 每月2次 ');
    await page.click('#levelConfig [data-level="0"][data-key="concierge"]');
    await page.waitForFunction(() => document.querySelector('#levelConfig [data-level="0"][data-key="concierge"]').checked && document.querySelector('#levelConfig [data-level="1"][data-key="spendThresholdFen"]').value === '1200');
    assert.deepEqual(await page.evaluate(() => rulesView.levelEdits), { '1:spendThresholdFen': '1200', '1:freePickup': ' 每月2次 ', '0:concierge': true });
    await page.click('#memberRulesMount .btn-gold');
    await page.waitForFunction(() => document.querySelector('#msg')?.textContent === '会员配置已保存，小程序同步生效' && document.querySelector('#levelConfig [data-level="1"][data-key="spendThresholdFen"]').value === '1200');
    const levelSave = (await rwCalls()).filter(call => call.method === 'PUT');
    assert.equal(levelSave.length, 1);
    assert.deepEqual(levelSave[0], { path: '/api/staff/member-levels', search: '', method: 'PUT', body: { levels: [
      { code: 'normal', name: '普通会员', spendThresholdFen: 0, rechargeThresholdFen: 0, pointsMultiplier: 1, freePickup: '', priority: '标准工期', birthday: '生日月双倍积分', concierge: true },
      { code: 'gold', name: '金卡', spendThresholdFen: 120000, rechargeThresholdFen: 150000, pointsMultiplier: 1.5, freePickup: '每月2次', priority: '48小时优先', birthday: '50元券', concierge: true }
    ] } });
    await page.waitForFunction(() => document.querySelector('#levelConfig [data-level="1"][data-key="freePickup"]').value === '每月2次');
    assert.deepEqual(await page.evaluate(() => rulesView.levelEdits), {});
    await rwCalls();
    // 等级加载失败：只显示错误文案，倍率表保留旧值；恢复后表单回来。
    await page.evaluate(async () => { window.rwErrorOnce = true; await loadMemberLevels(); });
    assert.equal(await page.$eval('#levelConfig', el => el.textContent), '专项模拟规则失败');
    assert.equal(await page.$$eval('#levelConfig input', nodes => nodes.length), 0);
    assert.equal(await page.$$eval('#levelPointsTable tr', rows => rows.length), 3);
    await page.evaluate(() => loadMemberLevels());
    await page.waitForSelector('#levelConfig .level-config:nth-child(2)');
    assert.deepEqual(await rwCalls(), ['GET', 'GET'].map(method => ({ path: '/api/staff/member-levels', search: '', method, body: null })));
    // 积分规则：非正整数不发请求；保存经 confirm，元→分提交；加载失败保留已填值。
    await rulesType('#prYuan', '1.5'); await page.click(`${POINTS_RULE} .btn-primary`);
    assert.equal(await msg(), '消费金额需为正整数（元）');
    await rulesType('#prYuan', '20'); await rulesType('#prPoints', '0'); await page.click(`${POINTS_RULE} .btn-primary`);
    assert.equal(await msg(), '积分需为正整数');
    assert.deepEqual(await rwCalls(), []);
    await rulesType('#prPoints', '25'); await page.click(`${POINTS_RULE} .btn-primary`);
    await page.waitForFunction(() => document.querySelector('#pointsRuleNow')?.textContent === '当前规则：每消费 20 元 = 25 积分（不足一档的部分不计）');
    assert.deepEqual(await rwCalls(), [
      { path: '/api/staff/marketing/points-rule', search: '', method: 'POST', body: { yuanFen: 2000, points: 25 } },
      { path: '/api/staff/marketing/points-rule', search: '', method: 'GET', body: null }
    ]);
    assert.equal(await msg(), '积分规则已保存');
    await page.evaluate(async () => { window.rwErrorOnce = true; await loadPointsRule(); });
    assert.equal(await page.$eval('#pointsRuleNow', el => el.textContent), '积分规则加载失败');
    assert.equal(await page.$eval('#prYuan', el => el.value), '20');
    await rwCalls();
    // 客群标签：空名称不发请求；新增后清空输入；停用分组经 confirm；标签编辑经 prompt/confirm；筛选下拉同步。
    await page.click('#customerTagsCard .member-search-row .btn-primary');
    assert.equal(await msg(), '请输入标签组名称');
    assert.deepEqual(await rwCalls(), []);
    await page.type('#tagGroupName', '新组');
    await page.click('#customerTagsCard .member-search-row .btn-primary');
    await page.waitForFunction(() => [...document.querySelectorAll('#customerTagGroups .customer-tag-group strong')].map(node => node.textContent).join('|') === '旺季 <快衣>|历史组（已停用）|新组');
    assert.equal(await page.$eval('#tagGroupName', el => el.value), '');
    assert.deepEqual(await rwCalls(), [
      { path: '/api/staff/customer-tags/groups', search: '', method: 'POST', body: { name: '新组' } },
      { path: '/api/staff/customer-tags', search: '?includeDisabled=true', method: 'GET', body: null }
    ]);
    assert.equal(await msg(), '标签组已创建');
    const GROUP1 = '#customerTagGroups .customer-tag-group:nth-child(1)';
    await page.click(`${GROUP1} .ext-row button:nth-of-type(1)`);
    assert.deepEqual(await rwCalls(), []);
    await page.click(`${GROUP1} .ext-row:nth-child(2) button:nth-of-type(1)`);
    await page.waitForFunction(() => document.querySelector('#customerTagGroups .customer-tag-group:nth-child(1) .ext-row:nth-child(2) button:nth-of-type(1)')?.textContent === '加急（停用）');
    // prompt 被自动接受返回空串（= 名称 / 颜色不修改），confirm 接受 → 状态翻转。
    assert.deepEqual((await rwCalls()).filter(call => call.method === 'PATCH'), [{ path: '/api/staff/customer-tags/t1', search: '', method: 'PATCH', body: { status: 'disabled' } }]);
    await page.click(`${GROUP1} .ext-row button:nth-of-type(2)`);
    await page.waitForFunction(() => document.querySelector('#customerTagGroups .customer-tag-group:nth-child(1) strong')?.textContent === '旺季 <快衣>（已停用）');
    assert.equal(await page.$eval(`${GROUP1} .ext-row button:nth-of-type(1)`, el => el.disabled), true);
    assert.deepEqual(await page.$$eval('#profileTagFilter option', nodes => nodes.map(node => node.textContent)), ['全部标签']);
    assert.deepEqual(await rwCalls(), [
      { path: '/api/staff/customer-tags/groups/g1', search: '', method: 'PATCH', body: { status: 'disabled' } },
      { path: '/api/staff/customer-tags', search: '?includeDisabled=true', method: 'GET', body: null }
    ]);
    assert.equal(await msg(), '分组状态已更新');
    // 标签加载失败：只显示错误文案；恢复后列表回来。
    await page.evaluate(async () => { window.rwErrorOnce = true; await loadCustomerTags(); });
    assert.equal(await page.$eval('#customerTagGroups', el => el.textContent), '专项模拟规则失败');
    assert.equal(await page.$$eval('#customerTagGroups .customer-tag-group', nodes => nodes.length), 0);
    await page.evaluate(() => loadCustomerTags());
    await page.waitForFunction(() => document.querySelectorAll('#customerTagGroups .customer-tag-group').length === 3);
    await page.evaluate(() => { window.fetch = window.rwRealFetch; });
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 });
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      assert.ok(dimensions.scroll <= dimensions.view + 1, `Horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
    }
    // 生成用户中心桌面端与移动端真实渲染截图（线上全量用户视图 + 线下门店用户视图）以便肉眼视觉复检。
    const fs = require('node:fs');
    const outDir = path.join(path.resolve(__dirname, '..'), 'artifacts');
    fs.mkdirSync(outDir, { recursive: true });
    await page.setViewport({ width: 1440, height: 1100 });
    await page.evaluate(() => {
      document.activeElement?.blur();
      switchMemberWorkspace('online');
      publishOnlineDirectory({
        phase: 'ready', page: 1, total: 3, totalPages: 1, segment: '',
        items: [
          { id: 'u_9f82a101', nickname: '林女士（望京悦城）', phone: '13810248899', memberLevel: 2, levelName: '金卡', status: 'member', identityType: 'member', balanceFen: 58000, points: 640, orderCount: 12, createdAt: '2026-10-12T03:20:00Z', lastActiveAt: '2026-12-03T09:15:00Z' },
          { id: 'u_6c41b208', nickname: '陈先生', phone: '13911086621', memberLevel: 0, levelName: '普通会员', status: 'non_member', identityType: 'stored', balanceFen: 20000, points: 85, orderCount: 3, createdAt: '2026-11-05T06:40:00Z', lastActiveAt: '2026-12-01T11:30:00Z' },
          { id: 'u_3a19d044', nickname: '微信用户_7712', phone: null, memberLevel: 0, levelName: '普通会员', status: 'non_member', identityType: 'regular', balanceFen: 0, points: 0, orderCount: 0, createdAt: '2026-12-04T02:10:00Z', lastActiveAt: '2026-12-04T02:10:00Z' },
        ],
      });
    });
    await new Promise(r => setTimeout(r, 260));
    await (await page.$('#tab-member')).screenshot({ path: path.join(outDir, 'user-online-1440.png') });
    await page.setViewport({ width: 390, height: 1000 });
    await new Promise(r => setTimeout(r, 150));
    const mobOnline = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
    assert.ok(mobOnline.scroll <= mobOnline.view + 1, `Online user 390px overflow: ${JSON.stringify(mobOnline)}`);
    await (await page.$('#tab-member')).screenshot({ path: path.join(outDir, 'user-online-390.png') });
    await page.setViewport({ width: 1440, height: 1000 });
    await page.evaluate(() => switchMemberWorkspace('offline'));
    await page.waitForFunction(() => profilesView.phase === 'ready');
    await new Promise(r => setTimeout(r, 260));
    await (await page.$('#tab-member')).screenshot({ path: path.join(outDir, 'user-offline-1440.png') });
    assert.deepEqual(errors, []);
    console.log('PASS: member workspaces, profile create/detail/edit, address form validation/create/edit/default/delete, online directory fixture filtering/pagination/detail/escaping/retry, online query panels (membership grant, stored balance/issue, points records, recharge flows, empty/failure states, controlled inputs), rules workspace fixture (level config editing/saving/load failure, points rule validation/saving/load failure, customer tag groups create/toggle/edit/load failure and filter sync), status filter, offline balance, rules, 1440px/390px responsive layout and no contact-request UI.');
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
