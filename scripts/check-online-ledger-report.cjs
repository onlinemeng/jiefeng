// 本地专项回归：仅使用 MemberAccountService adapter stub，不连接数据库。
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', NODE_ENV: 'test' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { MemberAccountService } = require(path.join(root, 'src/marketing/member-account.service'));

const user = { id: 'user-1', nickname: '=1+1', phone: '13800000001' };
const makeRow = (id = 'ledger-1', createdAt = new Date('2026-11-26T08:00:00.000Z')) => ({
  id, account: { links: [{ user }] }, deltaFen: -1200, balanceAfterFen: 8800, type: 'spend', status: 'posted',
  sourceType: 'order_spend', sourceId: '+cmd', channel: 'cash', operatorId: '@SUM(A1)', note: '\t=HYPERLINK("x")', createdAt,
});
function adapter({ total = 1, rows = [makeRow()], countRows = 10000 } = {}) {
  const calls = { counts: [], finds: [], aggregates: [] };
  const service = new MemberAccountService({ enabled: true,
    memberBalanceLedger: {
      count: async args => { calls.counts.push(args); return total; },
      findMany: async args => { calls.finds.push(args); return rows.slice(0, args.take); },
      aggregate: async args => { calls.aggregates.push(args); const type = args.where.type; const data = type === 'recharge' ? 5000 : type === 'spend' ? -1200 : type === 'refund' ? 200 : -1200; return { _count: { _all: countRows }, _sum: { deltaFen: data } }; },
    }, washOrder: { findMany: async () => [] }, staffMember: { findMany: async () => [] },
  });
  return { service, calls };
}
async function main() {
  const { service, calls } = adapter({ total: 27 });
  const list = await service.listOnlineLedger({ member: '13800000001', startAt: '2026-11-26', endAt: '2026-11-26', type: 'spend', page: '2', pageSize: '10' });
  const where = calls.counts[0].where;
  assert.deepEqual(calls.finds[0].where, where, '页面 count/findMany 共用同一筛选');
  assert.equal(where.status, 'posted');
  assert.equal(where.account.links.some.identityType, 'user');
  assert.deepEqual(where.createdAt, { gte: new Date('2026-11-25T16:00:00.000Z'), lte: new Date('2026-11-26T15:59:59.999Z') });
  assert.equal(calls.finds[0].skip, 10); assert.equal(calls.finds[0].take, 10);
  assert.equal(list.totalPages, 3); assert.equal(list.items[0].userId, 'user-1');
  assert.equal(list.items[0].balanceBeforeFen, 10000); assert.equal(list.items[0].balanceAfterFen, 8800);

  const report = await service.onlineLedgerReport({ page: '3', pageSize: '10', member: '13800000001', startAt: '2026-11-26', endAt: '2026-11-26' });
  assert.deepEqual(calls.finds[1].where, calls.aggregates[0].where);
  assert.equal(calls.finds[1].skip, 20); assert.equal(calls.finds[1].take, 10);
  assert.equal(report.summary.rechargeFen, 5000); assert.equal(report.summary.spendFen, 1200);
  assert.equal(report.summary.refundFen, 200); assert.equal(report.summary.netDeltaFen, -1200);
  assert.deepEqual(calls.aggregates.slice(1).map(call => call.where.type), ['recharge', 'spend', 'refund']);
  assert.ok(calls.aggregates.slice(1).every(call => {
    const { type, ...categoryWhere } = call.where;
    assert.deepEqual(categoryWhere, calls.aggregates[0].where);
    return ['recharge', 'spend', 'refund'].includes(type);
  }));
  for (const type of ['recharge', 'spend', 'refund', 'opening']) {
    const { service: typedService, calls: typedCalls } = adapter();
    const typed = await typedService.onlineLedgerReport({ type, member: '13800000001', status: 'posted' });
    assert.equal(typed.summary.rechargeFen, type === 'recharge' ? 5000 : 0);
    assert.equal(typed.summary.spendFen, type === 'spend' ? 1200 : 0);
    assert.equal(typed.summary.refundFen, type === 'refund' ? 200 : 0);
    assert.deepEqual(typedCalls.aggregates.slice(1).map(call => call.where.type), ['recharge', 'spend', 'refund'].filter(category => category === type));
  }
  assert.equal(report.storeScope, 'current_store');
  await assert.rejects(() => service.onlineLedgerReport({ storeId: 'made-up-store' }), /current_store|当前门店/);
  for (const invalid of [{ type: 'bad' }, { page: '0' }, { pageSize: '101' }, { startAt: '2026-02-30' }, { startAt: '2026-11-02', endAt: '2026-11-01' }]) {
    await assert.rejects(() => service.onlineLedgerReport(invalid));
  }
  const disabled = new MemberAccountService({ enabled: false });
  await assert.rejects(() => disabled.listOnlineLedger({ type: 'bad' }), /类型/);
  await assert.rejects(() => disabled.onlineLedgerReport({ startAt: '2026-02-30' }), /时间/);

  const { service: csvService, calls: csvCalls } = adapter({ rows: [makeRow()] });
  const csv = await csvService.onlineLedgerCsv({ startAt: '2026-11-26', endAt: '2026-11-26' });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('\r\n'));
  assert.ok(csv.includes("'=1+1")); assert.ok(csv.includes("'+cmd")); assert.ok(csv.includes("'@SUM(A1)"));
  assert.ok(csv.includes("'\t=HYPERLINK")); assert.ok(csv.includes('2026-11-26 16:00:00 中国标准时间(UTC+08:00)'));
  assert.match(csv, /,-1200,10000,8800,/); // 金额保持数字单元格，不加文本引号
  assert.equal(csvCalls.finds[0].where.status, 'posted');
  assert.equal(csvCalls.finds[0].take, 10001);

  const { service: emptyCsvService } = adapter({ rows: [] });
  const emptyCsv = await emptyCsvService.onlineLedgerCsv({ member: 'no-match' });
  const csvHeader = csv.split('\r\n', 1)[0].replace(/^\uFEFF/, '');
  assert.equal(emptyCsv, `\uFEFF${csvHeader}`, '空CSV仍输出BOM和标题行');
  const disabledCsv = await new MemberAccountService({ enabled: false }).onlineLedgerCsv({});
  assert.equal(disabledCsv, `\uFEFF${csvHeader}`, '数据库不可用时空CSV仍输出BOM和标题行');

  const tenThousandRows = Array.from({ length: 10000 }, (_, i) => makeRow(`ledger-${i}`));
  const { service: tenK } = adapter({ rows: tenThousandRows });
  const tenKCsv = await tenK.onlineLedgerCsv({});
  assert.equal(tenKCsv.split('\r\n').length, 10001);
  const { service: overTenK } = adapter({ rows: [...tenThousandRows, makeRow('ledger-10000')] });
  await assert.rejects(() => overTenK.onlineLedgerCsv({}), /超过10000条/);

  console.log('PASS: 线上账本过滤一致、User link 限定、分页与中国时区全天。');
  console.log('PASS: 汇总 posted 口径、current_store 约束、无数据库时仍校验参数。');
  console.log('PASS: CSV BOM/CRLF、时区标注、公式注入转义、数值类型及10000/10001边界。');
  console.log('响应字段：列表 {items,total,page,pageSize,totalPages}；报表 {summary:{count,rechargeFen,spendFen,refundFen,netDeltaFen,status},items,total,page,pageSize,totalPages,storeScope}。');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
