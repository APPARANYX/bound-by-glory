// bobgate.mjs TREE OUT.json [QUERY] [reduce] : the BRAID Lab entry point, a possessed US rifleman in the player
// view. Records every BraidCameraBob.offset() result (wrapped, read only) with the body's gait / aim state, the
// player view's anchor after each frame (playerViewInfo, which input and HUD use), and frame callback cost.
// Phases: idle, walk, run, sprint, stop, walk+aim, aim release, reset, and walk after reset.
import fs from 'fs';
import path from 'path';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);
const tree = path.resolve(process.argv[2]),
  OUT = process.argv[3],
  q = process.argv[4] || '?spriteAtlas=1',
  reduce = process.argv[5] === 'reduce';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  env: { ...process.env, HOME: '/tmp' },
  args: ['--no-sandbox', '--no-zygote', '--single-process', '--disable-gpu-sandbox', '--disable-dev-shm-usage', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--crash-dumps-dir=/tmp', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const ctxOpts = { viewport: { width: 1280, height: 800 } };
if (reduce) ctxOpts.reducedMotion = 'reduce';
const p = await (await b.newContext(ctxOpts)).newPage();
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
  window.__rec = [];
  window.__phase = 'load';
  window.__cost = [];
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb =>
    raf(t => {
      const a = performance.now();
      try {
        cb(t);
      } finally {
        window.__cost.push([window.__phase, performance.now() - a, t]);
      }
    });
  let F;
  Object.defineProperty(window, 'BraidCameraBob', {
    configurable: true,
    get: () => F,
    set: v => {
      F = function (o) {
        const inst = v(o),
          off = inst.offset;
        inst.offset = function (bt, view, pose, short, time, aim) {
          const r = off.apply(this, arguments);
          window.__rec.push({ ph: window.__phase, t: +time.toFixed(4), x: +r.x.toFixed(3), y: +r.y.toFixed(3), aim, gait: view.m.gait || null, moving: !!view.m.moving, stance: view.m.stance, short });
          return r;
        };
        return inst;
      };
    }
  });
});
await p.goto('http://braid.local/braid/lab.html' + q, { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(3000);
const possess = async () => {
  await p.evaluate(() => {
    const c = window.braidLab.controls,
      bt = window.braidLab.battle(),
      m = Object.values(bt.bodies).find(x => x.alive && !x.downed && x.side === 0 && x.role === 0 && !x.inTrench);
    if (!c.running()) c.toggleRun();
    c.possess(m.id);
    c.release();
  });
  await p.keyboard.press('p');
  await p.waitForTimeout(900);
};
await possess();
const anchors = [];
const sampleAnchor = async ph => {
  const v = await p.evaluate(() => window.braidLab.controls.playerViewInfo && window.braidLab.controls.playerViewInfo());
  if (v) anchors.push([ph, v.ax, v.ay]);
};
const phase = async (name, ms, fn) => {
  await p.evaluate(n => (window.__phase = n), name);
  if (fn) await fn();
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await sampleAnchor(name);
    await p.waitForTimeout(150);
  }
};
const view = await p.evaluate(() => ({ cam: window.braidLab.controls.playerCamera(), info: window.braidLab.controls.playerViewInfo() }));
await phase('idle', 1500);
await phase('walk', 3000, () => p.keyboard.down('w'));
await phase('run', 3000, () => p.keyboard.down('Shift'));
await phase('sprint', 3000, async () => {
  await p.keyboard.up('Shift');
  await p.waitForTimeout(60);
  await p.keyboard.down('Shift');
  await p.waitForTimeout(60);
  await p.keyboard.up('Shift');
  await p.waitForTimeout(60);
  await p.keyboard.down('Shift');
});
await phase('stop', 2500, async () => {
  await p.keyboard.up('Shift');
  await p.keyboard.up('w');
});
await phase('walk2', 1500, () => p.keyboard.down('w'));
await phase('aim', 2000, async () => {
  await p.mouse.move(640, 300);
  await p.mouse.down({ button: 'right' });
});
await phase('aimoff', 1500, () => p.mouse.up({ button: 'right' }));
await phase('stop2', 1500, () => p.keyboard.up('w'));
await phase('reset', 1500, () => p.evaluate(() => document.getElementById('reset').click()));
await possess();
await phase('walk3', 5000, () => p.keyboard.down('w'));
await p.keyboard.up('w');
const rec = await p.evaluate(() => window.__rec);
const cost = await p.evaluate(() => window.__cost);
const stats = {};
for (const r of rec) {
  const s = (stats[r.ph] = stats[r.ph] || { n: 0, maxX: 0, maxY: 0, nonzero: 0, gaits: {}, aim: 0, first: r, last: r, maxStep: 0, prev: null });
  s.n++;
  s.maxX = Math.max(s.maxX, Math.abs(r.x));
  s.maxY = Math.max(s.maxY, Math.abs(r.y));
  if (r.x || r.y) s.nonzero++;
  s.gaits[r.gait + '/' + r.stance] = (s.gaits[r.gait + '/' + r.stance] || 0) + 1;
  if (r.aim) s.aim++;
  if (s.prev) s.maxStep = Math.max(s.maxStep, Math.hypot(r.x - s.prev.x, r.y - s.prev.y));
  s.prev = r;
  s.last = r;
}
for (const k in stats) {
  delete stats[k].prev;
  stats[k].first = [stats[k].first.x, stats[k].first.y];
  stats[k].last = [stats[k].last.x, stats[k].last.y];
}
// After the stop / aim: time until the offset stays exactly zero.
const settle = {};
for (const ph of ['stop', 'aim', 'stop2']) {
  const rs = rec.filter(r => r.ph === ph);
  if (!rs.length) continue;
  let lastNon = -1;
  rs.forEach((r, i) => {
    if (r.x || r.y) lastNon = i;
  });
  settle[ph] = lastNon < 0 ? 0 : +(rs[Math.min(rs.length - 1, lastNon + 1)].t - rs[0].t).toFixed(3);
}
const pct = (a, q) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(3) : null;
};
const costBy = {};
for (const ph of ['walk', 'run', 'sprint', 'stop', 'aim', 'walk3']) {
  // One animation frame = every callback with the same rAF timestamp: their summed cost, and the gap between frames.
  const fr = new Map();
  for (const x of cost) if (x[0] === ph) fr.set(x[2], (fr.get(x[2]) || 0) + x[1]);
  const ts = [...fr.keys()].sort((a, b) => a - b), cs = ts.map(t => fr.get(t)), iv = [];
  for (let i = 1; i < ts.length; i++) iv.push(ts[i] - ts[i - 1]);
  costBy[ph] = { frames: ts.length, workMedianMs: pct(cs, 0.5), workP95Ms: pct(cs, 0.95), intervalMedianMs: pct(iv, 0.5), intervalP95Ms: pct(iv, 0.95) };
}
const anchorSet = [...new Set(anchors.map(a => a[1] + ',' + a[2]))];
const out = { q, reduce, view, errors, stats, settle, costBy, anchorValues: anchorSet, anchorSamples: anchors.length, ua: await p.evaluate(() => navigator.userAgent), gl: await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); if (!c) return null; const e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER); }) };
fs.writeFileSync(OUT, JSON.stringify({ ...out, rec, cost }, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
