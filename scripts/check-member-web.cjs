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
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 });
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      assert.ok(dimensions.scroll <= dimensions.view + 1, `Horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
    }
    assert.deepEqual(errors, []);
    console.log('PASS: member workspaces, profile create/detail/edit, address form validation/create/edit/default/delete, online directory fixture filtering/pagination/detail/escaping/retry, status filter, offline balance, rules, 1440px/390px responsive layout and no contact-request UI.');
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
