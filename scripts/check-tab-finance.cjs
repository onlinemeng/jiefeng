// Browser regression for the 财务中心页签（finance）.
// Runs only against the isolated in-memory --serve endpoint: node scripts/check-tabs-web.cjs http://127.0.0.1:<port>/staff.html finance
const { open } = require('./lib/tab-diag.cjs');

module.exports = async function runTab(target) {
  const d = await open('finance');
  const { page, dialogs, check, settled, eq, shot, assert, setDialogPlan, clearDialogs } = d;
  try {
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(target.href, { waitUntil: 'networkidle0' });
    await page.type('#staffKey', 'offline-verification-only');
    await page.evaluate(() => saveKey());
    await page.waitForFunction(() => !document.getElementById('tab-redeem').classList.contains('hidden'));

    // Click the 财务 nav button and verify overview loads real isolated data from --serve.
    await page.click('.tab-btn[data-tab="finance"]');
    await page.waitForFunction(() => !document.getElementById('tab-finance').classList.contains('hidden') && financeView.overviewPhase === 'ready');
    await settled();

    const netCash = await page.$eval('#finNetCash', el => el.textContent);
    assert.match(netCash, /^¥\d+\.\d{2}$/);
    const netSpend = await page.$eval('#finNetBalanceSpend', el => el.textContent);
    assert.equal(netSpend, '¥0.00');
    const channelRows = await page.$$eval('#financeChannelTable tbody tr', rows => rows.length);
    assert.equal(channelRows, 6, '6 normalized reconciliation channels');
    const tfootHighlight = await page.$eval('#financeChannelCard .fin-total-highlight', el => el.textContent);
    assert.equal(tfootHighlight, netCash, 'cash channel reconciliation total matches cash KPI net');
    check('overview sub-tab renders dual-basis KPIs and 6-row channel reconciliation table matching net cash', true);

    // Preset switching ("近 7 天") renders multi-day trend bar chart.
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('.fin-preset-btn')].find(b => b.textContent === '近 7 天');
      btn.click();
    });
    await page.waitForFunction(() => financeView.preset === '7d' && financeView.overviewPhase === 'ready' && !!document.getElementById('financeTrendCard'));
    await settled();
    const barCount = await page.$$eval('#financeTrendCard .trend-bar', bars => bars.length);
    assert.equal(barCount, 7);
    check('7-day preset updates date range and renders 7 daily trend bars', true);

    // Keyboard navigation on sub-tabs (ArrowRight → ledger) + ledger filtering + CSV export.
    await page.focus('[data-finance-subtab="overview"]');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => financeView.subTab === 'ledger' && financeView.ledgerPhase === 'ready');
    await settled();
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-finance-subtab')), 'ledger');
    const initialRows = await page.$$eval('#financeLedgerTable tbody tr', rows => rows.length);
    assert.ok(initialRows >= 8, `expected >= 8 isolated events in ledger, got ${initialRows}`);

    // Filter by direction = out (资金退款) → >= 2 rows, and fewer than total.
    await page.select('select[aria-label="资金性质"]', 'out');
    await page.waitForFunction(() => financeView.ledgerDirection === 'out' && financeView.ledgerPhase === 'ready' && financeView.ledger.total >= 2 && financeView.ledger.total < 8 + 100);
    await settled();
    const refundRows = await page.$$eval('#financeLedgerTable tbody tr', rows => rows.length);
    assert.ok(refundRows >= 2 && refundRows < initialRows, `expected filtered refund rows (${refundRows}) < initial (${initialRows})`);

    // CSV export triggers blob download and success toast.
    await page.evaluate(() => {
      window.__finToasts = [];
      const origToast = window.toast;
      window.toast = (m, ok) => { window.__finToasts.push([m, ok]); origToast(m, ok); };
      window.__finDownload = null;
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) { window.__finDownload = this.download; return; }
        return origClick.apply(this, arguments);
      };
    });
    await page.click('#finExportCsvBtn');
    await page.waitForFunction(() => window.__finDownload !== null && !financeView.exportBusy);
    await settled();
    assert.match(await page.evaluate(() => window.__finDownload), /^洁丰财务流水_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/);
    eq(await page.evaluate(() => window.__finToasts.at(-1)), ['财务流水 CSV 已导出', true]);
    check('ledger sub-tab: ArrowRight keyboard switch, direction filter, and CSV export download', true);

    // Clicking order ref link jumps to #tab-order and loads that order detail.
    const firstOrderLinkText = await page.$eval('#financeLedgerTable .fin-order-link', el => el.textContent);
    await page.click('#financeLedgerTable .fin-order-link');
    await page.waitForFunction(() => !document.getElementById('tab-order').classList.contains('hidden') && !document.getElementById('orderInfoCard').classList.contains('hidden'));
    await settled();
    assert.ok((await page.$eval('#orderInfoCard', el => el.textContent)).includes(firstOrderLinkText));
    check('clicking order ref link in ledger jumps to order tab and loads target order detail', true);

    // Switch back to finance → liabilities sub-tab → test reconcile busy guard + confirm + execution.
    await page.click('.tab-btn[data-tab="finance"]');
    await page.waitForFunction(() => !document.getElementById('tab-finance').classList.contains('hidden'));
    await page.click('[data-finance-subtab="liabilities"]');
    await page.waitForFunction(() => financeView.subTab === 'liabilities' && financeView.liabilitiesPhase === 'ready');
    await settled();
    assert.match(await page.$eval('#finStoredPoolTotal', el => el.textContent), /^¥\d+\.\d{2}$/);
    assert.match(await page.$eval('#finCouponLiabilityTotal', el => el.textContent), /^¥\d+\.\d{2}$/);

    // Hold confirm dialog to verify busy guard prevents duplicate dialogs while confirm is open.
    clearDialogs();
    await setDialogPlan([{ action: 'hold' }]);
    await page.click('#finReconcileBtn');
    await page.waitForSelector('#jfDialogRoot .jf-dialog');
    await page.evaluate(() => { reconcileFinance(); reconcileFinance(); });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('jfDialogRoot').hidden && !financeView.reconcileBusy);
    await settled();
    assert.deepEqual(dialogs, ['confirm: 确认立即执行全店会员余额账本一致性核验？ → hold']);

    // Accept confirm → POST /staff/finance/reconcile → status box shows 账实相符.
    await page.evaluate(() => { window.__finToasts = []; });
    await page.click('#finReconcileBtn');
    await page.waitForFunction(() => window.__finToasts.length >= 1 && !financeView.reconcileBusy);
    await settled();
    eq(await page.evaluate(() => window.__finToasts.at(-1)), ['核验完成：全店账实相符', true]);
    assert.ok((await page.$eval('#financeReconStatus', el => el.textContent)).includes('账实相符'));
    check('liabilities sub-tab: pools render, reconcile busy guard blocks duplicate confirm, execution updates status', true);

    // Secondary PIN gate UI flow (simulated via fetch interception on /staff/finance/access).
    await page.evaluate(() => {
      window.__realFinFetch = window.fetch;
      window.fetch = (url, opts) => {
        const u = new URL(String(url), location.origin);
        if (u.pathname.endsWith('/staff/finance/access')) {
          const pin = (opts?.headers && (opts.headers['x-finance-pin'] || opts.headers['X-Finance-Pin'])) || '';
          return Promise.resolve(new Response(JSON.stringify({ pinRequired: true, unlocked: pin === '8866' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return window.__realFinFetch(url, opts);
      };
      sessionStorage.removeItem('jf_finance_pin');
      loadFinanceTab();
    });
    await page.waitForSelector('#financePinCard');
    await settled();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'financePinInput');
    // Empty submit → validation error.
    await page.click('#financePinCard .btn-primary');
    await settled();
    assert.equal(await page.$eval('#financePinCard .fin-pin-error', el => el.textContent), '请输入财务查看口令');
    // Wrong PIN → error message.
    await page.type('#financePinInput', '0000');
    await page.click('#financePinCard .btn-primary');
    await page.waitForFunction(() => !financeView.pinChecking && financeView.pinError.includes('不正确'));
    await settled();
    // Correct PIN → unlocks workspace and shows #finLockBtn; clicking #finLockBtn re-locks.
    await page.$eval('#financePinInput', el => { el.value = ''; });
    await page.type('#financePinInput', '8866');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#finLockBtn');
    await settled();
    await page.click('#finLockBtn');
    await page.waitForSelector('#financePinCard');
    await settled();
    // Restore real fetch and switch back to overview for responsive screenshots.
    await page.evaluate(() => {
      window.fetch = window.__realFinFetch;
      loadFinanceTab();
    });
    await page.waitForSelector('#financeWorkspace');
    await page.click('[data-finance-subtab="overview"]');
    await page.waitForFunction(() => financeView.subTab === 'overview' && financeView.overviewPhase === 'ready');
    await settled();
    check('secondary PIN gate: focus input, empty/wrong PIN error, unlock + lock button round-trip', true);

    // Responsive screenshots & zero horizontal overflow at 1440px and 390px.
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 });
      await settled();
      await shot(width, '#tab-finance');
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }));
      check(`${width}px no horizontal overflow`, dims.scroll <= dims.view + 1, JSON.stringify(dims));
    }
  } catch (e) {
    await d.exception(e);
  }
  return d.finish();
};
