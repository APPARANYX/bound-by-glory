#!/usr/bin/env node
// phone-perf fails a run it cannot judge (perf-summary.cjs blind). No browser.
const assert = require('node:assert/strict');
const { parse, blind } = require('./perf-summary.cjs');

assert.match(blind(parse('')), /0 PERF windows/);
assert.match(blind(parse('BRAID PERF FPS 30\n'.repeat(6))), /not found on any PERF line/);
assert.equal(blind({ windows: 5, missing: [] }), null);
console.log('phone-perf-check: ok');

// R4 synthetic data only. Never infer a frame distribution from rounded PERF windows.
const { assessCell } = require('./perf-summary.cjs');
const sha = 'a'.repeat(40);
const conditions = {
  physical: true,
  platform: 'iphone',
  hardware: 'sample phone',
  deviceId: 'fixture',
  os: 'sample OS',
  browser: 'Safari 27',
  viewport: '390x844',
  dpr: 3,
  power: 'standard',
  scenario: 'meeting',
  seed: 7,
  camera: 'traversal-v1',
  cache: 'cold',
  tick: 0.1,
  speed: 1,
  textureMode: 'astc4x4+png'
};
let id = 0;
function sample(actual, mem = false) {
  return {
    raw: 'sample-' + ++id,
    conditions: { ...conditions },
    graphics: {
      sha,
      actual,
      context: actual,
      standardTextures: true,
      engine: {
        sha,
        version: '1.14.2',
        variant: 'release',
        family: actual === 'webgpu' ? 'webgpu' : 'opengl',
        preset: actual === 'webgpu' ? 'dual' : 'webgl'
      },
      graphicsPreset: actual === 'webgpu' ? 'dual' : 'webgl',
      firstFrame: true,
      variant: 'release',
      textureMode: conditions.textureMode,
      scene: 'b'.repeat(64),
      textureSet: 'c'.repeat(64),
      wasm: (actual === 'webgpu' ? 'd' : 'e').repeat(64),
      observations: mem ? 'resources' : 'identity'
    },
    thermal: 'stable',
    visual: true,
    crash: false,
    ...(mem
      ? {
          durationS: 600,
          suspends: 3,
          restored: true,
          astcWrites: 501,
          png: 0,
          checkpoints: [1, 2, 3].map(() => ({
            state: 'active',
            liveBytes: 1024,
            peakBytes: 2048,
            residentTiles: 12,
            tileLimit: 64,
            cacheBytes: 100,
            cacheLimit: 160 * 1048576,
            uploads: 50,
            queueDepth: 0,
            pendingBytes: 0,
            losses: 0,
            recoveries: 0,
            handles: 5
          }))
        }
      : { warmupS: 10, startMs: 5200, battleS: 60, frameMs: Array(3600).fill(1000 / 60) })
  };
}
const gl = 'webgl2',
  gpu = 'webgpu';
function fixture() {
  return {
    conditions: { ...conditions },
    sha,
    safe: { raw: 'accepted', retained: 2048, peak: 4096 },
    controls: [sample(gl), sample(gl), sample(gl)],
    pairs: [
      [sample(gl), sample(gpu)],
      [sample(gpu), sample(gl)],
      [sample(gl), sample(gpu)]
    ],
    resources: [sample(gl, true), sample(gpu, true)]
  };
}
const result = assessCell(fixture(), sha);
assert.equal(result.decision, 'pass', JSON.stringify(result.reasons));
assert.ok(Math.abs(result.pairs[0].webgpu.fps - 60) < 0.001);
assert.ok(Math.abs(result.pairs[0].webgpu.slowest1Ms - 1000 / 60) < 0.001);
const desktop = fixture();
for (const run of [...desktop.controls, ...desktop.pairs.flat(), ...desktop.resources, desktop]) {
  Object.assign(run.conditions, {
    platform: 'desktop',
    hardware: 'sample desktop',
    browser: 'Chrome',
    cache: 'warm'
  });
  for (const s of run.checkpoints || []) Object.assign(s, { tileLimit: 112, cacheLimit: 400 * 1048576 });
}
assert.equal(assessCell(desktop, sha).decision, 'pass');
const invalid = [
  c => (c.conditions.physical = false),
  c => delete c.pairs[1][1].graphics.engine,
  c => (c.pairs[0][1].graphics.standardTextures = false),
  c => (c.pairs[0][1].graphics.context = 'webgl2'),
  c => c.pairs.pop(),
  c => c.pairs[1].reverse(),
  c => c.pairs[2].pop(),
  c => (c.pairs[0][0].graphics.sha = 'b'.repeat(40)),
  c => delete c.pairs[0][1].graphics.actual,
  c => (c.pairs[0][1].graphics.actual = gl),
  c => (c.pairs[0][0].graphics.scene = 'd'.repeat(64)),
  c => (c.pairs[0][0].graphics.wasm = 'd'.repeat(64)),
  c => c.pairs[0][1].frameMs.pop(),
  c => (c.pairs[0][0].warmupS = 9),
  c => (c.pairs[0][1].conditions.cache = 'warm'),
  c => (c.pairs[0][0].conditions.deviceId = 'other'),
  c => (c.pairs[1][1].raw = c.pairs[1][0].raw),
  c => c.controls.pop(),
  c => (c.controls[0].startMs *= 2),
  c => (c.pairs[1][0].startMs *= 2),
  c => (c.pairs[0][1].graphics.observations = 'resources'),
  c => (c.pairs[1][0].battleS = 40),
  c => (c.resources[1].durationS = 599),
  c => (c.resources[1].suspends = 2),
  c => (c.resources[0].checkpoints[1].liveBytes = null),
  c => delete c.safe,
  c => (c.resources[1].checkpoints[2].pendingBytes = 1),
  c => c.resources[0].checkpoints[2].handles++,
  c => (c.resources[1].checkpoints[2].peakBytes = 5000),
  c => c.resources[1].checkpoints[2].losses++,
  c => (c.pairs[0][0].crash = true),
  c => (c.pairs[1][1].visual = false),
  c => (c.pairs[0][1].thermal = 'throttled')
];
for (const mutate of invalid) {
  const c = fixture();
  mutate(c);
  assert.equal(assessCell(c, sha).decision, 'hold', String(mutate));
}
assert.equal(assessCell(fixture(), 'f'.repeat(40)).decision, 'hold');
console.log('R4 matched synthetic cell passed and ' + (invalid.length + 1) + ' unsafe cells held');
