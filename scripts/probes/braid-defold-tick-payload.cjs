// Probe (Opus rendering investigation, #905 perf loop round two): what one Defold tick's text carries on a
// map, by part, and what fx.lua makes of it. Node, no GPU. Payload sizes are exact for this run; times are this
// machine's V8 and Fengari (an interpreted Lua in JS), so they rank the work and are not the browser's ms.
// Usage: node scripts/probes/braid-defold-tick-payload.cjs [scenario] [ticks]   (needs `npm ci` in tools/defold)
// Env: LUA=0 skips the Fengari runs of fx.lua; MAN=id plays that man (default us-s0-m1: the Lab's Play picks one at
// random, and a random man makes every run a different battle to measure); CENTRE=x,z holds the effects' view there;
// STRAIGHT=1: he walks without turning (into the town) instead of in loops near where he starts; WIN=WxH: another
// window (default 1440x900; Ivan's desktop 3440x1440).
//
// The request is the live game's (live.script tick, fx_view, fog_reach) for a 1440 x 900 window in the player
// view at its default 75 m ahead: 7 render moments (views 6), fogEach and fogReuse on, the effects' view on him
// (his place and facing from the last tick's camera, as live.script's draw sets s.cx, s.cy and s.camrot).
const vm = require('node:vm');
const fs = require('node:fs');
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

// live.script for 1440 x 900: fz = 900 / 1024; the screen's rect in the view's units; he stands at the anchor,
// 80% down (512, 512 - 1024 * 0.3); 75 m ahead: 1024 * 0.8 / 75 units a metre; fog_reach to the far corner + 5 m.
const [W, H] = (process.env.WIN || '1440x900').split('x').map(Number);
const fz = H / 1024, ox = (W - 1024 * fz) / 2;
const anchor = { x: 512, y: 512 - 1024 * 0.3 }, S = (1024 * 0.8) / 75;
const rect = { x0: -ox / fz, y0: 0, x1: (W - ox) / fz, y1: H / fz };
const far = Math.max(...[[rect.x0, rect.y0], [rect.x1, rect.y0], [rect.x1, rect.y1], [rect.x0, rect.y1]].map(([x, y]) => Math.hypot(x - anchor.x, y - anchor.y)));
const FOG = Math.hypot(W / fz / 2, H / fz / 2 + 1024 * 0.3) / S + 5;
let cam = null; // [x, z, drawn facing, heading] of the last tick's last moment
// CENTRE=x,z (env): the effects' view held there instead (the map's middle on metropolitan is the dense old town).
const CENTRE = process.env.CENTRE ? process.env.CENTRE.split(',').map(Number) : null;
const view = () => ({ cx: CENTRE ? CENTRE[0] : cam ? cam[0] : 250, cz: CENTRE ? CENTRE[1] : cam ? cam[1] : 250, s: S, rot: CENTRE ? 0 : cam ? cam[2] : 0, ax: anchor.x, ay: anchor.y,
  ...rect, reach: far / S, pack: true, keepTraces: 2, keepCrowns: true, keepWoods: 2, keepSame: true, turnBeam: true });
function step(i) {
  const pl = { now: i * 100, next: i === 0, id: i === 0 ? process.env.MAN || 'us-s0-m1' : undefined, mz: i > 5 && i % 40 < 25 ? 1 : 0, turn: !process.env.STRAIGHT && i % 17 === 0 ? 0.3 : 0, firing: i % 30 < 4 };
  const raw = tick(JSON.stringify({ pl, views: 6, fogReuse: true, fog: FOG, fogEach: true, view: view(), perf: true }));
  const f = JSON.parse(raw);
  const last = f.views && f.views[f.views.length - 1];
  if (last && last.c) cam = last.c;
  return { raw, f };
}

const len = v => (v === undefined ? 0 : JSON.stringify(v).length);
const sum = {}, add = (k, n) => (sum[k] = (sum[k] || 0) + n);
let played = 0, max = 0, fogTris = 0, fogSent = 0, fogSame = 0;
const keep = [], xs = [];
const t0 = Date.now();
step(0); // the setup look
for (let i = 1; i < TICKS; i++) {
  const { raw, f } = step(i);
  if (f.player > 0) played++;
  max = Math.max(max, raw.length);
  add('total', raw.length);
  for (const v of f.views || []) {
    add('views.m (men)', len(v.m));
    add('views.f (fog shade)', len(v.f));
    add('views.c (camera)', len(v.c));
    if (v.f && typeof v.f === 'object') {
      fogSent++;
      fogTris += ((v.f.p || []).length + (v.f.v || []).length) / 6 + (v.f.t || []).length / 9;
    } else if (v.f === 1) fogSame++;
  }
  for (const [k, v] of Object.entries(f.fx || {})) add('fx.' + k, len(v));
  xs.push(len(f.fx && f.fx.x) / 1024);
  for (const k of Object.keys(f)) if (!['views', 'fx', 'ms'].includes(k)) add(k, len(f[k]));
  if (f.ms) { add('ms.sim', f.ms[0]); add('ms.frame', f.ms[1]); add('ms.json', f.ms[2]); }
  if (i >= TICKS - 12) keep.push(f);
}
const n = TICKS - 1;
const lastF = keep[keep.length - 1];
const menHash = require('node:crypto').createHash('sha1').update(JSON.stringify(lastF.men)).digest('hex').slice(0, 12);
console.log(`battle at the end: time ${lastF.time}, men state sha1 ${menHash}`);
console.log(`${scenario} ${W}x${H} ${process.env.MAN || 'us-s0-m1'}${CENTRE ? ' view held at ' + CENTRE : ''}: ${n} ticks, played ${played}, fog reach ${FOG.toFixed(0)} m, wall ${Date.now() - t0} ms, max tick ${(max / 1024).toFixed(1)} KB`);
xs.sort((a, b) => a - b);
console.log(`x layer KB a tick: median ${xs[xs.length >> 1].toFixed(1)}, 90th ${xs[Math.floor(xs.length * 0.9)].toFixed(1)}, max ${xs[xs.length - 1].toFixed(1)}; his last place ${cam ? cam.slice(0, 2).map(v => v.toFixed(0)).join(', ') : '-'}`);
console.log(`fog shade: ${fogSent} moments sent (${(fogTris / Math.max(1, fogSent)).toFixed(0)} triangles each), ${fogSame} sent as "same"`);
for (const [k, v] of Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 14))
  console.log('  ' + k.padEnd(22), k.startsWith('ms.') ? (v / n).toFixed(1) + ' ms/tick' : (v / n / 1024).toFixed(2) + ' KB/tick');

// The 'x' layer (climate.js air and the birds) by what its vertices are, by colour: kind 4 is x, z, r, g, b, a.
const xv = { 'smoke (dark)': 0, 'ember': 0, 'pollen': 0, 'other': 0 };
let xrec = {};
for (const r of keep[keep.length - 1].fx.x || []) {
  xrec[r[0]] = (xrec[r[0]] || 0) + 1;
  if (r[0] !== 4) continue;
  for (let i = 1; i + 5 < r.length + 1; i += 6) {
    const [R, G, B] = [r[i + 2], r[i + 3], r[i + 4]];
    if (R < 0.2 && G < 0.2 && B < 0.2) xv['smoke (dark)']++;
    else if (R > 0.95 && Math.abs(G - 0.675) < 0.03 && Math.abs(B - 0.267) < 0.03) xv.ember++;
    else if ((R > 0.95 && G > 0.85 && B > 0.6) || (R > 0.88 && Math.abs(G - 0.6) < 0.05)) xv.pollen++;
    else xv.other++;
  }
}
console.log('x layer, last tick: records by kind', JSON.stringify(xrec), 'vertices', JSON.stringify(xv));

if (process.env.LUA !== '0') {
  // fx.lua in Fengari (fx-host.cjs). In the default arm glide_match is timed (os.clock) and its near() calls
  // counted; each M.tick prints the last tick's figures as "GM ms calls", read back here.
  const { game } = require(path.join(D, 'fx-host.cjs'));
  const read = fs.readFileSync;
  fs.readFileSync = function (p, ...a) {
    let text = read.call(fs, p, ...a);
    if (String(p).endsWith(path.join('defold', 'fx.lua'))) {
      text = text
        .replace('local function glide_match(n, m, near)',
          'GM_MS, GM_NEAR = 0, 0\nlocal glide_match_raw\nlocal function glide_match(n, m, near)\n' +
          '    local t = os.clock()\n    local out = glide_match_raw(n, m, function(i, j) GM_NEAR = GM_NEAR + 1 return near(i, j) end)\n' +
          '    GM_MS = GM_MS + (os.clock() - t) * 1000\n    return out\nend\nglide_match_raw = function(n, m, near)')
        .replace('function M.tick(fx)\n', 'function M.tick(fx)\n    if FLAGS.gm then print(string.format("GM %.2f %d", GM_MS, GM_NEAR)) end\n    GM_MS, GM_NEAR = 0, 0\n');
    }
    return text;
  };
  const ppm = 1024 / 500;
  for (const flags of [{ gm: '1' }, { fxGlide: '0' }]) {
    const lines = [], log = console.log, write = process.stdout.write.bind(process.stdout);
    const grab = (...a) => { const t = a.join(' '); if (/^GM /.test(t.trim())) lines.push(t.trim()); else log(...a); return true; };
    console.log = grab;
    process.stdout.write = (c, ...r) => (/^GM /.test(String(c).trim()) ? (lines.push(String(c).trim()), true) : write(c, ...r));
    const run = game(flags, []);
    run(keep[0].fx, keep[0].time, S / ppm, ppm); // warm, and the last tick's layers for the glide
    const t = process.cpuUsage(), w = Date.now();
    for (const f of keep.slice(1)) run(f.fx, f.time, S / ppm, ppm);
    const d = process.cpuUsage(t), ms = (d.user + d.system) / 1000 / (keep.length - 1), wall = (Date.now() - w) / (keep.length - 1);
    console.log = log;
    process.stdout.write = write;
    const gm = lines.slice(-(keep.length - 2)).map(l => l.split(' ').map(Number));
    const gmMs = gm.reduce((a, l) => a + l[1], 0) / Math.max(1, gm.length), gmN = gm.reduce((a, l) => a + l[2], 0) / Math.max(1, gm.length);
    console.log(`fx.lua ${JSON.stringify(flags)}: ${ms.toFixed(1)} ms/tick CPU (${wall.toFixed(1)} wall) in Fengari, making the tick's tables in Lua included` +
      (flags.gm ? `; glide_match ${gmMs.toFixed(1)} ms/tick, ${Math.round(gmN)} near() calls/tick` : ''));
  }
  fs.readFileSync = read;
}
