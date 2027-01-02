// Browser regressions for the Run gesture's cancel paths (review #970), counted in animation frames.
//
//   PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node scripts/probes/braid-touch-cancel-browser.mjs
//
// 1. Pad: L3 held through a cancel (focus loss, pointer lock lost) stays dead until it is released; the
//    next real press runs again.
// 2. Touch: focus loss lets go of the stick and Run fingers too (no movement left driving him, no stale
//    finger owning Run); a new touch on Run is taken.
// The lab is served from this checkout by request interception; a stub gamepad stands in for the controller.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tree = process.env.BRAID_ROOT ? path.resolve(process.env.BRAID_ROOT) : path.resolve(here, '../..');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png'
};
const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME || undefined,
    env: { ...process.env, HOME: '/tmp' },
    args: [
      '--no-sandbox',
      '--no-zygote',
      '--single-process',
      '--disable-gpu-sandbox',
      '--disable-dev-shm-usage',
      '--disable-crash-reporter',
      '--disable-crashpad-for-testing',
      '--crash-dumps-dir=/tmp',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader'
    ]
  });
let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) failures++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : ''));
};

async function page(query, mobile) {
  const browser = await launch();
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1280, height: 800 } }
  );
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e.message)));
  await p.addInitScript(() => {
    // A stub standard gamepad; window.__pad.l3(true/false) holds or lets go of L3 (button 10).
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = {
      id: 'stub pad',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons,
      timestamp: 0
    };
    window.__pad = { l3: on => (buttons[10] = { pressed: on, touched: on, value: on ? 1 : 0 }), use: false };
    navigator.getGamepads = () => [window.__pad.use ? pad : null];
    window.__frames = n =>
      new Promise(res => {
        let k = 0;
        const f = () => (++k >= n ? res() : requestAnimationFrame(f));
        requestAnimationFrame(f);
      });
  });
  await p.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.host !== 'braid.local') return r.abort();
    const f = path.join(tree, decodeURIComponent(u.pathname));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream'
    });
  });
  await p.goto('http://braid.local/braid/lab.html' + query, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(1500);
  return { p, ctx: browser, errors };
}
const state = p =>
  p.evaluate(() => {
    const pl = window.braidMobile.playerState();
    return {
      playing: window.braidMobile.playing(),
      gesture: pl && pl.gesture ? pl.gesture.state() : null,
      touch: window.braidMobile.touch()
    };
  });

/* 1. Pad L3 held through a cancel. */
for (const [label, cancel] of [
  ['blur', () => window.dispatchEvent(new Event('blur'))],
  ['pointer lock lost', () => document.dispatchEvent(new Event('pointerlockchange'))]
]) {
  const { p, ctx, errors } = await page('?spriteAtlas=1', false);
  await p.keyboard.press('p');
  await p.evaluate(() => {
    window.__pad.use = true;
  });
  await p.evaluate(() => window.__frames(3));
  await p.evaluate(() => {
    window.__pad.l3(true);
    return window.__frames(3);
  });
  const held = await state(p);
  await p.evaluate(cancel);
  await p.evaluate(() => window.__frames(1));
  const afterCancel = await state(p);
  await p.evaluate(() => window.__frames(6));
  const stillHeld = await state(p);
  await p.evaluate(() => {
    window.__pad.l3(false);
    return window.__frames(3);
  });
  await p.evaluate(() => {
    window.__pad.l3(true);
    return window.__frames(3);
  });
  const repressed = await state(p);
  check(
    'pad, ' + label + ': L3 press runs',
    held.playing && held.gesture === 'run',
    JSON.stringify(held.gesture)
  );
  check('pad, ' + label + ': the cancel clears Run', afterCancel.gesture === 'idle', afterCancel.gesture);
  check(
    'pad, ' + label + ': L3 still held 6 frames later stays cleared',
    stillHeld.gesture === 'idle',
    stillHeld.gesture
  );
  check(
    'pad, ' + label + ': released then pressed again runs',
    repressed.gesture === 'run',
    repressed.gesture
  );
  check('pad, ' + label + ': no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

/* 2. Touch fingers on the stick and Run at focus loss. */
{
  const { p, ctx, errors } = await page('?spriteAtlas=1', true);
  const ev = (id, type, pid, dy) =>
    p.evaluate(
      ([id, type, pid, dy]) => {
        const el = document.getElementById(id),
          r = el.getBoundingClientRect();
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: pid,
            pointerType: 'touch',
            clientX: r.left + r.width / 2,
            clientY: r.top + r.height / 2 + (dy || 0),
            bubbles: true
          })
        );
      },
      [id, type, pid, dy]
    );
  await ev('touchPlay', 'pointerdown', 1);
  await p.evaluate(() => window.__frames(5));
  await ev('touchStick', 'pointerdown', 2);
  await ev('touchStick', 'pointermove', 2, -60);
  await ev('touchRun', 'pointerdown', 3);
  await p.evaluate(() => window.__frames(3));
  const before = await state(p);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.evaluate(() => window.__frames(6));
  const after = await state(p);
  // The old fingers' late events must not take the controls back; a new finger on Run must.
  await ev('touchStick', 'pointermove', 2, -60);
  await ev('touchRun', 'pointerup', 3);
  await p.evaluate(() => window.__frames(2));
  const stale = await state(p);
  await ev('touchRun', 'pointerdown', 4);
  await p.evaluate(() => window.__frames(3));
  const fresh = await state(p);
  check(
    'touch: stick and Run drive him before the blur',
    before.playing && before.touch.mz > 0.5 && before.touch.run && before.gesture === 'run',
    JSON.stringify(before)
  );
  check(
    'touch, blur: the stick is let go (no movement left driving him)',
    after.touch.mx === 0 && after.touch.mz === 0,
    JSON.stringify(after.touch)
  );
  check(
    'touch, blur: Run is let go and the gesture cleared',
    after.touch.run === false && after.gesture === 'idle',
    JSON.stringify(after)
  );
  check(
    'touch, blur: the old stick finger does not take the stick back',
    stale.touch.mz === 0,
    JSON.stringify(stale.touch)
  );
  check(
    'touch, blur: a new finger on Run is taken',
    fresh.touch.run === true && fresh.gesture === 'run',
    JSON.stringify(fresh)
  );
  check('touch: no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

console.log(failures + ' touch-cancel failures');
process.exitCode = failures ? 1 : 0;
