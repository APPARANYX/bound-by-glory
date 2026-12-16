// deathshadow.mjs TREE OUT.json [QUERY] : in the real Lab (paused), a US and a GE rifleman are killed in place
// (as world.js does: diedAt, deathStance, fallRoom/fallAng) with the camera on him, and the frame is drawn at a run
// of ages through the death clip and after it settles. For each age: a crop of the screen around him (PNG) and
// the shadow layer lab.js lays down (its 37% drawImage, hooked), measured near him: area and centroid.
import fs from 'fs';
import path from 'path';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);
const tree = path.resolve(process.argv[2]),
  OUT = process.argv[3],
  q = process.argv[4] || '?spriteAtlas=1';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  env: { ...process.env, HOME: '/tmp' },
  args: ['--no-sandbox', '--no-zygote', '--single-process', '--disable-gpu-sandbox', '--disable-dev-shm-usage', '--disable-crash-reporter', '--disable-crashpad-for-testing', '--crash-dumps-dir=/tmp', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const p = await (await b.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 3 })).newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
await p.route('**/*', async r => {
  const u = new URL(r.request().url());
  if (u.host !== 'braid.local') return r.abort();
  const f = path.join(tree, decodeURIComponent(u.pathname));
  if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
  return r.fulfill({ body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
});
await p.addInitScript(() => {
  window.__shade = null;
  const orig = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (img) {
    // lab.js drawShadows: the full-size shadow canvas laid on the ground at 0.37.
    if (window.__grab && img instanceof HTMLCanvasElement && img !== this.canvas && img.width === this.canvas.width && img.height === this.canvas.height && Math.abs(this.globalAlpha - 0.37) < 1e-6) {
      const R = window.__grab,
        d = img.getContext('2d').getImageData(R.x, R.y, R.w, R.h).data;
      let n = 0, sx = 0, sy = 0;
      for (let y = 0; y < R.h; y++)
        for (let x = 0; x < R.w; x++)
          if (d[(y * R.w + x) * 4 + 3] > 64) { n++; sx += x; sy += y; }
      window.__shade = { area: n, cx: n ? +(sx / n).toFixed(2) : null, cy: n ? +(sy / n).toFixed(2) : null };
    }
    return orig.apply(this, arguments);
  };
});
await p.goto('http://braid.local/braid/lab.html' + q, { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(4000);
const AGES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.5, 2, 3, 6, 12];
const fine = [];
for (let t = 0; t <= 3; t += 1 / 30) fine.push(+t.toFixed(4));
const out = { q, errors, sides: {} };
for (const side of [0, 1]) {
  const who = await p.evaluate(side => {
    const c = window.braidLab.controls,
      bt = window.braidLab.battle();
    if (c.running()) c.toggleRun();
    let id = null;
    for (let k = 0; k < 400; k++) {
      id = c.cycle(1);
      const m = bt.bodies[id];
      if (m.side === side && m.role === 0 && m.stance === 'stand' && !m.inTrench) break;
    }
    for (let k = 0; k < 6; k++) c.zoom(2);
    return id;
  }, side);
  await p.waitForTimeout(2500); // the camera eases onto him
  // The living man's shadow just before he is hit (same crop).
  const pre = await p.evaluate(async () => { await new Promise(r => setTimeout(r, 50)); return null; });
  const meta = await p.evaluate(id => {
    const bt = window.braidLab.battle(),
      m = bt.bodies[id];
    window.braidLab.controls.deselect();
    m.alive = false;
    m.hp = 0;
    m.deathStance = 'stand';
    m.fallRoom = 1;
    m.fallAng = m.heading || 0;
    m.look = 0.3;
    m.diedAt = bt.time;
    const v = window.braidLab.controls.view(),
      cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0],
      rc = cv.getBoundingClientRect();
    return { id, side: m.side, heading: +(m.heading || 0).toFixed(3), ppm: v.ppm, vw: v.w, vh: v.h, left: rc.left, top: rc.top, ratio: cv.width / rc.width };
  }, who);
  console.error("META", JSON.stringify(meta));
  const half = Math.round(Math.min(150, meta.ppm * 2.2));
  const R = { x: Math.round(meta.left + meta.vw / 2 - half), y: Math.round(meta.top + meta.vh / 2 - half), width: 2 * half, height: 2 * half };
  const G = { x: Math.round((meta.vw / 2 - half) * meta.ratio), y: Math.round((meta.vh / 2 - half) * meta.ratio), w: Math.round(2 * half * meta.ratio), h: Math.round(2 * half * meta.ratio) };
  await p.evaluate(G => (window.__grab = G), G);
  // Living frame: undo the death for one draw, measure, then dead again at age 0.
  const living = await p.evaluate(async id => {
    const bt = window.braidLab.battle(), m = bt.bodies[id];
    m.alive = true; m.hp = 100; window.__shade = null;
    await new Promise(r => setTimeout(r, 120));
    const sh = window.__shade;
    m.alive = false; m.hp = 0; m.diedAt = bt.time;
    return sh;
  }, meta.id);
  // Off screen, through BraidAtlas itself: shadow (solid) minus body centroid, per 1/30 s, must change smoothly.
  if (!/spriteAtlas=0/.test(q)) await p.waitForFunction(id => { const bt = window.braidLab.battle(), m = bt.bodies[id], g = document.createElement('canvas').getContext('2d'); return window.BraidAtlas.drawCorpse(g, m, 0, 0, 60, m.diedAt + 0.5); }, meta.id, { timeout: 10000 });
  const rel = await p.evaluate(([id, ages]) => {
    const bt = window.braidLab.battle(), m = bt.bodies[id], A = window.BraidAtlas;
    const cv = document.createElement('canvas'); cv.width = cv.height = 400;
    const g = cv.getContext('2d');
    const cen = () => { const d = g.getImageData(0, 0, 400, 400).data; let n = 0, sx = 0, sy = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 64) { n++; const k = i / 4; sx += k % 400; sy += (k / 400) | 0; } return n ? [sx / n, sy / n, n] : null; };
    const rows = [];
    for (const a of ages) {
      const now = m.diedAt + a;
      g.clearRect(0, 0, 400, 400); const okS = A.drawCorpse(g, m, 200, 200, 60, now, 'shadow', true); const s = cen();
      g.clearRect(0, 0, 400, 400); const okB = A.drawCorpse(g, m, 200, 200, 60, now); const b = cen();
      rows.push({ a, okS, okB, dx: s && b ? s[0] - b[0] : null, dy: s && b ? s[1] - b[1] : null, as: s && s[2], ab: b && b[2] });
    }
    return rows;
  }, [meta.id, fine]);
  let relStep = 0, relAt = null;
  for (let k = 1; k < rel.length; k++) {
    if (rel[k].dx == null || rel[k - 1].dx == null) continue;
    const d = Math.hypot(rel[k].dx - rel[k - 1].dx, rel[k].dy - rel[k - 1].dy);
    if (d > relStep) { relStep = d; relAt = rel[k].a; }
  }
  const setAge = async a => {
    await p.evaluate(([id, a]) => { const bt = window.braidLab.battle(); bt.bodies[id].diedAt = bt.time - a; window.__shade = null; }, [meta.id, a]);
    await p.waitForTimeout(90);
    return p.evaluate(() => window.__shade);
  };
  const series = [];
  for (const a of fine) series.push({ a, ...(await setAge(a)) });
  const stills = [];
  for (const a of AGES) {
    const sh = await setAge(a);
    const file = `${OUT}-s${side}-${String(a).replace('.', '_')}.png`;
    await p.screenshot({ path: file, clip: R });
    stills.push({ a, file: path.basename(file), ...sh });
  }
  // The largest step between successive 1/30 s frames, in the shadow centroid (px) and area (%), and after 1.1 s.
  let jump = 0, jumpAt = null, areaStep = 0, settleJump = 0;
  for (let k = 1; k < series.length; k++) {
    const A = series[k - 1], B = series[k];
    if (A.cx == null || B.cx == null) continue;
    const d = Math.hypot(B.cx - A.cx, B.cy - A.cy);
    if (d > jump) { jump = d; jumpAt = B.a; }
    areaStep = Math.max(areaStep, Math.abs(B.area - A.area) / Math.max(1, A.area));
    if (B.a > 1.1) settleJump = Math.max(settleJump, d);
  }
  out.sides[side] = { living, relStepPx60: +relStep.toFixed(2), relAt, relFirst: rel[0], relLast: rel[rel.length - 1], meta, crop: R, stills, maxCentroidStepPx: +jump.toFixed(2), at: jumpAt, maxAreaStepPct: +(areaStep * 100).toFixed(1), maxStepAfterSettlePx: +settleJump.toFixed(2), settled: series.filter(s => s.a >= 1.5).map(s => [s.area, s.cx, s.cy]).slice(0, 3) };
}
out.errors = errors;
fs.writeFileSync(OUT + '.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.sides).map(([k, v]) => [k, { living: v.living, age0: v.stills[0], relStepPx60: v.relStepPx60, relAt: v.relAt, relFirst: v.relFirst, relLast: v.relLast, id: v.meta.id, ppm: v.meta.ppm, maxCentroidStepPx: v.maxCentroidStepPx, at: v.at, maxAreaStepPct: v.maxAreaStepPct, maxStepAfterSettlePx: v.maxStepAfterSettlePx, settled: v.settled }]))), 'errors', errors);
await b.close();
