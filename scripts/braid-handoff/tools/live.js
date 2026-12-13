const { chromium } = require('/inner_container/opt/toolchains/.nvm/versions/node/v22.23.4/lib/node_modules/@playwright/mcp/node_modules/playwright');
const U = 'https://test.ivandpopov.com/bound-by-glory/preview/experiment-braid-solid-world/braid/';
const runs = { 'lab desktop': ['lab.html', { viewport: { width: 1400, height: 900 } }], 'lab phone': ['lab.html', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }], index: ['index.html', { viewport: { width: 1400, height: 900 } }] };
(async () => {
  const [path, ctx] = runs[process.argv[2]];
  const browser = await chromium.launch({ executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome', args: ['--no-sandbox', '--no-zygote', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--disable-gpu', '--single-process'] });
  const page = await (await browser.newContext(ctx)).newPage(), errors = [];
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', e => errors.push(String(e)));
  page.on('requestfailed', r => errors.push('failed ' + r.url()));
  await page.goto(U + path + '?t=' + Date.now(), { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { if (window.braidLab) { const b = window.braidLab.battle(); for (let k = 0; k < 600; k++) b.step(); } });
  await page.waitForTimeout(500);
  console.log(process.argv[2].padEnd(12), 'errors', errors.length, errors.slice(0, 2).join(' | '));
  await browser.close();
})();
