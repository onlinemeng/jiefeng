// Isolated online directory regression; all Prisma calls are served by local fixtures.
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', NODE_ENV: 'test' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { OnlineMemberDirectoryService } = require(path.join(root, 'src/members/online-member-directory.service'));
const { MemberLevelsService } = require(path.join(root, 'src/member-levels/member-levels.service'));
const now = new Date();
const users = [
  { id: 'a', nickname: 'A', avatarUrl: null, phone: '111', memberLevel: 0, freePickupUntil: null, points: 3, createdAt: new Date('2026-01-03') },
  { id: 'b', nickname: 'B', avatarUrl: null, phone: '222', memberLevel: 1, freePickupUntil: new Date(now.getTime() + 86400000), points: 8, createdAt: new Date('2026-01-02') },
  { id: 'c', nickname: 'C', avatarUrl: null, phone: '333', memberLevel: 0, freePickupUntil: null, points: 0, createdAt: new Date('2026-01-01') },
];
const whereMatch = (u, where) => {
  for (const clause of where.AND || []) {
    if (clause.OR && !Object.prototype.hasOwnProperty.call(clause.OR[0], 'freePickupUntil') && !clause.OR.some(x => x.id ? u.id === x.id : x.nickname ? (u.nickname || '').includes(x.nickname.contains) : (u.phone || '').includes(x.phone.contains))) return false;
    if (clause.createdAt && (clause.createdAt.gte && u.createdAt < clause.createdAt.gte || clause.createdAt.lte && u.createdAt > clause.createdAt.lte)) return false;
    if (clause.freePickupUntil && clause.freePickupUntil.gt && !(u.freePickupUntil && u.freePickupUntil > clause.freePickupUntil.gt)) return false;
    if (clause.OR && clause.OR[0]?.freePickupUntil !== undefined && !(u.freePickupUntil === null || u.freePickupUntil <= clause.OR[1].freePickupUntil.lte)) return false;
  }
  return true;
};
async function main() {
  const db = {
    enabled: true,
    storeConfig: { findUnique: async () => null },
    user: {
      findMany: async ({ where, skip = 0, take }) => {
        const found = where.id?.in ? users.filter(u => where.id.in.includes(u.id)) : users.filter(u => whereMatch(u, where));
        if (take === undefined) return found.map(({ id, memberLevel, freePickupUntil }) => ({ id, memberLevel, freePickupUntil }));
        return found.sort((x, y) => y.createdAt - x.createdAt).slice(skip, skip + take);
      },
      count: async ({ where }) => users.filter(u => whereMatch(u, where)).length,
      findUnique: async ({ where }) => users.find(u => u.id === where.id) || null,
    },
    storedCard: {
      groupBy: async () => [{ userId: 'c', _max: { amountFen: 160000 } }],
      findMany: async ({ take }) => Array.from({ length: Math.min(take, 10) }, (_, i) => ({ id: `card${i}`, amountFen: 100, balanceFen: 50, status: 'active' })),
      aggregate: async () => ({ _count: { _all: 60 }, _sum: { balanceFen: 6000 } }),
    },
    memberAccountLink: { findFirst: async () => null },
    pointsRecord: {
      aggregate: async () => ({ _count: { _all: 0 }, _sum: { delta: 0 } }),
      findMany: async () => [],
    },
    washOrder: {
      groupBy: async () => [{ userId: 'a', _sum: { paidFen: 60000 } }],
      findMany: async () => [],
    },
  };
  const levels = new MemberLevelsService(db);
  const directory = new OnlineMemberDirectoryService(db, levels);
  const list = await directory.list({ level: '1', page: '1', pageSize: '1', endAt: '2026-01-03' });
  assert.equal(list.total, 2, 'level reflects spend/manual eligibility, not raw memberLevel');
  assert.equal(list.items.length, 1, 'page size is applied after effective-level filtering');
  assert.equal(list.items[0].id, 'a');
  assert.equal(list.items[0].status, 'non_member', 'freePickupUntil represents current pickup-service membership');
  const detail = await directory.detail('a');
  assert.equal(detail.summary.activeStoredCardCount, 60, 'aggregate includes cards beyond the recent-card window');
  assert.equal(detail.summary.activeStoredBalanceFen, 6000);
  assert.equal(detail.storedCards.length, 10, 'card details remain limited');
  assert.equal(detail.user.memberLevel, 1);
  await assert.rejects(() => directory.list({ page: '0' }), /页码/);
  await assert.rejects(() => directory.list({ pageSize: '101' }), /每页条数/);
  await assert.rejects(() => directory.list({ startAt: 'invalid' }), /注册时间/);
  await assert.rejects(() => directory.detail('missing'), /不存在/);
  const memoryDirectory = new OnlineMemberDirectoryService({ enabled: false }, levels);
  assert.deepEqual(await memoryDirectory.list({}), { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 });
  await assert.rejects(() => memoryDirectory.detail('a'), /不存在/);
  const noLevel = await directory.list({ page: '2', pageSize: '1' });
  assert.equal(noLevel.total, 3);
  assert.equal(noLevel.items[0].id, 'b');
  const nonMembers = await directory.list({ status: 'non_member' });
  assert.deepEqual(nonMembers.items.map(u => u.id), ['a', 'c']);
  users.push(
    { ...users[0], id: 'before', createdAt: new Date('2026-01-02T15:59:59.999Z') },
    { ...users[0], id: 'start', createdAt: new Date('2026-01-02T16:00:00.000Z') },
    { ...users[0], id: 'end', createdAt: new Date('2026-01-03T15:59:59.999Z') },
    { ...users[0], id: 'after', createdAt: new Date('2026-01-03T16:00:00.000Z') },
  );
  const chinaDay = await directory.list({ startAt: '2026-01-03', endAt: '2026-01-03' });
  assert.deepEqual(new Set(chinaDay.items.map(u => u.id)), new Set(['a', 'start', 'end']), 'Beijing day includes exact boundaries only');
  for (const invalid of ['2026-02-30', '2026-13-01', '2026-02-29', '2026-02-30T00:00:00Z', '2026-01-03T00:00:00', '01/03/2026']) {
    await assert.rejects(() => directory.list({ startAt: invalid }), /注册时间/);
  }
  await assert.rejects(() => directory.list({ startAt: '2026-01-04', endAt: '2026-01-03' }), /晚于/);
  let pageOnly = false;
  let boundedLevels = false;
  const boundedDirectory = new OnlineMemberDirectoryService({ enabled: true, user: {
    count: async () => 100000,
    findMany: async args => { assert.equal(args.take, 1); assert.equal(args.skip, 1); pageOnly = true; return [users[1]]; },
  } }, { getLevels: () => levels.getLevels(), getCurrentLevels: async rows => { assert.deepEqual(rows.map(u => u.id), ['b']); boundedLevels = true; return new Map([['b', 1]]); } });
  assert.equal((await boundedDirectory.list({ page: '2', pageSize: '1' })).total, 100000);
  assert.ok(pageOnly && boundedLevels, 'unfiltered directory only calculates levels for the requested page');
  await assert.rejects(() => directory.list({ segment: 'invalid_seg' }), /用户分群/);
  const formalMembers = await directory.list({ segment: 'member', endAt: '2026-01-03' });
  assert.ok(formalMembers.items.every(u => u.identityType === 'member' && (u.memberLevel >= 1 || u.status === 'member')));
  const regularUsers = await directory.list({ segment: 'regular' });
  assert.ok(regularUsers.items.every(u => u.identityType === 'regular' && u.memberLevel === 0 && u.status === 'non_member' && u.balanceFen === 0));
  console.log('PASS: online directory effective levels, user segments (member/regular), full aggregates, pagination, strict Beijing dates, service-status filtering and bounded page-only level queries (isolated fixtures).');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
