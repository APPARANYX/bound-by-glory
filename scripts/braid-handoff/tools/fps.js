/* Simulated Xbox pad: the top-down FPS player camera. node .pto/fps.js <base> <out> [query] */
const { chromium } = require('/inner_container/opt/toolchains/.nvm/versions/node/v22.23.4/lib/node_modules/@playwright/mcp/node_modules/playwright');
const base = process.argv[2],
  out = process.argv[3],
  query = process.argv[4] || '';
(async () => {
  const browser = await chromium.launch({
    executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome',
    args: ['--no-sandbox', '--no-zygote', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--disable-gpu', '--single-process']
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const buttons = [];
    for (let k = 0; k < 17; k++) buttons.push({ pressed: false, value: 0 });
    const pad = { id: 'Xbox Wireless Controller', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
    window.__pad = pad;
    window.__press = (i, v) => { buttons[i].pressed = v > 0.5; buttons[i].value = v; };
    navigator.getGamepads = () => [pad];
  });
  await page.goto(base + '/braid/lab.html' + query + (query ? '&' : '?') + 't=' + Date.now(), { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = document.getElementById('scenario');
    s.value = 'meeting';
    s.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(400);
  const wait = ms => page.waitForTimeout(ms);
  const press = async (i, ms) => { await page.evaluate(i => window.__press(i, 1), i); await wait(ms || 120); await page.evaluate(i => window.__press(i, 0), i); await wait(150); };
  const st = () => page.evaluate(() => {
    const c = window.braidLab.controls, P = c.player(), v = c.playerViewInfo(), b = window.braidLab.battle();
    if (!P) return { player: null, id: null };
    const m = P.body, enemies = b.order.map(id => b.bodies[id]).filter(o => o.side !== m.side);
    const drawnEnemies = v ? v.drawn.filter(id => b.bodies[id].side !== m.side) : [];
    const leaks = drawnEnemies.filter(id => { const o = b.bodies[id]; return o.alive && !o.downed && !m.visible.has(o.idx); });
    return {
      t: +b.time.toFixed(1), id: P.id, x: +m.x.toFixed(2), z: +m.z.toFixed(2), heading: +m.heading.toFixed(3),
      view: v ? { rot: +v.rot.toFixed(3), face: +v.face.toFixed(3), ax: v.ax, ay: +v.ay.toFixed(1), ahead: v.ahead, ppm: +v.ppm.toFixed(2) } : null,
      enemiesAlive: enemies.filter(o => o.alive && !o.downed).length, enemiesSeen: m.visible.size, drawnEnemies: drawnEnemies.length, leaks: leaks.length
    };
  });
  const log = [];
  await page.evaluate(() => {
    const c = window.braidLab.controls, b = window.braidLab.battle();
    for (let n = 0; n < 200; n++) { const id = c.cycle(1), m = b.bodies[id]; if (m && m.side === 0 && m.role === 0) break; }
  });
  await press(9, 150);
  await wait(500);
  const s0 = await st();
  log.push(['possess', s0]);
  // RS right 1 s: he turns, the world turns.
  await page.evaluate(() => { window.__pad.axes[2] = 1; });
  await wait(1000);
  await page.evaluate(() => { window.__pad.axes[2] = 0; });
  await wait(400);
  const s1 = await st();
  log.push(['RS right 1 s', { heading: s0.heading + ' -> ' + s1.heading, turned: +(s1.heading - s0.heading).toFixed(2), rotIsMinusFace: s1.view && Math.abs(s1.view.rot + s1.view.face) < 1e-9 }]);
  // LS up 2 s: forward along his facing.
  await page.evaluate(() => { window.__pad.axes[1] = -1; });
  await wait(2000);
  await page.evaluate(() => { window.__pad.axes[1] = 0; });
  await wait(300);
  const s2 = await st();
  const dir = Math.atan2(s2.x - s1.x, s2.z - s1.z);
  log.push(['LS up 2 s', { moved: +Math.hypot(s2.x - s1.x, s2.z - s1.z).toFixed(2), direction: +dir.toFixed(2), heading: s2.heading }]);
  // LS right 2 s: strafe, 90 degrees right of his facing.
  await page.evaluate(() => { window.__pad.axes[0] = 1; });
  await wait(2000);
  await page.evaluate(() => { window.__pad.axes[0] = 0; });
  await wait(300);
  const s3 = await st();
  const sdir = Math.atan2(s3.x - s2.x, s3.z - s2.z);
  log.push(['LS right 2 s', { moved: +Math.hypot(s3.x - s2.x, s3.z - s2.z).toFixed(2), direction: +sdir.toFixed(2), rightOfHeading: +(((sdir - s3.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI).toFixed(2) }]);
  await press(12);
  const s4 = await st();
  log.push(['D-pad up', { ahead: s4.view && s4.view.ahead }]);
  await press(13);
  await page.evaluate(() => window.__press(6, 1));
  await wait(400);
  log.push(['LT', { ppm: (await st()).view.ppm }]);
  await page.evaluate(() => window.__press(6, 0));
  await wait(300);
  await page.screenshot({ path: out + '/fps-start.png', clip: { x: 0, y: 207, width: 1010, height: 685 } });
  // Speed up into contact and check, frame after frame, that only what he sees is drawn.
  await page.evaluate(() => { const s = document.getElementById('speed'); s.value = '4'; s.dispatchEvent(new Event('change')); });
  {
    // RS left until he faces north.
    for (let k = 0; k < 40; k++) {
      const h = (await st()).heading;
      if (Math.abs(h) < 0.08) break;
      await page.evaluate(h => { window.__pad.axes[2] = h > 0 ? -0.5 : 0.5; }, h);
      await wait(60);
    }
    await page.evaluate(() => { window.__pad.axes[2] = 0; });
    log.push(['turned north', (await st()).heading]);
  }
  let leaks = 0, frames = 0, maxDrawn = 0, sawAny = 0;
  for (let k = 0; k < 60; k++) {
    // Keep him turning slowly toward the enemy side (north) and walking.
    await page.evaluate(() => { window.__pad.axes[1] = -0.6; window.__press(1, 0); });
    await wait(500);
    const s = await st();
    if (!s.player && s.player === null && !s.id) continue;
    frames++;
    leaks += s.leaks || 0;
    maxDrawn = Math.max(maxDrawn, s.drawnEnemies || 0);
    if (s.enemiesSeen > 0) sawAny++;
  }
  await page.evaluate(() => { window.__pad.axes[1] = 0; });
  const s5 = await st();
  log.push(['30 s at 4x', { frames, leaks, maxDrawnEnemies: maxDrawn, framesSeeingEnemy: sawAny, now: s5 }]);
  await page.screenshot({ path: out + '/fps-contact.png', clip: { x: 0, y: 207, width: 1010, height: 685 } });
  // His man goes down: the screen goes dark (no truth), then the next man is his.
  const pix = () => page.evaluate(() => { const cv = document.getElementById('view'), g = cv.getContext('2d'), d = g.getImageData(Math.floor(cv.width / 2), Math.floor(cv.height / 3), 1, 1).data; return [d[0], d[1], d[2]]; });
  await page.evaluate(() => { const s = document.getElementById('speed'); s.value = '1'; s.dispatchEvent(new Event('change')); });
  for (let k = 0; k < 50 && !(await page.evaluate(() => !!window.braidLab.controls.player())); k++) await wait(100);
  const before = await st();
  await page.evaluate(() => { const P = window.braidLab.controls.player(); P.body.hp = 20.05; P.body.bleedMajor = 1; });
  await wait(700);
  const downView = await page.evaluate(() => ({ view: window.braidLab.controls.playerViewInfo(), player: window.braidLab.controls.player() && window.braidLab.controls.player().id }));
  const downPix = await pix();
  await wait(3500);
  const after = await st();
  log.push(['his man down', { was: before.id, viewWhileDown: downView.view, playerWhileDown: downView.player, centrePixel: downPix, next: after.id, viewAfter: !!after.view }]);
  // View: back to the camera, the map zoom as it was before he was played.
  const mulPlayed = await page.evaluate(() => window.braidLab.controls.view().mul);
  await press(8);
  await wait(400);
  const mulAfter = await page.evaluate(() => window.braidLab.controls.view().mul);
  const vAfter = await page.evaluate(() => window.braidLab.controls.playerViewInfo());
  log.push(['View (release)', { mulWhilePlayed: +mulPlayed.toFixed(2), mulAfter: +mulAfter.toFixed(2), viewAfter: vAfter, pixel: await pix() }]);
  // Play again, then Reset (another scenario): nobody played, the map zoom restored.
  await press(9, 150);
  await wait(500);
  const p2 = await st();
  await page.evaluate(() => { const s = document.getElementById('scenario'); s.value = 'village'; s.dispatchEvent(new Event('change')); });
  await wait(800);
  log.push(['Reset while played', { played: p2.id, after: await page.evaluate(() => ({ player: window.braidLab.controls.player(), view: window.braidLab.controls.playerViewInfo(), playing: window.braidMobile.playing(), mul: +window.braidLab.controls.view().mul.toFixed(2) })) }]);
  console.log(JSON.stringify({ query, log, errors }, null, 1));
  await browser.close();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
