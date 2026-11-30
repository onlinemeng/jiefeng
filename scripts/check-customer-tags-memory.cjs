// Isolated memory-only regression for customer audience tags; no database or payment access.
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
Object.assign(process.env, { DATABASE_URL: '', WECHAT_APPSECRET: '', NODE_ENV: 'test', STAFF_KEY: 'tag-verification-only' });
require(path.join(root, 'node_modules/ts-node')).register({ project: path.join(root, 'tsconfig.json') });
require(path.join(root, 'node_modules/reflect-metadata'));
const { NestFactory } = require(path.join(root, 'node_modules/@nestjs/core'));
const { ValidationPipe } = require(path.join(root, 'node_modules/@nestjs/common'));
const { AppModule } = require(path.join(root, 'src/app.module'));

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  let checks = 0;
  const headers = { 'x-staff-key': process.env.STAFF_KEY, 'Content-Type': 'application/json' };
  async function req(url, method = 'GET', data, expected = 200) {
    const r = await fetch(`${base}/api${url}`, { method, headers, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
    const body = await r.json();
    assert.equal(r.status, expected, `${method} ${url}: ${JSON.stringify(body)}`); checks++;
    return body;
  }
  try {
    const profile = await req('/staff/customers', 'POST', { name: '标签测试顾客', phone: '13700000001', consentConfirmed: true }, 201);
    const group = await req('/staff/customer-tags/groups', 'POST', { name: '生命周期' }, 201);
    const tagA = await req(`/staff/customer-tags/groups/${group.id}/tags`, 'POST', { name: '新客', color: '#537A68' }, 201);
    const tagB = await req(`/staff/customer-tags/groups/${group.id}/tags`, 'POST', { name: '高频', color: '#C06A45' }, 201);
    await req(`/staff/customer-tags/groups/${group.id}/tags`, 'POST', { name: '新客' }, 409);
    await req(`/staff/customer-tags/profiles/${profile.id}`, 'PUT', { tagIds: [tagA.id, tagB.id] }, 400); // 同一组限制单选
    await req(`/staff/customer-tags/profiles/${profile.id}`, 'PUT', { tagIds: [tagA.id] }, 200);
    const byTag = await req(`/staff/customers?tagId=${tagA.id}`);
    assert.equal(byTag.profiles.length, 1); assert.equal(byTag.profiles[0].id, profile.id); assert.equal(byTag.profiles[0].tags.length, 1);
    const allTagged = await req(`/staff/customers?tagId=${tagA.id}&q=${encodeURIComponent(profile.name)}`);
    assert.equal(allTagged.profiles.length, 1);
    await req(`/staff/customer-tags/profiles/${profile.id}`, 'PUT', { tagIds: [tagA.id, tagA.id] }, 400);
    await req(`/staff/customer-tags/profiles/${profile.id}`, 'PUT', { tagIds: ['missing'] }, 400);
    await req(`/staff/customer-tags/${tagA.id}`, 'PATCH', { status: 'disabled' }, 200);
    const hidden = await req(`/staff/customers?tagId=${tagA.id}`);
    assert.equal(hidden.profiles.length, 0);
    const tagsAfterDisable = await req('/staff/customer-tags?includeDisabled=true');
    assert.equal(tagsAfterDisable[0].tags.find(t => t.id === tagA.id).status, 'disabled');
    await req(`/staff/customer-tags/groups/${group.id}`, 'PATCH', { status: 'disabled' }, 200);
    await req(`/staff/customer-tags/groups/${group.id}/tags`, 'POST', { name: '不可新增' }, 404);
    await req('/staff/customer-tags/groups', 'POST', { name: '' }, 400);
    await req('/staff/customers?status=unknown', 'GET', undefined, 400);
    const activeProfiles = await req('/staff/customers?status=active');
    assert.equal(activeProfiles.profiles[0].id, profile.id);
    await req(`/staff/customers/${profile.id}`, 'PUT', { status: 'disabled' });
    const disabledProfiles = await req('/staff/customers?status=disabled');
    assert.equal(disabledProfiles.profiles[0].id, profile.id);
    const activeAfterDisable = await req('/staff/customers?status=active'); assert.equal(activeAfterDisable.total, 0);
    console.log(`PASS: ${checks} isolated HTTP checks for tag groups, tags, assignments, filtering, validation, and soft-disable behavior.`);
    console.log('Scope: memory backend only; no database migration or production data accessed.');
  } finally { await app.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
