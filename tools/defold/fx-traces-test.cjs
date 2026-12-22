// fx.js keptTraces (the game's default, ?fxTraces=0 off): footprints sent once and faded by the game draw
// the same triangles as footprints drawn every tick. Two identical battles; the kept one is played back the
// way fx.lua does it (records kind 5 = the kept marks at their faded alpha), and each tick's ground layer
// must hold the same triangles (positions and colours exact, alpha within rounding), in far less text.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const scenario = process.env.SCENARIO || 'meeting',
  man = process.env.MAN || 'us-s0-m1';
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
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
const script = bundle(opts, { sheets, atlases });
const plain = vm.runInNewContext(script)('{}'),
  keep = vm.runInNewContext(script)('{}');
const WHITE = [1384 / 1744, 1 - 512 / 1744];
// fx.lua: the ground layer's triangles, each [x, z, u, v, r, g, b, a] x 3, with the kept marks at [5].
let kept = new Map();
function triangles(list, now) {
  const verts = [],
    discs = [];
  const add = (rec, f) => {
    // A disc (a footprint's round parts): its place and shape, and each stop's colour, the alpha faded.
    if (rec[0] === 1) {
      const stops = [];
      for (let i = 6; i < rec.length; i += 5) stops.push(rec.slice(i, i + 5));
      discs.push({
        key: 'disc ' + JSON.stringify([rec.slice(1, 6), stops.map(q => q.slice(0, 4))]),
        a: stops.map(q => q[4] * f)
      });
      return;
    }
    const step = rec[0] === 4 ? 6 : 8;
    for (let i = 1; i < rec.length; i += step)
      verts.push(
        step === 6
          ? [rec[i], rec[i + 1], WHITE[0], WHITE[1], rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5] * f]
          : [...rec.slice(i, i + 7), rec[i + 7] * f]
      );
  };
  for (const rec of list) {
    if (rec[0] === 0 || rec[0] === 4 || rec[0] === 1) add(rec, 1);
    else if (rec[0] === 5)
      for (const id of [...kept.keys()].sort((a, b) => a - b)) {
        const t = kept.get(id),
          k = (now - t[0]) / t[1];
        if (k >= 1) kept.delete(id);
        else if (k >= 0) for (const r of t[3]) add(r, t[2] === 1 ? 1 - k : 1 - k * k);
      }
  }
  const tris = [];
  for (let i = 0; i + 2 < verts.length; i += 3) tris.push(verts.slice(i, i + 3));
  const key = t =>
    t
      .map(v =>
        v
          .slice(0, 7)
          .map(x => x.toFixed(5))
          .join(',')
      )
      .join(';');
  return tris
    .map(t => ({ key: key(t), a: t.map(v => v[7]) }))
    .concat(discs)
    .sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
}
let cam = [0, 0, 0],
  plainKB = 0,
  keptKB = 0,
  sent = 0,
  compared = 0,
  round = 0;
for (let i = 0; i < 80; i++) {
  const pl = { now: i * 100, mz: i > 3 ? 1 : 0, turn: i % 9 === 0 ? 0.04 : 0 };
  if (i === 0) Object.assign(pl, { next: true, id: man });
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
    reach: 90
  };
  const a = plain(JSON.stringify({ pl, views: 2, fog: 110, view: { ...view, pack: true } })),
    b = keep(JSON.stringify({ pl, views: 2, fog: 110, view: { ...view, pack: true, keepTraces: 2 } }));
  const fa = JSON.parse(a),
    fb = JSON.parse(b);
  plainKB += JSON.stringify(fa.fx.u).length / 1024;
  keptKB += (JSON.stringify(fb.fx.u).length + JSON.stringify(fb.fx.ft || {}).length) / 1024;
  const ft = fb.fx.ft;
  if (ft) {
    if (ft.reset) kept.clear();
    for (const id of ft.g) kept.delete(id);
    for (const n of ft.n) kept.set(n[0], n.slice(1));
    sent += ft.n.length;
  }
  for (const k of ['e', 's', 'w', 'a', 'x', 'y'])
    assert.deepEqual(fb.fx[k], fa.fx[k], 'layer ' + k + ' tick ' + i);
  const ta = triangles(fa.fx.u, fa.time),
    tb = triangles(fb.fx.u, fb.time);
  assert.equal(tb.length, ta.length, 'triangles tick ' + i);
  ta.forEach((t, j) => {
    assert.equal(tb[j].key, t.key, 'triangle ' + j + ' tick ' + i);
    t.a.forEach((x, q) => assert.ok(Math.abs(x - tb[j].a[q]) < 1.5e-3, 'alpha tick ' + i));
  });
  compared += ta.length;
  round += ta.filter(t => t.key.startsWith('disc')).length;
  // Every footprint is kept: no disc is left to send each tick (water rings aside, none here).
  if (scenario === 'ardennes') assert.ok(!fb.fx.u.some(q => q[0] === 1), 'a footprint sent again, tick ' + i);
  const c = fa.views[fa.views.length - 1].c;
  if (c) cam = [c[0], c[1], c[2]];
}
assert.ok(sent >= 10, 'only ' + sent + ' footprints kept');
assert.ok(keptKB < plainKB * 0.5, 'kept ' + keptKB + ' KB vs ' + plainKB);
console.log(
  `fx traces: ${scenario}, 80 ticks, ${compared} pieces match, ${round} of them discs; ${sent} footprints sent once;`,
  `ground layer text ${plainKB.toFixed(0)} -> ${keptKB.toFixed(0)} KB`
);
