const { chromium } = require('/inner_container/opt/toolchains/.nvm/versions/node/v22.23.4/lib/node_modules/@playwright/mcp/node_modules/playwright');
const U = process.argv[2] + '/braid/lab.html';
(async () => {
  const out = {};
  let browser;
  for (const [name, ctx] of [['desktop', { viewport: { width: 1400, height: 900 } }], ['phone', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }]]) {
    browser = await chromium.launch({ executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome', args: ['--no-sandbox', '--no-zygote', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--disable-gpu', '--single-process'] });
    const page = await (await browser.newContext(ctx)).newPage(), errors = [];
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(U + '?t=' + Date.now(), { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const r = {};
    r.activeTab = await page.evaluate(() => document.querySelector('.tabs button.active').getAttribute('data-tab'));
    r.t0 = await page.evaluate(() => document.getElementById('brief').innerText.slice(0, 600));
    r.plans0 = await page.evaluate(() => document.getElementById('briefPlans').innerText.slice(0, 300));
    await page.evaluate(() => document.getElementById('briefGe').click());
    r.ge0 = await page.evaluate(() => document.getElementById('brief').innerText.slice(0, 200));
    await page.evaluate(() => { document.getElementById('briefUs').click(); document.querySelector('[data-tab=metrics]').click(); const b = window.braidLab.battle(); for (let k = 0; k < 2500; k++) b.step(); });
    await page.waitForTimeout(600);
    r.tabAfter = await page.evaluate(() => document.getElementById('briefTabBtn').textContent);
    await page.evaluate(() => document.getElementById('briefTabBtn').click());
    await page.waitForTimeout(300);
    r.t250 = await page.evaluate(() => document.getElementById('brief').innerText.slice(0, 700));
    r.log = await page.evaluate(() => document.getElementById('briefLog').innerText.slice(0, 400));
    r.tabRead = await page.evaluate(() => document.getElementById('briefTabBtn').textContent);
    if (name === 'desktop') await page.screenshot({ path: '.pto/shots/brief-desktop.png' });
    r.phoneText = await page.evaluate(() => document.getElementById('brief').textContent.slice(0, 160));
    r.noIntention = await page.evaluate(() => { const s = document.getElementById('variant'); s.value = 'no-intention'; s.dispatchEvent(new Event('change')); document.getElementById('compare').click(); document.getElementById('viewB').click(); return new Promise(res => setTimeout(() => { document.getElementById('briefTabBtn').click(); res(document.getElementById('brief').textContent.slice(0, 120)); }, 400)); });
    r.errors = errors;
    out[name] = r;
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 1));
})();
