// fx.js keptCrowns + fx/breeze.vp (the game's default, ?fxBreeze=0 off): crowns sent once and swayed by the
// game's shader land where terrain-art.js breeze draws them. Two identical battles (the Lab's breeze drawn
// every tick, and kept); the shader's motion (mirrored here, as fx/breeze.vp computes it) applied to the
// kept crowns must put every picture vertex and every leaf's centre and first point where breeze recorded
// them, with breeze's colour and alpha, and the rest of the 'e' layer must be unchanged.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(process.env.SCENARIO || 'meeting'),
  scenario: process.env.SCENARIO || 'meeting',
  seed: 7,
  destruction: true,
  trueFlight: true
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
// The painter's sheet sizes, as the export gives them (fx.js artCanvasHost draws scenery only with them).
const sizes = {};
const webp = path.join(__dirname, '../../braid/sprites/terrain');
for (const f of fs.readdirSync(webp))
  if (f.endsWith('.webp')) {
    const b = fs.readFileSync(path.join(webp, f));
    // VP8X canvas size (24-bit, minus one) or VP8/VP8L frame size.
    const kind = b.toString('ascii', 12, 16);
    sizes[f.slice(0, -5)] =
      kind === 'VP8X'
        ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
        : kind === 'VP8L'
          ? [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)]
          : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
const script = bundle(opts, { sheets, atlases }, sizes);
assert.doesNotMatch(script, /\bNOTHING\b/);
const start = JSON.stringify({ scenery: { detail: 'full', weather: 'storm' } });
const plain = vm.runInNewContext(script)(start),
  keep = vm.runInNewContext(script)(start);
const control =
  process.env.BREEZE_CONTROL &&
  vm.runInNewContext(fs.readFileSync(process.env.BREEZE_CONTROL, 'utf8'))(start);
if (control) control(JSON.stringify({ peek: true }));
plain(JSON.stringify({ peek: true }));
keep(JSON.stringify({ peek: true }));
const WHITE = [1384 / 1744, 1 - 512 / 1744];
// A layer's vertices in order: [x, z, u, v, r, g, b, a, sheet key or ''].
function verts(list) {
  const out = [];
  for (const r of list)
    if (r[0] === 4)
      for (let i = 1; i < r.length; i += 6)
        out.push([r[i], r[i + 1], WHITE[0], WHITE[1], ...r.slice(i + 2, i + 6), '']);
    else if (r[0] === 0) for (let i = 1; i < r.length; i += 8) out.push([...r.slice(i, i + 8), '']);
    else if (r[0] === 3) for (let i = 2; i < r.length; i += 8) out.push([...r.slice(i, i + 8), r[1]]);
  return out;
}
// fx/breeze.vp: a kept crown's offset (metres, y down) for its picture, and a leaf's point (p -1: centre).
function sway(c, t) {
  const gust = t * 2.2 - c.x * 0.41 - c.z * 0.17,
    shift = Math.min(0.18, c.r * 0.05) * c.wind * Math.sin(gust);
  return { gust, shift, lift: shift * 0.32 + 0.025 * Math.cos(1.9 * gust) };
}
function leafPoint(c, t, k, j, p) {
  const { gust } = sway(c, t),
    a = k * 2.4 + c.x,
    r = (0.27 + 0.046 * (k % 10)) * c.r,
    tilt = Math.sin(gust + 0.49 * r + Math.sin(a)) * c.wind;
  let ox = Math.cos(a) * r + tilt * 0.13 + 0.17 * Math.cos(3.8 * j),
    oy = Math.sin(a) * r + tilt * 0.045 + 0.17 * Math.sin(3.8 * j);
  if (p >= 0) {
    const th = (2 * Math.PI * p) / 8,
      ex = Math.cos(th) * 0.13,
      ey = Math.sin(th) * 0.055,
      ph = a + 0.6 * tilt;
    ox += ex * Math.cos(ph) - ey * Math.sin(ph);
    oy += ex * Math.sin(ph) + ey * Math.cos(ph);
  }
  return { x: c.x + ox, z: c.z - oy, a: 0.095 + 0.036 * tilt, rgb: k % 3 === 0 ? c.dark : c.light };
}
// Each point of `want` matched to an unused one of `got` within tol (metres) of x and z, colours alike.
function match(want, got, tol, what) {
  const used = new Array(got.length).fill(false);
  for (const w of want) {
    let hit = -1;
    for (let i = 0; i < got.length && hit < 0; i++)
      if (!used[i] && Math.abs(got[i].x - w.x) <= tol && Math.abs(got[i].z - w.z) <= tol && w.same(got[i]))
        hit = i;
    assert.ok(hit >= 0, what + ' not where breeze drew it: ' + JSON.stringify([w.x, w.z]));
    used[hit] = true;
  }
}
const kept = new Map();
let cam = [0, 0, 0],
  pictures = 0,
  leaves = 0,
  plainKB = 0,
  keptKB = 0;
for (let i = 0; i < 30; i++) {
  const pl = { now: i * 100, mz: i > 3 ? 1 : 0, turn: i % 5 === 0 ? 0.06 : 0 };
  if (i === 0) Object.assign(pl, { next: true, id: process.env.MAN || 'us-s0-m1' });
  const view = {
    cx: cam[0],
    cz: cam[1],
    s: 13.6,
    rot: cam[2],
    ax: 512,
    ay: 205,
    x0: -200,
    y0: 0,
    x1: 1224,
    y1: 1024,
    reach: 90,
    pack: true
  };
  const a = plain(JSON.stringify({ pl, views: 2, fog: 110, view })),
    b = keep(JSON.stringify({ pl, views: 2, fog: 110, view: { ...view, keepCrowns: true } }));
  if (control) {
    const old = control(JSON.stringify({ pl, views: 2, fog: 110, view }));
    assert(a === old, 'Factory frame changed on tick ' + i);
  }
  const fa = JSON.parse(a),
    fb = JSON.parse(b);
  plainKB += JSON.stringify(fa.fx.e).length / 1024;
  keptKB += (JSON.stringify(fb.fx.e).length + JSON.stringify(fb.fx.fc || {}).length) / 1024;
  const fc = fb.fx.fc;
  if (fc) {
    for (const id of fc.g) kept.delete(id);
    for (const n of fc.n)
      kept.set(n[0], {
        x: n[1],
        z: n[2],
        r: n[3],
        leaves: n[4],
        wind: n[5],
        light: n[6],
        dark: n[7],
        recs: n[8]
      });
  }
  for (const k of ['u', 's', 'w', 'a', 'x', 'y'])
    assert.deepEqual(fb.fx[k], fa.fx[k], 'layer ' + k + ' tick ' + i);
  // The 'e' layer: the same before and after the crowns; breeze's own vertices are what lies between.
  const cut = fb.fx.e.findIndex(r => r[0] === 6);
  assert.ok(cut >= 0, 'no crowns mark tick ' + i);
  const before = verts(fb.fx.e.slice(0, cut)),
    after = verts(fb.fx.e.slice(cut + 1)),
    all = verts(fa.fx.e);
  assert.deepEqual(all.slice(0, before.length), before, 'before the crowns tick ' + i);
  assert.deepEqual(all.slice(all.length - after.length), after, 'after the crowns tick ' + i);
  const drawn = all.slice(before.length, all.length - after.length);
  const t = fa.time;
  // Pictures: the kept crowns' pictures at rest, moved by their shift and lift.
  const want = [],
    got = [];
  for (const c of kept.values()) {
    const s = sway(c, t);
    for (const v of verts(c.recs))
      want.push({
        x: v[0] + s.shift,
        z: v[1] - s.lift,
        same: g => g.key === v[8] && Math.abs(g.u - v[2]) < 1e-4
      });
  }
  for (const v of drawn) if (v[8]) got.push({ x: v[0], z: v[1], u: v[2], key: v[8] });
  assert.equal(got.length, want.length, 'picture vertices tick ' + i);
  match(want, got, 0.011, 'picture vertex tick ' + i);
  pictures += want.length;
  // Leaves: breeze's fans (centre, then points 0..n): each fan's centre and first point, colour and alpha.
  const fans = [];
  for (let q = 0; q + 2 < drawn.length; q += 3) {
    const [c0, p0] = drawn.slice(q, q + 2);
    if (c0[8]) continue;
    const last = fans[fans.length - 1];
    if (!last || last.x !== c0[0] || last.z !== c0[1] || last.a !== c0[7])
      fans.push({ x: c0[0], z: c0[1], a: c0[7], rgb: c0.slice(4, 7), first: { x: p0[0], z: p0[1] } });
  }
  const wantLeaves = [],
    wantFirst = [];
  for (const c of kept.values())
    for (let k = 0; k < c.leaves; k++)
      for (let j = 0; j < 6; j++) {
        const m = leafPoint(c, t, k, j, -1),
          p = leafPoint(c, t, k, j, 0);
        const same = g =>
          Math.abs(g.a - m.a) < 1.5e-3 && g.rgb.every((x, q) => Math.abs(x - m.rgb[q]) < 1.5e-3);
        wantLeaves.push({ x: m.x, z: m.z, same });
        wantFirst.push({ x: p.x, z: p.z, same: () => true });
      }
  assert.equal(fans.length, wantLeaves.length, 'leaves tick ' + i);
  match(wantLeaves, fans, 0.011, 'leaf centre tick ' + i);
  match(
    wantFirst,
    fans.map(f => f.first),
    0.011,
    'leaf point tick ' + i
  );
  leaves += fans.length;
  const c = fa.views[fa.views.length - 1].c;
  if (c) cam = [c[0], c[1], c[2]];
}
assert.ok(
  pictures > 0 && leaves + pictures > 500,
  'too few crowns: ' + leaves + ' leaves, ' + pictures + ' picture vertices'
);
assert.ok(keptKB < plainKB * 0.3, 'kept ' + keptKB + ' KB vs ' + plainKB);
console.log(
  'fx breeze: 30 ticks in a storm,',
  opts.scenario + ',',
  leaves,
  'leaves and',
  pictures,
  'picture vertices where breeze draws them; crowns layer text',
  plainKB.toFixed(0),
  '->',
  keptKB.toFixed(0),
  'KB'
);
