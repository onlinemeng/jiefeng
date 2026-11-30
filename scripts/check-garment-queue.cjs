// Isolated memory-only regression for garment exception history and queue rules.
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', NODE_ENV: 'test', GARMENT_SLA_HOURS: '48' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { GarmentsService } = require(path.join(root, 'src/garments/garments.service'));
const { BadRequestException, ConflictException } = require(path.join(root, 'node_modules/@nestjs/common'));

async function main() {
  const orders = new Map();
  const fakeOrders = { async getOrderMeta(id) { return orders.get(id) || null; }, async listForOperations() { return [...orders.values()]; } };
  const service = new GarmentsService({ enabled: false }, fakeOrders);
  const now = new Date();
  orders.set('open', { id: 'open', orderNo: 'T-OPEN', status: 'received', createdAt: now.toISOString(), garmentRevision: 1, garmentReviewStatus: 'reviewed', garmentReviewedRevision: 1 });
  orders.set('closed', { id: 'closed', orderNo: 'T-CLOSED', status: 'completed', createdAt: now.toISOString() });
  const add = (id, orderId, status = 'exception', hoursOld = 1) => {
    const createdAt = new Date(Date.now() - hoursOld * 3600000).toISOString();
    service.mem.set(id, { id, orderId, garmentNo: id, category: '测试衣物', desc: null, photoUrls: [], status, statusUpdatedAt: createdAt, createdAt, updatedAt: createdAt, version: 1, statusLogs: [], exceptionLogs: [], exceptionStage: 'awaiting_review', exceptionOwner: null, exceptionResult: null, exceptionResolvedAt: null });
  };
  for (let i = 0; i < 55; i++) add(`g${i}`, 'open', 'exception', 73);
  add('closed-ex', 'closed', 'exception', 1);
  let checks = 0;
  await assert.rejects(() => service.resolveException('g0', { owner: '店员', result: '检查', expectedVersion: 0 }, 'actor'), BadRequestException); checks++;
  await assert.rejects(() => service.resolveException('g0', { owner: '店员', result: '检查', expectedVersion: 2 }, 'actor'), ConflictException); checks++;
  const first = await service.resolveException('g0', { owner: '甲', result: '初次处理', stage: 'awaiting_customer', expectedVersion: 1 }, 'actor-1');
  assert.equal(first.exceptionStage, 'awaiting_customer'); checks++;
  const resolved = await service.resolveException('g0', { owner: '乙', result: '已确认', stage: 'resolved', expectedVersion: 2 }, 'actor-2');
  assert.equal(resolved.version, 3); checks++;
  assert.equal((await service.getExceptionHistory('g0')).length, 2); checks++;
  await service.advance('g0', 'qc', 3, '继续质检', 'actor-3');
  await service.advance('g0', 'exception', 4, '再次异常', 'actor-3');
  const reopened = await service.findByNo('g0');
  assert.equal(reopened.exceptionStage, 'awaiting_review'); assert.equal(reopened.exceptionResult, null); checks++;
  assert.equal((await service.getExceptionHistory('g0')).length, 2); checks++;
  const page1 = await service.listOperationalQueue({ type: 'exception', page: '1', pageSize: '50' });
  assert.equal(page1.total, 56); assert.equal(page1.items.length, 50); assert(page1.items.every(x => x.stage === 'unresolved_long')); checks++;
  const page2 = await service.listOperationalQueue({ type: 'exception', page: '2', pageSize: '50' });
  assert.equal(page2.items.length, 6); checks++;
  const resolvedOnly = await service.listOperationalQueue({ type: 'exception', exceptionStage: 'resolved' });
  assert.equal(resolvedOnly.total, 0); checks++;
  const closedExceptions = await service.listOperationalQueue({ type: 'exception', orderStatus: 'completed' });
  assert.equal(closedExceptions.total, 1); checks++;
  await assert.rejects(() => service.listOperationalQueue({ page: '0' }), BadRequestException); checks++;
  await assert.rejects(() => service.listOperationalQueue({ storeId: 'invented' }), BadRequestException); checks++;
  await assert.rejects(() => service.listOperationalQueue({ orderStatus: 'invented' }), BadRequestException); checks++;
  await assert.rejects(() => service.resolveException('closed-ex', { owner: '甲', result: '不允许关闭订单处理', expectedVersion: 1 }, 'actor'), BadRequestException); checks++;
  const openMeta = orders.get('open');
  openMeta.garmentReviewStatus = 'pending';
  await assert.rejects(() => service.advance('g0', 'washing', 5, '未复核禁止重洗', 'actor'), BadRequestException); checks++;
  openMeta.garmentReviewStatus = 'reviewed';
  const recent = await service.resolveException('g0', { owner: '丙', result: '本轮已解决', stage: 'resolved', expectedVersion: 5 }, 'actor-4');
  assert.equal(recent.status, 'exception'); assert.ok(recent.exceptionResolvedAt);
  assert.equal((await service.listOperationalQueue({ type: 'exception', exceptionStage: 'resolved' })).total, 1); checks++;
  const audit = await service.getExceptionHistory('g0');
  assert.deepEqual(audit.map(row => row.actor), ['actor-1', 'actor-2', 'actor-4']);
  assert.equal(audit[0].result, '初次处理'); assert.equal(audit[1].owner, '乙'); checks++;
  for (const [id, age] of [['soon', 43], ['late', 49], ['future', 10], ['closed-old', 100]]) {
    orders.set(id, { id, orderNo: id, status: id === 'closed-old' ? 'completed' : 'received', createdAt: new Date(Date.now() - age * 3600000).toISOString() });
  }
  const due = await service.listOperationalQueue({ type: 'overdue' });
  assert.equal(due.slaHours, 48); assert.equal(due.warningHours, 6);
  assert.deepEqual(new Set(due.items.map(task => task.order.id)), new Set(['soon', 'late']));
  assert.equal(due.items.find(task => task.order.id === 'soon').status, 'due_soon');
  assert.equal(due.items.find(task => task.order.id === 'late').status, 'overdue'); checks++;
  process.env.GARMENT_SLA_HOURS = 'bad';
  assert.equal((await service.listOperationalQueue({})).slaHours, 48); checks++;
  process.env.GARMENT_SLA_HOURS = '60';
  assert.equal((await service.listOperationalQueue({})).slaHours, 60);
  assert.equal((await service.listOperationalQueue({ type: 'overdue' })).total, 0); checks++;
  process.env.GARMENT_SLA_HOURS = '48';
  const dbCalls = [];
  const dbService = new GarmentsService({ enabled: true,
    garment: { findMany: async args => {
      dbCalls.push(['garments', args]);
      return [...service.mem.values()].filter(row => row.status === 'exception').map(row => ({ ...row, order: orders.get(row.orderId) }));
    } },
    washOrder: { findMany: async args => {
      dbCalls.push(['orders', args]);
      return [...orders.values()].filter(order => !args.where.status.notIn.includes(order.status) && (!args.where.status.equals || args.where.status.equals === order.status)).map(order => ({ ...order, garments: [...service.mem.values()].filter(row => row.orderId === order.id) }));
    } },
  }, fakeOrders);
  for (const filter of [{ type: 'exception', pageSize: '100' }, { type: 'overdue' }, { type: 'review' }, { type: 'missing' }, { type: 'count_mismatch' }, { type: 'exception', orderStatus: 'completed' }, { type: 'missing', orderStatus: 'completed' }]) {
    const memQueue = await service.listOperationalQueue(filter);
    const dbQueue = await dbService.listOperationalQueue(filter);
    assert.deepEqual(new Set(dbQueue.items.map(task => task.id)), new Set(memQueue.items.map(task => task.id)), `database adapter and memory agree: ${JSON.stringify(filter)}`);
    assert.equal(dbQueue.total, memQueue.total); checks++;
  }
  assert.ok(dbCalls.every(([, args]) => args.take === undefined), 'aggregation is not truncated at a staff-list limit'); checks++;
  let persisted = { ...service.mem.get('g0'), status: 'exception', exceptionStage: 'awaiting_review', version: 1 };
  const events = [];
  let storedLog;
  const tx = {
    $queryRaw: async () => { events.push('lock'); return [{ id: 'open' }]; },
    washOrder: { findUnique: async () => openMeta },
    garment: {
      findUnique: async args => args.select ? { orderId: 'open' } : persisted,
      updateMany: async args => { events.push('update'); assert.deepEqual(args.where, { id: 'g0', status: 'exception', version: 1 }); persisted = { ...persisted, ...args.data, version: 2 }; return { count: 1 }; },
    },
    garmentExceptionLog: { create: async args => { events.push('audit'); storedLog = args.data; return args.data; } },
  };
  const transactional = new GarmentsService({ enabled: true, $transaction: async fn => fn(tx) }, fakeOrders);
  await transactional.resolveException('g0', { owner: '数据库责任人', result: '事务内处理', stage: 'resolved', expectedVersion: 1 }, 'db-actor');
  assert.deepEqual(events, ['lock', 'update', 'audit']);
  assert.equal(storedLog.actor, 'db-actor'); assert.equal(storedLog.version, 2); assert.ok(storedLog.resolvedAt instanceof Date); checks++;
  events.length = 0;
  await assert.rejects(() => transactional.resolveException('g0', { owner: '甲', result: '陈旧请求', expectedVersion: 1 }, 'actor'), ConflictException);
  assert.deepEqual(events, ['lock'], 'stale version cannot update or append an audit row'); checks++;
  console.log(`PASS: ${checks} isolated garment checks: exception history/lifecycle, current-version review, pagination beyond 50, SLA warning/fallback, memory/database-filter parity and transactional audit conditions.`);
  console.log('Scope: adapter stub and in-memory service only; no real database, migration, or payment access.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
