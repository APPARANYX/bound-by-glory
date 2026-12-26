// fx.js keptWoods + fx/breeze.vp kind 2 (the game's default, ?fxWoods=0 off): woodland plants sent once and
// swayed and bent by the game's shader land where woodland.js draws them. Two identical battles in the
// Ardennes, a played man walking through the trees; the shader's motion (mirrored here) applied to the kept
// plants must put every vertex of the woodland floor where woodland.js recorded it, with its sheet, its
// u, v and alpha, and the rest of the ground layer must be unchanged.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const scenario = process.env.SCENARIO || 'ardennes';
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
// The painter's sheet sizes, as the export gives them (fx.js artCanvasHost draws scenery only with them).
const sizes = {};
const webp = path.join(__dirname, '../../braid/sprites/terrain');
for (const f of fs.readdirSync(webp))
  if (f.endsWith('.webp')) {
    const b = fs.readFileSync(path.join(webp, f));
    const kind = b.toString('ascii', 12, 16);
    sizes[f.slice(0, -5)] =
      kind === 'VP8X'
        ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
        : kind === 'VP8L'
          ? [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)]
          : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
const script = bundle(opts, { sheets, atlases }, sizes);
const start = JSON.stringify({ scenery: { detail: 'full', weather: process.env.WEATHER || 'storm' } });
const plain = vm.runInNewContext(script)(start),
  keep = vm.runInNewContext(script)(start);
plain(JSON.stringify({ peek: true }));
keep(JSON.stringify({ peek: true }));
const WHITE = [1384 / 1744, 1 - 512 / 1744];
function verts(list) {
  const out = [];
  for (const r of list)
    if (r[0] === 4)
      for (let i = 1; i < r.length; i += 6)
        out.push([r[i], r[i + 1], WHITE[0], WHITE[1], ...r.slice(i + 2, i + 6), '']);
    else if (r[0] === 7) {
      // The litter's quad: the points of woodland.js's 8 by 8 grid across it, feathered as fx/breeze.fp does.
      const c = [0, 1, 2, 3].map(k => r.slice(2 + k * 4, 6 + k * 4)),
        at = (i, j) => {
          const p = i / 8,
            q = j / 8,
            v = [0, 1, 2, 3].map(
              n => (c[0][n] * (1 - p) + c[1][n] * p) * (1 - q) + (c[3][n] * (1 - p) + c[2][n] * p) * q
            ),
            d = Math.hypot(p * 2 - 1, q * 2 - 1) * 80;
          return [...v, 1, 1, 1, r[18] * (1 - Math.min(1, Math.max(0, (d - 12) / 68))), r[1]];
        };
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++)
          for (const [x, y] of [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j],
            [i + 1, j + 1],
            [i, j + 1]
          ])
            out.push(at(x, y));
    } else if (r[0] === 0) for (let i = 1; i < r.length; i += 8) out.push([...r.slice(i, i + 8), '']);
    else if (r[0] === 3) for (let i = 2; i < r.length; i += 8) out.push([...r.slice(i, i + 8), r[1]]);
  return out;
}
// fx/breeze.vp kind 2: a kept plant's vertex v (metres) of part `part` at time t under the bends.
function moved(c, part, v, t, bends) {
  const gust = t * 2.2 - c.x * 0.41 - c.z * 0.17,
    breeze = c.on * Math.sin(gust);
  let bend = 0;
  if (c.plant)
    for (const q of bends)
      if (q[0] === Math.floor(c.x) && q[1] === Math.floor(c.z)) bend = Math.max(bend, q[2]);
  if (part === 0) return { x: v[0], z: v[1], a: v[7] };
  const ox = v[0] - c.x,
    oy = c.z - v[1],
    ca = Math.cos(c.turn),
    sa = Math.sin(c.turn);
  let lx = ca * ox + sa * oy,
    ly = -sa * ox + ca * oy;
  if (part === 2) lx += breeze * 0.09;
  lx *= 1 + 0.12 * bend;
  ly *= 1 - 0.57 * bend;
  const th = c.turn + (c.plant ? breeze * c.amp + bend * 0.32 : 0),
    ct = Math.cos(th),
    st = Math.sin(th);
  const nx = ct * lx - st * ly,
    ny = st * lx + ct * ly;
  return {
    x: v[0] + (nx - ox),
    z: v[1] - (ny - oy),
    a: v[7] * (part === 2 ? (0.72 + breeze * 0.18) / 0.72 : 1 - bend * 0.45)
  };
}
const kept = new Map();
let bends = [],
  cam = [0, 0, 0],
  matched = 0,
  bent = 0,
  plainKB = 0,
  keptKB = 0;
for (let i = 0; i < 24; i++) {
  const pl = { now: i * 100, mz: i > 2 ? 1 : 0, turn: i % 6 === 0 ? 0.05 : 0 };
  if (i === 0) Object.assign(pl, { next: true, id: process.env.MAN || 'us-s1-m4' });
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
    b = keep(JSON.stringify({ pl, views: 2, fog: 110, view: { ...view, keepWoods: 2 } }));
  const fa = JSON.parse(a),
    fb = JSON.parse(b);
  plainKB += JSON.stringify(fa.fx.u).length / 1024;
  keptKB += (JSON.stringify(fb.fx.u).length + JSON.stringify(fb.fx.fw || {}).length) / 1024;
  const fw = fb.fx.fw;
  if (fw) {
    for (const id of fw.g) kept.delete(id);
    for (const n of fw.n)
      kept.set(n[0], { x: n[1], z: n[2], turn: n[3], plant: n[4], amp: n[5], on: n[6], parts: n[7] });
    if (fw.b) bends = fw.b;
  }
  for (const k of ['e', 's', 'w', 'a', 'x', 'y'])
    assert.deepEqual(fb.fx[k], fa.fx[k], 'layer ' + k + ' tick ' + i);
  const all = verts(fa.fx.u),
    rest = verts(fb.fx.u);
  let pre = 0;
  while (pre < rest.length && JSON.stringify(rest[pre]) === JSON.stringify(all[pre])) pre++;
  const drawn = all.slice(pre, all.length - (rest.length - pre));
  assert.deepEqual(
    all.slice(all.length - (rest.length - pre)),
    rest.slice(pre),
    'ground layer after the woodland tick ' + i
  );
  // Each kept plant's parts, moved, against woodland.js's vertices, one by one in order of x, z.
  const want = [];
  for (const c of kept.values())
    c.parts.forEach((recs, part) => {
      for (const v of verts(recs)) want.push({ ...moved(c, part, v, fa.time, bends), u: v[2], key: v[8] });
    });
  const got = drawn.map(v => ({ x: v[0], z: v[1], a: v[7], u: v[2], key: v[8] }));
  assert.equal(got.length, want.length, 'woodland vertices tick ' + i);
  // Matched through a grid of 5 cm cells (each want looks in its cell and the eight around it).
  const grid = new Map(),
    cellOf = (x, z) => Math.floor(x / 0.05) * 1e6 + Math.floor(z / 0.05);
  got.forEach((g, q) => {
    const k = cellOf(g.x, g.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(q);
  });
  const used = new Array(got.length).fill(false);
  for (const w of want) {
    let hit = -1;
    const cx = Math.floor(w.x / 0.05),
      cz = Math.floor(w.z / 0.05);
    for (let dx = -1; dx <= 1 && hit < 0; dx++)
      for (let dz = -1; dz <= 1 && hit < 0; dz++)
        for (const q of grid.get((cx + dx) * 1e6 + cz + dz) || []) {
          const g = got[q];
          if (
            !used[q] &&
            Math.abs(g.x - w.x) <= 0.016 &&
            Math.abs(g.z - w.z) <= 0.016 &&
            g.key === w.key &&
            Math.abs(g.u - w.u) < 1e-4 &&
            Math.abs(g.a - w.a) < 2e-3
          ) {
            hit = q;
            break;
          }
        }
    assert.ok(
      hit >= 0,
      'woodland vertex not where woodland.js drew it, tick ' + i + ': ' + JSON.stringify(w)
    );
    used[hit] = true;
  }
  matched += want.length;
  if (bends.length) bent++;
  const c = fa.views[fa.views.length - 1].c;
  if (c) cam = [c[0], c[1], c[2]];
}
assert.ok(keptKB < plainKB * 0.01, 'the litter went as a grid: ' + keptKB + ' KB');
assert.ok(matched > 1000, 'only ' + matched + ' woodland vertices');
assert.ok(bent > 5, 'the plants never bent (' + bent + ' ticks)');
assert.ok(keptKB < plainKB * 0.2, 'kept ' + keptKB + ' KB vs ' + plainKB);
console.log(
  'fx woods: 24 storm ticks in',
  scenario + ',',
  matched,
  'woodland vertices where woodland.js draws them (bends on',
  bent,
  'ticks); ground layer text',
  plainKB.toFixed(0),
  '->',
  keptKB.toFixed(0),
  'KB'
);
