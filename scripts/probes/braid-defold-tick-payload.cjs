// Probe (Opus rendering investigation, #905 perf loop round two): what one Defold tick's text carries on a
// map, by part, and how long the bundle takes to make it. Node, no GPU; payload sizes are exact, times are
// this machine's V8 (relative only). Usage: node scripts/probes/braid-defold-tick-payload.cjs [scenario] [ticks]
// (needs tools/defold npm ci). Env: LUA=0 skips the Fengari fx.lua runs; LAYERS=1 times each effect layer alone;
// XKINDS=1 lists the x layer's records; GLIDE=1 times fx.lua with and without ?fxGlide=0.
const vm = require('node:vm');
const path = require('node:path');
const D = path.join(__dirname, '../../tools/defold');
const { bundle, roleBooks } = require(path.join(D, 'live.cjs'));
const scenario = process.argv[2] || 'metropolitan';
const TICKS = +(process.argv[3] || 300);
const opts = { ...require(path.join(D, 'export.cjs')).labOptions(), scenario, seed: 7, destruction: true, trueFlight: true };
const atlases = {}, sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips)) sheets.push({ book, file: c.file, clip: c });
}
const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }))('{}');
// The live game's view (live.script fx_view) for a 1440 x 900 window in the player view, 75 m ahead.
const view = { cx: 250, cz: 250, s: 10.9, rot: 0, ax: 512, ay: 307, x0: -307, y0: 0, x1: 1331, y1: 1024, reach: 110,
  pack: true, keepTraces: 2, keepCrowns: true, keepWoods: 2, keepSame: true, turnBeam: true };
const len = v => (v === undefined ? 0 : JSON.stringify(v).length);
const sum = {}, add = (k, n) => (sum[k] = (sum[k] || 0) + n);
let first = true, played = 0, max = 0;
const t0 = Date.now();
for (let i = 0; i < TICKS; i++) {
  const pl = { now: i * 100, next: i === 0, mz: i > 5 && i % 40 < 25 ? 1 : 0, turn: i % 17 === 0 ? 0.3 : 0, firing: i % 30 < 4 };
  const raw = tick(JSON.stringify({ pl, views: 6, fogReuse: true, fog: 110, fogEach: true, view, perf: true }));
  const f = JSON.parse(raw);
  if (first) { first = false; continue; } // setup tick
  if (f.player > 0) played++;
  max = Math.max(max, raw.length);
  add('total', raw.length);
  for (const v of f.views || []) { add('views.m (men)', len(v.m)); add('views.f (fog shade)', len(v.f)); add('views.w (warps)', len(v.w)); add('views.c (camera)', len(v.c)); }
  for (const [k, v] of Object.entries(f.fx || {})) add('fx.' + k, len(v));
  for (const k of Object.keys(f)) if (!['views', 'fx'].includes(k)) add(k, len(f[k]));
  if (f.ms) { add('ms.sim', f.ms[0] || 0); add('ms.views', f.ms[1] || 0); add('ms.json', f.ms[2] || 0); }
}
const n = TICKS - 1;
console.log(`${scenario}: ${n} ticks, played ${played}, wall ${Date.now() - t0} ms, max tick ${(max / 1024).toFixed(1)} KB`);
for (const [k, v] of Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 22))
  console.log(k.padEnd(24), k.startsWith('ms.') ? (v / n).toFixed(2) + ' ms/tick' : (v / n / 1024).toFixed(2) + ' KB/tick');
// The effects' Lua (fx.lua in Fengari, tools/defold/fx-host.cjs) on the last tick's effects: triangles per layer it
// makes, and its time per tick in Fengari (an interpreted Lua like the browser build's, not its speed).
if (process.env.LUA !== '0') {
  const { game } = require(path.join(D, 'fx-host.cjs'));
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const pl = { now: (TICKS + i) * 100, mz: 1 };
    ticks.push(JSON.parse(tick(JSON.stringify({ pl, views: 6, fogReuse: true, fog: 110, fogEach: true, view }))));
  }
  const run = game({}, []);
  run(ticks[0].fx, ticks[0].time, view.s / (1024 / ticks[0].setup?.size || 1024 / 500), 1024 / 500); // warm
  const t1 = Date.now();
  for (const f of ticks.slice(1)) run(f.fx, f.time, view.s / (1024 / 500), 1024 / 500);
  console.log(`fx.lua tick in Fengari: ${((Date.now() - t1) / (ticks.length - 1)).toFixed(1)} ms/tick`);
  for (const k of ['x', 'e', 'u', 's', 'w', 'y']) {
    const r = game({}, [k])(ticks[ticks.length - 1].fx, ticks[ticks.length - 1].time, view.s / (1024 / 500), 1024 / 500);
    console.log(`layer ${k}: ${r.tris.length} drawn triangles`);
  }
  // The fog shade's triangles a moment (fill_mesh's work, live.script) on the same ticks.
  let fv = 0, fm = 0;
  for (const f of ticks) for (const v of f.views || []) if (v.f && typeof v.f === 'object') {
    fm++; fv += ((v.f.p || []).length + (v.f.v || []).length) / 6 + (v.f.t || []).length / 9;
  }
  console.log(`fog shade: ${(fv / Math.max(1, fm)).toFixed(0)} triangles a moment over ${fm} moments`);
}
// Each layer alone (the others left as unchanged), Fengari ms a tick: which one the Lua time is.
if (process.env.LUA !== '0' && process.env.LAYERS === '1') {
  const { game } = require(path.join(D, 'fx-host.cjs'));
  const ticks = [];
  for (let i = 0; i < 8; i++) ticks.push(JSON.parse(tick(JSON.stringify({ pl: { now: (TICKS + 20 + i) * 100, mz: 1 }, views: 6, fogReuse: true, fog: 110, fogEach: true, view }))));
  for (const k of ['x', 'y', 'e', 'u', 's', 'w', 'a']) {
    const run = game({}, []);
    const only = f => { const o = { sm: {} }; for (const q of ['u', 'e', 's', 'w', 'a', 'x', 'y']) if (q !== k) o.sm[q] = 1; o[k] = f.fx[k]; return o; };
    run(only(ticks[0]), ticks[0].time, view.s / (1024 / 500), 1024 / 500);
    const t = Date.now();
    for (const f of ticks.slice(1)) run(only(f), f.time, view.s / (1024 / 500), 1024 / 500);
    console.log(`only ${k}: ${((Date.now() - t) / (ticks.length - 1)).toFixed(1)} ms/tick, ${(JSON.stringify(ticks[1].fx[k] || []).length / 1024).toFixed(1)} KB`);
  }
}
// The 'x' layer's records by kind (fx.js: 0 triangles, 1 disc, 2 ring, 3 sheet part, 4 packed flat): count and numbers.
if (process.env.XKINDS === '1') {
  const f = JSON.parse(tick(JSON.stringify({ pl: { now: (TICKS + 40) * 100, mz: 1 }, views: 6, fogReuse: true, fog: 110, fogEach: true, view })));
  const k = {};
  for (const r of f.fx.x || []) { const e = (k[r[0]] = k[r[0]] || { n: 0, nums: 0, stops: 0 }); e.n++; e.nums += r.length; }
  console.log('x records by kind', JSON.stringify(k));
  const d = (f.fx.x || []).find(r => r[0] === 1);
  if (d) console.log('a disc record:', JSON.stringify(d).slice(0, 300));
}
// The 'x' layer with ?fxGlide=0 against the default: whether the Lua time is the glide matching (fx.lua glide_match).
if (process.env.GLIDE === '1') {
  const { game } = require(path.join(D, 'fx-host.cjs'));
  const ticks = [];
  for (let i = 0; i < 8; i++) ticks.push(JSON.parse(tick(JSON.stringify({ pl: { now: (TICKS + 60 + i) * 100, mz: 1 }, views: 6, fogReuse: true, fog: 110, fogEach: true, view }))));
  for (const flags of [{}, { fxGlide: '0' }]) {
    const run = game(flags, []);
    run(ticks[0].fx, ticks[0].time, view.s / (1024 / 500), 1024 / 500);
    const t = Date.now();
    for (const f of ticks.slice(1)) run(f.fx, f.time, view.s / (1024 / 500), 1024 / 500);
    console.log(`fx.lua ${JSON.stringify(flags)}: ${((Date.now() - t) / (ticks.length - 1)).toFixed(1)} ms/tick (Fengari)`);
  }
}
