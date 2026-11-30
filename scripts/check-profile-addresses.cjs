// 地址簿专项隔离验证：仅内存 Nest 与 Prisma adapter stub，不连接数据库或支付平台。
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', WECHAT_APPSECRET: '', NODE_ENV: 'test', STAFF_KEY: 'offline-verification-only', TS_NODE_TRANSPILE_ONLY: 'true' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { NestFactory } = require(path.join(root, 'node_modules/@nestjs/core'));
const { ValidationPipe, BadRequestException, NotFoundException } = require(path.join(root, 'node_modules/@nestjs/common'));
const { CustomerProfilesService } = require(path.join(root, 'src/members/customer-profiles.service'));
const { CustomerProfileAddressesService } = require(path.join(root, 'src/members/customer-profile-addresses.service'));
const { CustomerProfileAddressDto } = require(path.join(root, 'src/members/customer-profile-address.dto'));
const { validate } = require(path.join(root, 'node_modules/class-validator'));
const { AppModule } = require(path.join(root, 'src/app.module'));
const { OrdersService } = require(path.join(root, 'src/orders/orders.service'));
const { CatalogService } = require(path.join(root, 'src/catalog/catalog.service'));

const dto = (detail, extra = {}) => ({ contact: '测试顾客', phone: '138-0000 0001', region: '北京 朝阳区', detail, ...extra });
async function main() {
  const profileService = new CustomerProfilesService({ enabled: false });
  const profile = await profileService.create({ name: '地址验证', phone: '13800000001', consentConfirmed: true }, 'tester', 'staff_web');
  const otherProfile = await profileService.create({ name: '隔离验证', phone: '13900000001', consentConfirmed: true }, 'tester', 'staff_web');
  const addressService = new CustomerProfileAddressesService({ enabled: false }, profileService);
  const make = (detail, extra = {}) => addressService.create(profile.id, dto(detail, extra), 'creator');
  const [first, second] = await Promise.all([make('并发地址一'), make('并发地址二')]);
  let rows = await addressService.list(profile.id);
  assert.equal(rows.length, 2);
  assert.equal(rows.filter(row => row.isDefault).length, 1);
  const initialDefault = rows.find(row => row.isDefault);
  const nonDefault = rows.find(row => !row.isDefault);
  const unmark = await addressService.update(profile.id, initialDefault.id, dto('保留默认', { isDefault: false }), 'editor');
  assert.equal(unmark.isDefault, true);
  const switched = await addressService.update(profile.id, nonDefault.id, dto('切换默认', { isDefault: true }), 'switcher');
  rows = await addressService.list(profile.id);
  assert.equal(rows.filter(row => row.isDefault).length, 1);
  assert.equal(rows.find(row => row.isDefault).id, switched.id);
  assert.equal(rows.find(row => row.id === initialDefault.id).updatedBy, 'switcher');
  assert.equal(rows.find(row => row.id === switched.id).updatedBy, 'switcher');
  await assert.rejects(() => addressService.update(otherProfile.id, switched.id, dto('跨档案更新'), 'attacker'), NotFoundException);
  await assert.rejects(() => addressService.setDefault(otherProfile.id, switched.id, 'attacker'), NotFoundException);
  await assert.rejects(() => addressService.remove(otherProfile.id, switched.id), NotFoundException);
  const removed = await addressService.remove(profile.id, switched.id, 'remover');
  assert.equal(removed.deleted, true);
  assert.equal((await addressService.list(profile.id)).filter(row => row.isDefault).length, 1);
  assert.equal((await addressService.list(profile.id)).find(row => row.isDefault).updatedBy, 'remover');
  const createdDefault = await addressService.create(profile.id, dto('新建并设默认', { isDefault: true }), 'default-creator');
  assert.equal((await addressService.list(profile.id)).find(row => row.id === initialDefault.id).updatedBy, 'default-creator');
  await addressService.setDefault(profile.id, initialDefault.id, 'default-switcher');
  assert.equal((await addressService.list(profile.id)).find(row => row.id === createdDefault.id).updatedBy, 'default-switcher');
  for (const invalid of [dto('x'.repeat(201)), dto('有效地址', { contact: '' }), dto('有效地址', { region: '' }), dto('有效地址', { phone: '123' }), dto('有效地址', { isDefault: 'true' }), dto('有效地址', { injected: true })]) {
    const validation = await validate(Object.assign(new CustomerProfileAddressDto(), invalid), { whitelist: true, forbidNonWhitelisted: true });
    assert.ok(validation.length > 0, `DTO should reject ${JSON.stringify(invalid)}`);
  }
  const normalized = await make('手机号格式归一');
  assert.equal(normalized.phone, '13800000001');
  await profileService.update(profile.id, { status: 'disabled' }, 'tester');
  assert.ok(Array.isArray(await addressService.list(profile.id)));
  await assert.rejects(() => addressService.create(profile.id, dto('停用写入'), 'tester'), BadRequestException);
  await assert.rejects(() => addressService.update(profile.id, first.id, dto('停用修改'), 'tester'), BadRequestException);
  await assert.rejects(() => addressService.remove(profile.id, first.id), BadRequestException);
  await profileService.update(profile.id, { status: 'active' }, 'tester');
  await profileService.update(profile.id, { status: 'merged' }, 'tester');
  await assert.rejects(() => addressService.list(profile.id), NotFoundException);
  console.log('PASS: memory parallel create/default invariant, default false semantics, actor audit, profile isolation, DTO validation, disabled and merged behavior.');

  const calls = [];
  const profileRow = { id: 'db-profile', status: 'active' };
  const dbAddress = { id: 'db-address', customerProfileId: 'db-profile', contact: '原联系人', phone: '13800000001', region: '北京', detail: '原地址', isDefault: true, createdAt: new Date('2026-01-01T00:00:00Z') };
  const tx = {
    $queryRaw: async (...args) => { calls.push(['lock', args]); return []; },
    customerProfile: { findUnique: async args => { calls.push(['profile', args]); return profileRow; } },
    customerProfileAddress: {
      findFirst: async args => { calls.push(['findFirst', args]); return args.where.id ? dbAddress : null; },
      updateMany: async args => { calls.push(['updateMany', args]); return { count: 1 }; },
      update: async args => { calls.push(['update', args]); return { ...dbAddress, ...args.data }; },
      delete: async args => { calls.push(['delete', args]); return dbAddress; },
      count: async args => { calls.push(['count', args]); return 1; },
      create: async args => { calls.push(['create', args]); return { id: 'new-address', ...args.data }; },
    },
  };
  const databaseAddressService = new CustomerProfileAddressesService({ enabled: true, $transaction: async callback => callback(tx) }, profileService);
  await databaseAddressService.update('db-profile', 'db-address', dto('数据库更新', { isDefault: false }), 'db-actor');
  assert.ok(calls.some(([name, args]) => name === 'lock' && String(args[0][0]).includes('SELECT id FROM CustomerProfile') && args[1] === 'db-profile'));
  assert.ok(calls.some(([name, args]) => name === 'findFirst' && args.where.customerProfileId === 'db-profile' && args.where.id === 'db-address'));
  assert.ok(calls.some(([name, args]) => name === 'update' && args.where.id === 'db-address' && args.data.isDefault === true));
  assert.ok(calls.every(([name, args]) => !['findFirst', 'updateMany', 'update', 'delete', 'count', 'create'].includes(name) || !args.where || args.where.customerProfileId === 'db-profile' || name === 'update'));
  console.log('PASS: database adapter uses parent-profile lock and scopes address reads/writes.');

  // 无数据库订单快照检查：复用离线应用内存服务，创建订单后编辑/删除地址不改变快照。
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api');
  await app.init();
  try {
    const orders = app.get(OrdersService);
    const onlineProfile = await app.get(CustomerProfilesService).create({ name: '快照档案', phone: '13700000001', consentConfirmed: true }, 'tester', 'staff_web');
    const product = (await app.get(CatalogService).listProducts())[0];
    const snapshot = { contact: '快照联系人', phone: '13800000001', region: '北京', detail: '下单原始地址' };
    const order = await orders.createStaffOrder({ clientRequestId: 'profile-address-snapshot-check', customerProfileId: onlineProfile.id, pickupType: 'home', pickupSlot: '2026-12-01 10:00-12:00', ...snapshot, items: [{ productId: product.id, qty: 1 }] }, 'key');
    const savedSnapshot = structuredClone(order.address);
    const addresses = app.get(CustomerProfileAddressesService);
    const saved = await addresses.create(onlineProfile.id, { ...snapshot, detail: '地址簿内容' }, 'tester');
    await addresses.update(onlineProfile.id, saved.id, { ...snapshot, detail: '后来修改' }, 'tester');
    await addresses.remove(onlineProfile.id, saved.id);
    const reloaded = await orders.staffFind(order.id);
    assert.deepEqual(reloaded.address, savedSnapshot);
    assert.equal(reloaded.address.detail, '下单原始地址');
  } finally { await app.close(); }
  console.log('PASS: offline order address snapshot survives address-book edit and deletion; no database or payment access.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
