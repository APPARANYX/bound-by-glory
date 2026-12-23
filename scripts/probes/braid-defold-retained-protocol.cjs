// Measurement-only prototype for a retained Defold presentation protocol (#905 performance loop, Sol Phase 2).
// It changes no runtime. It compares today's full fog / fx.x JSON with two designs:
//   1. a lossless retained-array delta, decoded and checked against every one of the seven moments;
//   2. a source-retained protocol estimate: fog casters and smoke emitters once, then eye/time/damage deltas.
// Usage (after `npm ci` in tools/defold):
//   node scripts/probes/braid-defold-retained-protocol.cjs [ticks] [scenario ...]
//   START=250 node scripts/probes/braid-defold-retained-protocol.cjs 80 trench
// Defaults: 80 ticks, metropolitan and meeting. Node VM time is deliberately not reported.
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
const D = path.join(ROOT, 'tools/defold');
const { bundle, roleBooks } = require(path.join(D, 'live.cjs'));
const exported = require(path.join(D, 'export.cjs'));
const { createBattle } = require(path.join(ROOT, 'braid/world.js'));
const Fog = require(path.join(ROOT, 'braid/fog.js'));

const TICKS = +(process.argv[2] || 80);
const START = +(process.env.START || 0);
const scenarios = process.argv.slice(3);
if (!scenarios.length) scenarios.push('metropolitan', 'meeting');
const bytes = value => Buffer.byteLength(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A lossless patch for a flat primitive array. Format: 0 same; [1, full]; [2, length, index/value...].
function flatPatch(before, after) {
  if (same(before, after)) return 0;
  const full = [1, after];
  if (!Array.isArray(before) || !Array.isArray(after)) return full;
  const changed = [];
  for (let i = 0; i < after.length; i++) if (before[i] !== after[i]) changed.push(i, after[i]);
  const sparse = [2, after.length, changed];
  return bytes(sparse) < bytes(full) ? sparse : full;
}
function flatApply(before, patch) {
  if (patch === 0) return before;
  if (patch[0] === 1) return patch[1];
  const out = Array.isArray(before) ? before.slice(0, patch[1]) : [];
  out.length = patch[1];
  for (let i = 0; i < patch[2].length; i += 2) out[patch[2][i]] = patch[2][i + 1];
  return out;
}

// Fog is four independently retained fields. The full fallback keeps exact null/array/object semantics.
function fogPatch(before, after) {
  if (same(before, after)) return 0;
  const full = [1, after];
  if (!before || !after || typeof before !== 'object' || typeof after !== 'object') return full;
  const delta = [
    2,
    flatPatch(before.v, after.v),
    flatPatch(before.p, after.p),
    flatPatch(before.t, after.t),
    same(before.d, after.d) ? 0 : [1, after.d]
  ];
  return bytes(delta) < bytes(full) ? delta : full;
}
function fogApply(before, patch) {
  if (patch === 0) return before;
  if (patch[0] === 1) return patch[1];
  return {
    v: flatApply(before && before.v, patch[1]),
    p: flatApply(before && before.p, patch[2]),
    t: flatApply(before && before.t, patch[3]),
    d: patch[4] === 0 ? before.d : patch[4][1]
  };
}

// An FX layer is a list of records. Retain unchanged records and choose sparse/full per changed record, but fall
// back to the complete layer whenever that is smaller. This deliberately measures a simple protocol, not a claim.
function layerPatch(before, after) {
  if (same(before, after)) return 0;
  const full = [1, after];
  if (!Array.isArray(before) || !Array.isArray(after)) return full;
  const records = [];
  for (let i = 0; i < after.length; i++) {
    const patch = flatPatch(before[i], after[i]);
    if (patch !== 0) records.push(i, patch);
  }
  const delta = [2, after.length, records];
  return bytes(delta) < bytes(full) ? delta : full;
}
function layerApply(before, patch) {
  if (patch === 0) return before;
  if (patch[0] === 1) return patch[1];
  const out = Array.isArray(before) ? before.slice(0, patch[1]) : [];
  out.length = patch[1];
  for (let i = 0; i < patch[2].length; i += 2) {
    const at = patch[2][i];
    out[at] = flatApply(before && before[at], patch[2][i + 1]);
  }
  return out;
}

const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require(path.join(ROOT, 'braid/sprites', book, 'atlas.json'));
  for (const side of ['us', 'ge'])
    for (const clip of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: clip.file, clip });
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
  turnBeam: true
};

function descriptor(options) {
  const world = createBattle(options),
    features = world.terrain.features,
    index = new Map(features.map((f, i) => [f, i]));
  // These are the fields BraidFog uses after houses/shadeCasters have selected the features. Feature index is the
  // stable key for a later damage-revision add/change/remove delta.
  const houses = Fog.houses(features).map(f => [index.get(f), f.x, f.z, f.a || 0, f.hw, f.hd, f.t || 0]);
  const casters = Fog.shadeCasters(features).map(f => [
    index.get(f),
    f.x,
    f.z,
    f.a || 0,
    f.hw == null ? null : f.hw,
    f.hd == null ? null : f.hd,
    f.r == null ? null : f.r,
    f.type === 'hedge' ? 1 : 0,
    f.h || 0
  ]);
  const smoke = ((world.terrain.scenery && world.terrain.scenery.smoke) || []).map(([x, z], i) => [
    i,
    x,
    z,
    x !== 192 && x > 100 && x !== 297 ? 1 : 0
  ]);
  return { fog: [houses, casters], smoke };
}

function run(scenario) {
  const force = exported.scenarios().get(scenario);
  assert.ok(force, 'unknown scenario ' + scenario);
  const options = {
    ...exported.labOptions(),
    ...force,
    scenario,
    seed: 7,
    destruction: true,
    trueFlight: true
  };
  const tick = vm.runInNewContext(bundle(options, { sheets, atlases }))('{}');
  const setup = descriptor(options),
    fogSetup = bytes(setup.fog),
    smokeSetup = bytes(setup.smoke);
  for (let i = 0; i < START; i++) tick(JSON.stringify({ pl: { now: i * 100 }, views: 0 }));
  let fogBefore = null,
    xBefore = [],
    fogBytes = 0,
    fogDeltaBytes = 0,
    fogParamBytes = 0,
    xBytes = 0,
    xDeltaBytes = 0,
    smokeParamBytes = 0,
    fogSamples = 0,
    xSamples = 0,
    fogFull = 0,
    fogSparse = 0,
    xFull = 0,
    xSparse = 0,
    lastRevision = null,
    revisionResets = 0;
  for (let i = 0; i < TICKS; i++) {
    const req = {
      pl: {
        now: (START + i) * 100,
        next: i === 0,
        id: i === 0 ? 'us-s0-m1' : undefined,
        mz: i > 3 && i % 17 < 12 ? 1 : 0,
        turn: i % 13 === 0 ? 0.18 : 0,
        firing: i > 15 && i % 29 < 3
      },
      views: 6,
      fogReuse: true,
      fog: 110,
      fogEach: true,
      view: VIEW
    };
    const frame = JSON.parse(tick(JSON.stringify(req)));
    if (lastRevision != null && frame.revision !== lastRevision) {
      // Prototype upper bound until stable feature deltas exist: resend retained sources on a terrain revision.
      fogParamBytes += fogSetup;
      smokeParamBytes += smokeSetup;
      revisionResets++;
    }
    lastRevision = frame.revision;
    assert.equal(frame.views.length, 7, 'all seven render moments');
    const stance = frame.player && frame.men[frame.player - 1] ? frame.men[frame.player - 1][3] : 'stand';
    const eye = stance === 'prone' ? 0.5 : stance === 'crouch' ? 1.2 : 1.75;
    const eyes = [];
    for (const moment of frame.views) {
      const sent = moment.f;
      fogBytes += bytes(sent);
      const target = sent === 1 ? fogBefore : sent;
      const patch = fogPatch(fogBefore, target);
      assert.deepEqual(fogApply(fogBefore, patch), target, `${scenario} fog sample ${fogSamples}`);
      fogDeltaBytes += bytes(patch);
      if (Array.isArray(patch) && patch[0] === 1) fogFull++;
      if (Array.isArray(patch) && patch[0] === 2) fogSparse++;
      fogBefore = target;
      fogSamples++;
      // Source-retained estimate: presentation owns static casters and BraidFog; each moment sends its exact eye,
      // eye height and dug-in result. Reach is retained with the view. Damage revision is once per tick below.
      eyes.push(moment.c ? [moment.c[0], moment.c[1], eye, target && target.d ? target.d : null] : null);
    }
    fogParamBytes += bytes([frame.revision, eyes]);

    const fx = frame.fx || {};
    const sentX = Object.prototype.hasOwnProperty.call(fx, 'x') ? fx.x : undefined;
    xBytes += sentX === undefined ? 0 : bytes(sentX);
    const targetX = sentX !== undefined ? sentX : fx.sm && fx.sm.x ? xBefore : [];
    const patchX = layerPatch(xBefore, targetX);
    assert.deepEqual(layerApply(xBefore, patchX), targetX, `${scenario} fx.x tick ${i}`);
    xDeltaBytes += bytes(patchX);
    if (Array.isArray(patchX) && patchX[0] === 1) xFull++;
    if (Array.isArray(patchX) && patchX[0] === 2) xSparse++;
    xBefore = targetX;
    xSamples++;
    // Conservative smoke parameter packet. `time` and revision already exist in the frame, so an integrated
    // protocol would usually send only collapsed-emitter deltas; this counts them again rather than hiding cost.
    smokeParamBytes += bytes([frame.time, frame.revision, []]);
  }
  const kb = n => n / 1024,
    per = (n, count) => kb(n / Math.max(1, count));
  return {
    scenario,
    start: START,
    ticks: TICKS,
    revisionResets,
    fog: {
      current: per(fogBytes, TICKS),
      losslessDelta: per(fogDeltaBytes, TICKS),
      sourceDynamic: per(fogParamBytes, TICKS),
      setup: kb(fogSetup),
      amortizedSample: per(fogParamBytes + fogSetup, TICKS),
      full: fogFull,
      sparse: fogSparse,
      samples: fogSamples
    },
    smoke: {
      currentX: per(xBytes, TICKS),
      losslessDeltaX: per(xDeltaBytes, TICKS),
      sourceDynamic: per(smokeParamBytes, TICKS),
      setup: kb(smokeSetup),
      amortizedSample: per(smokeParamBytes + smokeSetup, TICKS),
      emitters: setup.smoke.length,
      full: xFull,
      sparse: xSparse,
      samples: xSamples
    }
  };
}

const results = scenarios.map(run);
console.log(
  '| scenario | current fog KB/tick | exact array delta | retained-source dynamic | fog setup KB | current fx.x KB/tick | exact x delta | smoke params | smoke setup KB |'
);
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of results)
  console.log(
    `| ${r.scenario} | ${r.fog.current.toFixed(1)} | ${r.fog.losslessDelta.toFixed(1)} | ${r.fog.sourceDynamic.toFixed(2)} | ${r.fog.setup.toFixed(1)} | ` +
      `${r.smoke.currentX.toFixed(1)} | ${r.smoke.losslessDeltaX.toFixed(1)} | ${r.smoke.sourceDynamic.toFixed(2)} | ${r.smoke.setup.toFixed(1)} |`
  );
for (const r of results) {
  console.log(
    `${r.scenario}${r.start ? '@' + r.start : ''}: fog exact patches full ${r.fog.full}, sparse ${r.fog.sparse} of ${r.fog.samples}; ` +
      `fx.x full ${r.smoke.full}, sparse ${r.smoke.sparse} of ${r.smoke.samples}; ` +
      `${r.smoke.emitters} retained smoke emitters, ${r.revisionResets} damage-revision resets. Setup amortized over this ${r.ticks / 10}s sample: ` +
      `fog ${r.fog.amortizedSample.toFixed(2)}, smoke ${r.smoke.amortizedSample.toFixed(2)} KB/tick.`
  );
}
console.log(
  '\nInterpretation: exact sparse deltas are a valid lossless fallback only when the table says they win. The retained-source columns are a wire-size estimate, not a renderer: they require a presentation-side exact BraidFog implementation and parametric smoke, damage-revision deltas, battle reset, and Sonnet mask/screen parity before any runtime proposal.'
);
