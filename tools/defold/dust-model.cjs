// The desert's drifting dust, as climate.js's air draws it, written out as a reference model: what a GPU-drawn dust (the
// held #905 slice, Opus) has to reproduce. It exists before the slice so the shader is written against a tested spec, and
// so dust-spec-test.cjs can pin the model to the Lab's own `climate.air` and to what the bundle sends today.
//
// climate.air, on a desert map (scenery.region === 'desert'), unless reduced motion, wet (rain, storm), winter or snow, and
// not under 2 px a metre (5 with detail=mobile):
//   window: x from view.x0 - 25 to view.x0 + view.w / s, z from view.z1 - view.h / s to view.z1 (metres)
//   cells i in [floor((x0 - 25) / 32), ceil((x0 + w / s) / 32)], j in [floor((z1 - h / s) / 16) - 1, z1 / 16]  (i outer, j inner)
//   n = 931 i + j;  u = (random(n) + 0.135 t) % 1
//   centre x = 32 i + 24 u,  z = 16 j + 16 random(n + 15) + 1.6 u   (z up)
//   alpha = 0.26 sin(PI u), a radial gradient #ffdfad to #ffdfad00 over 8 m, in a 16 m square
//   random(n) = fract(sin(n * 78.233 + 4.35) * 43758.5453)  (double precision: see float32Phase in the test)
const { sin, PI, floor, ceil } = Math;

const CELL = { x: 32, z: 16 };
const DRIFT = { x: 24, z: 1.6 };
const RATE = 0.135;
const ALPHA = 0.26;
const RADIUS = 8; // metres
const COLOR = '#ffdfad';
const MARGIN_X = 25;
const VERTICES = 36; // what the bundle makes of one puff (a gradient square): measured, pinned in the test

const random = n => {
  const v = sin(n * 78.233 + 4.35) * 43758.5453;
  return v - floor(v);
};
// The two constant phases of a cell, what a retained mesh would bake in (doubles).
const phases = (i, j) => {
  const n = i * 931 + j;
  return { u: random(n), z: random(n + 15) };
};

// Whether any dust is drawn: desert, not reduced motion, not wet, not winter or snow, and the px a metre cut.
function drawn({
  region = 'desert',
  season = 'summer',
  weather = 'clear',
  reduced = false,
  ppm = 10,
  mobile = false
}) {
  if (region !== 'desert' || reduced) return false;
  if (weather === 'rain' || weather === 'storm' || weather === 'snow' || season === 'winter') return false;
  return ppm >= (mobile ? 5 : 2);
}

// The cells climate.air loops over for a window view {x0, z1, w, h, ppm} (w and h in px, so / ppm for metres).
function cells(view) {
  const s = view.ppm;
  const lo = floor((view.x0 - MARGIN_X) / CELL.x),
    hi = ceil((view.x0 + view.w / s) / CELL.x);
  const j0 = floor((view.z1 - view.h / s) / CELL.z) - 1;
  const out = [];
  for (let i = lo; i <= hi; i++) for (let j = j0; j <= view.z1 / CELL.z; j++) out.push([i, j]);
  return out;
}

// One puff in metres, z up: centre, radius, alpha. `ph` is the cell's baked phases, `f32` evaluates the time terms in float32.
function puff(i, j, t, { ph = phases(i, j), f32 = false } = {}) {
  const r = f32 ? Math.fround : v => v;
  const u = r(r(ph.u) + r(RATE * r(t))) % 1;
  const uu = f32 ? r(u) : u;
  return {
    x: CELL.x * i + r(DRIFT.x * uu),
    z: CELL.z * j + r(CELL.z * ph.z) + r(DRIFT.z * uu),
    r: RADIUS,
    a: ALPHA * sin(PI * uu)
  };
}

// Every puff of a window view at time t, in climate.air's order.
const all = (view, t, opts) => cells(view).map(([i, j]) => ({ i, j, ...puff(i, j, t, opts) }));

module.exports = {
  CELL,
  DRIFT,
  RATE,
  ALPHA,
  RADIUS,
  COLOR,
  MARGIN_X,
  VERTICES,
  random,
  phases,
  drawn,
  cells,
  puff,
  all
};
