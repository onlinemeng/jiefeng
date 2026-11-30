// Isolated regression for unified balance memory paths; no database or payment provider is used.
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', NODE_ENV: 'test' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { MarketingService } = require(path.join(root, 'src/marketing/marketing.service'));
const { MemberAccountService } = require(path.join(root, 'src/marketing/member-account.service'));

async function main() {
  const prisma = { enabled: false };
  const accounts = new MemberAccountService(prisma);
  const marketing = new MarketingService(prisma, {}, accounts);
  const userId = 'balance-regression-user';
  const first = await marketing.issueStoredCard(userId, 1000, 'first');
  const second = await marketing.issueStoredCard(userId, 2000, 'second');
  const before = await marketing.getStoredOverview(userId);
  assert.equal(before.balanceFen, 3000);
  const splits = await marketing.deductStoredCards(userId, 1500, undefined, 'test:spend:one', 'order_spend', 'order-one');
  assert.deepEqual(splits.map(x => x.fen), [1000, 500]);
  const afterSpend = await marketing.getStoredOverview(userId);
  assert.equal(afterSpend.balanceFen, 1500);
  assert.equal(afterSpend.cards.find(x => x.id === first.id).balanceFen, 0);
  assert.equal(afterSpend.cards.find(x => x.id === second.id).balanceFen, 1500);
  const retry = await marketing.deductStoredCards(userId, 1500, undefined, 'test:spend:one', 'order_spend', 'order-one');
  assert.deepEqual(retry.map(x => ({ cardId: x.storedCardId, fen: x.amountFen })), splits, 'same spend idempotency key must return original allocation');
  assert.equal((await marketing.getStoredOverview(userId)).balanceFen, 1500);
  await assert.rejects(() => marketing.deductStoredCards(userId, 1501, undefined, 'test:spend:two'), /余额不足/);
  assert.equal((await marketing.getStoredOverview(userId)).balanceFen, 1500, 'insufficient spend must not change account/card balances');

  // Exercise refund via the service API through the deterministic in-memory spend source.
  // A normal order refund calls refundStoredOrder after a successful order spend.
  const orderLedgerKey = 'spend:order:order-refund';
  await marketing.deductStoredCards(userId, 800, undefined, orderLedgerKey, 'order_spend', 'order-refund');
  const refund = await marketing.refundStoredOrder(undefined, 'order-refund', userId, 'test-staff', 'test refund');
  assert.equal(refund.deltaFen, 800);
  const restored = await marketing.getStoredOverview(userId);
  assert.equal(restored.balanceFen, 1500);
  const retryRefund = await marketing.refundStoredOrder(undefined, 'order-refund', userId, 'test-staff', 'retry');
  assert.equal(retryRefund.id, refund.id);
  assert.equal((await marketing.getStoredOverview(userId)).balanceFen, 1500, 'refund retry must not credit twice');

  console.log('member balance memory regression: 13 assertions passed');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
