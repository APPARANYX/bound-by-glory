const { chromium } = require('/inner_container/opt/toolchains/.nvm/versions/node/v22.23.4/lib/node_modules/@playwright/mcp/node_modules/playwright');
const U = 'https://test.ivandpopov.com/bound-by-glory/preview/experiment-braid-solid-world/braid/lab.html';
(async () => {
  const browser = await chromium.launch({ executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome', args: ['--no-sandbox', '--no-zygote', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--disable-gpu', '--single-process'] });
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage(), errors = [];
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(U + '?t=' + Date.now(), { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const out = [];
  for (const v of ['no-corner-wait', 'no-press-on', 'no-break-drop', 'no-bound-on-fire', 'no-window-throw', 'no-wall-grenade']) {
    await page.evaluate(v => { const s = document.getElementById('variant'); s.value = v; s.dispatchEvent(new Event('change')); document.getElementById('compare').click(); }, v);
    await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById('viewB').click());
    await page.waitForTimeout(300);
    const f = await page.evaluate(() => { const b = window.braidLab.battle(); for (let k = 0; k < 100; k++) b.step(); return b.rt.flags; });
    const off = Object.keys(f).filter(k => f[k] === false);
    out.push(v + ' -> off: ' + off.join(','));
    await page.evaluate(() => document.getElementById('compare').click()); // stop A/B
    await page.waitForTimeout(200);
  }
  console.log(out.join('\n'));
  console.log('errors', errors.length, errors.slice(0, 2).join(' | '));
  await browser.close();
})();
