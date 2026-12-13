/* ?playerCam=map: the north-up camera and the absolute twin-stick aim, unchanged. */
const { chromium } = require('/inner_container/opt/toolchains/.nvm/versions/node/v22.23.4/lib/node_modules/@playwright/mcp/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({
    executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome',
    args: ['--no-sandbox', '--no-zygote', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--disable-gpu', '--single-process']
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    const buttons = [];
    for (let k = 0; k < 17; k++) buttons.push({ pressed: false, value: 0 });
    const pad = { id: 'Xbox Wireless Controller', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
    window.__pad = pad;
    window.__press = (i, v) => { buttons[i].pressed = v > 0.5; buttons[i].value = v; };
    navigator.getGamepads = () => [pad];
  });
  await page.goto(process.argv[2] + '/braid/lab.html?playerCam=map&t=' + Date.now(), { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const wait = ms => page.waitForTimeout(ms);
  await page.evaluate(() => window.__press(9, 1));
  await wait(150);
  await page.evaluate(() => window.__press(9, 0));
  await wait(400);
  const st = () => page.evaluate(() => { const c = window.braidLab.controls, P = c.player(); return { cam: c.playerCamera(), view: c.playerViewInfo(), id: P && P.id, heading: P && +P.body.heading.toFixed(2), x: P && +P.body.x.toFixed(2), z: P && +P.body.z.toFixed(2), mul: +c.view().mul.toFixed(2) }; });
  const a = await st();
  await page.evaluate(() => { window.__pad.axes[2] = -1; });
  await wait(900);
  await page.evaluate(() => { window.__pad.axes[2] = 0; window.__pad.axes[0] = 1; });
  const b = await st();
  await wait(1500);
  await page.evaluate(() => { window.__pad.axes[0] = 0; });
  const c = await st();
  console.log(JSON.stringify({ start: a, rsLeft: b, lsRight: { dx: +(c.x - b.x).toFixed(2), dz: +(c.z - b.z).toFixed(2) }, errors }));
  await browser.close();
})();
