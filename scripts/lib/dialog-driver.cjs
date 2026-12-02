// 统一对话框驱动：页面内的 jfConfirm / jfPrompt 不会像原生 confirm 那样阻塞 JS，
// 这里在页面里装一个观察器，按 plan 自动应答，并把记录（"confirm: 文案 → accept|dismiss"）经 console 回传到 Node 侧 dialogs 数组。
// 用法：const { driveDialogs } = require('./lib/dialog-driver.cjs'); const dlg = driveDialogs(page, { defaultPromptText: '浏览器验收已实际退还' });
//       step.action 可为 accept | dismiss | hold（只记录不应答）；dlg.setDialogPlan([{ action: 'dismiss' }]) / dlg.clear() / dlg.dialogs（同步数组，断言前通常已随 settled() 到达）
const MARK = '__JF_DIALOG__';
// defaultPromptText：未传 → 输入框保留预填值；传 ''（member-web）→ 清空；传文本 → 填入该文本。
function driveDialogs(page, { defaultPromptText } = {}) {
  const dialogs = [];
  const state = { plan: [] };
  page.on('console', msg => {
    const text = msg.text();
    if (text.startsWith(MARK)) dialogs.push(JSON.parse(text.slice(MARK.length)));
  });
  page.evaluateOnNewDocument(defaultText => {
    window.__jfPlan = []; window.__jfDefaultPrompt = defaultText;
    const answer = () => {
      const root = document.getElementById('jfDialogRoot');
      if (!root) return;
      const card = root.querySelector('.jf-dialog');
      if (root.hidden || !card) return;
      // 标记挂在卡片上：排队中的下一个对话框会在上一个关闭的同一同步任务里渲染，root 上的标记会误判为已应答。
      if (card.dataset.answered) return;
      card.dataset.answered = '1';
      const input = root.querySelector('#jfDialogInput');
      const type = input ? 'prompt' : 'confirm';
      const message = root.querySelector('#jfDialogMessage').textContent;
      const step = window.__jfPlan.shift() || { action: 'accept', text: input && window.__jfDefaultPrompt != null ? window.__jfDefaultPrompt : undefined };
      console.log('__JF_DIALOG__' + JSON.stringify(`${type}: ${message} → ${step.action}${step.text !== undefined ? `(${step.text})` : ''}`));
      if (step.action === 'hold') return; // 只记录不应答，留给测试用键盘/真实点击操作
      if (step.action === 'dismiss') { root.querySelector('[data-jf-cancel].jf-dialog-btn').click(); return; }
      if (input && step.text != null) { input.value = step.text; input.dispatchEvent(new Event('input', { bubbles: true })); }
      root.querySelector('#jfDialogOk').click();
    };
    const start = () => {
      const root = document.getElementById('jfDialogRoot');
      if (!root) return setTimeout(start, 5);
      new MutationObserver(answer).observe(root, { childList: true, subtree: true, attributes: true });
      answer();
    };
    start();
  }, defaultPromptText);
  const setPlan = async plan => { await page.evaluate(p => { window.__jfPlan = p; }, plan); };
  const clear = () => { dialogs.length = 0; };
  return { dialogs, setPlan, setDialogPlan: setPlan, clear };
}
module.exports = { driveDialogs };
