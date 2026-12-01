// 浏览器验收：仅允许回环地址，使用 check-offline-orders.cjs --serve 创建的隔离数据。
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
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
  page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt' ? '浏览器验收已实际退还' : undefined));
  /** 受控输入：全选已有内容后真实键入（代替 el.value= 直接赋值）。 */
  const typeInto = async (selector, text) => { await page.$eval(selector, el => el.select()); await page.type(selector, text); };
  try {
    await page.setViewport({ width: 1280, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    // 布局回归：页签容器必须由解析器留在 main 内。曾有 </section> 误写成 </div>，使商品/外部券/会员/装修/店员/数据/营销被顶出 main、
    // 落到满高 .layout 下方（切页签时整屏空白），且密钥锁定态也藏不住它们。
    const layoutPages = () => page.evaluate(() => [...document.querySelectorAll('.tab-page')].map(p => ({ id: p.id, inMain: !!p.closest('#workspace'), hidden: p.classList.contains('hidden'), top: Math.round(p.getBoundingClientRect().top) })));
    const expectPages = ['tab-redeem', 'tab-order', 'tab-catalog', 'tab-ext', 'tab-member', 'tab-content', 'tab-team', 'tab-stats', 'tab-marketing'];
    let pages = await layoutPages();
    assert.deepEqual(pages.map(p => p.id), expectPages);
    assert.ok(pages.every(p => p.inMain), 'every .tab-page must be parsed inside #workspace: ' + JSON.stringify(pages));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.tab-page')].filter(p => getComputedStyle(p).display !== 'none').map(p => p.id)), [], 'locked layout hides all tab pages');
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
    // React 订单详情：待支付时渲染取消按钮与线下收款框；收款框金额默认等于应付金额，按钮真实调用经典脚本（金额不符只在前端拦截）。
    assert.deepEqual(await page.$$eval('#oActions > button', buttons => buttons.map(button => [button.className, button.textContent])), [['btn-line', '转为：已取消']]);
    assert.equal(await page.$eval('#offlinePayAmount', el => el.value), (order.payableFen / 100).toFixed(2));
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
    // 收款后订单重新发布（seq 递增整体重挂载）：收款框消失，出现“转为：已收衣”与线下退款入口。
    assert.equal(await page.$('#offlinePaySubmit'), null);
    assert.deepEqual(await page.$$eval('#oActions > button', buttons => buttons.map(button => [button.className, button.textContent])), [['btn-gold', '转为：已收衣'], ['btn-line', '转为：异常'], ['btn-line', '登记已线下退款']]);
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
    // React 衣物列表：汇总、流程步骤、复核状态与档案行来自同一视图状态；补拍 input 由 React 渲染并交给经典脚本处理上传。
    assert.ok((await page.$eval('#gSummary', el => el.textContent)).includes('1 / 1 件已建档'));
    assert.deepEqual(await page.$$eval('#gFlow [data-step]', steps => steps.map(step => [step.dataset.step, step.className])), [['intake', 'done'], ['entry', 'done'], ['review', 'active']]);
    assert.equal(await page.$eval('#gReviewState', el => el.textContent), '建档复核：待复核');
    assert.deepEqual(await page.$$eval('#gList .g-item[data-garment-id]', rows => rows.map(row => row.dataset.garmentId)), await page.evaluate(() => currentOrderGarments.map(garment => garment.id)));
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
    await page.evaluate(() => reviewGarments());
    await page.waitForFunction(() => document.getElementById('gReviewState').textContent.includes('已复核'));
    assert.deepEqual(await page.$$eval('#gFlow [data-step]', steps => steps.map(step => [step.dataset.step, step.className])), [['intake', 'done'], ['entry', 'done'], ['review', 'done']]);
    // 点击档案行里 React 渲染的“→洗护中”：桥接必须把 garment/status/statusText 原样传给经典脚本 advanceGarment。
    const garmentButtons = '#gList .g-item .g-item-actions button';
    const washingIndex = await page.evaluate(selector => [...document.querySelectorAll(selector)].findIndex(button => button.textContent === '→洗护中'), garmentButtons);
    assert.ok(washingIndex >= 0, 'garment row exposes the washing transition');
    await (await page.$$(garmentButtons))[washingIndex].click();
    await page.waitForFunction(() => currentOrderGarments[0]?.status === 'washing');
    assert.equal(await page.evaluate(() => currentOrderGarments[0].version), 2);
    assert.equal(await page.evaluate(() => currentOrderGarments[0].statusLogs.length), 1);
    // 异常工作台真实隔离接口：保存阶段、历史与解决记录，不隐式推进衣物状态。
    await page.evaluate(() => advanceGarment(currentOrderGarments[0], 'exception', '异常'));
    await page.waitForFunction(() => currentOrderGarments[0]?.status === 'exception');
    await page.evaluate(async () => { document.getElementById('garmentQueueType').value = 'exception'; document.getElementById('garmentExceptionStage').value = ''; await loadGarmentQueue(1); const task = garmentQueueTasks.find(item => item.garment?.id === currentOrderGarments[0].id); await showGarmentException(task.garment); });
    await page.type('#exceptionOwner', '浏览器责任店员');
    await page.select('#exceptionStage', 'awaiting_customer'); await page.type('#exceptionResult', '已复检，等待顾客确认');
    await page.click('#exceptionResolutionForm button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('#exceptionHistory')?.textContent.includes('等待顾客确认'));
    assert.ok((await page.$eval('#exceptionHistory', el => el.textContent)).includes('key'));
    await page.select('#exceptionStage', 'resolved'); await page.$eval('#exceptionResult', el => el.value = '顾客已确认处理结果');
    await page.click('#exceptionResolutionForm button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('#exceptionHistory')?.textContent.includes('顾客已确认处理结果'));
    assert.ok((await page.$eval('#exceptionHistory', el => el.textContent)).includes('已复检'));
    // React 异常处理面板：保存成功后以服务端返回重新打开（seq 递增整体重挂载），非受控表单回到服务端最新值。
    await page.waitForFunction(() => document.getElementById('exceptionStage')?.value === 'resolved' && document.getElementById('exceptionResult')?.value === '顾客已确认处理结果');
    assert.equal(await page.$eval('#exceptionOwner', el => el.value), '浏览器责任店员');
    assert.equal(await page.$eval('#exceptionResolutionForm button[type="submit"]', el => el.disabled), false);
    assert.equal(await page.$$eval('#exceptionHistory .ops-task', rows => rows.length), 2);
    // 只读态 / 加载中 / 历史失败 / 保存错误提示由视图状态驱动；关闭后 DOM 清空、面板隐藏。label 同时作为 seq（重挂载键）与衣物号（等待条件）。
    const fixtureGarmentId = await page.evaluate(() => currentOrderGarments[0].id);
    const panelFixture = (label, patch) => page.evaluate(view => publishExceptionPanel(view), { phase: 'open', seq: label, garment: { id: fixtureGarmentId, garmentNo: label, version: 3, statusText: '洗护中' }, writable: true, history: { phase: 'ready', rows: [] }, saving: false, saveError: '', ...patch });
    const panelReady = label => page.waitForFunction(text => document.querySelector('#garmentExceptionPanel h3')?.textContent.includes(text), {}, label);
    await panelFixture('只读样例', { writable: false });
    await panelReady('只读样例');
    assert.equal(await page.$eval('#exceptionResolutionForm button[type="submit"]', el => el.disabled), true);
    assert.ok((await page.$eval('#garmentExceptionPanel .member-field-note', el => el.textContent)).includes('当前仅可查看历史。'));
    assert.equal(await page.$eval('#exceptionHistory', el => el.textContent), '暂无跟进记录。');
    await panelFixture('加载样例', { history: { phase: 'loading', message: '正在读取处理历史…' }, saving: true });
    await panelReady('加载样例');
    assert.equal(await page.$eval('#exceptionHistory', el => el.textContent), '正在读取处理历史…');
    assert.equal(await page.$eval('#exceptionResolutionForm button[type="submit"]', el => el.disabled), true);
    await panelFixture('失败样例', { history: { phase: 'error', message: '历史接口 503' }, saveError: '保存失败，请重试' });
    await panelReady('失败样例');
    assert.equal(await page.$eval('#exceptionHistory', el => el.textContent), '历史接口 503');
    assert.equal(await page.$eval('#exceptionSaveError', el => el.textContent), '保存失败，请重试');
    await page.click('#garmentExceptionPanel .member-close-button');
    assert.equal(await page.$eval('#garmentExceptionPanel', panel => panel.classList.contains('hidden')), true);
    assert.equal(await page.$eval('#garmentExceptionPanel', panel => panel.children.length), 0);
    await page.evaluate(async () => { await loadGarments(currentOrder.id); });
    assert.equal(await page.evaluate(() => currentOrderGarments[0].status), 'exception');
    assert.equal(await page.evaluate(() => currentOrderGarments[0].exceptionStage), 'resolved');
    await page.evaluate(async () => { document.getElementById('garmentExceptionStage').value = 'resolved'; await loadGarmentQueue(1); });
    assert.ok((await page.$eval('#garmentQueueList', el => el.textContent)).includes('顾客已确认处理结果'));
    // React 洗护待办队列：行与视图状态一致，按钮真实打开处理面板/订单，空态、503 重试、分页接线与手机布局。
    const queueLoad = pageNumber => page.evaluate(page => loadGarmentQueue(page), pageNumber);
    await page.evaluate(() => { document.getElementById('garmentQueueType').value = 'exception'; document.getElementById('garmentExceptionStage').value = 'resolved'; document.getElementById('garmentQueueOrderStatus').value = ''; });
    await queueLoad(1);
    assert.equal(await page.evaluate(() => garmentQueueView.phase), 'ready');
    assert.ok(await page.evaluate(() => garmentQueueTasks.length >= 1));
    assert.equal(await page.$$eval('#garmentQueueList .ops-task', rows => rows.length), await page.evaluate(() => garmentQueueTasks.length));
    assert.equal(await page.$$eval('#garmentQueueList .ops-task[data-task-type="exception"]', rows => rows.length), await page.evaluate(() => garmentQueueTasks.length));
    assert.ok((await page.$eval('#garmentQueueList', el => el.textContent)).includes('顾客已确认处理结果'));
    assert.deepEqual(await page.$$eval('#garmentQueueList .ops-task:first-child .ops-task-actions button', buttons => buttons.map(button => button.textContent)), ['处理 / 历史', '查看衣物']);
    const exceptionGarmentNo = await page.evaluate(() => currentOrderGarments[0].garmentNo);
    // 隔离服务是内存态，历史运行可能留下其它异常任务：按衣物号定位本次任务的行，不假设首行。
    const exceptionRowIndex = await page.evaluate(no => garmentQueueTasks.findIndex(task => task.garment?.garmentNo === no), exceptionGarmentNo);
    assert.ok(exceptionRowIndex >= 0, 'current garment appears in the resolved-exception queue');
    const exceptionRow = `#garmentQueueList .ops-task:nth-child(${exceptionRowIndex + 1})`;
    assert.ok((await page.$eval(exceptionRow, el => el.textContent)).includes(exceptionGarmentNo));
    await page.click(`${exceptionRow} .mini-btn:not(.ok)`);
    await page.waitForFunction(no => !document.getElementById('garmentExceptionPanel').classList.contains('hidden') && document.querySelector('#garmentExceptionPanel h3')?.textContent.includes(no), {}, exceptionGarmentNo);
    assert.equal(await page.$eval('#exceptionResolutionForm button[type="submit"]', button => button.disabled), false, 'garment is still in exception status, so the resolution form stays writable');
    await page.click('#garmentExceptionPanel .member-close-button');
    assert.equal(await page.$eval('#garmentExceptionPanel', panel => panel.classList.contains('hidden')), true);
    await page.evaluate(() => { window.savedOrderView = currentOrder; document.getElementById('orderNo').value = ''; showOrderList(); });
    // 处理面板的平滑滚动可能仍在动画：先取消滚动并等两帧布局稳定，避免点击落空（时序抖动，非功能问题）。
    const viewQueueButton = selector => {
      document.querySelector(selector).scrollIntoView({ behavior: 'instant', block: 'center' });
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    };
    await page.evaluate(viewQueueButton, `${exceptionRow} .mini-btn.ok`);
    await page.click(`${exceptionRow} .mini-btn.ok`);
    await page.waitForFunction(id => currentOrder?.id === id, {}, await page.evaluate(() => window.savedOrderView.id));
    // 空态：无匹配待办时显示引导，不残留任务行。
    await page.evaluate(() => { document.getElementById('garmentQueueType').value = 'missing'; document.getElementById('garmentQueueOrderStatus').value = 'cancelled'; });
    await queueLoad(1);
    assert.equal(await page.$eval('#garmentQueueList .order-empty-title', el => el.textContent), '当前没有符合条件的待办任务');
    assert.equal(await page.$$eval('#garmentQueueList .ops-task', rows => rows.length), 0);
    // 失败态：显示服务端消息，重试按钮恢复列表（隔离数据不足一页，故无分页）。
    await page.evaluate(() => {
      document.getElementById('garmentQueueType').value = 'all'; document.getElementById('garmentQueueOrderStatus').value = '';
      window.queueFetch = window.fetch;
      window.fetch = (url, options) => String(url).includes('/staff/garment-work-queue')
        ? Promise.resolve(new Response(JSON.stringify({ message: '模拟待办暂不可用' }), { status: 503, headers: { 'Content-Type': 'application/json' } }))
        : window.queueFetch(url, options);
    });
    await queueLoad(1);
    await page.waitForSelector('#garmentQueueList .order-error');
    assert.ok((await page.$eval('#garmentQueueList .order-error', el => el.textContent)).includes('模拟待办暂不可用'));
    assert.equal(await page.$('#garmentQueueList .online-ledger-pagination'), null, 'no pager for an error state');
    await page.evaluate(() => { window.fetch = window.queueFetch; });
    await page.click('#garmentQueueList .order-error .mini-btn');
    await page.waitForFunction(() => garmentQueueView.phase === 'ready' && document.querySelectorAll('#garmentQueueList .ops-task').length >= 1);
    // 分页接线（明确夹具）：共 3 页，按钮触发真实翻页请求并携带正确 page 参数。
    await page.evaluate(() => {
      window.queueFetch = window.fetch;
      window.garmentQueueRequests = [];
      window.fetch = (url, options) => {
        if (!String(url).includes('/staff/garment-work-queue')) return window.queueFetch(url, options);
        const params = new URL(String(url), location.origin).searchParams; window.garmentQueueRequests.push(params);
        const current = Number(params.get('page'));
        return Promise.resolve(new Response(JSON.stringify({ items: [{ taskType: 'review', garment: { garmentNo: 'JF-PAGER-GARMENT' }, order: { orderNo: 'JF-PAGER-ORDER', status: 'washing' }, detail: '分页夹具任务' }], total: 45, page: current, totalPages: 3, slaHours: 48, warningHours: 6 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      };
    });
    await queueLoad(1);
    await page.waitForFunction(() => document.querySelector('#garmentQueueList .online-ledger-pagination')?.textContent.includes('共 45 项 · 第 1/3 页'));
    assert.equal(await page.$eval('#garmentQueueList .online-ledger-pagination button:first-child', button => button.disabled), true);
    assert.equal(await page.$eval('#garmentQueueList .online-ledger-pagination button:last-child', button => button.disabled), false);
    assert.ok((await page.$eval('#garmentQueueList', el => el.textContent)).includes('待复核') && (await page.$eval('#garmentQueueList', el => el.textContent)).includes('JF-PAGER-GARMENT · 洗护中'));
    await page.click('#garmentQueueList .online-ledger-pagination button:last-child');
    await page.waitForFunction(() => document.querySelector('#garmentQueueList .online-ledger-pagination')?.textContent.includes('第 2/3 页'));
    assert.equal(await page.evaluate(() => window.garmentQueueRequests.at(-1).get('page')), '2');
    await page.click('#garmentQueueList .online-ledger-pagination button:first-child');
    await page.waitForFunction(() => document.querySelector('#garmentQueueList .online-ledger-pagination')?.textContent.includes('第 1/3 页'));
    await page.evaluate(() => { window.fetch = window.queueFetch; });
    await queueLoad(1);
    await page.waitForFunction(() => garmentQueueView.phase === 'ready' && !document.querySelector('#garmentQueueList .order-loading'));
    // 手机宽度下任务行纵向排列，不产生横向溢出。
    await page.setViewport({ width: 390, height: 1000 });
    assert.equal(await page.$eval('#garmentQueueList .ops-task', row => getComputedStyle(row).flexDirection), 'column');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Garment queue horizontal overflow at 390px');
    await page.setViewport({ width: 1280, height: 1000 });
    // “查看衣物”经由 openGarmentOrder 把订单号写入了搜索框（既有行为），复原以免影响后续全量列表断言。
    // 与原流程一致：loadOrder 不刷新衣物列表，推进前须经 loadGarments 取得最新版本。
    await page.evaluate(id => { document.getElementById('orderNo').value = ''; loadOrder(id); }, order.id);
    await page.waitForFunction(id => currentOrder?.id === id, {}, order.id);
    await page.evaluate(id => loadGarments(id), order.id);
    await page.waitForFunction(id => currentOrderGarments[0]?.orderId === id || currentOrderGarments.length > 0, {}, order.id);
    await page.evaluate(() => advanceGarment(currentOrderGarments[0], 'washing', '洗护中'));
    await page.waitForFunction(() => currentOrderGarments[0]?.status === 'washing');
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
      window.bulkConfirm = window.confirm;
      return staffOrders.findIndex(order => (order.nextStatuses || []).some(status => status.status === option));
    }, bulkOption);
    assert.ok(bulkRowIndex >= 0);
    await page.click(`#orderList .order-list-row:nth-child(${bulkRowIndex + 1}) .order-check`);
    await page.waitForFunction(() => selectedOrderIds.size === 1);
    await page.evaluate(() => { window.confirm = () => false; });
    await page.evaluate(() => bulkAdvanceOrders());
    assert.equal(await page.evaluate(() => [window.bulkStatusCalls.length, orderBulkView.busy].join()), '0,false', 'declining the confirm sends nothing');
    await page.evaluate(() => { window.confirm = () => true; });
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
    await page.evaluate(() => { window.fetch = window.bulkFetch; window.confirm = window.bulkConfirm; delete window.releaseBulk; });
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
    console.log('PASS: tab pages parsed inside main and rendered at the top when switching (catalog/ext/member/content/team/stats/marketing/redeem), PASS: React offline order form (controlled fields, customer search error/retry/select, slot picker clicks, row add/remove and 100-row cap, address book error/empty/retry/default autofill, all controls locked while a request is pending), PASS: React garment entry form (controlled inputs persist drafts, add/remove rows, 50-row cap, photo upload failure/success/remove, controls disabled while saving, double submit sends once), React exception panel (form wired to legacy submit, remount with server values, read-only/loading/error states, close clears DOM), React order detail (payment box, transition/refund actions wired to legacy script, remount after payment), React garment list (summary, flow steps, review state, row actions, photo input), React garment queue (rows match view state, exception/order buttons, empty, 503 retry, pager wiring via explicit fixture, mobile stacking), React order status tabs and bulk toolbar (11-tab contract, real click switches filters and highlight, closed tab, type filter resets status, select-all click, controlled target kept across reload, empty target/selection/declined confirm send nothing, busy disables and blocks resubmit, one real transition request), React order queue (7-cell DOM contract, keyboard open, controlled select/select-all, pagination buttons, 503 retry, empty state, mobile address cell), React stats report (trend bars/top products), all-order pagination beyond 50, miniapp-style slot selection/restore, profile address autofill, offline balance ledger filtering/pagination/rendering, draft idempotency, double submit, payment/refund, garment print/exception, online CSV export, profile workflows and 1280px/390px overflow checks.');
  } finally { if (browser.connected) await browser.close().catch(error => console.error('Browser cleanup:', error.message)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
