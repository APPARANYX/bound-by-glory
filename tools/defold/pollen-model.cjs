// The hedges' pollen, as climate.js's air draws it, written out as a reference model: what a retained, GPU-drawn
// pollen (Sol's held slice, `?pollenGpu=0` off) has to reproduce. It exists before the slice so that the slice's
// shader is written against a tested spec, and so the tests below (pollen-spec-test.cjs) can pin the model to the
// Lab's own `climate.air` and to what the bundle sends today.
//
// climate.air, per tall hedge f (type 'hedge', h >= 4) inside its window, unless wet, winter or snow:
//   for i in 0..10:  k = (0.18 t + random(f.x + i)) % 1,  alpha = 0.78 sin(PI k),
//     a square of side d (0.05 m; autumn 0.14) and 0.69 d tall at
//     x + 7 k + 2 sin(i), z - (5 k + 0.5 sin(i + t))   (z up; the rectangle hangs down from that point)
//     colour #f5dfab (autumn #e89a40)
//   random(n) = fract(sin(n * 78.233 + 4.35) * 43758.5453)  (double precision: see float32Phase below)
// t is the battle's presentation time, 0 when the page asks for reduced motion (the Lab; fx.lua's smoke does the
// same: `c.still and 0 or now`). Nothing is drawn under 2 px a metre, or 5 with detail=mobile.
const { sin, PI, floor } = Math;

const MOTES = 11;
const RATE = 0.18;
const ALPHA = 0.78;
const REACH = { x: 7, z: 5, wobbleX: 2, wobbleZ: 0.5 };
const SIZE = { summer: 0.05, autumn: 0.14 };
const HEIGHT = 0.69;
const COLOR = { summer: '#f5dfab', autumn: '#e89a40' };
const MARGIN = 10; // metres: climate.air's window, past the screen's reach, in which a hedge is drawn

const random = n => {
  const v = sin(n * 78.233 + 4.35) * 43758.5453;
  return v - floor(v);
};
// The motes' constant phases: what a retained mesh would bake in (one double a mote, 23 x 11 for metropolitan).
const phase = (hedgeX, i) => random(hedgeX + i);

// Tall hedges of a terrain, in the order climate.air draws them.
const emitters = features => features.filter(f => f.type === 'hedge' && f.h >= 4);

// Whether pollen is drawn at all for a climate ({season, weather}) and a view's px a metre.
function drawn({ season = 'summer', weather = 'clear', ppm = 10, mobile = false }) {
  if (season === 'winter' || weather === 'rain' || weather === 'storm' || weather === 'snow') return false;
  return ppm >= (mobile ? 5 : 2);
}

// One mote, in metres, z up: the rectangle's x0, x1, its top and bottom z, alpha, colour. `still`: t = 0.
function mote(f, i, t, { season = 'summer', still = false, ph = phase(f.x, i), f32 = false } = {}) {
  const T = still ? 0 : t;
  const r = f32 ? Math.fround : v => v;
  const k = r(r(r(RATE * r(T)) + r(ph)) % 1);
  const d = SIZE[season === 'autumn' ? 'autumn' : 'summer'];
  const x = f.x + r(k * REACH.x) + sin(i) * REACH.wobbleX;
  const top = f.z - (r(k * REACH.z) + sin(r(i + r(T))) * REACH.wobbleZ);
  return {
    x0: x,
    x1: x + d,
    top,
    bottom: top - HEIGHT * d,
    a: ALPHA * sin(PI * k),
    color: COLOR[season === 'autumn' ? 'autumn' : 'summer']
  };
}

// Every mote of every hedge in climate.air's order (hedge by hedge, motes 0..10).
function all(features, t, opts) {
  const out = [];
  for (const f of emitters(features))
    for (let i = 0; i < MOTES; i++) out.push({ hedge: f, i, ...mote(f, i, t, opts) });
  return out;
}

// The farthest a mote lies from its hedge, in metres: east, west, up the map (north) and down it (south), with its
// own size. What decides whether drawing every hedge changes any pixel (it does not: see pollen-spec-test.cjs).
function stray(season = 'summer') {
  const d = SIZE[season];
  return {
    east: REACH.x + REACH.wobbleX + d,
    west: REACH.wobbleX, // sin(i) * 2 can go 2 m the other way
    north: REACH.wobbleZ, // sin(i + t) * 0.5 puts it up to 0.5 m the other way
    south: REACH.z + REACH.wobbleZ + HEIGHT * d
  };
}

module.exports = {
  MOTES,
  RATE,
  ALPHA,
  SIZE,
  HEIGHT,
  COLOR,
  MARGIN,
  random,
  phase,
  emitters,
  drawn,
  mote,
  all,
  stray
};
