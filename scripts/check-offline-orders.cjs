// 本地隔离验证：强制内存后端，仅监听随机回环端口；不连接数据库或支付平台。
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', WECHAT_APPSECRET: '', NODE_ENV: 'test', STAFF_KEY: 'offline-verification-only' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { NestFactory } = require(path.join(root, 'node_modules/@nestjs/core'));
const { ValidationPipe } = require(path.join(root, 'node_modules/@nestjs/common'));
const { AppModule } = require(path.join(root, 'src/app.module'));
const { OrdersService } = require(path.join(root, 'src/orders/orders.service'));
const { MemberAccountService } = require(path.join(root, 'src/marketing/member-account.service'));

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api');
  if (process.argv.includes('--serve')) app.useStaticAssets(path.join(root, 'public'));
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  let checks = 0;
  let keepAlive = false;
  const admin = { 'x-staff-key': process.env.STAFF_KEY };
  const auth = token => ({ Authorization: `Bearer ${token}` });
  async function request(url, method = 'GET', data, headers = admin, expected) {
    const response = await fetch(`${base}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
    const body = await response.json();
    if (expected) assert.equal(response.status, expected, `${method} ${url}: ${JSON.stringify(body)}`);
    else assert.ok(response.ok, `${method} ${url}: ${JSON.stringify(body)}`);
    checks++;
    return body;
  }
  let key = 0;
  const draft = (profile, product, extra = {}) => ({ clientRequestId: `verify-offline-request-${++key}`, customerProfileId: profile.id, items: [{ productId: product.id, qty: 2 }], pickupType: 'store', ...extra });
  try {
    await request('/staff/customers?q=13', 'GET', undefined, {}, 403);
    // Express 默认路由大小写不敏感，大小写变化不得绕过全局门店鉴权。
    await request('/STAFF/customers?q=13', 'GET', undefined, {}, 403);
    await request('/staff/orders/offline', 'POST', {}, {}, 403);
    // 形似 /staff 的其他路径不是门店端路由，不应因前缀误判而进入守卫。
    await request('/staffing/customers?q=13', 'GET', undefined, {}, 404);
    const customer = await request('/auth/login', 'POST', { code: 'verify-customer' }, {});
    const clerk = await request('/auth/login', 'POST', { code: 'verify-clerk' }, {});
    const linkStatus = await request('/member-account/link-status', 'GET', undefined, auth(customer.token));
    assert.equal(linkStatus.linked, false); assert.equal(linkStatus.bindingAvailable, false); assert.equal(linkStatus.status, 'unavailable');
    await request('/member-account/link-status', 'GET', undefined, {}, 401);
    await request('/staff/member-accounts/online-ledger', 'GET', undefined, {}, 403);
    const emptyOnlineLedger = await request('/staff/member-accounts/online-ledger?page=1&pageSize=20');
    assert.deepEqual(emptyOnlineLedger, { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 });
    await request('/staff/member-accounts/online-ledger?type=unknown', 'GET', undefined, admin, 400);
    await request('/staff/member-accounts/online-ledger?startAt=2026-11-02&endAt=2026-11-01', 'GET', undefined, admin, 400);
    for (const url of ['/staff/online-members', '/staff/online-members/missing', '/staff/garment-work-queue', '/staff/garments/missing/exception-history', '/staff/member-accounts/online-ledger/report', '/staff/member-accounts/online-ledger/export']) {
      await request(url, 'GET', undefined, {}, 403);
      await request(url, 'GET', undefined, auth(customer.token), 403);
    }
    await request('/staff/online-members?page=0', 'GET', undefined, admin, 400);
    await request('/staff/online-members?level=7', 'GET', undefined, admin, 400);
    await request('/staff/online-members?startAt=2026-02-30', 'GET', undefined, admin, 400);
    await request('/staff/online-members/missing', 'GET', undefined, admin, 404);
    await request('/staff/garment-work-queue?pageSize=101', 'GET', undefined, admin, 400);
    await request('/staff/garment-work-queue?orderStatus=invalid', 'GET', undefined, admin, 400);
    await request('/staff/member-accounts/online-ledger/report?type=bad', 'GET', undefined, admin, 400);
    await request('/staff/member-accounts/online-ledger/export?startAt=bad', 'GET', undefined, admin, 400);
    const csvResponse = await fetch(`${base}/api/staff/member-accounts/online-ledger/export`, { headers: admin });
    assert.equal(csvResponse.status, 200); assert.ok(csvResponse.headers.get('content-type').includes('text/csv')); assert.ok(csvResponse.headers.get('content-disposition').includes('attachment'));
    const csvBytes = new Uint8Array(await csvResponse.arrayBuffer()); assert.deepEqual([...csvBytes.slice(0, 3)], [239, 187, 191]); checks++;
    await request('/staff/customers?q=13', 'GET', undefined, auth(customer.token), 403);
    const team = await request('/staff/team', 'POST', { userId: clerk.user.id, name: '验证店员' });
    const actorMeta = await request('/staff/meta'); assert.ok(actorMeta.staffMembers.some(member => member.name === '验证店员'));
    await request('/staff/meta', 'GET', undefined, { ...admin, 'x-staff-actor': Buffer.from('伪造店员').toString('base64') }, 403);
    await request('/staff/team', 'GET', undefined, auth(clerk.token), 403);
    const storeRules = await request('/staff/marketing/operations-rules');
    assert.equal(storeRules.welcomeCoupon.enabled, true); assert.equal(storeRules.delivery.singleFen, 500);
    const updatedRules = await request('/staff/marketing/operations-rules', 'POST', { ...storeRules, storedTiers: [...storeRules.storedTiers, { amountFen: 30000, bonusFen: 2500 }] });
    assert.ok(updatedRules.storedTiers.some(tier => tier.amountFen === 30000));
    await request('/staff/marketing/operations-rules', 'POST', { ...storeRules, storedTiers: [{ amountFen: 100, bonusFen: 500 }] }, admin, 400);
    await request('/staff/customers', 'POST', { name: '测试顾客', phone: '13800000001', consentConfirmed: false }, admin, 400);
    const profile = await request('/staff/customers', 'POST', { name: '测试顾客', phone: '138-0000-0001', consentConfirmed: true, address: '朝阳区测试路1号', note: '验证档案' });
    assert.equal(profile.phoneNormalized, '13800000001');
    assert.equal(profile.address, '朝阳区测试路1号'); assert.equal(profile.note, '验证档案');
    assert.ok(profile.consentConfirmedAt); assert.equal(profile.consentConfirmedBy, 'key');
    await request('/staff/customers', 'POST', { name: '重复', phone: '13800000001', consentConfirmed: true }, admin, 409);
    const search = await request('/staff/customers?q=138-0000'); assert.equal(search.profiles[0].id, profile.id);
    const secondProfile = await request('/staff/customers', 'POST', { name: '另一个顾客', phone: '13900000001', consentConfirmed: true });
    await request(`/staff/customers/${secondProfile.id}`, 'PUT', { phone: '13800000001' }, admin, 409);
    const updatedProfile = await request(`/staff/customers/${profile.id}`, 'PUT', { name: '更新顾客', address: '海淀区更新路2号', note: '档案已维护' }, auth(clerk.token));
    assert.equal(updatedProfile.address, '海淀区更新路2号'); assert.equal(updatedProfile.note, '档案已维护');
    const profileAddress = await request(`/staff/customers/${profile.id}/addresses`, 'POST', { contact: '测试顾客', phone: '13800000001', region: '北京朝阳区', detail: '测试路1号', isDefault: false });
    assert.equal(profileAddress.isDefault, true);
    const secondAddress = await request(`/staff/customers/${profile.id}/addresses`, 'POST', { contact: '家人', phone: '13800000002', region: '北京海淀区', detail: '测试路2号' });
    assert.equal(secondAddress.isDefault, false);
    const addressList = await request(`/staff/customers/${profile.id}/addresses`); assert.equal(addressList.length, 2);
    await request(`/staff/customers/${secondProfile.id}/addresses/${profileAddress.id}/default`, 'POST', undefined, admin, 404);
    const promotedAddress = await request(`/staff/customers/${profile.id}/addresses/${secondAddress.id}/default`, 'POST'); assert.equal(promotedAddress.isDefault, true);
    await request(`/staff/customers/${secondProfile.id}/addresses/${profileAddress.id}`, 'DELETE', undefined, admin, 404);
    const deletedDefault = await request(`/staff/customers/${profile.id}/addresses/${secondAddress.id}`, 'DELETE'); assert.equal(deletedDefault.deleted, true);
    assert.equal((await request(`/staff/customers/${profile.id}/addresses`))[0].isDefault, true);
    await request(`/staff/customers/${profile.id}/addresses`, 'POST', { contact: '无效', phone: '123', region: '北京', detail: '测试地址' }, admin, 400);
    const products = await request('/products', 'GET', undefined, {}); assert.ok(products.length);
    const product = products[0];
    const baseline = draft(profile, product, { remark: '顾客备注', payableFen: 1, paidFen: 99999 });
    const created = await request('/staff/orders/offline', 'POST', baseline);
    assert.equal(created.userId, null); assert.equal(created.customerProfileId, profile.id);
    assert.equal(created.source, 'staff_web'); assert.equal(created.status, 'pending_pay'); assert.equal(created.payStatus, 'unpaid');
    assert.equal(created.payableFen, product.priceFen * 2); assert.equal(created.deliveryFen, 0); assert.equal(created.paidFen, 0);
    assert.equal(created.remark, '顾客备注'); assert.equal(created.customer.nickname, '更新顾客');
    const repeat = await request('/staff/orders/offline', 'POST', baseline); assert.equal(repeat.id, created.id);
    await request('/staff/orders/offline', 'POST', { ...baseline, remark: '不同参数' }, admin, 409);
    const sameDraft = draft(profile, product);
    const concurrentCreates = await Promise.all([request('/staff/orders/offline', 'POST', sameDraft), request('/staff/orders/offline', 'POST', sameDraft)]);
    assert.equal(concurrentCreates[0].id, concurrentCreates[1].id);
    const list = await request('/staff/orders'); assert.ok(list.some(o => o.id === created.id && o.customer.phone === '13800000001'));
    const emptyOfflineLedger = await request(`/staff/member-accounts/by-customer/${profile.id}/ledger?page=1&pageSize=10`);
    assert.deepEqual(emptyOfflineLedger, { items: [], total: 0, page: 1, pageSize: 10, totalPages: 0, status: 'unavailable' });
    await request(`/staff/member-accounts/by-customer/${profile.id}/ledger`, 'GET', undefined, {}, 403);
    for (let index = 0; index < 55; index++) await request('/staff/orders/offline', 'POST', draft(profile, product, { remark: `分页验收-${index}` }));
    const firstOrderPage = await request('/staff/orders?page=1&pageSize=10');
    const sixthOrderPage = await request('/staff/orders?page=6&pageSize=10');
    assert.ok(firstOrderPage.total > 50); assert.equal(firstOrderPage.items.length, 10);
    assert.equal(firstOrderPage.totalPages, Math.ceil(firstOrderPage.total / 10)); assert.equal(sixthOrderPage.items.length, firstOrderPage.total - 50);
    assert.equal(new Set([...firstOrderPage.items, ...sixthOrderPage.items].map(order => order.id)).size, firstOrderPage.items.length + sixthOrderPage.items.length);
    const keywordOrderPage = await request(`/staff/orders?page=1&pageSize=10&keyword=${encodeURIComponent(created.orderNo)}`);
    assert.equal(keywordOrderPage.total, 1); assert.equal(keywordOrderPage.items[0].id, created.id);
    await request('/staff/orders?page=0&pageSize=10', 'GET', undefined, admin, 400);
    const legacyLimitedList = await request('/staff/orders'); assert.equal(legacyLimitedList.length, 50);
    const home = await request('/staff/orders/offline', 'POST', draft(profile, product, { pickupType: 'home', pickupSlot: '2026-12-01 14:00-16:00', contact: '联系人', phone: '138 0000 0002', region: '北京', detail: '测试地址1号' }), auth(clerk.token));
    assert.equal(home.source, 'staff_miniapp'); assert.equal(home.createdBy, clerk.user.id); assert.equal(home.deliveryFen, 500); assert.equal(home.address.phone, '13800000002');
    const zeroFee = await request('/staff/orders/offline', 'POST', draft(profile, product, { pickupType: 'home', deliveryFen: 0, pickupSlot: '2026-12-02 10:00-12:00', contact: '联系人', phone: '13800000002', region: '北京', detail: '地址2号' }));
    assert.equal(zeroFee.deliveryFen, 0);
    for (const fields of [{ pickupType: 'home' }, { items: [] }, { items: [{ productId: product.id, qty: 0 }] }, { deliveryFen: -1 }, { deliveryFen: 1000001 }, { pickupType: 'unknown' }, { clientRequestId: '' }, { items: [{ productId: 'missing', qty: 1 }] }]) {
      await request('/staff/orders/offline', 'POST', draft(profile, product, fields), admin, 400);
    }
    const balanceQuote = await request(`/staff/orders/${created.id}/balance`);
    assert.equal(balanceQuote.status, 'unavailable'); assert.equal(balanceQuote.canPay, false);
    await request(`/staff/orders/${created.id}/pay-balance`, 'POST', {}, admin, 400); // 内存后端没有可扣账本，不能模拟成功
    await request(`/staff/orders/${created.id}/offline-payment`, 'POST', { channel: 'cash', amountFen: 1 }, admin, 400);
    await request(`/staff/orders/${created.id}/offline-payment`, 'POST', { channel: 'stored', amountFen: created.payableFen }, admin, 400);
    const paymentBody = { channel: 'cash', amountFen: created.payableFen, note: '现金已当面收齐' };
    const paidResults = await Promise.all([0, 1].map(() => fetch(`${base}/api/staff/orders/${created.id}/offline-payment`, { method: 'POST', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify(paymentBody) })));
    assert.equal(paidResults.filter(r => r.ok).length, 1); assert.equal(paidResults.filter(r => r.status === 400).length, 1); checks += 2;
    const paid = await request(`/staff/orders/${created.id}`); assert.equal(paid.status, 'pending_pickup'); assert.equal(paid.payment.channel, 'cash'); assert.equal(paid.payment.note, paymentBody.note); assert.equal(paid.payment.staffId, 'key');
    const quickDraft = draft(profile, product, { remark: '柜台一步收款' });
    const quickBody = { ...quickDraft, payment: { channel: 'wechat_offline' } };
    const clerkActor = Buffer.from('验证店员').toString('base64');
    const quickPaid = await request('/staff/orders/offline/quick-pay', 'POST', quickBody, { ...admin, 'x-staff-actor': clerkActor });
    assert.equal(quickPaid.payStatus, 'paid'); assert.equal(quickPaid.payment.channel, 'wechat_offline'); assert.equal(quickPaid.payment.staffId, '验证店员');
    const quickRetry = await request('/staff/orders/offline/quick-pay', 'POST', quickBody, { ...admin, 'x-staff-actor': clerkActor }); assert.equal(quickRetry.id, quickPaid.id);
    await request(`/staff/orders/${created.id}/status`, 'POST', { status: 'cancelled' }, admin, 400);
    await request(`/staff/orders/${created.id}/status`, 'POST', { status: 'received' });
    const intake = { items: [{ requestKey: 'verify-garment-001', category: '外套', desc: '线下订单衣物' }], expectedGarmentCount: 1 };
    const createdGarments = await request(`/staff/orders/${created.id}/garments`, 'POST', intake);
    const garments = await request(`/staff/orders/${created.id}/garments`); assert.equal(garments.length, 1);
    const printed = await request('/staff/garments/labels/printed', 'POST', { ids: [garments[0].id] }); assert.equal(printed[0].labelStatus, 'printed');
    const reprinted = await request('/staff/garments/labels/printed', 'POST', { ids: [garments[0].id] }); assert.equal(reprinted[0].labelStatus, 'reprinted');
    assert.equal(garments[0].id, createdGarments[0].id); assert.equal(garments[0].version, 1);
    assert.deepEqual(garments[0].nextStatuses.map(s => s.status), ['washing', 'exception']);
    const retryGarments = await request(`/staff/orders/${created.id}/garments`, 'POST', intake);
    assert.equal(retryGarments[0].id, garments[0].id); assert.equal((await request(`/staff/orders/${created.id}/garments`)).length, 1);
    await request(`/staff/orders/${created.id}/garments`, 'POST', { items: [{ requestKey: 'verify-garment-001', category: '上衣', desc: '不同内容' }] }, admin, 409);
    await request(`/staff/orders/${created.id}/garments`, 'POST', { items: [{ requestKey: 'duplicate-key', category: '外套' }, { requestKey: 'duplicate-key', category: '上衣' }] }, admin, 400);
    await request(`/staff/orders/${created.id}/garments`, 'POST', { items: [{ category: '外套' }] }, admin, 400);
    const workspace = await request(`/staff/orders/${created.id}/garment-workspace`);
    assert.equal(workspace.actualCount, 1); assert.equal(workspace.expectedCount, 1); assert.equal(workspace.revision, 1); assert.equal(workspace.review.garmentReviewStatus, 'pending');
    // 2026-12-02：订单转洗护中不再要求建档复核（复核接口仍可用，见下）；"未建档不能推进"在下方 online 订单处验证。
    await request(`/staff/garments/${garments[0].id}/status`, 'POST', { status: 'washing', expectedVersion: 1 }, admin, 400);
    await request(`/staff/orders/${created.id}/garments/review`, 'POST', { status: 'reviewed', revision: 99 }, admin, 409);
    const reviewed = await request(`/staff/orders/${created.id}/garments/review`, 'POST', { status: 'reviewed', revision: 1 });
    assert.equal(reviewed.garmentReviewStatus, 'reviewed'); assert.equal(reviewed.reviewedRevision, 1);
    const reviewQueue = await request('/staff/garment-work-queue?type=review');
    assert.ok(!reviewQueue.items.some(task => task.order?.id === created.id), 'reviewed current version must leave pending-review queue');
    const countQueue = await request('/staff/garment-work-queue?type=count_mismatch');
    assert.ok(!countQueue.items.some(task => task.order?.id === created.id), 'matching expected garment count must not create mismatch');
    await request(`/staff/garments/${garments[0].id}/status`, 'POST', { status: 'exception', expectedVersion: 1 }, admin, 400);
    await request(`/staff/garments/${garments[0].id}/status`, 'POST', { status: 'exception', expectedVersion: 99, note: '版本冲突' }, admin, 409);
    const exception = await request(`/staff/garments/${garments[0].id}/status`, 'POST', { status: 'exception', expectedVersion: 1, note: '袖口污渍需复检' });
    assert.equal(exception.version, 2); assert.equal(exception.statusNote, '袖口污渍需复检'); assert.equal(exception.statusLogs.length, 1);
    const queue = await request('/staff/garment-work-queue?type=exception'); assert.equal(queue.total, 1); assert.equal(queue.items[0].stage, 'awaiting_review');
    await request(`/staff/garments/${garments[0].id}/exception-resolution`, 'POST', { owner: '店员A', stage: 'awaiting_customer', result: '已联系顾客', expectedVersion: 1 }, admin, 409);
    const exceptionResolvedStep = await request(`/staff/garments/${garments[0].id}/exception-resolution`, 'POST', { owner: '店员A', stage: 'awaiting_customer', result: '已联系顾客', expectedVersion: 2 });
    assert.equal(exceptionResolvedStep.exceptionStage, 'awaiting_customer'); assert.equal(exceptionResolvedStep.version, 3);
    const history = await request(`/staff/garments/${garments[0].id}/exception-history`);
    assert.equal(history.length, 1); assert.equal(history[0].actor, 'key'); assert.equal(history[0].owner, '店员A'); assert.equal(history[0].result, '已联系顾客'); assert.equal(history[0].version, 3);
    const customerQueue = await request('/staff/garment-work-queue?type=exception&exceptionStage=awaiting_customer'); assert.equal(customerQueue.total, 1);
    await request(`/staff/garments/${garments[0].id}/exception-resolution`, 'POST', { owner: '店员A', stage: 'resolved', result: '確認解决', expectedVersion: 2 }, admin, 409);
    const washing = await request(`/staff/garments/${garments[0].id}/status`, 'POST', { status: 'washing', expectedVersion: 3 });
    assert.equal(washing.statusLogs.length, 2); assert.equal(washing.statusLogs[1].staffId, 'key');
    const edited = await request(`/staff/garments/${garments[0].id}/photos`, 'POST', { photoUrls: [], desc: '修改后必须重新复核', expectedVersion: 4 });
    assert.equal(edited.version, 5);
    const invalidated = await request(`/staff/orders/${created.id}/garment-workspace`);
    assert.equal(invalidated.revision, 2); assert.equal(invalidated.review.garmentReviewStatus, 'pending');
    await request(`/staff/orders/${created.id}/garments/review`, 'POST', { status: 'reviewed', revision: 2 });
    // 内部备注（仅门店端）：trim、≤500、空串清空；不改档案 version / 订单 revision / 复核状态；衣物码查询与清单都带。
    await request(`/staff/garments/${garments[0].id}/note`, 'POST', { note: 'x'.repeat(501) }, admin, 400);
    await request(`/staff/garments/missing/note`, 'POST', { note: 'n' }, admin, 404);
    const noted = await request(`/staff/garments/${garments[0].id}/note`, 'POST', { note: '  袖口有旧污，勿用漂白  ' });
    assert.equal(noted.internalNote, '袖口有旧污，勿用漂白'); assert.equal(noted.version, 5); assert.equal(noted.updatedBy, 'key');
    const afterNote = await request(`/staff/orders/${created.id}/garment-workspace`); assert.equal(afterNote.revision, 2); assert.equal(afterNote.review.garmentReviewStatus, 'reviewed');
    assert.equal((await request(`/staff/orders/${created.id}/garments`))[0].internalNote, '袖口有旧污，勿用漂白');
    assert.equal((await request(`/staff/garments/${garments[0].garmentNo}`)).internalNote, '袖口有旧污，勿用漂白');
    await request(`/staff/garments/${garments[0].id}/note`, 'POST', { note: '' });
    assert.equal((await request(`/staff/orders/${created.id}/garments`))[0].internalNote, null);
    checks++;
    console.log('PASS: garment internal note is staff-only, trimmed, capped, does not bump version/revision, empty clears.');
    // 门店字典：小程序店员端运行时拉取；Web React 组件构建时 import 同一常量 → 产物里的页签必须与接口一致。
    await request('/staff/meta', 'GET', undefined, {}, 403);
    const meta = await request('/staff/meta');
    assert.deepEqual(meta.orderStatusTabs.map(t => t.label), ['进行中', '异常优先', '团购待使用', '待支付', '待取衣', '已收衣', '洗护中', '质检中', '待送回', '团购已使用/结束', '已完成/取消']);
    assert.equal(meta.orderStatusTabs[10].closed, true);
    assert.deepEqual(meta.orderTypes.map(t => t.value), ['', 'wash', 'offline', 'miniprogram', 'group']);
    for (const status of ['pending_pay', 'pending_pickup', 'received', 'washing', 'qc', 'pending_delivery', 'delivering', 'completed', 'cancelled', 'exception', 'active', 'locked', 'used', 'refunding', 'refunded', 'expired']) assert.ok(meta.statusText[status], `statusText missing ${status}`);
    assert.equal(meta.garmentFlow, false, 'garment flow is retired on web; miniapp must hide it');
    assert.equal(meta.garmentCategories[0], '外套');
    assert.match(meta.version, /^[0-9a-f]{12}$/);
    assert.equal((await request('/staff/meta')).version, meta.version, 'version is stable for identical content');
    const componentsDir = path.join(root, 'public/staff-components');
    const toolbarBuild = fs.readdirSync(componentsDir).filter(f => /^(order-toolbar|order-meta).*\.(js|mjs)$/.test(f)).map(f => fs.readFileSync(path.join(componentsDir, f), 'utf8')).join('\n');
    for (const tab of meta.orderStatusTabs) assert.ok(toolbarBuild.includes(tab.label), `order-toolbar.js build lacks tab "${tab.label}" — run npm run build:staff-ui`);
    const createdDto = await request(`/staff/orders/${created.id}`);
    assert.equal(createdDto.statusText, meta.statusText[createdDto.status], 'order rows use the shared status dictionary');
    checks++;
    console.log('PASS: staff meta is guarded, matches the 11 web tabs / 5 order types / status text, stable version, and the built toolbar contains every tab.');
    await request(`/staff/orders/${created.id}/status`, 'POST', { status: 'washing' });
    for (const status of ['qc', 'pending_delivery', 'delivering']) await request(`/staff/orders/${created.id}/status`, 'POST', { status });
    // 2026-12-02：衣物不再单独流转状态，"所有衣物 done"不再是完成整单的门禁。单独建一单验证：建档后衣物仍为 received 即可一路到已完成。
    const doneOrder = await request('/staff/orders/offline', 'POST', draft(profile, product, { remark: '完成门禁验证' }));
    await request(`/staff/orders/${doneOrder.id}/offline-payment`, 'POST', { channel: 'cash', amountFen: doneOrder.payableFen });
    await request(`/staff/orders/${doneOrder.id}/status`, 'POST', { status: 'received' });
    await request(`/staff/orders/${doneOrder.id}/garments`, 'POST', { items: [{ requestKey: 'verify-done-gate-001', category: '外套' }] });
    for (const status of ['washing', 'qc', 'pending_delivery', 'completed']) await request(`/staff/orders/${doneOrder.id}/status`, 'POST', { status });
    // 衣物状态不随订单流转：订单已完成，衣物仍是“已收衣”。
    assert.equal((await request(`/staff/orders/${doneOrder.id}/garments`))[0].status, 'received');
    await request(`/staff/orders/${created.id}/note`, 'POST', { note: '交接备注' });
    assert.equal((await request(`/staff/orders/${created.id}`)).staffNote, '交接备注');
    const mine = await request('/orders/mine', 'GET', undefined, auth(customer.token)); assert.ok(!mine.some(o => o.id === created.id));
    for (const [suffix, method] of [['', 'GET'], ['/garments', 'GET'], ['/cancel', 'POST'], ['/mock-pay', 'POST'], ['/pay-stored', 'POST']]) await request(`/orders/${created.id}${suffix}`, method, method === 'POST' ? {} : undefined, auth(customer.token), 403);
    await request(`/staff/orders/${created.id}/refund`, 'POST', {}, admin, 400);
    await request(`/staff/orders/${created.id}/refund`, 'POST', { offlineRefundConfirmed: true, reason: ' ' }, admin, 400);
    const refunded = await request(`/staff/orders/${created.id}/refund`, 'POST', { offlineRefundConfirmed: true, reason: '已实际退还现金' }, auth(clerk.token));
    assert.equal(refunded.payStatus, 'refunded'); assert.equal(refunded.payment.refundedBy, clerk.user.id); assert.equal(refunded.payment.refundNote, '已实际退还现金');
    const refundRetry = await request(`/staff/orders/${created.id}/refund`, 'POST', { offlineRefundConfirmed: true, reason: '已退款重试' });
    assert.equal(refundRetry.payment.refundNote, '已实际退还现金'); assert.equal(refundRetry.payment.refundedBy, clerk.user.id);
    await request(`/staff/orders/${zeroFee.id}/status`, 'POST', { status: 'cancelled' });
    await request(`/staff/orders/${zeroFee.id}/offline-payment`, 'POST', { channel: 'cash', amountFen: zeroFee.payableFen }, admin, 400);
    const closed = await request('/staff/orders?includeClosed=true'); assert.ok(closed.every(o => ['completed', 'cancelled'].includes(o.status)));
    let crossOrder;
    for (const channel of ['wechat_offline', 'alipay_offline', 'other_offline']) {
      const order = await request('/staff/orders/offline', 'POST', draft(profile, product));
      if (!crossOrder) crossOrder = order;
      const result = await request(`/staff/orders/${order.id}/offline-payment`, 'POST', { channel, amountFen: order.payableFen }, auth(clerk.token));
      assert.equal(result.payChannel, channel); assert.equal(result.payment.staffId, clerk.user.id);
    }
    await request(`/staff/orders/${crossOrder.id}/status`, 'POST', { status: 'received' });
    await request(`/staff/orders/${crossOrder.id}/garments`, 'POST', intake, admin, 409);
    const online = await request('/orders', 'POST', { items: [{ productId: product.id, qty: 1 }], pickupType: 'store', remark: '线上兼容' }, auth(customer.token));
    await request(`/staff/orders/${online.id}/offline-payment`, 'POST', { channel: 'cash', amountFen: online.payableFen }, admin, 400);
    const onlinePaid = await request(`/orders/${online.id}/mock-pay`, 'POST', {}, auth(customer.token)); assert.equal(onlinePaid.payStatus, 'paid');
    await request(`/staff/orders/${online.id}/status`, 'POST', { status: 'received' });
    // 唯一保留的门禁：洗护中要求本单至少建过一件衣物档案（完成只能经洗护中→…→待送回到达，故同样被间接守住）。
    {
      const blocked = await request(`/staff/orders/${online.id}/status`, 'POST', { status: 'washing' }, admin, 400);
      assert.match(blocked.message, /逐件建档/, 'washing without garments must be blocked by the archive gate');
    }
    await request(`/staff/orders/${online.id}/garments`, 'POST', { items: [{ requestKey: 'verify-online-garment-001', category: '上衣', desc: '顾客可见档案' }] });
    const customerGarments = await request(`/orders/${online.id}/garments`, 'GET', undefined, auth(customer.token));
    assert.equal(customerGarments.length, 1); assert.equal(customerGarments[0].requestHash, undefined);
    assert.equal(customerGarments[0].createdBy, undefined); assert.equal(customerGarments[0].statusLogs, undefined);
    assert.equal(customerGarments[0].internalNote, undefined, 'customer garment DTO must not expose internalNote');
    await request(`/staff/orders/${online.id}/refund`, 'POST', {});
    const dashboard = await request('/staff/stats/dashboard');
    const orders = app.get(OrdersService).listForStatistics();
    assert.equal(dashboard.today.totalRevenueFen, orders.filter(o => o.payStatus === 'paid').reduce((s, o) => s + o.paidFen, 0));
    // 内存模式订单号必须唯一：线上路径曾在自增之后取号，紧随小程序订单创建的线下订单会与之撞号，按订单号查询会返回他人订单。
    const afterOnline = await request('/staff/orders/offline', 'POST', draft(profile, product, { remark: '撞号回归：紧随小程序订单的线下订单' }));
    assert.notEqual(afterOnline.orderNo, online.orderNo, 'an offline order created right after a miniprogram order must not reuse its number');
    assert.equal((await request(`/staff/orders/${afterOnline.orderNo}`)).id, afterOnline.id);
    assert.equal((await request(`/staff/orders/${online.orderNo}`)).id, online.id);
    const allOrderNos = app.get(OrdersService).listForStatistics().map(o => o.orderNo);
    assert.equal(new Set(allOrderNos).size, allOrderNos.length, 'order numbers must be unique across online and offline orders');
    assert.ok(dashboard.topProducts.length);
    // 门店代录（含上方完成流转验证的 doneOrder）计入线下来源；小程序单已退款/取消，不计收入。
    assert.equal(dashboard.sourceBreakdown.offline.orders, 5);
    assert.equal(dashboard.sourceBreakdown.offline.revenueFen, dashboard.today.totalRevenueFen);
    assert.equal(dashboard.sourceBreakdown.online.orders, 0);
    const { StatsService } = require(path.join(root, 'src/stats/stats.service'));
    const stats = app.get(StatsService);
    assert.equal(stats.dateKey('2026-11-23T16:00:00.000Z'), '2026-11-24');
    assert.equal(stats.dateKey('2026-11-23T15:59:59.999Z'), '2026-11-23');
    // 财务中心（/staff/finance/*）：仅允许门店密钥 x-staff-key，拒绝未登录、顾客及活跃小程序店员 Bearer token。
    for (const [fUrl, fMethod] of [['/staff/finance/access', 'GET'], ['/staff/finance/overview', 'GET'], ['/staff/finance/ledger', 'GET'], ['/staff/finance/ledger/export', 'GET'], ['/staff/finance/liabilities', 'GET'], ['/staff/finance/reconcile', 'POST']]) {
      await request(fUrl, fMethod, fMethod === 'POST' ? {} : undefined, {}, 403);
      await request(fUrl, fMethod, fMethod === 'POST' ? {} : undefined, auth(customer.token), 403);
      await request(fUrl, fMethod, fMethod === 'POST' ? {} : undefined, auth(clerk.token), 403);
    }
    const finAccess = await request('/staff/finance/access');
    assert.deepEqual(finAccess, { pinRequired: false, unlocked: true });
    await request('/staff/finance/overview?startAt=2026-02-30', 'GET', undefined, admin, 400);
    await request('/staff/finance/overview?startAt=2026-12-05&endAt=2026-12-01', 'GET', undefined, admin, 400);
    await request('/staff/finance/overview?startAt=2025-01-01&endAt=2026-12-04', 'GET', undefined, admin, 400);
    await request(`/staff/finance/ledger?q=${'x'.repeat(81)}`, 'GET', undefined, admin, 400);
    const finOverview = await request('/staff/finance/overview');
    assert.equal(finOverview.cash.netInFen, dashboard.today.totalRevenueFen, 'finance net cash must match paid order revenue when no recharges/group sales occurred');
    assert.equal(finOverview.cash.txCount, 7);
    assert.equal(finOverview.cash.refundCount, 2);
    assert.equal(finOverview.cash.grossInFen - finOverview.cash.refundOutFen, finOverview.cash.netInFen);
    const wxCh = finOverview.channels.find(c => c.channel === 'wxpay');
    const cashCh = finOverview.channels.find(c => c.channel === 'cash');
    const storedCh = finOverview.channels.find(c => c.channel === 'stored');
    assert.equal(wxCh.inCount, 1); assert.equal(wxCh.outCount, 1); assert.equal(wxCh.netFen, 0);
    assert.equal(cashCh.inCount, 2); assert.equal(cashCh.outCount, 1); assert.equal(cashCh.netFen, doneOrder.payableFen);
    const quickPayChannel = finOverview.channels.find(c => c.channel === 'wechat_offline');
    assert.equal(quickPayChannel.inCount, 2); assert.ok(quickPayChannel.netFen >= quickPaid.payableFen);
    assert.equal(storedCh.isCash, false); assert.equal(storedCh.netFen, 0);
    const finLedgerAll = await request('/staff/finance/ledger');
    assert.equal(finLedgerAll.total, 9);
    assert.equal((await request('/staff/finance/ledger?direction=out')).total, 2);
    const finLedgerOne = await request(`/staff/finance/ledger?q=${encodeURIComponent(doneOrder.orderNo)}`);
    assert.equal(finLedgerOne.total, 1); assert.equal(finLedgerOne.items[0].orderId, doneOrder.id);
    const finCsvRes = await fetch(`${base}/api/staff/finance/ledger/export`, { headers: admin });
    assert.equal(finCsvRes.status, 200); assert.ok(finCsvRes.headers.get('content-type').includes('text/csv'));
    const finCsvBuf = new Uint8Array(await finCsvRes.arrayBuffer());
    assert.deepEqual([...finCsvBuf.slice(0, 3)], [239, 187, 191]);
    const finCsvText = Buffer.from(finCsvBuf).toString('utf8');
    assert.ok(finCsvText.includes(doneOrder.orderNo) && finCsvText.includes('已实际退还现金'));
    checks++;
    const finLiabBefore = await request('/staff/finance/liabilities');
    assert.equal(finLiabBefore.lastReconciliation, null);
    const finRecon = await request('/staff/finance/reconcile', 'POST', {});
    assert.equal(finRecon.run.status, 'completed'); assert.equal(finRecon.run.differenceCount, 0);
    const finLiabAfter = await request('/staff/finance/liabilities');
    assert.equal(finLiabAfter.lastReconciliation.id, finRecon.run.id);
    console.log('PASS: finance center guards staff-key-only access, reconciles cash vs stored channels, exports BOM CSV, and verifies ledger balances.');
    await request(`/staff/customers/${profile.id}`, 'PUT', { status: 'disabled' });
    await request('/staff/orders/offline', 'POST', draft(profile, product), admin, 404);
    await request('/staff/orders/offline', 'POST', baseline); // 相同请求重试不因后来停用档案而重建。
    await request(`/staff/team/${team.id}/status`, 'POST', { status: 'disabled' });
    await request('/staff/orders', 'GET', undefined, auth(clerk.token), 403);
    await request('/staff/orders/offline', 'POST', draft(profile, product), auth(clerk.token), 403);
    // 专项回归已退款的数据库分支：只用适配器桩，不创建数据库连接。
    const refundPayment = { channel: 'cash', amountFen: 4200, status: 'refunded', paidAt: new Date('2026-11-24T07:00:00Z'), staffId: 'original-cashier', refundedAt: new Date('2026-11-24T07:30:00Z'), refundedBy: 'original-refunder', refundNote: '原始退款原因' };
    let paymentQuery;
    const databaseBranch = new OrdersService({
      enabled: true,
      washOrder: { findUnique: async () => ({ id: 'stub-order', customerProfileId: 'stub-profile', source: 'staff_web', status: 'cancelled', payStatus: 'refunded', paidFen: 4200, items: [] }) },
      paymentRecord: { findFirst: async args => { paymentQuery = args; return refundPayment; } },
      $transaction: async () => { throw new Error('已退款重试不应修改数据库'); },
    }, {}, {}, {}, {}, {}, {}, {});
    const databaseRetry = await databaseBranch.refund('stub-order', { offlineRefundConfirmed: true, reason: '不得覆盖旧原因' }, 'new-actor');
    assert.deepEqual(paymentQuery.where.status.in, ['paid', 'refunded']);
    assert.equal(databaseRetry.payment.refundNote, '原始退款原因');
    assert.equal(databaseRetry.payment.refundedBy, 'original-refunder');
    assert.equal(databaseRetry.payment.staffId, 'original-cashier');
    assert.equal(databaseRetry.payment.paidAt, '2026-11-24T07:00:00.000Z');
    console.log('PASS: refunded retry preserves payment audit via database adapter stub; no database connection.');

    // 档案余额成功路径使用 Prisma adapter stub 验证事务编排，不连接真实数据库。
    const balanceOrder = { id: 'balance-order', orderNo: 'JF-BALANCE', userId: null, customerProfileId: 'balance-profile', source: 'staff_web', status: 'pending_pay', payStatus: 'unpaid', payableFen: 2500, paidFen: 0, items: [], statusLogs: [] };
    const calls = { occupy: null, debit: null, update: null, payment: null, log: null, transactions: 0 };
    const tx = {
      washOrder: {
        updateMany: async args => { calls.occupy = args; return { count: 1 }; },
        update: async args => { calls.update = args; Object.assign(balanceOrder, args.data); return balanceOrder; },
        findUnique: async () => balanceOrder,
      },
      paymentRecord: { create: async args => { calls.payment = args; return { ...args.data, id: 'balance-payment' }; } },
      orderStatusLog: { create: async args => { calls.log = args; return args.data; } },
    };
    const balanceBranch = new OrdersService({
      enabled: true,
      washOrder: { findUnique: async () => ({ ...balanceOrder, status: 'pending_pay', payStatus: 'unpaid' }) },
      paymentRecord: { findFirst: async () => ({ channel: 'stored', amountFen: 2500, status: 'paid', paidAt: new Date('2026-11-25T08:00:00Z'), staffId: 'cashier-1', note: '门店余额支付' }) },
      $transaction: async callback => { calls.transactions++; return callback(tx); },
    }, {}, {}, {}, {}, { deductProfileCards: async (...args) => { calls.debit = args; return []; } }, {}, {}, {});
    const balancePaid = await balanceBranch.payStaffOrderWithBalance('balance-order', 'cashier-1');
    assert.equal(calls.transactions, 1);
    assert.equal(calls.occupy.where.customerProfileId, 'balance-profile');
    assert.equal(calls.occupy.where.userId, null);
    assert.equal(calls.occupy.where.payStatus, 'unpaid');
    assert.equal(calls.debit[0], 'balance-profile'); assert.equal(calls.debit[1], 2500);
    assert.equal(calls.debit[3], 'spend:order:balance-order'); assert.equal(calls.debit[6], 'cashier-1');
    assert.equal(calls.update.data.payStatus, 'paid'); assert.equal(calls.update.data.paidFen, 2500);
    assert.equal(calls.payment.data.channel, 'stored'); assert.equal(calls.payment.data.amountFen, 2500);
    assert.equal(calls.log.data.status, 'pending_pickup'); assert.equal(balancePaid.payStatus, 'paid');

    let rejectedTransaction = false;
    const insufficientBranch = new OrdersService({
      enabled: true,
      washOrder: { findUnique: async () => ({ ...balanceOrder, status: 'pending_pay', payStatus: 'unpaid' }) },
      $transaction: async callback => { try { return await callback({ ...tx, washOrder: { ...tx.washOrder, update: async () => { throw new Error('不应更新订单'); } }, paymentRecord: { create: async () => { throw new Error('不应写支付流水'); } } }); } catch (e) { rejectedTransaction = true; throw e; } },
    }, {}, {}, {}, {}, { deductProfileCards: async () => { throw new Error('余额不足'); } }, {}, {}, {});
    await assert.rejects(() => insufficientBranch.payStaffOrderWithBalance('balance-order', 'cashier-1'), /余额不足/);
    assert.equal(rejectedTransaction, true);
    console.log('PASS: offline-profile balance payment transaction orchestration and insufficient-balance abort via adapter stub; no database connection.');

    // 线上余额账本：只通过 User 映射筛选，关联订单和操作人；不读取同手机号线下档案。
    let ledgerFindArgs;
    let ledgerCountArgs;
    const ledgerRow = {
      id: 'online-ledger-1', accountId: 'online-account', deltaFen: -1000, balanceAfterFen: 9000,
      type: 'spend', status: 'posted', sourceType: 'order_spend', sourceId: 'online-order',
      channel: null, operatorId: 'staff-user', note: '线上余额消费', originalLedgerId: null,
      createdAt: new Date('2026-11-26T08:00:00.000Z'),
      account: { links: [
        { user: { id: 'online-user', nickname: '线上验收会员', phone: '13800000001' } },
        { user: null },
      ] },
    };
    const ledgerBranch = new MemberAccountService({
      enabled: true,
      memberBalanceLedger: {
        count: async args => { ledgerCountArgs = args; return 21; },
        findMany: async args => { ledgerFindArgs = args; return [ledgerRow]; },
      },
      washOrder: { findMany: async () => [{ id: 'online-order', orderNo: 'JF20261126001' }] },
      staffMember: { findMany: async () => [{ userId: 'staff-user', name: '验收店员' }] },
    });
    const onlineLedger = await ledgerBranch.listOnlineLedger({ member: '13800000001', startAt: '2026-11-01T00:00:00.000Z', endAt: '2026-11-30T23:59:59.000Z', type: 'spend', page: '2', pageSize: '10' });
    assert.equal(ledgerCountArgs.where.account.links.some.identityType, 'user');
    assert.equal(ledgerCountArgs.where.account.links.some.status, 'active');
    assert.equal(ledgerCountArgs.where.account.links.some.user.OR[0].id, '13800000001');
    assert.equal(ledgerCountArgs.where.type, 'spend');
    assert.ok(ledgerCountArgs.where.createdAt.gte instanceof Date);
    assert.equal(ledgerFindArgs.skip, 10); assert.equal(ledgerFindArgs.take, 10);
    assert.equal(onlineLedger.totalPages, 3); assert.equal(onlineLedger.items.length, 1);
    assert.equal(onlineLedger.items[0].userId, 'online-user');
    assert.equal(onlineLedger.items[0].balanceBeforeFen, 10000);
    assert.equal(onlineLedger.items[0].balanceAfterFen, 9000);
    assert.equal(onlineLedger.items[0].orderNo, 'JF20261126001');
    assert.equal(onlineLedger.items[0].operatorName, '验收店员');
    assert.equal(onlineLedger.items[0].openid, undefined);
    await assert.rejects(() => ledgerBranch.listOnlineLedger({ startAt: '2026-11-02', endAt: '2026-11-01' }), /开始时间不能晚于结束时间/);
    console.log('PASS: online ledger filters only User-linked accounts, computes prior balance and resolves order/operator via adapter stub; no offline-profile or database access.');

    let offlineLinkArgs;
    let offlineLedgerFindArgs;
    const offlineLedgerBranch = new MemberAccountService({
      enabled: true,
      customerProfile: { findUnique: async () => ({ id: 'offline-profile' }) },
      memberAccountLink: { findFirst: async args => { offlineLinkArgs = args; return { accountId: 'offline-account' }; } },
      memberBalanceLedger: {
        count: async () => 21,
        findMany: async args => { offlineLedgerFindArgs = args; return [{ ...ledgerRow, id: 'offline-ledger-1', accountId: 'offline-account', account: undefined }]; },
      },
      washOrder: { findMany: async () => [{ id: 'online-order', orderNo: 'JF-OFFLINE-001' }] },
      staffMember: { findMany: async () => [{ userId: 'staff-user', name: '线下验收店员' }] },
    });
    const offlineLedger = await offlineLedgerBranch.listOfflineLedger('offline-profile', { page: '2', pageSize: '10' });
    assert.equal(offlineLinkArgs.where.customerProfileId, 'offline-profile');
    assert.equal(offlineLinkArgs.where.identityType, 'customer_profile'); assert.equal(offlineLinkArgs.where.status, 'active');
    assert.equal(offlineLinkArgs.where.userId, undefined); assert.equal(offlineLinkArgs.where.user, undefined);
    assert.equal(offlineLedgerFindArgs.skip, 10); assert.equal(offlineLedgerFindArgs.take, 10);
    assert.equal(offlineLedger.totalPages, 3); assert.equal(offlineLedger.items[0].profileId, 'offline-profile');
    assert.equal(offlineLedger.items[0].balanceBeforeFen, 10000); assert.equal(offlineLedger.items[0].orderNo, 'JF-OFFLINE-001');
    assert.equal(offlineLedger.items[0].operatorName, '线下验收店员'); assert.equal(offlineLedger.items[0].userId, undefined);
    await assert.rejects(() => offlineLedgerBranch.listOfflineLedger('offline-profile', { pageSize: '11' }), /分页参数无效/);
    console.log('PASS: offline ledger filters only the CustomerProfile active link, paginates and resolves order/operator without User or phone lookup via adapter stub.');

    // 财务 Prisma 分支与二级口令：验证储值消费不混入现金实收、线上储值不与账本重复统计、CSV 公式注入转义及口令校验。
    const { FinanceService } = require(path.join(root, 'src/finance/finance.service'));
    const finPrismaStub = new FinanceService(
      { get: k => (k === 'FINANCE_PIN' ? '246810' : '') },
      {
        enabled: true,
        paymentRecord: {
          findMany: async args => args.where.status === 'refunded'
            ? []
            : [{ id: 'p-stored', channel: 'stored', amountFen: 3500, outTradeNo: 'OT-1', orderId: 'ord-s1', staffId: 'staff-user', note: '=1+1', paidAt: new Date('2026-12-04T02:00:00.000Z'), order: { id: 'ord-s1', orderNo: 'JF-S1', couponFen: 500, user: { id: 'u1', nickname: '储值顾客', phone: '13800001111' }, customerProfile: null } }],
        },
        storedRecharge: {
          findMany: async () => [{ id: 'sr-1', userId: 'u1', channel: 'wxpay', amountFen: 10000, bonusFen: 2000, outTradeNo: 'RC-1', paidAt: new Date('2026-12-04T01:00:00.000Z'), user: { id: 'u1', nickname: '储值顾客', phone: '13800001111' } }],
        },
        memberBalanceLedger: {
          findMany: async args => {
            assert.ok(!args.where.sourceType.in.includes('stored_recharge'), 'must not double-count online stored_recharge from ledger');
            return [{ id: 'l-1', accountId: 'acc-off', sourceType: 'staff_recharge', channel: 'wechat_offline', deltaFen: 5000, operatorId: 'staff-user', note: '门店扫码充卡', createdAt: new Date('2026-12-04T01:30:00.000Z'), account: { links: [{ customerProfile: { name: '档案会员', phone: '13900002222', memberNo: 'M01' }, user: null }] } }];
          },
        },
        couponAsset: { findMany: async () => [] },
        externalCoupon: { findMany: async () => [{ platform: 'meituan' }] },
        staffMember: { findMany: async () => [{ userId: 'staff-user', name: '财务店员' }] },
      },
      {}, {}, {}, {}, {},
    );
    assert.deepEqual(finPrismaStub.getAccessStatus(), { pinRequired: true, unlocked: false });
    assert.deepEqual(finPrismaStub.getAccessStatus('999999'), { pinRequired: true, unlocked: false });
    assert.deepEqual(finPrismaStub.getAccessStatus('246810'), { pinRequired: true, unlocked: true });
    assert.throws(() => finPrismaStub.assertAccess('wrong'), /口令/);
    finPrismaStub.assertAccess('246810');
    const stubOv = await finPrismaStub.getOverview({ startAt: '2026-12-04', endAt: '2026-12-04' });
    assert.equal(stubOv.cash.onlineRechargeInFen, 10000);
    assert.equal(stubOv.cash.offlineRechargeInFen, 5000);
    assert.equal(stubOv.cash.orderCashInFen, 0, 'stored-balance order payment must not enter cash basis');
    assert.equal(stubOv.cash.netInFen, 15000);
    assert.equal(stubOv.fulfillment.netBalanceSpendFen, 3500);
    assert.equal(stubOv.fulfillment.rechargeBonusFen, 2000);
    assert.equal(stubOv.fulfillment.discountCouponFen, 500);
    assert.equal(stubOv.fulfillment.meituanVerifiedCount, 1);
    const stubCsv = await finPrismaStub.exportLedgerCsv({ startAt: '2026-12-04', endAt: '2026-12-04' });
    assert.ok(stubCsv.csv.includes("'=1+1"), 'formula-leading cell must be prefixed with apostrophe');
    console.log('PASS: finance Prisma branch separates cash vs stored fulfillment, prevents recharge double-counting, guards PIN & CSV formula injection.');

    // 第一阶段速赢接口核验：待办订单角标计数、多周期趋势天数、积分手工发放/兑换备注留痕、会员日显式积分倍率（不依赖“双倍”文案正则）。
    await request('/staff/stats/badges', 'GET', undefined, {}, 403);
    const badges = await request('/staff/stats/badges');
    assert.equal(typeof badges.pendingPay, 'number');
    assert.equal(typeof badges.pendingPickup, 'number');
    assert.equal(typeof badges.exception, 'number');
    assert.equal(badges.totalTodo, badges.pendingPay + badges.pendingPickup + badges.exception);
    const dash14 = await request('/staff/stats/dashboard?days=14');
    assert.equal(dash14.trend.length, 14);
    assert.equal(dash14.trendDays, 14);
    const ptsBefore = (await request(`/staff/marketing/points/${customer.user.id}`)).points;
    const ptsAdded = await request('/staff/marketing/points/add', 'POST', { userId: customer.user.id, points: 50, remark: '  店庆补发积分  ' });
    assert.equal(ptsAdded.points, ptsBefore + 50);
    const ptsRedeemed = await request('/staff/marketing/points/redeem', 'POST', { userId: customer.user.id, points: 20, remark: '兑换洗衣液' });
    assert.equal(ptsRedeemed.points, ptsBefore + 30);
    const ptsRecs = await request(`/staff/marketing/points-records/${customer.user.id}`);
    assert.equal(ptsRecs[0].scene, 'redeem');
    assert.equal(ptsRecs[0].remark, '兑换洗衣液');
    assert.equal(ptsRecs[1].scene, 'grant');
    assert.equal(ptsRecs[1].remark, '店庆补发积分');
    const savedMd = await request('/staff/marketing/member-day', 'PUT', { day: 18, title: '会员狂欢日', pointsMultiplier: 3, pointsText: '全场尊享多倍积分', couponText: '满100减15', blackGoldText: '送取送券' });
    assert.equal(savedMd.pointsMultiplier, 3);
    assert.equal((await request('/staff/marketing/member-day')).pointsMultiplier, 3);
    // 恢复默认会员日，避免影响 --serve 后续浏览器脚本默认断言。
    await request('/staff/marketing/member-day', 'PUT', { day: 8, title: '洁丰会员日', pointsMultiplier: 2, pointsText: '所有会员积分双倍', couponText: '可领1张“满100减15”会员日券', blackGoldText: '黑金会员额外获得1张取送券' });
    checks += 6;
    console.log('PASS: stage-1 badges, 14d dashboard trend, manual points add/redeem with remarks, and explicit member-day multiplier verified.');

    console.log(`PASS: ${checks} local HTTP checks; profiles, orders, deduplication, payment, refund, permissions, garments and statistics.`);
    console.log('Scope: isolated memory backend only; no MySQL migration, real payment, or production data accessed.');
    if (process.argv.includes('--serve')) {
      await request(`/staff/customers/${profile.id}`, 'PUT', { status: 'active' });
      keepAlive = true;
      console.log(`Browser verification server: ${base}/staff.html`);
    }
  } finally { if (!keepAlive) await app.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
