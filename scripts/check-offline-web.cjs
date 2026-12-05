// 浏览器验收：仅允许回环地址，使用 check-offline-orders.cjs --serve 创建的隔离数据。
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { driveDialogs } = require('./lib/dialog-driver.cjs');
const puppeteer = require(require.resolve('puppeteer-core', { paths: [path.resolve(__dirname, '..'), 'C:/Users/Admin/.workbuddy/binaries/node/workspace'] }));
const target = new URL(process.argv[2] || '');
assert.ok(['127.0.0.1', 'localhost'].includes(target.hostname), 'Only a local isolated server is allowed');
async function main() {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  const errors = [];
  const profilePhone = '139' + String(Date.now()).slice(-8);
  page.on('pageerror', error => errors.push(error.message));
  page.on('error', error => console.error('Page runtime:', error.message));
  // 确认框默认接受；输入框默认回答退款原因（统一对话框由 dialog-driver 自动应答）。
  const { setDialogPlan } = driveDialogs(page, { defaultPromptText: '浏览器验收已实际退还' });
  /** 受控输入：全选已有内容后真实键入（代替 el.value= 直接赋值）。 */
  const typeInto = async (selector, text) => { await page.$eval(selector, el => el.select()); await page.type(selector, text); };
  try {
    await page.setViewport({ width: 1280, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    // 统一对话框（替代原生 confirm/prompt）：结构、键盘、焦点与排队。
    {
      await setDialogPlan([{ action: 'hold' }, { action: 'hold' }, { action: 'hold' }]); // 三个对话框均由测试手动应答
      await page.evaluate(() => { window.__dlgResults = []; document.getElementById('staffKey').focus(); jfConfirm('键盘：Esc 取消').then(r => window.__dlgResults.push(r)); });
      await page.waitForSelector('#jfDialogRoot .jf-dialog');
      await page.waitForFunction(() => document.activeElement.id === 'jfDialogOk'); // 聚焦在入场动画首帧执行
      assert.equal(await page.evaluate(() => document.activeElement.id), 'jfDialogOk', 'confirm focuses the primary button');
      assert.deepEqual(await page.$$eval('#jfDialogRoot .jf-dialog-actions button', bs => bs.map(b => b.textContent)), ['取消', '确认']);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('jfDialogRoot').hidden);
      assert.deepEqual(await page.evaluate(() => [window.__dlgResults[0], document.activeElement.id]), [false, 'staffKey'], 'Esc resolves false and restores focus');
      await page.evaluate(() => { jfConfirm('危险：确认删除洗衣项目？').then(r => window.__dlgResults.push(r)); });
      await page.waitForSelector('#jfDialogRoot .jf-dialog.is-danger');
      assert.equal(await page.$eval('#jfDialogOk', b => b.className), 'jf-dialog-btn jf-dialog-ok jf-dialog-danger');
      await page.keyboard.press('Enter'); // 焦点在确定按钮上，Enter 走原生 click
      await page.waitForFunction(() => window.__dlgResults.length === 2 && document.getElementById('jfDialogRoot').hidden);
      assert.equal(await page.evaluate(() => window.__dlgResults[1]), true);
      await page.evaluate(() => { jfPrompt('请输入退款原因（1–100 字）', { maxLength: 100, value: '顾客取消' }).then(r => window.__dlgResults.push(r)); });
      await page.waitForSelector('#jfDialogInput');
      await page.waitForFunction(() => document.activeElement.id === 'jfDialogInput'); // 聚焦在入场动画首帧执行
      assert.deepEqual(await page.evaluate(() => [document.activeElement.id, document.getElementById('jfDialogInput').selectionEnd, document.querySelector('.jf-dialog-count').textContent]), ['jfDialogInput', 4, '4 / 100'], 'prompt focuses input, selects prefilled value and shows counter');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.__dlgResults.length === 3 && document.getElementById('jfDialogRoot').hidden);
      assert.equal(await page.evaluate(() => window.__dlgResults[2]), '顾客取消');
      // 排队：两个对话框同时请求，第二个在第一个关闭后渲染；淡出期间不拦截下层点击。
      const queued = await page.evaluate(async () => { const p1 = jfConfirm('第一个'); const p2 = jfConfirm('第二个'); await new Promise(r => setTimeout(r, 50)); const first = document.getElementById('jfDialogMessage').textContent; document.querySelector('[data-jf-cancel].jf-dialog-btn').click(); await p1; for (let i = 0; i < 40 && !(document.getElementById('jfDialogMessage') || {}).textContent; i++) await new Promise(r => setTimeout(r, 25)); await new Promise(r => setTimeout(r, 50)); const second = document.getElementById('jfDialogMessage').textContent; document.querySelector('#jfDialogOk').click(); return [first, second, await p2]; });
      assert.deepEqual(queued, ['第一个', '第二个', true]);
      assert.equal(await page.evaluate(() => typeof confirm === 'function' && /\[native code\]/.test(confirm.toString())), true, 'native confirm is untouched; business code uses jfConfirm');
      await setDialogPlan([]);
    }
    // 布局回归：页签容器必须由解析器留在 main 内。曾有 </section> 误写成 </div>，使商品/外部券/会员/装修/店员/数据/营销被顶出 main、
    // 落到满高 .layout 下方（切页签时整屏空白），且密钥锁定态也藏不住它们。
    const layoutPages = () => page.evaluate(() => [...document.querySelectorAll('.tab-page')].map(p => ({ id: p.id, inMain: !!p.closest('#workspace'), hidden: p.classList.contains('hidden'), top: Math.round(p.getBoundingClientRect().top) })));
    const expectPages = ['tab-redeem', 'tab-order', 'tab-catalog', 'tab-ext', 'tab-member', 'tab-content', 'tab-team', 'tab-stats', 'tab-finance', 'tab-marketing'];
    let pages = await layoutPages();
    assert.deepEqual(pages.map(p => p.id), expectPages);
    assert.ok(pages.every(p => p.inMain), 'every .tab-page must be parsed inside #workspace: ' + JSON.stringify(pages));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.tab-page')].filter(p => getComputedStyle(p).display !== 'none').map(p => p.id)), [], 'locked layout hides all tab pages');
    // 密钥登录预校验：错误密钥必须拦截在锁定态并提示，不得盲目写入 localStorage 解锁页面。
    await page.type('#staffKey', 'wrong-invalid-staff-key');
    await page.evaluate(() => saveKey());
    assert.equal(await page.$eval('#layout', el => el.classList.contains('locked')), true, 'invalid staff key must remain locked');
    assert.equal(await page.evaluate(() => localStorage.getItem('jf_staff_key')), null, 'invalid staff key must not persist');
    assert.ok((await page.$eval('#msg', el => el.textContent)).length > 0, 'invalid staff key shows error toast');
    await page.$eval('#staffKey', el => { el.value = ''; });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    for (const name of expectPages.map(id => id.slice(4))) {
      await page.evaluate(tab => switchTab(tab), name);
      pages = await layoutPages();
      assert.deepEqual(pages.filter(p => !p.hidden).map(p => p.id), ['tab-' + name], name + ' shows exactly its own page');
      assert.ok(pages.every(p => p.inMain), name + ' keeps every page inside #workspace');
      assert.ok(pages.find(p => p.id === 'tab-' + name).top < 160, name + ' content starts at the top of the main area, got top=' + pages.find(p => p.id === 'tab-' + name).top);
    }
    await page.evaluate(() => switchTab('order'));
    await page.waitForFunction(() => offlineProducts.length > 0);
    await page.evaluate(() => { document.querySelector('.offline-order-card').open = true; });
    // React 线下代录表单为受控控件（用户批准改为真实交互）：全选后键入，下拉用 page.select。
    await typeInto('#offlineCustomerQuery', '13800000001');
    // 档案查询：失败态显示服务端消息与重试按钮，重试后渲染结果；点“选择”真实选中。
    await page.evaluate(() => {
      window.searchFetch = window.fetch;
      window.fetch = (url, options) => /\/staff\/customers\?q=/.test(String(url)) ? Promise.resolve(new Response(JSON.stringify({ message: '模拟档案服务不可用' }), { status: 503, headers: { 'Content-Type': 'application/json' } })) : window.searchFetch(url, options);
    });
    await page.click('#offlineCustomerSearchBtn');
    await page.waitForFunction(() => document.getElementById('offlineCustomerResults').textContent.includes('模拟档案服务不可用'));
    assert.equal(await page.$eval('#offlineCustomerResults .mini-btn', el => el.textContent), '重试查询');
    await page.evaluate(() => { window.fetch = window.searchFetch; });
    await page.click('#offlineCustomerResults .mini-btn');
    await page.waitForFunction(() => offlineProfiles.length === 1 && document.querySelectorAll('#offlineCustomerResults .offline-customer-choice').length === 1);
    assert.equal(await page.$eval('#offlineCustomerResults .offline-customer-choice span', el => el.textContent), await page.evaluate(profile => [profile.name, profile.phone, profile.memberNo].join(' · '), await page.evaluate(() => offlineProfiles[0])));
    await page.click('#offlineCustomerResults .offline-customer-choice .mini-btn');
    await page.waitForFunction(() => offlineFormView.selectedText.startsWith('已选择：'));
    assert.equal(await page.evaluate(() => document.getElementById('offlineCustomerResults').textContent), await page.evaluate(() => offlineFormView.selectedText));
    await page.select('#offlineItemRows .offline-product-row select', await page.evaluate(() => offlineProducts[0].id));
    await typeInto('#offlineItemRows .offline-product-row input', '2');
    assert.equal(await page.$eval('#offlineTotal', el => el.textContent), '预计应付：¥' + (await page.evaluate(() => offlineProducts[0].priceFen * 2 / 100)).toFixed(2));
    await page.select('#offlinePickupType', 'home');
    assert.equal(await page.$eval('#offlineDeliveryWrap', el => el.classList.contains('hidden')), false, 'home pickup reveals delivery fee');
    assert.equal(await page.$eval('#offlineAddressPickerWrap', el => el.classList.contains('hidden')), false, 'selected profile reveals address book picker');
    await typeInto('#offlineDeliveryFen', '0');
    for (const [id, value] of Object.entries({ offlineContact: '验收联系人', offlinePhone: '13800000003', offlineRegion: '北京', offlineDetail: '浏览器验收地址', offlineRemark: '草稿恢复验证' })) await typeInto('#' + id, value);
    assert.equal(await page.$eval('#offlineDeliveryFen', el => el.value), '0');
    await page.click('#offlineSlotDays .offline-slot-option:nth-child(2)');
    await page.click('#offlineSlotTimes .offline-slot-option[data-slot-time="13:00-15:00"]');
    const tomorrow = await page.evaluate(() => offlineSlotDays()[1].value);
    assert.equal(await page.$eval('#offlinePickupSlot', el => el.value), tomorrow + ' 13:00-15:00');
    assert.equal(await page.$eval('#offlineSlotDays .offline-slot-option.active', el => el.dataset.slotDay + '/' + el.getAttribute('aria-pressed')), tomorrow + '/true');
    assert.match(await page.$eval('#offlinePickupSlot', el => el.value), /^\d{4}-\d{2}-\d{2} 13:00-15:00$/);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#offlineSlotTimes .offline-slot-option.active')].map(button => button.dataset.slotTime).join('')), '13:00-15:00');
    await page.waitForSelector('#offlineProfileAddressSelect');
    const addressId = await page.$eval('#offlineProfileAddressSelect', select => select.options[1].value);
    await page.select('#offlineProfileAddressSelect', addressId);
    assert.equal(await page.$eval('#offlineContact', el => el.value), '测试顾客');
    assert.equal(await page.$eval('#offlineRegion', el => el.value), '北京朝阳区');
    assert.equal(await page.$eval('#offlineDetail', el => el.value), '测试路1号');
    for (const [id, value] of Object.entries({ offlineContact: '验收联系人', offlinePhone: '13800000003', offlineRegion: '北京', offlineDetail: '浏览器验收地址' })) await typeInto('#' + id, value);
    assert.match(await page.$eval('#offlineTotal', el => el.textContent), /^预计应付：¥\d/);
    const originalProduct = await page.$eval('#offlineItemRows select', el => el.value);
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForFunction(() => offlineProducts.length > 0);
    assert.equal(await page.$eval('#offlineItemRows select', el => el.value), originalProduct);
    assert.equal(await page.$eval('#offlineItemRows input', el => el.value), '2');
    assert.equal(await page.$eval('#offlineDeliveryFen', el => el.value), '0');
    assert.equal(await page.$eval('#offlineDetail', el => el.value), '浏览器验收地址');
    assert.match(await page.$eval('#offlinePickupSlot', el => el.value), /^\d{4}-\d{2}-\d{2} 13:00-15:00$/);
    assert.equal(await page.$eval('#offlineSlotTimes .offline-slot-option.active', el => el.dataset.slotTime), '13:00-15:00');
    // 服务端已建单但首个响应丢失，刷新后必须仍复用同一编号/载荷。
    await page.evaluate(() => {
      window.originalFetch = window.fetch;
      window.fetch = async (...args) => {
        const response = await window.originalFetch(...args);
        if (String(args[0]).endsWith('/staff/orders/offline') && args[1]?.method === 'POST') throw new Error('模拟响应丢失');
        return response;
      };
    });
    await page.evaluate(() => Promise.all([createOfflineOrder(), createOfflineOrder()]));
    const pending = await page.evaluate(() => JSON.parse(localStorage.getItem(OFFLINE_DRAFT_KEY)));
    assert.ok(pending.key); assert.equal(pending.payload.items[0].productId, originalProduct);
    assert.equal(await page.$eval('#offlineRemark', el => el.disabled), true);
    // 锁定态：除提交/放弃两个按钮外，表单内全部控件禁用；提交按钮文案为重试原请求。
    assert.deepEqual(await page.$$eval('.offline-order-card input, .offline-order-card select, .offline-order-card textarea, .offline-order-card button', els => els.filter(el => !['createOfflineOrderBtn', 'resetOfflineDraftBtn'].includes(el.id) && !el.disabled).map(el => el.id || el.textContent)), []);
    assert.deepEqual(await page.$eval('#createOfflineOrderBtn', el => [el.disabled, el.textContent]), [false, '重试原请求']);
    assert.equal(await page.$eval('#resetOfflineDraftBtn', el => el.hidden), false);
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForFunction(() => offlineProducts.length > 0);
    assert.equal(await page.evaluate(() => offlineRequestKey), pending.key);
    assert.equal(await page.$eval('#offlineItemRows select', el => el.value), originalProduct);
    assert.equal(await page.$eval('#offlineRemark', el => el.disabled), true);
    await page.evaluate(() => createOfflineOrder());
    const order = await page.evaluate(() => currentOrder);
    assert.ok(order && order.id); assert.equal(order.deliveryFen, 0);
    assert.equal(await page.evaluate(() => localStorage.getItem(OFFLINE_DRAFT_KEY)), null);
    assert.equal(await page.evaluate(() => selectedOfflineProfile), null);
    assert.equal(await page.$eval('#offlineItemRows select', el => el.value), '');
    // 重试返回同一订单：相同请求编号再次请求必须仍为当前订单。
    const repeated = await page.evaluate(async pending => offlineRequest('/staff/orders/offline', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...pending.payload, clientRequestId: pending.key }) }), pending);
    assert.equal(repeated.id, order.id);
    // React 订单详情：待支付时渲染取消按钮与线下收款框；按钮文字为动作名（不再是“转为：xx”）；收款框金额默认等于应付金额，按钮真实调用经典脚本（金额不符只在前端拦截）。
    assert.deepEqual(await page.$$eval('#oActions > button', buttons => buttons.map(button => [button.className, button.textContent])), [['btn-line', '取消订单']]);
    assert.equal(await page.$eval('#offlinePayAmount', el => el.value), (order.payableFen / 100).toFixed(2));
    // 会员余额摘要：React 余额框挂载后才触发经典查询；曾在经典 loadOrder 里抢跑、因节点尚未渲染而静默跳过，页面永远停在“正在查询档案余额…”。
    await page.waitForFunction(() => !document.getElementById('staffBalanceSummary').textContent.includes('正在查询'));
    assert.equal(await page.$eval('#staffBalanceSummary', el => el.textContent), '档案余额账户不可用'); // 内存后端无余额账户
    assert.equal(await page.$eval('#staffBalancePayBtn', el => el.disabled), true);
    // 模拟有余额的账户：摘要变为可用、按钮可点；点击 → 二次确认 → POST pay-balance（此处桩返回失败以验证链路而不消耗订单）。
    const balanceStub = { status: 'active', balanceFen: order.payableFen + 23800, payableFen: order.payableFen, canPay: true };
    const payCalls = [];
    await page.setRequestInterception(true);
    page.on('request', req => {
      const url = req.url();
      if (url.endsWith(`/staff/orders/${order.id}/balance`)) return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(balanceStub) });
      if (url.endsWith(`/staff/orders/${order.id}/pay-balance`)) { payCalls.push(req.method()); return req.respond({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: '模拟扣款失败' }) }); }
      return req.continue();
    });
    await page.evaluate(id => loadStaffOrderBalance(id), order.id);
    await page.waitForFunction(() => !document.getElementById('staffBalancePayBtn').disabled);
    assert.ok((await page.$eval('#staffBalanceSummary', el => el.textContent)).endsWith(`本单应付 ¥${(order.payableFen / 100).toFixed(2)}`));
    await page.click('#staffBalancePayBtn');
    // 请求拦截开启时 puppeteer 的 waitForFunction 轮询不可靠，这里用显式轮询读取页面状态。
    const poll = async (fn, arg) => { for (let n = 0; n < 60; n++) { if (await page.evaluate(fn, arg)) return; await new Promise(resolve => setTimeout(resolve, 100)); } throw new Error('poll timeout'); };
    await poll(() => document.getElementById('msg').textContent.includes('模拟扣款失败'));
    assert.deepEqual(payCalls, ['POST']);
    // 支付失败后订单重载：余额框重新挂载并重新查询，按钮恢复可点。
    await poll(() => !orderActionBusy && document.getElementById('staffBalanceSummary') && !document.getElementById('staffBalanceSummary').textContent.includes('正在查询') && !document.getElementById('staffBalancePayBtn').disabled);
    assert.ok((await page.$eval('#staffBalanceSummary', el => el.textContent)).includes('档案可用余额'));
    page.removeAllListeners('request'); await page.setRequestInterception(false);
    await page.evaluate(() => { document.getElementById('offlinePayAmount').value = '1.00'; });
    await page.click('#offlinePaySubmit');
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.equal(await page.evaluate(() => currentOrder.payStatus), 'unpaid');
    assert.equal(await page.$eval('#offlinePaySubmit', el => el.disabled), false);
    await page.evaluate(fen => { document.getElementById('offlinePayAmount').value = (fen / 100).toFixed(2); }, order.payableFen);
    await page.evaluate(() => { document.getElementById('offlinePayNote').value = '浏览器现金收款'; });
    await page.evaluate(() => Promise.all([recordOfflinePayment(), recordOfflinePayment()]));
    assert.equal(await page.evaluate(() => currentOrder.payStatus), 'paid');
    assert.equal(await page.$eval('#orderInfoCard', el => el.classList.contains('hidden')), false);
    assert.ok((await page.$eval('#oMeta', el => el.textContent)).includes('浏览器现金收款'));
    assert.ok((await page.$eval('#oMeta', el => el.textContent)).includes('费用构成：商品小计'), 'order detail displays itemized fee breakdown');
    // 收款后订单重新发布（seq 递增整体重挂载）：收款框消失，出现“确认收衣”与线下退款入口。
    assert.equal(await page.$('#offlinePaySubmit'), null);
    assert.deepEqual(await page.$$eval('#oActions > button', buttons => buttons.map(button => [button.className, button.textContent])), [['btn-gold', '确认收衣'], ['btn-line', '标记异常'], ['btn-line', '登记已线下退款']]);
    assert.ok((await page.$eval('#oActions', el => el.textContent)).includes('此操作只记录退款，不发起资金退还'));
    // 点击 React 渲染的推进按钮：桥接必须把 status/statusText 原样传给经典脚本 advanceOrder。
    await page.click('#oActions button.btn-gold');
    await page.waitForFunction(() => currentOrder && currentOrder.status === 'received');
    // React 建档录入表单：行由视图状态渲染；受控输入经真实键入回写并即时持久化草稿（不再直接改 DOM 值）。
    await page.evaluate(() => addGarmentRow());
    await page.waitForSelector('#gForm .g-row .g-desc');
    assert.equal(await page.$eval('#gForm .g-row .g-step-number', el => el.textContent), '1');
    await page.type('#gForm .g-desc', '深蓝色 <验收>');
    assert.equal(await page.evaluate(() => garmentFormView.rows[0].desc), '深蓝色 <验收>');
    await page.select('#gForm .g-cat', '裤装');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(garmentDraftKey(currentOrder.id)))[0].category), '裤装');
    await page.select('#gForm .g-cat', '外套');
    // 增删行：编号随行数重排，已有行的键与内容不变。
    await page.evaluate(() => addGarmentRow());
    await page.waitForFunction(() => document.querySelectorAll('#gForm .g-row').length === 2);
    assert.deepEqual(await page.$$eval('#gForm .g-step-number', els => els.map(el => el.textContent)), ['1', '2']);
    await page.evaluate(() => removeGarmentRow(garmentFormView.rows[1].requestKey));
    await page.waitForFunction(() => document.querySelectorAll('#gForm .g-row').length === 1);
    assert.equal(await page.evaluate(() => garmentFormView.rows[0].desc), '深蓝色 <验收>');
    // 50 行上限：超出部分不再新增。
    await page.evaluate(() => { for (let i = 0; i < 60; i++) addGarmentRow(); });
    await page.waitForFunction(() => garmentFormView.rows.length === 50);
    await page.evaluate(() => addGarmentRow());
    assert.equal(await page.evaluate(() => garmentFormView.rows.length), 50);
    await page.evaluate(() => { garmentFormView.rows.slice(1).forEach(row => removeGarmentRow(row.requestKey)); });
    assert.equal(await page.evaluate(() => garmentFormView.rows.length), 1);
    assert.equal(await page.evaluate(() => garmentFormView.rows[0].desc), '深蓝色 <验收>');
    // 照片上传：失败不计入档案并就地提示；成功后写入草稿；删除缩略图同步草稿。上传接口用夹具替代。
    const photoPath = path.join(os.tmpdir(), `jf-garment-photo-${process.pid}.png`);
    fs.writeFileSync(photoPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    const uploadPhoto = async () => { const input = await page.$('#gForm .g-row .g-photo-btn input'); await input.uploadFile(photoPath); };
    const draftRow = () => page.evaluate(() => JSON.parse(localStorage.getItem(garmentDraftKey(currentOrder.id)))[0]);
    await page.evaluate(() => {
      window.uploadFetch = window.fetch;
      window.uploadOk = false;
      window.fetch = (url, options) => {
        if (!String(url).includes('/staff/uploads')) return window.uploadFetch(url, options);
        return Promise.resolve(new Response(JSON.stringify(window.uploadOk ? { url: 'https://example.invalid/garment-1.jpg' } : { message: '存储暂不可用' }), { status: window.uploadOk ? 200 : 503, headers: { 'Content-Type': 'application/json' } }));
      };
    });
    await uploadPhoto();
    await page.waitForFunction(() => document.querySelector('#gForm .g-upload-state')?.textContent === '上传失败：存储暂不可用');
    assert.equal(await page.$eval('#gForm .g-upload-state', el => el.classList.contains('is-error')), true);
    assert.ok((await page.$eval('#gHint', el => el.textContent)).includes('照片未上传成功'));
    assert.deepEqual((await draftRow()).photoUrls, []);
    await page.evaluate(() => { window.uploadOk = true; });
    await uploadPhoto();
    await page.waitForFunction(() => document.querySelector('#gForm .g-upload-state')?.textContent === '上传成功 · 1/3 张');
    assert.equal(await page.$eval('#gForm .g-row-state', el => el.textContent), '照片已上传 · 待提交建档');
    assert.equal(await page.$$eval('#gForm .g-thumbs .g-thumb-wrap', els => els.length), 1);
    assert.deepEqual((await draftRow()).photoUrls, ['https://example.invalid/garment-1.jpg']);
    await page.click('#gForm .g-thumb-remove');
    await page.waitForFunction(() => document.querySelectorAll('#gForm .g-thumbs .g-thumb-wrap').length === 0);
    assert.deepEqual((await draftRow()).photoUrls, []);
    await page.evaluate(() => { window.fetch = window.uploadFetch; });
    const garmentDraft = await draftRow();
    assert.ok(garmentDraft.requestKey);
    // 刷新后恢复原单草稿和 requestKey；重复点击只发送一次建档请求。
    await page.reload({ waitUntil: 'networkidle0' });
    await page.evaluate(() => switchTab('order'));
    await page.waitForFunction(() => offlineProducts.length > 0);
    await page.evaluate(id => loadOrder(id), order.id);
    await page.waitForFunction(id => currentOrder?.id === id && document.querySelector('#gForm .g-row'), {}, order.id);
    assert.equal(await page.$eval('#gForm .g-desc', el => el.value), '深蓝色 <验收>');
    assert.equal(await page.$eval('#gForm .g-cat', el => el.value), '外套');
    assert.equal(await page.$eval('#gForm .g-row .g-step-number', el => el.textContent), '1');
    // 行键沿用草稿里的 requestKey：同一录入重试只落一条建档记录。
    assert.equal(await page.$eval('#gForm .g-row', row => row.dataset.requestKey), garmentDraft.requestKey);
    // 重复点击只发送一次建档请求：首个请求挂起期间表单控件禁用、不能加行、第二次提交被挡。
    await page.evaluate(() => {
      window.originalFetch = window.fetch;
      window.garmentCreates = 0;
      window.fetch = async (url, options) => {
        if (String(url).includes('/garments') && options?.method === 'POST') {
          window.garmentCreates++;
          await new Promise(resolve => { window.releaseGarmentCreate = resolve; });
        }
        return window.originalFetch(url, options);
      };
    });
    const firstSubmit = page.evaluate(() => submitGarments());
    await page.waitForFunction(() => window.garmentCreates === 1 && document.querySelector('#gForm .g-desc')?.disabled === true);
    assert.equal(await page.$eval('#gSubmitBtn', el => el.textContent), '正在保存…');
    assert.equal(await page.$eval('#gForm .g-row .mini-btn.warn', el => el.disabled), true);
    assert.equal(await page.$eval('#gForm .g-photo-btn input', el => el.disabled), true);
    await page.evaluate(() => { addGarmentRow(); return submitGarments(); });
    assert.equal(await page.evaluate(() => garmentFormView.rows.length), 1);
    assert.equal(await page.evaluate(() => window.garmentCreates), 1);
    await page.evaluate(() => window.releaseGarmentCreate());
    await firstSubmit;
    await page.waitForFunction(() => currentOrderGarments.length === 1);
    assert.equal(await page.evaluate(() => window.garmentCreates), 1);
    assert.equal(await page.evaluate(() => localStorage.getItem(garmentDraftKey(currentOrder.id))), null);
    await page.evaluate(() => { window.fetch = window.originalFetch; });
    // 提交成功后表单清空、保存态复位（loadGarments 完成后不会误恢复草稿）。
    assert.equal(await page.$eval('#gForm', el => el.children.length), 0);
    assert.equal(await page.evaluate(() => garmentFormView.saving), false);
    assert.equal(await page.evaluate(() => garmentFormView.rows.length), 0);
    assert.equal(await page.$eval('#gPrintAllBtn', el => el.disabled), false);
    assert.equal(await page.$$eval('#gList .g-item-actions button', buttons => buttons.filter(button => button.textContent === '打印水洗唛').length), 1);
    // React 衣物列表：进度以订单状态为准——不再渲染流程步骤/复核/状态流转按钮；档案行只保留打印、补拍与内部备注。
    assert.ok((await page.$eval('#gSummary', el => el.textContent)).includes('1 / 1 件已建档'));
    assert.equal(await page.$('#gFlow'), null); assert.equal(await page.$('#gReviewState'), null); assert.equal(await page.$('#garmentOpsCard'), null);
    assert.deepEqual(await page.$$eval('#gList .g-item[data-garment-id]', rows => rows.map(row => row.dataset.garmentId)), await page.evaluate(() => currentOrderGarments.map(garment => garment.id)));
    assert.deepEqual(await page.$$eval('#gList .g-item .g-item-actions > *', els => els.map(el => el.textContent)), ['打印水洗唛', '补拍 / 更新资料']);
    assert.equal(await page.$$eval('#gList .g-item .jf-photo-btn input[type="file"]', inputs => inputs.length), 1);
    await page.evaluate(() => {
      window.originalOpen = window.open;
      window.printVerification = { html: '', printed: false };
      window.open = () => ({
        document: { write: html => { window.printVerification.html = html; }, close() {} },
        focus() {}, print() { window.printVerification.printed = true; }, closed: false,
      });
      printGarmentLabels(currentOrderGarments);
    });
    await page.waitForFunction(() => window.printVerification.printed);
    const printHtml = await page.evaluate(() => window.printVerification.html);
    assert.ok(printHtml.includes('size:50mm 30mm'));
    assert.ok(printHtml.includes('class="wash-label-barcode"'));
    assert.ok(printHtml.includes('深蓝色 &lt;验收&gt;'));
    assert.ok(!printHtml.includes('深蓝色 <验收>'));
    assert.equal(await page.evaluate(() => currentOrderGarments[0].labelStatus), 'pending');
    await page.evaluate(() => { window.open = window.originalOpen; });
    // 较早请求即使最后返回，也不能用空清单/旧版本覆盖较新的工作区。
    await page.evaluate(async () => {
      const realFetch = window.fetch;
      let calls = 0;
      let releaseFirst;
      window.fetch = async (url, options) => {
        if (String(url).includes('/garment-workspace') && ++calls === 1) {
          const response = await realFetch(url, options);
          const stale = await response.json();
          await new Promise(resolve => { releaseFirst = resolve; });
          return new Response(JSON.stringify({ ...stale, items: [], revision: 999 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return realFetch(url, options);
      };
      const first = loadGarments(currentOrder.id);
      const second = loadGarments(currentOrder.id);
      await second;
      releaseFirst();
      await first;
      window.fetch = realFetch;
    });
    assert.equal(await page.evaluate(() => currentOrderGarments.length), 1);
    assert.notEqual(await page.evaluate(() => currentGarmentRevision), 999);
    // 内部备注：非受控输入 → 真实点击“保存备注”→ 经典脚本 POST 并以服务端返回回写清单；重挂载后输入框仍是已保存的值。
    assert.equal(await page.evaluate(() => [typeof reviewGarments, typeof advanceGarment, typeof loadGarmentQueue].join()), 'undefined,undefined,undefined', 'garment flow entry points are gone from the classic script');
    const noteSelector = '#gList .g-item .g-note';
    await page.type(`${noteSelector} textarea`, '  领口污渍，顾客嘱咐低温  ');
    await page.click(`${noteSelector} button`);
    await page.waitForFunction(() => document.getElementById('msg').textContent === '内部备注已保存');
    assert.equal(await page.evaluate(() => currentOrderGarments[0].internalNote), '领口污渍，顾客嘱咐低温');
    assert.equal(await page.$eval(`${noteSelector} textarea`, el => el.value), '领口污渍，顾客嘱咐低温');
    assert.equal(await page.evaluate(() => currentOrderGarments[0].status), 'received', 'saving a note does not move garment status');
    await page.type(`${noteSelector} textarea`, '!!');
    await page.click(`${noteSelector} button`);
    await page.waitForFunction(() => currentOrderGarments[0].internalNote === '领口污渍，顾客嘱咐低温!!');
    // 清空备注：空值落库为 null 并提示已清空。
    await page.$eval(`${noteSelector} textarea`, el => { el.value = '  '; });
    await page.click(`${noteSelector} button`);
    await page.waitForFunction(() => document.getElementById('msg').textContent === '内部备注已清空');
    assert.equal(await page.evaluate(() => currentOrderGarments[0].internalNote), null);
    // 扫码卡片只读：展示备注，不提供任何状态流转按钮。
    const scannedNo = await page.evaluate(() => currentOrderGarments[0].garmentNo);
    await page.type(`${noteSelector} textarea`, '交接时注意纽扣');
    await page.click(`${noteSelector} button`);
    await page.waitForFunction(() => currentOrderGarments[0].internalNote === '交接时注意纽扣');
    await page.evaluate(no => loadGarmentByNo(no), scannedNo);
    await page.waitForFunction(no => document.getElementById('gmTitle').textContent.includes(no) && !document.getElementById('garmentInfoCard').classList.contains('hidden'), {}, scannedNo);
    assert.ok((await page.$eval('#gmStatus', el => el.textContent)).includes('内部备注：交接时注意纽扣'));
    assert.deepEqual(await page.$$eval('#gmActions button', buttons => buttons.map(button => button.textContent)), []);
    await page.evaluate(() => advanceOrder('washing', '洗护中'));
    await page.waitForFunction(() => currentOrder.status === 'washing');
    // （洗护待办队列与衣物异常处理面板已下线：相关断言随功能删除。）
    await page.evaluate(id => { document.getElementById('orderNo').value = ''; loadOrder(id); }, order.id);
    await page.evaluate(() => refundOrder());
    const refundMeta = await page.$eval('#oMeta', el => el.textContent);
    assert.ok(refundMeta.includes('退款店员：key'));
    assert.ok(refundMeta.includes('浏览器验收已实际退还'));
    assert.ok(refundMeta.includes('浏览器现金收款'));
    await page.evaluate(() => setOrderStatusFilter(''));
    await page.waitForFunction(() => !document.querySelector('.order-loading'));
    assert.equal(await page.$eval('#orderInfoCard', el => el.classList.contains('hidden')), true);
    assert.ok(await page.evaluate(() => orderQueue.pagination.total > 50 && orderQueue.pagination.totalPages === Math.ceil(orderQueue.pagination.total / 10)));
    assert.equal(await page.$$eval('#orderList .order-list-row', rows => rows.length), 10);
    await page.evaluate(() => loadOrderList(6));
    await page.waitForFunction(() => orderQueue.pagination.page === 6 && !document.querySelector('#orderList .order-loading'));
    assert.ok(await page.evaluate(() => staffOrders.length > 0 && staffOrders.length <= 10));
    assert.ok((await page.$eval('#orderListCount', el => el.textContent)).includes('第 6/'));
    await page.evaluate(() => loadOrderList(1));
    await page.waitForFunction(() => orderQueue.pagination.page === 1 && !document.querySelector('#orderList .order-loading'));
    // React 订单队列：保持 7 子元素 DOM 契约，键盘可打开，勾选受控，分页按钮可用。
    assert.deepEqual(await page.$eval('#orderList .order-list-row', row => [...row.children].map(child => `${child.tagName.toLowerCase()}.${child.className.split(' ')[0]}`)),
      ['input.order-check', 'div.order-cell-main', 'span.order-status', 'span.', 'span.', 'span.order-cell-sub', 'div.order-cell-address']);
    assert.equal(await page.$eval('#orderList .order-list-row .order-cell-main', cell => cell.getAttribute('role') + '/' + cell.tabIndex), 'link/0');
    const firstOrderNo = await page.$eval('#orderList .order-list-row .order-cell-main', cell => cell.getAttribute('aria-label'));
    await page.focus('#orderList .order-list-row .order-cell-main');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => currentOrder && !document.getElementById('orderInfoCard').classList.contains('hidden'));
    assert.ok(firstOrderNo.includes(await page.evaluate(() => currentOrder.orderNo)));
    await page.evaluate(() => loadOrderList(1));
    await page.waitForFunction(() => orderQueue.pagination.page === 1 && !document.querySelector('#orderList .order-loading'));
    await page.click('#orderList .order-list-row:nth-child(1) .order-check');
    await page.waitForFunction(() => document.querySelector('#orderList .order-list-row').classList.contains('selected'));
    assert.equal(await page.evaluate(() => selectedOrderIds.size), 1);
    assert.equal(await page.evaluate(() => document.querySelector('#orderList .order-list-row .order-check').checked && !document.getElementById('orderSelectAll').checked), true);
    await page.evaluate(() => toggleOrderSelection(true));
    await page.waitForFunction(() => document.querySelectorAll('#orderList .order-list-row.selected').length === 10 && document.getElementById('orderSelectAll').checked);
    assert.equal(await page.$$eval('#orderList .order-check', boxes => boxes.every(box => box.checked)), true);
    await page.evaluate(() => toggleOrderSelection(false));
    await page.waitForFunction(() => document.querySelectorAll('#orderList .order-list-row.selected').length === 0 && !document.getElementById('orderSelectAll').checked);
    assert.ok(await page.$eval('#orderBulkStatus', select => select.options.length > 1), 'bulk target statuses are populated from the page rows');
    // React 状态页签：11 个页签的 DOM 契约、真实点击切换筛选并高亮、closed 页签、类型筛选联动重置。
    assert.deepEqual(await page.$$eval('#orderTabs .order-tab', tabs => tabs.map(tab => [tab.dataset.status, tab.dataset.closed || '', tab.textContent, tab.classList.contains('active'), tab.getAttribute('aria-pressed')])),
      [['', '', '进行中', true, 'true'], ['exception', '', '异常优先', false, 'false'], ['group_active', '', '团购待使用', false, 'false'], ['pending_pay', '', '待支付', false, 'false'], ['pending_pickup', '', '待取衣', false, 'false'], ['received', '', '已收衣', false, 'false'], ['washing', '', '洗护中', false, 'false'], ['qc', '', '质检中', false, 'false'], ['pending_delivery', '', '待送回', false, 'false'], ['group_closed', '', '团购已使用/结束', false, 'false'], ['', 'true', '已完成/取消', false, 'false']]);
    assert.equal(await page.$eval('#orderTabs .order-tab.active', tab => tab.className), 'order-tab active');
    await page.click('#orderTabs .order-tab[data-status="pending_pay"]');
    await page.waitForFunction(() => orderQueue.filters.status === 'pending_pay' && !orderQueue.filters.closed && !document.querySelector('#orderList .order-loading'));
    assert.deepEqual(await page.$$eval('#orderTabs .order-tab[aria-pressed="true"]', tabs => tabs.map(tab => [tab.dataset.status, tab.dataset.closed || '', tab.textContent, tab.classList.contains('active'), tab.getAttribute('aria-pressed')])), [['pending_pay', '', '待支付', true, 'true']]);
    await page.click('#orderTabs .order-tab[data-closed="true"]');
    await page.waitForFunction(() => orderQueue.filters.closed && orderQueue.filters.status === '' && !document.querySelector('#orderList .order-loading'));
    assert.deepEqual(await page.$$eval('#orderTabs .order-tab[aria-pressed="true"]', tabs => tabs.map(tab => [tab.dataset.status, tab.dataset.closed || '', tab.textContent, tab.classList.contains('active'), tab.getAttribute('aria-pressed')])), [['', 'true', '已完成/取消', true, 'true']]);
    await page.click('#orderTabs .order-tab[data-status="exception"]');
    await page.waitForFunction(() => orderQueue.filters.status === 'exception' && !document.querySelector('#orderList .order-loading'));
    await page.select('#orderTypeFilter', 'group');
    await page.waitForFunction(() => orderQueue.filters.type === 'group' && orderQueue.filters.status === '' && !document.querySelector('#orderList .order-loading'));
    assert.deepEqual(await page.$$eval('#orderTabs .order-tab[aria-pressed="true"]', tabs => tabs.map(tab => [tab.dataset.status, tab.dataset.closed || '', tab.textContent, tab.classList.contains('active'), tab.getAttribute('aria-pressed')])), [['', '', '进行中', true, 'true']]);
    await page.select('#orderTypeFilter', '');
    await page.waitForFunction(() => orderQueue.filters.type === '' && !document.querySelector('#orderList .order-loading'));
    // React 批量工具条：DOM 契约、全选框真实点击、目标状态受控且重载后保留、空目标/空勾选/取消确认均不发请求、
    // 进行中禁用并防重复提交、真实流转恰好一次请求并复位。
    assert.deepEqual(await page.$$eval('#orderListCard .order-bulk > *', kids => kids.map(kid => kid.tagName.toLowerCase() + '.' + kid.className.split(' ')[0] + (kid.id ? '#' + kid.id : ''))),
      ['label.order-bulk-select-all', 'select.#orderBulkStatus', 'button.mini-btn', 'button.mini-btn', 'span.order-filter-note']);
    assert.deepEqual(await page.$eval('#orderListCard .order-bulk button:nth-of-type(1)', button => [button.type, button.disabled, button.textContent]), ['button', false, '执行批量流转']);
    await page.click('#orderSelectAll');
    await page.waitForFunction(() => document.querySelectorAll('#orderList .order-list-row.selected').length === 10 && orderBulkView.allSelected);
    await page.click('#orderSelectAll');
    await page.waitForFunction(() => document.querySelectorAll('#orderList .order-list-row.selected').length === 0 && !orderBulkView.allSelected);
    const bulkOption = await page.$eval('#orderBulkStatus', select => select.options[1].value);
    await page.select('#orderBulkStatus', bulkOption);
    assert.equal(await page.evaluate(() => orderBulkView.target), bulkOption);
    await page.evaluate(() => loadOrderList());
    await page.waitForFunction(() => !document.querySelector('#orderList .order-loading'));
    assert.equal(await page.$eval('#orderBulkStatus', select => select.value), bulkOption, 'bulk target survives a list reload while still offered by the rows');
    await page.evaluate(() => publishOrderBulk({ target: '' }));
    await page.evaluate(() => bulkAdvanceOrders());
    assert.equal(await page.$eval('#msg', el => el.textContent), '请先选择目标状态');
    await page.select('#orderBulkStatus', bulkOption);
    await page.evaluate(() => bulkAdvanceOrders());
    assert.equal(await page.$eval('#msg', el => el.textContent), '请先勾选订单');
    const bulkRowIndex = await page.evaluate(option => {
      window.bulkStatusCalls = [];
      window.bulkFetch = window.fetch;
      // 状态流转请求挂起到 releaseBulk()，真实请求在释放后照常到达服务端。
      window.fetch = (url, options) => /\/staff\/orders\/[^/]+\/status$/.test(String(url)) && options?.method === 'POST'
        ? (window.bulkStatusCalls.push(String(url)), new Promise((resolve, reject) => { window.releaseBulk = () => window.bulkFetch(url, options).then(resolve, reject); }))
        : window.bulkFetch(url, options);
      return staffOrders.findIndex(order => (order.nextStatuses || []).some(status => status.status === option));
    }, bulkOption);
    assert.ok(bulkRowIndex >= 0);
    await page.click(`#orderList .order-list-row:nth-child(${bulkRowIndex + 1}) .order-check`);
    await page.waitForFunction(() => selectedOrderIds.size === 1);
    await setDialogPlan([{ action: 'dismiss' }]); // 拒绝确认框
    await page.evaluate(() => bulkAdvanceOrders());
    assert.equal(await page.evaluate(() => [window.bulkStatusCalls.length, orderBulkView.busy].join()), '0,false', 'declining the confirm sends nothing');
    await setDialogPlan([{ action: 'accept' }]);
    await page.click('#orderListCard .order-bulk button:nth-of-type(1)');
    await page.waitForFunction(() => orderBulkView.busy && window.bulkStatusCalls.length === 1);
    assert.deepEqual(await page.$eval('#orderListCard .order-bulk button:nth-of-type(1)', button => [button.disabled, button.textContent]), [true, '处理中…']);
    await page.evaluate(() => bulkAdvanceOrders());
    assert.equal(await page.evaluate(() => window.bulkStatusCalls.length), 1, 'no second request while busy');
    await page.evaluate(() => releaseBulk());
    await page.waitForFunction(() => !orderBulkView.busy && !document.querySelector('#orderList .order-loading'));
    assert.deepEqual(await page.$eval('#orderListCard .order-bulk button:nth-of-type(1)', button => [button.disabled, button.textContent]), [false, '执行批量流转']);
    assert.equal(await page.evaluate(() => [window.bulkStatusCalls.length, selectedOrderIds.size, orderBulkView.allSelected].join()), '1,0,false');
    const bulkToast = await page.$eval('#msg', el => el.textContent);
    assert.ok(/^(已成功流转 1 笔订单至「.+」|批量完成：成功 \d 笔，失败 1 笔。)/.test(bulkToast), bulkToast);
    await page.evaluate(() => { window.fetch = window.bulkFetch; delete window.releaseBulk; });
    // 分页：首页禁用上一页；页码按钮与下一页按钮均触发真实翻页。
    assert.equal(await page.$eval('#orderPagination .mini-btn:first-child', button => button.disabled), true);
    assert.equal(await page.$eval('#orderPagination .mini-btn:last-child', button => button.disabled), false);
    await page.click('#orderPagination .order-page-button[aria-label="第 2 页"]');
    await page.waitForFunction(() => orderQueue.pagination.page === 2 && !document.querySelector('#orderList .order-loading'));
    assert.equal(await page.$eval('#orderPagination [aria-current="page"]', button => button.className.includes('active') + '/' + button.textContent), 'true/2');
    await page.click('#orderPagination .mini-btn:last-child');
    await page.waitForFunction(() => orderQueue.pagination.page === 3 && !document.querySelector('#orderList .order-loading'));
    await page.click('#orderPagination .mini-btn:first-child');
    await page.waitForFunction(() => orderQueue.pagination.page === 2 && !document.querySelector('#orderList .order-loading'));
    // 桌面宽度下分页按钮在同一行、按内容宽度排列（页码不被基础 button 的 100% 宽度撑满）。
    const paginationLayout = await page.$$eval('#orderPagination button', buttons => ({ tops: new Set(buttons.map(button => Math.round(button.getBoundingClientRect().top))).size, widestPage: Math.max(...buttons.filter(button => button.classList.contains('order-page-button')).map(button => button.getBoundingClientRect().width)) }));
    assert.deepEqual(paginationLayout, { tops: 1, widestPage: 36 });
    // 失败态：显示服务端消息，分页清空，重试按钮恢复列表。
    await page.evaluate(() => {
      window.queueFetch = window.fetch;
      window.fetch = (url, options) => /\/staff\/(coupons\/)?orders\?/.test(String(url))
        ? Promise.resolve(new Response(JSON.stringify({ message: '模拟队列暂不可用' }), { status: 503, headers: { 'Content-Type': 'application/json' } }))
        : window.queueFetch(url, options);
    });
    await page.evaluate(() => loadOrderList(1));
    await page.waitForSelector('#orderList .order-error');
    assert.ok((await page.$eval('#orderList .order-error', el => el.textContent)).includes('模拟队列暂不可用'));
    assert.equal(await page.$eval('#orderListCount', el => el.textContent), '加载失败');
    assert.equal(await page.$$eval('#orderList .order-list-row', rows => rows.length), 0);
    assert.equal(await page.$eval('#orderPagination', el => el.textContent), '');
    await page.evaluate(() => { window.fetch = window.queueFetch; });
    await page.click('#orderList .order-error .mini-btn');
    await page.waitForFunction(() => document.querySelectorAll('#orderList .order-list-row').length === 10 && !document.querySelector('.order-loading'));
    assert.ok((await page.$eval('#orderListCount', el => el.textContent)).includes('共 '));
    // 空态：关键词无结果时显示引导，分页清空；清除后恢复。
    await page.evaluate(() => { document.getElementById('orderNo').value = 'zz-no-such-order-qq'; loadOrderList(1); });
    await page.waitForSelector('#orderList .order-empty');
    assert.equal(await page.$eval('#orderList .order-empty-title', el => el.textContent), '当前没有符合条件的订单');
    assert.equal(await page.$eval('#orderPagination', el => el.textContent), '');
    assert.ok((await page.$eval('#orderListCount', el => el.textContent)).includes('共 0 笔'));
    await page.evaluate(() => { document.getElementById('orderNo').value = ''; loadOrderList(1); });
    await page.waitForFunction(() => document.querySelectorAll('#orderList .order-list-row').length === 10 && !document.querySelector('.order-loading'));
    // 手机宽度下，地址改由第 7 格 .order-cell-address 展示（行内重复块隐藏），且不产生横向溢出。
    await page.setViewport({ width: 390, height: 1000 });
    assert.notEqual(await page.$eval('#orderList .order-list-row .order-cell-address', el => getComputedStyle(el).display), 'none');
    assert.ok((await page.$eval('#orderList .order-list-row', row => row.textContent)).length > 20);
    assert.equal(await page.$eval('#orderList .order-list-row .order-address-mobile', el => getComputedStyle(el).display), 'none');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Order list horizontal overflow at 390px');
    await page.setViewport({ width: 1280, height: 1000 });
    // 确定的服务端拒绝应解锁草稿，允许用户修正。
    await page.evaluate(() => { selectedOfflineProfile = { id: 'missing-profile', status: 'active', name: '不可用档案' }; });
    await page.select('#offlineItemRows .offline-product-row select', await page.evaluate(() => offlineProducts[0].id));
    await page.evaluate(() => {
      window.originalFetch = window.fetch;
      window.fetch = (url, options) => String(url).endsWith('/staff/orders/offline') ? Promise.resolve(new Response(JSON.stringify({ message: '档案已停用' }), { status: 404 })) : window.originalFetch(url, options);
    });
    await page.evaluate(() => createOfflineOrder());
    assert.equal(await page.evaluate(() => offlineRequestKey), null);
    assert.equal(await page.$eval('#offlineRemark', el => el.disabled), false);
    assert.equal(await page.$eval('#createOfflineOrderBtn', el => [el.disabled, el.textContent].join()), [false, '创建待支付订单'].join());
    assert.equal(await page.$eval('#resetOfflineDraftBtn', el => el.hidden), true);
    await page.evaluate(() => { window.fetch = window.originalFetch; });
    // React 线下代录表单：行契约、受控改动即时持久化、真实点击移除/添加行、100 行上限、地址簿失败/为空/重试/默认地址回填。
    await page.evaluate(() => { document.querySelector('.offline-order-card').open = true; });
    assert.equal(await page.$eval('#offlineItemRows .offline-product-row', row => [row.children.length, row.children[0].tagName, row.children[0].options.length, row.children[1].type, row.children[1].value, row.children[2].className].join()), '3,SELECT,' + (await page.evaluate(() => offlineProducts.length + 1)) + ',number,1,mini-btn');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(OFFLINE_DRAFT_KEY)).items[0].productId), await page.evaluate(() => offlineProducts[0].id));
    await page.click('#offlineItemRows .offline-product-row .mini-btn');
    await page.waitForFunction(() => offlineFormView.items.length === 0 && document.querySelectorAll('#offlineItemRows .offline-product-row').length === 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(OFFLINE_DRAFT_KEY)).items.length), 0);
    await page.click('::-p-text(＋ 添加商品)');
    await page.waitForFunction(() => offlineFormView.items.length === 1 && document.querySelectorAll('#offlineItemRows .offline-product-row').length === 1);
    assert.equal(await page.$eval('#offlineItemRows .offline-product-row input', el => el.value), '1');
    await page.evaluate(() => { for (let i = 0; i < 120; i++) addOfflineItemRow(); });
    assert.equal(await page.evaluate(() => offlineFormView.items.length), 100);
    await page.waitForFunction(() => document.querySelectorAll('#offlineItemRows .offline-product-row').length === 100);
    assert.equal(await page.$eval('#msg', el => el.textContent), '每单最多 100 项商品');
    await page.evaluate(() => { while (offlineFormView.items.length > 1) removeOfflineItemRow(1); });
    assert.equal(await page.evaluate(() => [offlineFormView.items.length, document.querySelectorAll('#offlineItemRows .offline-product-row').length].join()), '1,1');
    await page.evaluate(() => {
      window.addressFetch = window.fetch; window.addressMode = 'error'; window.addressCalls = 0;
      window.fetch = (url, options) => /\/addresses$/.test(String(url))
        ? (window.addressCalls++, Promise.resolve(new Response(JSON.stringify(window.addressMode === 'error' ? { message: '模拟地址簿不可用' } : window.addressMode === 'empty' ? [] : [
          { id: 'addr-a', contact: '张三', phone: '13800000009', region: '北京', detail: '甲路', isDefault: true },
          { id: 'addr-b', contact: '李四', phone: '13800000008', region: '上海', detail: '乙路', isDefault: false },
        ]), { status: window.addressMode === 'error' ? 503 : 200, headers: { 'Content-Type': 'application/json' } })))
        : window.addressFetch(url, options);
    });
    await page.select('#offlinePickupType', 'home');
    // 前面经过两次 reload，经典状态 offlineProfiles 已清空：重新真实查询并点“选择”。
    await typeInto('#offlineCustomerQuery', '13800000001');
    await page.click('#offlineCustomerSearchBtn');
    await page.waitForFunction(() => document.querySelectorAll('#offlineCustomerResults .offline-customer-choice').length === 1);
    await page.click('#offlineCustomerResults .offline-customer-choice .mini-btn');
    await page.waitForFunction(() => offlineFormView.address.phase === 'error');
    assert.equal(await page.$eval('#offlineProfileAddressPicker', el => el.textContent), '地址簿加载失败：模拟地址簿不可用 重试');
    // 夹具 fetch 同步 resolve，loading 可能在同一次 React 提交内直接变 error，等瞬态会偶发超时；改为等“确实又发了一次地址簿请求”。
    const addressCallsBefore = await page.evaluate(() => window.addressCalls);
    await page.waitForSelector('#offlineProfileAddressPicker .mini-btn'); await page.click('#offlineProfileAddressPicker .mini-btn');
    await page.waitForFunction(n => window.addressCalls > n, {}, addressCallsBefore);
    await page.waitForFunction(() => offlineFormView.address.phase === 'error');
    await page.evaluate(() => { window.addressMode = 'empty'; });
    await page.waitForSelector('#offlineProfileAddressPicker .mini-btn'); await page.click('#offlineProfileAddressPicker .mini-btn');
    await page.waitForFunction(() => offlineFormView.address.phase === 'empty');
    assert.equal(await page.$eval('#offlineProfileAddressPicker', el => el.textContent), '该档案暂无地址，请在下方手工填写。');
    // 为空态没有重试按钮（原设计）：直接重新加载地址簿。
    await page.evaluate(() => { window.addressMode = 'full'; loadOfflineProfileAddressOptions(selectedOfflineProfile.id); });
    await page.waitForFunction(() => offlineFormView.address.phase === 'ready' && document.getElementById('offlineProfileAddressSelect'));
    // 四个字段为空时自动套用默认地址，下拉同步显示默认项。
    assert.deepEqual(await page.evaluate(() => ['offlineContact', 'offlinePhone', 'offlineRegion', 'offlineDetail'].map(id => document.getElementById(id).value)), ['张三', '13800000009', '北京', '甲路']);
    assert.equal(await page.$eval('#offlineProfileAddressSelect', el => [el.options.length, el.value, el.options[2].textContent].join('|')), '3|addr-a|李四 · 13800000008 · 上海 乙路');
    await page.select('#offlineProfileAddressSelect', 'addr-b');
    assert.deepEqual(await page.evaluate(() => ['offlineContact', 'offlineRegion', 'offlineDetail'].map(id => document.getElementById(id).value)), ['李四', '上海', '乙路']);
    assert.deepEqual(await page.evaluate(() => { const d = JSON.parse(localStorage.getItem(OFFLINE_DRAFT_KEY)); return [d.contact, d.detail]; }), ['李四', '乙路']);
    await page.select('#offlinePickupType', 'store');
    assert.equal(await page.$eval('#offlineAddressPickerWrap', el => el.classList.contains('hidden')), true, 'store pickup hides the address picker');
    assert.equal(await page.$eval('#offlineSlotWrap', el => el.classList.contains('hidden')), true, 'store pickup hides the slot picker');
    await page.evaluate(() => { window.fetch = window.addressFetch; });
    await page.evaluate(() => { document.querySelector('.offline-order-card').open = true; });
    for (const width of [1280, 390]) {
      await page.setViewport({ width, height: 1000 });
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      assert.ok(dimensions.scroll <= dimensions.view + 1, `Horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
    }
    await page.evaluate(() => switchTab('stats'));
    await page.waitForFunction(() => document.getElementById('statsSourceBreakdown').textContent.includes('门店代录：'));
    await page.waitForFunction(() => document.querySelectorAll('#statsKpiMount .jf-stat-card').length === 4);
    assert.equal(await page.$eval('#stOrders', el => el.textContent), await page.$eval('#statsKpiMount .jf-stat-card:nth-child(1) .jf-stat-value', el => el.textContent));
    assert.equal(await page.$eval('#stRevenue', el => el.textContent), await page.$eval('#statsKpiMount .jf-stat-card:nth-child(2) .jf-stat-value', el => el.textContent));
    assert.equal(await page.$eval('#stAvg', el => el.textContent), await page.$eval('#statsKpiMount .jf-stat-card:nth-child(3) .jf-stat-value', el => el.textContent));
    assert.equal(await page.$eval('#stItems', el => el.textContent), await page.$eval('#statsKpiMount .jf-stat-card:nth-child(4) .jf-stat-value', el => el.textContent));
    // React 趋势图与热门商品：与接口下发的视图状态一一对应，趋势柱具备可访问语义。
    await page.waitForFunction(() => statsReportView && document.querySelectorAll('#trendChart .trend-bar').length > 0);
    const report = await page.evaluate(() => statsReportView);
    assert.equal(await page.$$eval('#trendChart .trend-bar', bars => bars.length), report.trend.length);
    assert.equal(await page.$$eval('#topProducts .product-item', items => items.length), report.topProducts.length);
    assert.equal(await page.$eval('#trendChart .trend-bar', bar => bar.getAttribute('role')), 'listitem');
    assert.equal(await page.$eval('#topProducts .product-item:last-child .product-rank', el => el.textContent), String(report.topProducts.length));
    assert.ok((await page.$eval('#trendChart', el => el.textContent)).includes(report.trend[report.trend.length - 1].date.slice(5)));
    assert.ok((await page.$eval('#trendChart .trend-bar', bar => bar.style.height)).endsWith('%'));
    assert.match(await page.$eval('#stAvg', el => el.textContent), /^\d+\.\d{2}$/, 'avg order value keeps 2 decimal places');
    assert.equal(await page.$$eval('#statusFunnel .stats-funnel-item', items => items.length), 8, 'status funnel renders 8 operational stages');
    await page.evaluate(() => setStatsTrendDays(14));
    await page.waitForFunction(() => document.querySelectorAll('#trendChart .trend-bar').length === 14);
    await page.evaluate(() => setStatsTrendDays(7));
    await page.waitForFunction(() => document.querySelectorAll('#trendChart .trend-bar').length === 7);
    for (const width of [1280, 390]) {
      await page.setViewport({ width, height: 1000 });
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      assert.ok(dimensions.scroll <= dimensions.view + 1, `Statistics horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
      assert.equal(await page.$eval('.jf-stats-grid', el => getComputedStyle(el).gridTemplateColumns.split(' ').length), width <= 768 ? 2 : 4);
    }
    // 一期档案在 Web 端的同意、创建防重、编辑和停用保持可用。
    await page.evaluate(phone => {
      switchTab('member'); showCustomerProfileForm();
      document.getElementById('profileName').value = '浏览器档案验收';
      document.getElementById('profilePhone').value = phone;
      document.getElementById('profileAddress').value = '浏览器验收联系地址1号';
      document.getElementById('profileNote').value = '浏览器验收服务备注';
      document.getElementById('profileConsent').checked = false;
    }, profilePhone);
    await page.evaluate(() => createCustomerProfile());
    assert.equal(await page.$eval('#profileName', el => el.value), '浏览器档案验收');
    await page.evaluate(() => {
      document.getElementById('profileConsent').checked = true;
      window.originalFetch = window.fetch;
      window.profileCreates = 0;
      window.fetch = (url, options) => { if (String(url).endsWith('/staff/customers') && options?.method === 'POST') window.profileCreates++; return window.originalFetch(url, options); };
    });
    await page.evaluate(() => Promise.all([createCustomerProfile(), createCustomerProfile()]));
    assert.equal(await page.evaluate(() => window.profileCreates), 1);
    await page.waitForSelector('.customer-profile-row');
    const profileId = await page.$eval('.customer-profile-row', el => el.dataset.profile);
    assert.ok((await page.$eval('#profileDetailPanel', el => el.textContent)).includes('浏览器验收联系地址1号'));
    assert.ok((await page.$eval('#profileDetailPanel', el => el.textContent)).includes('浏览器验收服务备注'));
    // 仅夹具化统一账户响应；分别验证档案账户与线下独立分页账本，不发起真实充值。
    await page.evaluate(() => {
      window.originalBalanceFetch = window.fetch;
      window.offlineLedgerRequests = [];
      window.fetch = (url, options) => {
        const parsed = new URL(String(url));
        if (!parsed.pathname.includes('/staff/member-accounts/by-customer/')) return window.originalBalanceFetch(url, options);
        if (parsed.pathname.endsWith('/ledger')) {
          window.offlineLedgerRequests.push(parsed.searchParams);
          const currentPage = Number(parsed.searchParams.get('page') || 1);
          const items = currentPage === 1 ? [{ id: 'mock-ledger', type: 'recharge', deltaFen: 12345, balanceBeforeFen: 0, balanceAfterFen: 12345, sourceType: 'staff_recharge', sourceId: 'receipt-1', orderNo: 'JF-OFFLINE-LEDGER', channel: 'cash', operatorId: 'key', operatorName: '验收店员', note: '<验收流水>', status: 'posted', createdAt: '2026-11-24T10:00:00.000Z' }]
            : [{ id: 'mock-ledger-2', type: 'recharge', deltaFen: 100, balanceBeforeFen: 0, balanceAfterFen: 100, sourceType: 'staff_recharge', sourceId: 'receipt-2', operatorId: 'key', operatorName: '验收店员', note: '第二页流水', status: 'posted', createdAt: '2026-11-24T09:00:00.000Z' }];
          return Promise.resolve(new Response(JSON.stringify({ items, total: 11, page: currentPage, pageSize: 10, totalPages: 2 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return Promise.resolve(new Response(JSON.stringify({ profileId: 'mock-profile', account: { id: 'mock-account', status: 'active', currentBalanceFen: 12345, version: 7 }, links: [{ identityType: 'customer_profile' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      };
    });
    await page.evaluate(id => loadProfileBalance(id), profileId);
    await page.evaluate(async id => { document.getElementById('offlineLedgerType').value = 'recharge'; await loadOfflineBalanceLedger(id, 1); }, profileId);
    const offlineLedgerText = await page.$eval('#offlineBalanceLedgerList', el => el.textContent);
    assert.ok((await page.$eval('#profileBalancePanel', el => el.textContent)).includes('¥123.45'));
    assert.ok(offlineLedgerText.includes('<验收流水>') && offlineLedgerText.includes('JF-OFFLINE-LEDGER'));
    assert.ok(offlineLedgerText.includes('+¥123.45') && offlineLedgerText.includes('¥0.00 → ¥123.45'));
    assert.ok(offlineLedgerText.includes('验收店员') && offlineLedgerText.includes('第 1/2 页'));
    assert.equal(await page.$('#offlineBalanceLedgerList script'), null);
    assert.equal(await page.$eval('#profileBalancePanel [data-recharge-confirm]', el => el.checked), false);
    await page.evaluate(id => loadOfflineBalanceLedger(id, 2), profileId);
    await page.waitForFunction(() => document.getElementById('offlineBalanceLedgerList').textContent.includes('第 2/2 页'));
    assert.ok((await page.$eval('#offlineBalanceLedgerList', el => el.textContent)).includes('第二页流水'));
    const offlineLedgerQuery = await page.evaluate(() => Object.fromEntries(window.offlineLedgerRequests.find(params => params.get('type'))));
    assert.equal(offlineLedgerQuery.type, 'recharge'); assert.equal(offlineLedgerQuery.pageSize, '10');
    for (const width of [1280, 390]) {
      await page.setViewport({ width, height: 1000 });
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      assert.ok(dimensions.scroll <= dimensions.view + 1, `Offline ledger horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
    }
    await page.evaluate(() => { window.fetch = window.originalBalanceFetch; });
    await page.evaluate(id => editCustomerProfile(id), profileId);
    await page.$eval('#profileEditArea [data-field="status"]', el => el.value = 'disabled');
    await page.$eval('#profileEditArea [data-field="note"]', el => el.value = '验收停用');
    await page.$eval('#profileEditArea [data-field="address"]', el => el.value = '更新后的验收地址2号');
    await page.evaluate(id => saveCustomerProfile(id), profileId);
    assert.ok((await page.$eval('.customer-profile-row', el => el.textContent)).includes('已停用'));
    await page.evaluate(id => editCustomerProfile(id), profileId);
    assert.equal(await page.$eval('#profileEditArea [data-field="status"]', el => el.value), 'disabled');
    assert.equal(await page.$eval('#profileEditArea [data-field="address"]', el => el.value), '更新后的验收地址2号');
    assert.equal(await page.$eval('#profileEditArea [data-field="note"]', el => el.value), '验收停用');
    await page.evaluate(() => switchMemberWorkspace('online'));
    await page.evaluate(() => {
      window.originalLedgerFetch = window.fetch;
      window.ledgerRequests = [];
      window.fetch = (url, options) => {
        if (String(url).includes('/staff/member-accounts/online-ledger')) {
          const parsed = new URL(String(url));
          window.ledgerRequests.push(parsed.searchParams);
          if (parsed.pathname.endsWith('/export')) {
            window.exportAuth = options.headers['x-staff-key'];
            return Promise.resolve(new Response('\uFEFF"会员ID"\r\n"online-user"', { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8' } }));
          }
          const page = Number(parsed.searchParams.get('page'));
          return Promise.resolve(new Response(JSON.stringify({
            summary: { count: 21, rechargeFen: 0, spendFen: 5250, refundFen: 0, netDeltaFen: -5250 },
            items: [{ id: 'web-ledger', userId: 'online-user', nickname: '<线上验收>', phone: '13800000001', deltaFen: -250, balanceBeforeFen: 10000, balanceAfterFen: 9750, type: 'spend', status: 'posted', sourceType: 'order_spend', sourceId: 'online-order', orderNo: 'JF20261127001', operatorId: 'key', operatorName: '门店后台', note: '<余额验收>', createdAt: '2026-11-27T08:00:00.000Z' }],
            total: 21, page, pageSize: 10, totalPages: 3,
          }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return window.originalLedgerFetch(url, options);
      };
      document.getElementById('ledgerMember').value = '13800000001';
      document.getElementById('ledgerType').value = 'spend';
      document.getElementById('ledgerStartAt').value = '2026-11-01T00:00';
      document.getElementById('ledgerEndAt').value = '2026-11-30T23:59';
      document.getElementById('ledgerPageSize').value = '10';
    });
    await page.evaluate(() => loadOnlineBalanceLedger(1));
    await page.waitForSelector('.online-ledger-table tbody tr');
    assert.ok((await page.$eval('#onlineBalanceLedgerList', el => el.textContent)).includes('JF20261127001'));
    assert.ok((await page.$eval('#onlineBalanceLedgerList', el => el.textContent)).includes('¥100.00 → ¥97.50'));
    assert.ok((await page.$eval('#onlineBalanceLedgerList', el => el.textContent)).includes('<线上验收>'));
    assert.equal(await page.$eval('#onlineBalanceLedgerList script', el => el.textContent).catch(() => null), null);
    const ledgerQuery = await page.evaluate(() => ({ member: window.ledgerRequests[0].get('member'), type: window.ledgerRequests[0].get('type'), startAt: window.ledgerRequests[0].get('startAt'), endAt: window.ledgerRequests[0].get('endAt'), pageSize: window.ledgerRequests[0].get('pageSize') }));
    assert.equal(ledgerQuery.member, '13800000001'); assert.equal(ledgerQuery.type, 'spend'); assert.equal(ledgerQuery.pageSize, '10');
    assert.ok(ledgerQuery.startAt && ledgerQuery.endAt);
    await page.evaluate(() => loadOnlineBalanceLedger(2));
    await page.waitForFunction(() => window.ledgerRequests.length === 4 && document.getElementById('onlineBalanceLedgerList').textContent.includes('第 2/3 页'));
    const exportResult = await page.evaluate(async () => {
      const originalCreate = URL.createObjectURL; const originalClick = HTMLAnchorElement.prototype.click;
      let exportedBlob; URL.createObjectURL = blob => { exportedBlob = blob; return originalCreate(blob); }; HTMLAnchorElement.prototype.click = function() {};
      try { await exportOnlineBalanceLedger(); return { text: exportedBlob ? await exportedBlob.text() : '', auth: window.exportAuth, filters: Object.fromEntries(window.ledgerRequests[window.ledgerRequests.length - 1]) }; }
      finally { URL.createObjectURL = originalCreate; HTMLAnchorElement.prototype.click = originalClick; }
    });
    assert.ok(exportResult.text.includes('online-user')); assert.equal(exportResult.auth, 'offline-verification-only');
    assert.equal(exportResult.filters.member, ledgerQuery.member); assert.equal(exportResult.filters.type, ledgerQuery.type);
    assert.equal(exportResult.filters.startAt, ledgerQuery.startAt); assert.equal(exportResult.filters.endAt, ledgerQuery.endAt); assert.equal(exportResult.filters.page, undefined);
    await page.setViewport({ width: 390, height: 1000 });
    const ledgerDimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
    assert.ok(ledgerDimensions.scroll <= ledgerDimensions.view + 1, `Online ledger horizontal overflow: ${JSON.stringify(ledgerDimensions)}`);
    await page.setViewport({ width: 1280, height: 1000 });
    await page.evaluate(() => { window.fetch = window.originalLedgerFetch; });
    await page.evaluate(() => { window.fetch = window.originalFetch; switchTab('order'); });
    await typeInto('#offlineCustomerQuery', profilePhone);
    await page.evaluate(() => searchOfflineCustomers());
    assert.equal(await page.evaluate(() => offlineProfiles.length), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: tab pages parsed inside main and rendered at the top when switching (catalog/ext/member/content/team/stats/marketing/redeem), PASS: React offline order form (controlled fields, customer search error/retry/select, slot picker clicks, row add/remove and 100-row cap, address book error/empty/retry/default autofill, all controls locked while a request is pending), PASS: React garment entry form (controlled inputs persist drafts, add/remove rows, 50-row cap, photo upload failure/success/remove, controls disabled while saving, double submit sends once), React garment list (piece count, no per-garment status flow, row actions, photo input, per-garment internal note save/clear, read-only scan card),React order status tabs and bulk toolbar (11-tab contract, real click switches filters and highlight, closed tab, type filter resets status, select-all click, controlled target kept across reload, empty target/selection/declined confirm send nothing, busy disables and blocks resubmit, one real transition request), React order queue (7-cell DOM contract, keyboard open, controlled select/select-all, pagination buttons, 503 retry, empty state, mobile address cell), React stats report (trend bars/top products), all-order pagination beyond 50, miniapp-style slot selection/restore, profile address autofill, offline balance ledger filtering/pagination/rendering, draft idempotency, double submit, payment/refund, garment print/internal note, online CSV export, profile workflows and 1280px/390px overflow checks.');
  } finally { if (browser.connected) await browser.close().catch(error => console.error('Browser cleanup:', error.message)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
