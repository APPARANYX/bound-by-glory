// bobshift.mjs TREE OUTPREFIX : sprint in the player view, pause on a frame with a bob offset, screenshot; turn
// the bob off (same paused frame, so the world is unchanged), screenshot. Then measure, in the page, the pixel
// shift of the world between the two (best match within +-12 px over a band away from the HUD) and how much of
// the HUD band changed.
import fs from 'fs';
import path from 'path';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);
const tree = path.resolve(process.argv[2]),
  OUT = process.argv[3];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const b = await chromium.launch({ executablePath: process.env.CHROME, env: { ...process.env, HOME: '/tmp' }, args: ['--no-sandbox', '--no-zygote', '--single-process', '--disable-gpu-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));
await p.route('**/*', async r => {
  const u = new URL(r.request().url());
  if (u.host !== 'braid.local') return r.abort();
  const f = path.join(tree, decodeURIComponent(u.pathname));
  if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
  return r.fulfill({ body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
});
await p.addInitScript(() => {
  window.__last = null;
  let F;
  Object.defineProperty(window, 'BraidCameraBob', {
    configurable: true,
    get: () => F,
    set: v => {
      F = o => {
        const i = v(o), off = i.offset;
        i.offset = function () {
          const r = off.apply(this, arguments);
          window.__last = r;
          return r;
        };
        return i;
      };
    }
  });
});
await p.goto('http://braid.local/braid/lab.html?spriteAtlas=1', { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(3000);
await p.evaluate(() => {
  const c = window.braidLab.controls, bt = window.braidLab.battle(),
    m = Object.values(bt.bodies).find(x => x.alive && !x.downed && x.side === 0 && x.role === 0 && !x.inTrench);
  if (!c.running()) c.toggleRun();
  c.possess(m.id);
  c.release();
});
await p.keyboard.press('p');
await p.waitForTimeout(900);
await p.keyboard.down('w');
await p.keyboard.down('Shift');
await p.keyboard.up('Shift');
await p.keyboard.down('Shift');
let got = null;
for (let k = 0; k < 60 && !got; k++) {
  await p.waitForTimeout(100);
  const l = await p.evaluate(() => window.__last);
  if (k > 15 && l && Math.hypot(l.x, l.y) > 4) {
    got = await p.evaluate(() => { const c = window.braidLab.controls; const was = c.running(); if (was) c.toggleRun(); return { ...window.__last, was, now: c.running(), t: window.braidLab.battle().time }; }); // pause on this frame
  }
}
await p.keyboard.up('Shift');
await p.keyboard.up('w');
await p.waitForTimeout(400);
const held = await p.evaluate(() => ({ ...window.__last, running: window.braidLab.controls.running(), t: window.braidLab.battle().time }));
const cv = await p.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
await p.screenshot({ path: OUT + '-on.png', clip: cv });
await p.evaluate(() => { const e = document.getElementById('lensBob'); e.checked = false; e.dispatchEvent(new Event('change')); });
await p.waitForTimeout(400);
await p.screenshot({ path: OUT + '-off.png', clip: cv });
const shift = await p.evaluate(async ([a, c]) => {
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
  const A = await load(a), C = await load(c), w = A.width, h = A.height;
  const g = s => { const cc = document.createElement('canvas'); cc.width = w; cc.height = h; const x = cc.getContext('2d'); x.drawImage(s, 0, 0); return x.getImageData(0, 0, w, h).data; };
  const da = g(A), dc = g(C);
  const lum = (d, x, y) => { const i = (y * w + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
  // World band: the upper middle of the view (no HUD text there), 200 x 140 px.
  const x0 = Math.round(w / 2 - 100), y0 = Math.round(h * 0.2);
  let best = null;
  for (let dy = -12; dy <= 12; dy++)
    for (let dx = -12; dx <= 12; dx++) {
      let e = 0;
      for (let y = 0; y < 140; y += 2) for (let x = 0; x < 200; x += 2) e += Math.abs(lum(da, x0 + x, y0 + y) - lum(dc, x0 + x - dx, y0 + y - dy));
      if (!best || e < best.e) best = { dx, dy, e: Math.round(e) };
    }
  let zero = 0;
  for (let y = 0; y < 140; y += 2) for (let x = 0; x < 200; x += 2) zero += Math.abs(lum(da, x0 + x, y0 + y) - lum(dc, x0 + x, y0 + y));
  return { best, zeroShiftError: Math.round(zero), size: [w, h] };
}, ['data:image/png;base64,' + fs.readFileSync(OUT + '-on.png').toString('base64'), 'data:image/png;base64,' + fs.readFileSync(OUT + '-off.png').toString('base64')]);
console.log(JSON.stringify({ pausedOn: got, heldAfterPause: held, shift, errors }));
await b.close();
