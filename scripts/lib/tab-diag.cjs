// Shared harness for the per-tab browser diagnostics (scripts/check-tab-*.cjs), which run against the isolated
// in-memory --serve endpoint only. Each tab file keeps its own fixture / assertions and receives this object.
const assert = require('node:assert/strict');
const path = require('node:path');
const { driveDialogs } = require('./dialog-driver.cjs');
const puppeteer = require(require.resolve('puppeteer-core', { paths: [path.resolve(__dirname, '..', '..'), 'C:/Users/Admin/.workbuddy/binaries/node/workspace'] }));

const artifactsDir = path.resolve(__dirname, '..', '..', 'artifacts');
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

// Structural signature of a DOM subtree: tag + sorted attributes (inline on* handlers and type="button" excluded, because React
// uses event delegation and adds type="button"; inline style serialized via CSSOM is normalized: ';' / whitespace stripped,
// '0px' → '0'; class whitespace collapsed) + non-blank text (trimmed) + children.
const WALK = `const walk = n => n.nodeType === 3 ? (n.textContent.trim() ? n.textContent.trim() : '') : n.nodeType !== 1 ? '' : '<' + n.tagName.toLowerCase() + (n.attributes.length ? ' ' + [...n.attributes].filter(a => !/^on/.test(a.name) && !(a.name === 'type' && a.value === 'button')).map(a => a.name + '=' + (a.name === 'style' ? a.value.replace(/[;\\s]/g, '').replace(/:0px/g, ':0') : a.name === 'class' ? a.value.split(/\\s+/).filter(Boolean).join(' ') : a.value)).sort().join(' ') : '') + '>' + [...n.childNodes].map(walk).filter(Boolean).join('') + '</' + n.tagName.toLowerCase() + '>';`;

function localOnly(target) {
  const url = new URL(String(target || ''));
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Only a local isolated server is allowed');
  return url;
}

// Opens one headless Chrome page; dialogs (jfConfirm / jfPrompt) are auto-answered via dialog-driver: setDialogPlan([...]) before triggering, read  after settled().
async function open(name) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage(); const errors = []; const results = [];
  const dlg = driveDialogs(page); const dialogs = dlg.dialogs;
  page.on('pageerror', e => errors.push(e.message));
  const check = (label, ok, extra = '') => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ' — ' + extra : ''}`); console.log(`  [${name}] ${results[results.length - 1]}`); return ok; };
  // 两次 rAF 后再做一次空 evaluate 往返：CDP 按序投递，保证此前页面发出的 console（对话框记录）已被 Node 侧处理。
  const settled = async () => { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.evaluate(() => undefined); };
  const sigOf = sel => page.$eval(sel, new Function('el', WALK + '; return [...el.childNodes].map(walk).filter(Boolean).join();'));
  const sigRows = sel => page.$$eval(sel, new Function('ns', WALK + '; return ns.map(walk);'));
  const sigOfHtml = html => page.evaluate(new Function('html', WALK + '; const d = document.createElement("div"); d.innerHTML = html; return [...d.childNodes].map(walk).filter(Boolean).join();'), html);
  // Compare via JSON: puppeteer may hand back arrays from another realm, which defeats deepStrictEqual.
  const eq = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { let i = 0; while (x[i] === y[i]) i++; console.log(`  [${name}] DIFF at ${i}\n    actual:   ${x.slice(Math.max(0, i - 60), i + 80)}\n    expected: ${y.slice(Math.max(0, i - 60), i + 80)}`); } assert.equal(x, y); };
  const shot = (width, selector) => page.$eval(selector, el => { const r = el.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; }).then(rect => page.screenshot({ path: path.join(artifactsDir, `${name}-${width}.png`), clip: rect }));
  return {
    name, page, errors, dialogs, setDialogPlan: dlg.setPlan, clearDialogs: dlg.clear, results, check, settled, eq, sigOf, sigRows, sigOfHtml, shot, assert, PNG: PNG_1X1,
    async exception(e) { results.push('FAIL exception — ' + (e && e.stack || e)); console.log(`  [${name}] ${results[results.length - 1]}`); },
    async finish() {
      try { await browser.close(); } catch {}
      if (errors.length) { results.push('FAIL page errors: ' + errors.join(' | ')); console.log(`  [${name}] ${results[results.length - 1]}`); }
      const ok = !results.some(r => r.startsWith('FAIL'));
      console.log(`${ok ? 'PASS' : 'FAIL'}: ${name} tab browser diagnostic — ${results.filter(r => r.startsWith('ok')).length} checks`);
      return ok;
    }
  };
}

module.exports = { open, localOnly, artifactsDir };
