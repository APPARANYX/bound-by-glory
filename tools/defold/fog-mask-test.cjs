// The fog mask reference (fog-mask.cjs) and what it says about the fog shade the bundle sends. Opt-in (npm run
// test:perf-guards). Also an A/B tool for a slice that changes how the shade's shapes are made or sent:
//
//   node fog-mask-test.cjs                      the checks below
//   node fog-mask-test.cjs ab '{"fogEach":false}' [scenario[@tick]] [ticks]
//                                               the masks of the default request against the default with these
//                                               keys changed: per moment, cells that differ (needs the same eye)
//   FOG_MASK_PNG=dir node fog-mask-test.cjs     also write the masks of the first tick's moments
//
// 1. The rules, on drawn-by-hand shapes: winding (same way unions, opposite cancels), the room's view clearing
//    its inside, the short shades fading along their length.
// 2. A played man in the real battle, on metropolitan, meeting and trench@250: the shade is not empty, ?fogReuse
//    (reusing a moment's shade for the next) changes no mask, fogEach off agrees with on at the middle and last
//    moments, and the moments in between do differ while he walks (so the check can tell).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const M = require('./fog-mask.cjs');

// 1. ---------------------------------------------------------------------------------------------------------
{
  const ccw = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z0, x1, z1, x0, z1]; // a square, counter-clockwise (two triangles)
  const cw = (...a) => {
    const q = ccw(...a);
    return [q[0], q[1], q[4], q[5], q[2], q[3], q[6], q[7], q[10], q[11], q[8], q[9]];
  };
  const at = (m, x, z) =>
    m.mask[Math.floor((z - (m.ez - m.radius)) / m.cell) * m.n + Math.floor((x - (m.ex - m.radius)) / m.cell)];
  const r = f => M.rasterize(f, 0, 0, { cell: 1, radius: 20 });
  assert.equal(at(r(null), 0, 0), 0, 'no fog: no shade');
  assert.equal(at(r({ v: null, p: [], t: [] }), 5, 5), 0, 'outside, nothing sent: no shade');
  let m = r({ v: null, p: ccw(-10, -10, 10, 10), t: [] });
  assert.equal(at(m, 0, 0), 1, 'a shadow shades');
  assert.equal(at(m, 15, 15), 0, 'and only where it is');
  m = r({ v: null, p: [...ccw(-10, -10, 10, 10), ...ccw(-5, -5, 15, 15)], t: [] });
  assert.equal(at(m, 12, 12), 1, 'two the same way round add up');
  assert.equal(at(m, 0, 0), 1, 'to a union');
  m = r({ v: null, p: [...ccw(-10, -10, 10, 10), ...cw(-10, -10, 10, 10)], t: [] });
  assert.equal(at(m, 0, 0), 0, 'two the opposite way round cancel (the stencil nets to zero)');
  m = r({ v: ccw(-8, -8, 8, 8), p: [], t: [] });
  assert.equal(at(m, 0, 0), 0, 'in a room, what he sees is clear');
  assert.equal(at(m, 15, 15), 1, 'and all else is shade');
  m = r({ v: ccw(-8, -8, 8, 8), p: ccw(-2, -2, 2, 2), t: [] });
  assert.equal(at(m, 0, 0), 1, 'a shade set over what he sees');
  assert.equal(at(m, 5, 5), 0);
  // A short shade: g 0 at x = -10 to 1 at x = 10 (alpha 1 to a third of the way, then out to nothing).
  const tail = [-10, -5, 0, 10, -5, 1, -10, 5, 0, 10, -5, 1, 10, 5, 1, -10, 5, 0];
  m = r({ v: null, p: [], t: tail });
  assert.ok(at(m, -8, 0) > 0.99, 'full at its start ' + at(m, -8, 0));
  assert.ok(at(m, 9, 0) < 0.1, 'out to nothing at its far end ' + at(m, 9, 0));
  assert.ok(at(m, 3, 0) > 0.2 && at(m, 3, 0) < 0.8, 'between');
  // The mask compares: a moved shape shows.
  const a = r({ v: null, p: ccw(-10, -10, 10, 10), t: [] }),
    b = r({ v: null, p: ccw(-9, -10, 11, 10), t: [] });
  assert.equal(M.compare(a, a).differing, 0);
  assert.ok(M.compare(a, b).differing >= 38 && M.compare(a, b).shareOver05 > 0.05);
  // fogReuse's 1 and 'mid' resolve to the shade before.
  const one = { p: ccw(0, 0, 1, 1), v: null, t: [] };
  const res = M.resolve([{ f: one }, { f: 1 }, { f: null }, { f: 1 }, { f: 1 }, { f: 1 }, { f: 'mid' }]);
  assert.equal(res[1], one);
  assert.equal(res[2], null);
  // Exercise the optional PNG path even when the run keeps no captures.
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'braid-mask-'));
  try {
    const file = path.join(dir, 'mask.png');
    M.png({ n: 2, mask: new Float32Array([0, 0.5, 1, 0.25]) }, file);
    const rgba = Buffer.from([0, 128, 255, 64].flatMap(v => [v, v, v, 255]));
    assert.deepEqual(fs.readFileSync(file), require('../terrain-bake/png.js').png(2, 2, rgba, 4));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('fog mask: winding, room view, short shades and comparison behave as the render script does');
}

// 2. ---------------------------------------------------------------------------------------------------------
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const VIEW = {
  cx: 250,
  cz: 250,
  s: 10.9,
  rot: 0,
  ax: 512,
  ay: 307,
  x0: -307,
  y0: 0,
  x1: 1331,
  y1: 1024,
  reach: 110,
  pack: true,
  keepTraces: 2,
  keepCrowns: true,
  keepWoods: 2,
  keepSame: true,
  turnBeam: true,
  grenadeArt: true,
  crewArt: undefined, // Omit both opt-in fields from JSON, like the default Lua view.
  crewDemo: undefined,
  gore: true,
  airGpu: true, // live.script fx_view: the chimneys' smoke is drawn by the game from the battle time (#1104)
  dustGpu: true // and the desert's dust (fx/dust.vp)
};

// Frames of a played man walking, for a request (keys merged over the game's own).
function frames(spec, ticks, request = {}) {
  const [scenario, at] = spec.split('@');
  const start = Number(at || 0);
  const opts = {
    ...require('./export.cjs').labOptions(),
    scenario,
    seed: 7,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true
  };
  const tick = vm.runInThisContext(bundle(opts, { sheets, atlases }))('{}');
  for (let i = 0; i < start; i++) tick(JSON.stringify({ pl: { now: i * 100 }, views: 0 }));
  const out = [];
  let before = null;
  for (let i = 0; i < ticks; i++) {
    const pl = {
      now: (start + i) * 100,
      ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}),
      mz: i > 3 && i % 40 < 25 ? 1 : 0,
      turn: i % 11 === 0 ? 0.3 : 0
    };
    const f = JSON.parse(
      tick(
        JSON.stringify({
          pl,
          views: 6,
          fogReuse: true,
          fog: 110,
          fogEach: true,
          fogGpu: false, // the masks are the reference for the GPU shade (#1109): the battle's triangles
          packet: 2,
          view: VIEW,
          ...request
        })
      )
    );
    f.fogs = M.resolve(f.views, before);
    before = f.fogs.last;
    out.push(f);
  }
  return out;
}
// The masks of every moment of a tick, round the eye as the moment draws it.
function masks(f, id = f.player) {
  const fogs = f.fogs;
  return f.views.map((v, k) => {
    const row = v.m.find(e => e && e[0] === id);
    return M.rasterize(fogs[k], row[2], row[3]);
  });
}

if (process.argv[2] === 'ab') {
  const B = JSON.parse(process.argv[3] || '{}');
  const spec = process.argv[4] || 'metropolitan',
    n = Number(process.argv[5] || 10);
  const A = frames(spec, n),
    Bf = frames(spec, n, B);
  const worst = Array(7).fill(0),
    shares = Array(7).fill(0);
  for (let i = 1; i < n; i++) {
    const ma = masks(A[i]),
      mb = masks(Bf[i]);
    for (let k = 0; k < 7; k++) {
      const c = M.compare(ma[k], mb[k]);
      worst[k] = Math.max(worst[k], c.over05 || 0);
      shares[k] = Math.max(shares[k], c.shareOver05 || 0);
    }
  }
  console.log(`fog mask A/B on ${spec}, ${n} ticks, B = default + ${JSON.stringify(B)}`);
  console.log('moment:                 ' + [0, 1, 2, 3, 4, 5, 6].join('      '));
  console.log('worst cells off >0.05:  ' + worst.map(v => String(v).padEnd(7)).join(''));
  console.log('worst share of lit:     ' + shares.map(v => (v * 100).toFixed(1).padEnd(7)).join(''));
  process.exit(worst.some(v => v > 0) ? 1 : 0);
}

const TICKS = Number(process.env.TICKS || 10);
for (const spec of (process.env.MAPS || 'metropolitan,meeting,trench@250').split(',')) {
  const base = frames(spec, TICKS);
  const reuse = frames(spec, TICKS, { fogReuse: false });
  const mid = frames(spec, TICKS, { fogEach: false });
  let lit = 0,
    between = 0,
    moments = 0;
  for (let i = 1; i < TICKS; i++) {
    const a = masks(base[i]),
      r = masks(reuse[i]),
      e = masks(mid[i]);
    if (process.env.FOG_MASK_PNG && i === 1) {
      fs.mkdirSync(process.env.FOG_MASK_PNG, { recursive: true });
      a.forEach((m, k) =>
        M.png(m, path.join(process.env.FOG_MASK_PNG, `${spec.replace('@', '-')}-t${i}-m${k}.png`))
      );
    }
    for (let k = 0; k < 7; k++) {
      moments++;
      assert.equal(
        M.compare(a[k], r[k]).differing,
        0,
        `${spec} tick ${i} moment ${k}: fogReuse changed the mask`
      );
      if (a[k].mask.some(v => v > 0)) lit++;
    }
    for (const k of [3, 6])
      assert.equal(
        M.compare(a[k], e[k]).differing,
        0,
        `${spec} tick ${i} moment ${k}: fogEach off changed the mask`
      );
    for (const k of [1, 2, 4, 5]) if (M.compare(a[k], e[k]).over05 > 0) between++;
  }
  assert.ok(lit > moments * 0.5, `${spec}: the shade is empty at most moments (${lit} of ${moments})`);
  console.log(
    `fog mask: ${spec}, ${TICKS - 1} ticks x 7 moments: ${lit} have shade; fogReuse changes none; fogEach off agrees at moments 3 and 6, differs at ${between} of the others`
  );
  if (spec.startsWith('metropolitan'))
    assert.ok(between > 0, 'fogEach off never differed between the moments: the check cannot tell');
}
assert.ok(
  !Object.keys(require.cache).some(file => file.split(path.sep).join('/').includes('/@napi-rs/canvas/')),
  'Offline battle and fog checks loaded native Canvas'
);
