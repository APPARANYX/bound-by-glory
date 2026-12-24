// The fog shade's mask as the game's render script builds it, on the CPU, in world space: the reference for
// anything that changes how the shade's shapes are made or sent (reused or culled shapes, fewer or merged
// triangles, a different packing). Two ways of making the shade are the same where their masks are.
//
// braid.render_script (and lab.js drawFogShade): the mask starts 1 (all shade) when he is inside a room and 0
// otherwise; the room's view `v` clears it (to 0) where the triangles' winding does not net to zero; the
// shadows and shades `p` set it to 1 the same way; each short shade `t` (x, z, g along it) is laid over it
// with alpha a = clamp(1 - (g - 0.33) / 0.67) (blend ONE, ONE_MINUS_SRC_ALPHA: mask = a + mask * (1 - a)).
// Winding: the stencil goes up for a triangle one way round and down for the other, so shapes that overlap
// the same way union and opposite ones cancel.
//
// Not here: the screen-space blur and feather of shade.fp, the wisps, and everything drawn over the mask. The
// browser harness (screen-parity.cjs) covers the passes after the mask.
const CELL = 1; // metres a cell; 0.5 for a closer look
const R = 110; // metres each way from the eye

// A tick's moments' fog (views[k].f; `before` is the last moment of the tick before, as live.script's s.fog_before) as arrays: a number or 'mid' repeats an earlier moment's (battle.js fogEach
// and fogReuse send 1, or 'mid', for a shade the same as before), null is no shade at all.
function resolve(views, before = null) {
  const out = [];
  for (const [k, v] of views.entries()) {
    let f = v.f;
    if (f === 1) f = before;
    else if (f === 'mid') f = views[views.length >> 1].f === 1 ? before : views[views.length >> 1].f;
    out.push(f || null);
    if (f) before = f;
  }
  out.last = before; // what the next tick's first moment may repeat
  return out;
}

// triangles(list, stride): [[ax, az, bx, bz, cx, cz, ga, gb, gc]...]
function* triangles(list, stride) {
  for (let i = 0; i + 3 * stride <= list.length; i += 3 * stride) {
    const g = stride === 3;
    yield [
      list[i],
      list[i + 1],
      list[i + stride],
      list[i + stride + 1],
      list[i + 2 * stride],
      list[i + 2 * stride + 1],
      g ? list[i + 2] : 0,
      g ? list[i + stride + 2] : 0,
      g ? list[i + 2 * stride + 2] : 0
    ];
  }
}

// Calls fn(cellIndex, w0, w1, w2) for every cell centre inside the triangle, w the barycentric weights, and
// returns +1 or -1 by the way round (the stencil's step). Winding for a triangle: its signed area's sign.
function cover(t, o, n, fn) {
  const px = x => (x - o.x) / CELL,
    pz = z => (z - o.z) / CELL;
  const ax = px(t[0]),
    az = pz(t[1]),
    bx = px(t[2]),
    bz = pz(t[3]),
    cx = px(t[4]),
    cz = pz(t[5]);
  const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
  if (area === 0) return 0;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)),
    x1 = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx) - 0.5)),
    z0 = Math.max(0, Math.floor(Math.min(az, bz, cz) - 0.5)),
    z1 = Math.min(n - 1, Math.ceil(Math.max(az, bz, cz) - 0.5));
  for (let j = z0; j <= z1; j++)
    for (let i = x0; i <= x1; i++) {
      const x = i + 0.5,
        z = j + 0.5;
      const w0 = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area,
        w1 = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area,
        w2 = 1 - w0 - w1;
      // The rasterizer's top-left rule is not modelled: a cell centre exactly on an edge counts as inside.
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) fn(j * n + i, w0, w1, w2);
    }
  return area > 0 ? 1 : -1;
}

// The mask (Float32Array n x n, row = z) of one moment's fog f around (ex, ez).
function rasterize(f, ex, ez, { cell = CELL, radius = R } = {}) {
  const n = Math.ceil((2 * radius) / cell);
  const o = { x: ex - radius, z: ez - radius };
  const inside = !!(f && f.v && f.v.length);
  const mask = new Float32Array(n * n).fill(inside ? 1 : 0);
  if (!f) return { n, mask: mask.fill(0), cell, radius, ex, ez };
  const count = new Int16Array(n * n);
  const counted = (list, value) => {
    count.fill(0);
    for (const t of triangles(list, 2)) {
      const cells = [];
      const sign = cover(t, o, n, i => cells.push(i)); // the step is the triangle's way round
      for (const i of cells) count[i] += sign;
    }
    for (let i = 0; i < count.length; i++) if (count[i] !== 0) mask[i] = value;
  };
  if (inside) counted(f.v, 0);
  counted(f.p || [], 1);
  for (const t of triangles(f.t || [], 3))
    cover(t, o, n, (i, w0, w1, w2) => {
      const g = w0 * t[6] + w1 * t[7] + w2 * t[8];
      const a = Math.min(1, Math.max(0, 1 - (g - 0.33) / 0.67));
      mask[i] = a + mask[i] * (1 - a);
    });
  return { n, mask, cell, radius, ex, ez };
}

// How two masks of the same moment differ: cells that differ at all, by over 0.05 and over 0.5, the largest
// difference and the share of the lit cells that differ by over 0.05.
function compare(a, b) {
  if (a.n !== b.n) return { sameSize: false };
  let differing = 0,
    over05 = 0,
    over5 = 0,
    max = 0,
    lit = 0;
  for (let i = 0; i < a.mask.length; i++) {
    const d = Math.abs(a.mask[i] - b.mask[i]);
    if (a.mask[i] > 0 || b.mask[i] > 0) lit++;
    if (d > 0) {
      differing++;
      max = Math.max(max, d);
      if (d > 0.05) over05++;
      if (d > 0.5) over5++;
    }
  }
  return {
    sameSize: true,
    cells: a.mask.length,
    lit,
    differing,
    over05,
    over5,
    max,
    shareOver05: lit ? over05 / lit : 0
  };
}

// A mask as a PNG (white: shade), for looking at.
function png(m, file) {
  const { createCanvas } = require('@napi-rs/canvas');
  const c = createCanvas(m.n, m.n);
  const g = c.getContext('2d');
  const im = g.createImageData(m.n, m.n);
  for (let i = 0; i < m.mask.length; i++) {
    const v = Math.round(m.mask[i] * 255);
    im.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  require('node:fs').writeFileSync(file, c.toBuffer('image/png'));
}

module.exports = { resolve, rasterize, compare, png, triangles, CELL, R };
