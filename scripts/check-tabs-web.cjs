// 浏览器验收汇总：六张已迁 React 的页签（redeem / marketing / team / ext / content / catalog）各自的回归脚本，
// 仅允许回环地址，使用 check-offline-orders.cjs --serve 创建的隔离数据。
// 用法：node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html [tab]
//   不带 tab 时按顺序跑全部；任一页签 FAIL 则退出码非 0。截图写入 artifacts/<tab>-<width>.png。
const assert = require('node:assert/strict');
const { localOnly } = require('./lib/tab-diag.cjs');

const TABS = ['redeem', 'marketing', 'team', 'ext', 'content', 'catalog', 'finance'];

async function main() {
  const target = localOnly(process.argv[2] ? new URL(process.argv[2]) : null);
  const only = process.argv[3];
  const tabs = only ? [only] : TABS;
  assert.ok(TABS.includes(only) || !only, `unknown tab "${only}", expected one of: ${TABS.join(', ')}`);
  const summary = [];
  let failed = false;
  for (const tab of tabs) {
    const run = require(`./check-tab-${tab}.cjs`);
    const ok = await run(target);
    summary.push(`${ok ? 'PASS' : 'FAIL'} ${tab}`);
    if (!ok) failed = true;
  }
  console.log(`\n${failed ? 'FAIL' : 'PASS'}: tab browser diagnostics — ${summary.join(' · ')}`);
  if (failed) process.exitCode = 1;
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
