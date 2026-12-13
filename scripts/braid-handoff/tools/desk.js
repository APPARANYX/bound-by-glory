/* Desktop player controls (no pad): P, WASD, mouse turn, buttons, wheel, V. */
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
  await page.goto(process.argv[2] + '/braid/lab.html?t=' + Date.now(), { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const s = document.getElementById('scenario'); s.value = 'meeting'; s.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(400);
  const wait = ms => page.waitForTimeout(ms);
  const st = () => page.evaluate(() => {
    const c = window.braidLab.controls, P = c.player(), v = c.playerViewInfo(), b = window.braidLab.battle();
    return { playing: window.braidMobile.playing(), session: c.playerSession ? c.playerSession() : null, id: P && P.id, x: P && +P.body.x.toFixed(2), z: P && +P.body.z.toFixed(2), heading: P && +P.body.heading.toFixed(3), stance: P && P.body.stance, shots: P && b.rt.f.shotsFired[P.idx], ahead: v && v.ahead, ppm: v && +v.ppm.toFixed(2), locked: document.pointerLockElement === document.getElementById('view'), camx: +c.view().mul.toFixed(2), sel: c.selected() };
  });
  const log = [];
  await page.mouse.move(500, 500);
  await page.keyboard.press('p');
  await wait(500);
  const s0 = await st();
  log.push(['P', s0, await page.evaluate(() => document.getElementById('labToast').textContent)]);
  await page.keyboard.down('w');
  await wait(2000);
  await page.keyboard.up('w');
  await wait(300);
  const s1 = await st();
  log.push(['W 2 s', { dx: +(s1.x - s0.x).toFixed(2), dz: +(s1.z - s0.z).toFixed(2), heading: s1.heading }]);
  // Click the map: takes the mouse (pointer lock); then the mouse turns him.
  await page.mouse.click(500, 400);
  await wait(300);
  const lockedNow = (await st()).locked;
  // Mouse move: with the lock, movementX turns him; without it the events carry movementX anyway in Chromium.
  for (let k = 0; k < 20; k++) { await page.mouse.move(500 + (k + 1) * 20, 400); await wait(20); }
  await wait(600);
  const s2 = await st();
  log.push(['click + mouse right 400 px', { locked: lockedNow, heading: s1.heading + ' -> ' + s2.heading, expected: +(400 * 0.0022).toFixed(2) }]);
  // A fast flick: 1400 px in 0.1 s is 3.08 rad; the body pays it out at its turn rate.
  const f0h = (await st()).heading;
  for (let k = 0; k < 7; k++) { await page.mouse.move(900 + (k + 1) * 200, 400); }
  await wait(2000);
  const f1h = (await st()).heading;
  const turned = ((f1h - f0h + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  log.push(['flick 1400 px', { heading: f0h + ' -> ' + f1h, turned: +turned.toFixed(2), expectedWrapped: +((((1400 * 0.0022) + Math.PI) % (2 * Math.PI)) - Math.PI).toFixed(2) }]);
  await page.keyboard.press('c');
  await wait(500);
  const sc = (await st()).stance;
  await page.keyboard.press('c');
  await page.keyboard.press('z');
  await wait(500);
  const sz = (await st()).stance;
  await page.keyboard.press('z');
  await wait(400);
  log.push(['C / Z', { c: sc, z: sz, after: (await st()).stance }]);
  const f0 = await st();
  await page.mouse.down({ button: 'left' });
  await wait(2200);
  await page.mouse.up({ button: 'left' });
  const f1 = await st();
  log.push(['left button 2.2 s', { shots: f1.shots - f0.shots }]);
  await page.mouse.down({ button: 'right' });
  await wait(400);
  const r1 = await st();
  await page.mouse.up({ button: 'right' });
  await page.mouse.move(500, 400);
  await wait(100);
  const pre = (await st()).heading;
  await page.mouse.wheel(0, -120);
  await wait(300);
  const w1 = await st();
  log.push(['right button / wheel', { ppmSteady: r1.ppm, ppmAfter: w1.ppm, ahead: w1.ahead }]);
  await page.keyboard.press('v');
  await wait(500);
  const v1 = await st();
  log.push(['V', { playing: v1.playing, locked: v1.locked, player: v1.id }]);
  // Back in the camera: WASD pans again, clicks select.
  const cam0 = await page.evaluate(() => window.braidLab.controls.view());
  console.log(JSON.stringify({ log, errors }, null, 1));
  await browser.close();
})();
