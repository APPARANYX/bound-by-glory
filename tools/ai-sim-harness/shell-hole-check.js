#!/usr/bin/env node
'use strict';
/* #879 item 3b (?shellHoles=0 off): terrain scatter places shell holes, low earth rims, in open ground through the
   #414 passage gap, from their own RNG stream. Real shipping seeds, terrain scatter and the prepared-defense planner,
   without WebGL; then one hole's cover slots and sight through the real cover owner (module 19). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const REPO = path.resolve(__dirname, '../..');

let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
function stub() {
  const props = new Map();
  return new Proxy(function () {}, {
    get(t, key) {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then') return undefined;
      if (!props.has(key)) props.set(key, stub());
      return props.get(key);
    },
    set(t, key, value) {
      props.set(key, value);
      return true;
    },
    apply() {
      return stub();
    },
    construct() {
      return stub();
    }
  });
}
function load(root, filename) {
  new Function(
    'window',
    'globalThis',
    'BABYLON',
    'console',
    'location',
    fs.readFileSync(path.join(REPO, filename), 'utf8')
  )(root, root, root.BABYLON, { log() {}, warn() {} }, root.location);
}
const heightAt = (x, z) => Math.sin(x * 0.013) * 1.7 + Math.cos(z * 0.011) * 1.3;
function world(seed, defender, search) {
  const root = { BABYLON: stub(), GTLog() {}, location: { search: search || '' } };
  root.window = root;
  for (const f of [
    'battle/core-runtime.js',
    'battle/obstacle-field.js',
    'battle/terrain-features.js',
    'battle/scenario-generator.js',
    'battle/modules/00-battle-sides.js',
    'battle/modules/00-defense-plan.js'
  ])
    load(root, f);
  const scenario = root.BattleScenarioGenerator.activate(seed);
  const field = root.BattleTerrainFeatures.scatter({ metadata: { battleScenario: scenario } }, heightAt, {
    seed: root.BattleScenarioGenerator.hashSeed(seed + '|terrain-clutter'),
    fieldW: 2000,
    fieldD: 1200,
    keepoutZ: 528
  });
  const sides = root.BattleSides.build(scenario, { defender: defender });
  const plan = root.BattleDefensePlan.build(scenario, sides, { heightAt, obstacles: field.obstacles });
  return { root, scenario, field, plan, T: root.BattleTerrainFeatures };
}
const SEEDS = [
  ['standard-benchmark-meeting-s1-b0001-0001', null],
  ['standard-benchmark-us-defend-s1-b0002-0001', 'us'],
  ['standard-benchmark-ge-defend-s1-b0003-0001', 'ge']
];
const holesOf = w => w.field.obstacles.__physicalFootprints.filter(p => p.type === 'crater');
function keepouts(objectives) {
  const out = [];
  for (const o of objectives) {
    out.push({ shape: 'circle', x: o.x, z: o.z, radius: 3 });
    const boundary = Math.max(7, (+o.radius || 20) * 0.9);
    for (let cl = 0; cl < 6; cl++)
      for (let j = -1; j <= 1; j++) {
        const a = Math.PI / 6 + (cl * Math.PI) / 3 + (j * 1.55) / boundary;
        out.push({
          shape: 'circle',
          x: o.x + Math.cos(a) * boundary,
          z: o.z + Math.sin(a) * boundary,
          radius: 1.45
        });
      }
  }
  return out;
}
/* Physical and tactical layout, for same-seed hashes. */
function signature(w) {
  const phys = w.field.obstacles.__physicalFootprints.map(p => [
    p.id,
    p.type,
    p.shape,
    +(+p.x).toFixed(4),
    +(+p.z).toFixed(4),
    +(+(p.radius || p.hx || 0)).toFixed(4)
  ]);
  const tac = w.field.obstacles.map(o => [
    o.type,
    +(+o.x).toFixed(4),
    +(+o.z).toFixed(4),
    o.cover,
    o.height,
    o.physicalId
  ]);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([phys, tac]))
    .digest('hex');
}

test('shell holes are placed on every map type (fails on main: none)', () => {
  for (const [seed, d] of SEEDS) {
    const holes = holesOf(world(seed, d, ''));
    assert.ok(holes.length >= 300, seed + ': ' + holes.length + ' holes on the 2 km field');
  }
});

test('every hole keeps the #414 passage from other footprints, roads, flag corridors and buildings', () => {
  for (const [seed, d] of SEEDS) {
    const w = world(seed, d, ''),
      { T, scenario } = w,
      phys = w.field.obstacles.__physicalFootprints,
      flags = keepouts(scenario.objectives || []);
    for (const h of holesOf(w)) {
      const c = { shape: 'circle', x: h.x, z: h.z, radius: h.radius, placementRadius: h.placementRadius };
      const others = phys.filter(p => p !== h);
      assert.ok(T.placementClear(others, c, 1.6), seed + ' ' + h.id + ' keeps 1.6 m from other footprints');
      assert.ok(T.roadClear(scenario.roads, c, 1.1), seed + ' ' + h.id + ' clear of roads');
      assert.ok(T.placementClear(flags, c, 0), seed + ' ' + h.id + ' clear of the flag corridors');
      for (const b of scenario.buildings || [])
        assert.ok(
          !T.footprintOverlap(T.rectFootprint(b.x, b.z, b.w / 2 + 2.2, b.d / 2 + 2.2, b.rot || 0), c, 0),
          seed + ' ' + h.id + ' outside the building keepout'
        );
    }
  }
});

test('each hole is published as low cover: physical circle and tactical record with its physicalId', () => {
  const w = world(SEEDS[1][0], SEEDS[1][1], ''),
    holes = holesOf(w);
  for (const h of holes.slice(0, 40)) {
    const tac = w.field.obstacles.filter(o => o.physicalId === h.id);
    assert.equal(tac.length, 1, h.id + ': one tactical record');
    assert.equal(tac[0].type, 'crater');
    assert.equal(tac[0].height, 0.55);
    assert.equal(tac[0].cover, 0.4);
    assert.ok(h.radius >= 1.1 && h.radius <= 1.6 && h.placementRadius === h.radius + 0.5);
  }
});

test('prepared works keep the passage from every hole on the defend seeds', () => {
  for (const [seed, d] of SEEDS.slice(1)) {
    const w = world(seed, d, ''),
      holes = holesOf(w);
    assert.ok(w.plan.works.length > 5, seed + ': a real plan');
    for (const work of w.plan.works)
      for (const s of work.obstacles)
        for (const h of holes)
          assert.ok(
            !w.T.footprintOverlap(
              { shape: 'circle', x: s.x, z: s.z, radius: s.radius },
              { shape: 'circle', x: h.x, z: h.z, radius: h.radius, placementRadius: h.placementRadius },
              1.6
            ),
            seed + ' ' + work.id + ' slab clear of ' + h.id
          );
  }
});

test('same seed, same holes; ?shellHoles=0 places none and leaves the rest of the scatter as it was', () => {
  for (const [seed, d] of SEEDS) {
    assert.equal(signature(world(seed, d, '')), signature(world(seed, d, '')), seed + ' replay');
    const on = world(seed, d, ''),
      off = world(seed, d, '?shellHoles=0');
    assert.equal(holesOf(off).length, 0, seed + ': none under the flag');
    const strip = w =>
      w.field.obstacles.__physicalFootprints
        .filter(p => p.type !== 'crater')
        .map(p => p.id + '|' + p.x + '|' + p.z);
    assert.deepEqual(strip(on), strip(off), seed + ': every other footprint unchanged');
  }
});

/* ?shellHoles=0 equals main 05dd6c44: the full physical and tactical layout on each seed. Produced from a 05dd6c44
   worktree; never regenerate it from a newer head. Later scatter changes are off too (#879 3g ?hedgeGaps=0). */
const MAIN = {
  'standard-benchmark-meeting-s1-b0001-0001':
    '6f3c37e63ad1dbaf5af66cabc730919fa33c2c17d37dced0f701a9a5d124c458',
  'standard-benchmark-us-defend-s1-b0002-0001':
    '9a6c49d23ebd6e12ac031bf33d5751217d370aee12f3cd8adb77937d76d41f1c',
  'standard-benchmark-ge-defend-s1-b0003-0001':
    '8606b6d74b0eb299d4c58f81aef496c3a7335316dd5e65152e76d7dd3e36ede9'
};
test('?shellHoles=0 equals main 05dd6c44 on every seed', () => {
  for (const [seed, d] of SEEDS) {
    const off = signature(world(seed, d, '?shellHoles=0&hedgeGaps=0'));
    if (process.env.PRINT_SHELL_HOLE_SNAPSHOT) console.log('SNAPSHOT ' + seed + ' ' + off);
    else assert.equal(off, MAIN[seed], seed + ' off equals main');
  }
});

/* One hole in open ground through the real cover owner: slots ring the rim, a prone man behind it is hidden from the
   threat, and a standing man there sees over it. */
test('a hole rings itself with usable cover slots; prone behind it is hidden, standing sees over', () => {
  H.resetIds();
  const r = H.bootstrap({ modules: false });
  r.BattleModules = { registerSystem() {}, unitsFor: b => b._roster.us.concat(b._roster.ge) };
  for (const f of [
    'battle/battle-navigation.js',
    'battle/movement-resolver.js',
    'battle/modules/39-navigation-physicality-debug.js',
    'battle/modules/52-survival-tactical-route.js'
  ])
    new Function('window', 'globalThis', 'console', fs.readFileSync(path.join(H.REPO, f), 'utf8'))(r, r, {
      log() {},
      warn() {}
    });
  const b = H.makeBattle(r),
    fp = { id: 'crater-1', type: 'crater', shape: 'circle', x: 0, z: 0, radius: 1.3, placementRadius: 1.8 },
    tac = { x: 0, z: 0, y: 0, radius: 1.5, cover: 0.4, height: 0.55, type: 'crater', physicalId: 'crater-1' };
  b.obstacles = [tac];
  b.obstacles.__physicalFootprints = [fp];
  b.obstacles.__physicalVersion = 1;
  const scenario = { buildings: [] };
  b.scene = { metadata: { battleScenario: scenario } };
  r.BattleNavigation.installScenario(scenario);
  const slots = r.BattleCoverPositions.snapshot(b).filter(s => String(s.id).startsWith('cover:0'));
  assert.ok(slots.length >= 4, 'slots around the rim: ' + slots.length);
  const F = r.BattleObstacleField,
    behind = { x: 0, z: -2.6 },
    threat = { x: 0, z: 40 };
  assert.ok(F.coverPotentialAt(b.obstacles, behind.x, behind.z) <= 0.88, 'a usable slot behind the rim');
  const ray = (y0, y1) =>
    F.sightBlocked(b.obstacles, { x: behind.x, z: behind.z, y: y0 }, { x: threat.x, z: threat.z, y: y1 });
  assert.equal(ray(F.EYE.prone, F.EYE.stand), true, 'prone behind the rim: hidden');
  assert.equal(ray(F.EYE.stand, F.EYE.stand), false, 'standing: sees over it');
});

console.log('shell-hole-check: ' + n + ' passed');
