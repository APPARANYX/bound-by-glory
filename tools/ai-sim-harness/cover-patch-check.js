#!/usr/bin/env node
'use strict';
/* TEST-ONLY PILOT, never merged (#976): ?coverPatch=1 places one fixed patch of low and medium cover on the German
   road-7 approach to obj-7 of us-defend seed '12' at page defaults (the 5 km front-lines map). Real scenario and terrain
   scatter without WebGL, then the patch's slots through the real cover owner (module 19), then the cover-patch probe on
   a stub world. Fails on main, which has no patch. */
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
/* The page's scatter call for a scenario (battle/town-objectives.js scatterNatural), at page defaults. */
function world(seed, query) {
  const root = {
    BABYLON: stub(),
    GTLog() {},
    location: { search: '?seed=' + seed + '&pinSeed=1&defender=us' + (query || '') }
  };
  root.window = root;
  for (const f of [
    'battle/core-runtime.js',
    'battle/obstacle-field.js',
    'battle/terrain-features.js',
    'battle/scenario-generator.js'
  ])
    load(root, f);
  const sc = root.BattleScenarioGenerator.activate(seed);
  const field = root.BattleTerrainFeatures.scatter({ metadata: { battleScenario: sc } }, () => 0, {
    seed: root.BattleScenarioGenerator.hashSeed(sc.seed + '|terrain-clutter'),
    fieldW: sc.map.width,
    fieldD: sc.map.depth,
    keepoutZ: sc.map.depth * 0.44,
    clumpCount: 180,
    lowCoverCount: 580,
    hedgeRowGap: 700,
    hedgeColGap: 950
  });
  return { root, sc, field, T: root.BattleTerrainFeatures };
}
const sig = list =>
  crypto
    .createHash('sha256')
    .update(
      JSON.stringify(
        list.map(o => [
          o.id,
          o.type,
          o.shape,
          o.x,
          o.z,
          o.radius,
          o.hx,
          o.hz,
          o.cover,
          o.height,
          o.physicalId
        ])
      )
    )
    .digest('hex');

const off = world('12'),
  on = world('12', '&coverPatch=1'),
  rep = on.T.coverPatch(),
  plan = rep && rep.plan;

test('seed 12 at defaults is the pilot map; off, nothing is placed and nothing is reported', () => {
  assert.equal(off.sc.id, 'strategic-lines-23a5fa5b');
  assert.equal(off.sc.map.width, 5000, 'the 5 km front-lines map the census played');
  assert.equal(off.T.coverPatch(), null, 'off: no report');
  assert.ok(off.T.coverPatchPlan(off.sc), 'the plan is a pure function of the scenario in both arms');
});

test('on: twelve items, six walls and six shell holes, all placed, appended after the unchanged field', () => {
  assert.ok(plan, 'on: a plan for this map');
  assert.equal(rep.placed.length, 12);
  assert.deepEqual(rep.omitted, []);
  assert.equal(rep.placed.filter(p => p.kind === 'wall').length, 6);
  assert.equal(rep.placed.filter(p => p.kind === 'crater').length, 6);
  const o = off.field.obstacles,
    a = on.field.obstacles,
    po = o.__physicalFootprints,
    pa = a.__physicalFootprints;
  assert.equal(sig(a.slice(0, o.length)), sig(o), 'every earlier tactical volume is unchanged');
  assert.equal(sig(pa.slice(0, po.length)), sig(po), 'every earlier physical footprint is unchanged');
  assert.equal(pa.length - po.length, 12, 'one physical footprint per item');
  assert.equal(a.length - o.length, 18, 'two tactical records per wall, one per hole');
  for (const t of a.slice(o.length)) {
    assert.ok(t.height >= 0.5 && t.cover <= 0.88, 'cover-eligible: ' + t.physicalId);
    assert.ok(t.type === 'wall' || t.type === 'crater', 'no hedge');
  }
});

test('each item sits on road-7, 140-185 m from obj-7, and keeps the #414 passage, the roads and the buildings', () => {
  const o7 = off.sc.objectives.find(x => x.id === 'strategic-obj-7');
  assert.equal(plan.roadId, 'strategic-road-7');
  const others = off.field.obstacles.__physicalFootprints,
    patchFps = on.field.obstacles.__physicalFootprints.slice(others.length);
  for (const p of rep.placed) {
    const dx = p.x - o7.x,
      dz = p.z - o7.z,
      along = dx * plan.axis.x + dz * plan.axis.z,
      lat = dx * plan.normal.x + dz * plan.normal.z;
    assert.ok(Math.abs(along - p.d) < 1e-6 && Math.abs(lat - p.lat) < 1e-6, p.id + ' on its station');
    assert.ok(along > 140 - 1e-6 && along < 185 + 1e-6 && Math.abs(lat) < 22 + 1e-6, p.id + ' in the band');
  }
  for (const fp of patchFps) {
    const cand =
      fp.shape === 'obb'
        ? on.T.rectFootprint(fp.x, fp.z, fp.hx, fp.hz, Math.atan2(-fp.uz, fp.ux))
        : { shape: 'circle', x: fp.x, z: fp.z, radius: fp.radius, placementRadius: fp.placementRadius };
    assert.ok(on.T.placementClear(others, cand, 1.6), fp.id + ': 1.6 m passage from every other footprint');
    assert.ok(on.T.roadClear(off.sc.roads, cand, 1.1), fp.id + ': clear of every road');
    const rest = patchFps.filter(q => q !== fp);
    assert.ok(on.T.placementClear(rest, cand, 1.6), fp.id + ': 1.6 m passage from the other patch items');
  }
  assert.equal(
    off.sc.buildings.filter(b => Math.hypot(b.x - o7.x, b.z - o7.z) < 400).length,
    0,
    'no building near the approach'
  );
});

test('on any other map the plan is empty and the field is the off field', () => {
  const o11 = world('11'),
    a11 = world('11', '&coverPatch=1');
  assert.equal(a11.T.coverPatchPlan(a11.sc), null);
  assert.deepEqual(a11.T.coverPatch().placed, []);
  assert.equal(sig(a11.field.obstacles), sig(o11.field.obstacles));
  assert.equal(sig(a11.field.obstacles.__physicalFootprints), sig(o11.field.obstacles.__physicalFootprints));
});

test('the patch gives usable cover slots against obj-7 where the off field gives none', () => {
  const at = (d, lat) => ({
      x: plan.origin.x + plan.axis.x * d + plan.normal.x * lat,
      z: plan.origin.z + plan.axis.z * d + plan.normal.z * lat
    }),
    centre = at(162, -6);
  function slots(field) {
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
      F = on.root.BattleObstacleField,
      tac = field.obstacles.filter(t => F.horizontalDistance(t, centre.x, centre.z) <= 90),
      ids = new Set(tac.map(t => t.physicalId)),
      phys = field.obstacles.__physicalFootprints.filter(p => ids.has(p.id));
    b.obstacles = tac;
    b.obstacles.__physicalFootprints = phys;
    b.obstacles.__physicalVersion = 1;
    const scenario = { buildings: [] };
    b.scene = { metadata: { battleScenario: scenario } };
    r.BattleNavigation.installScenario(scenario);
    const ge = H.addSquad(r, b, {
        id: 'ge-0',
        faction: 'ge',
        ...at(178, 0),
        objective: plan.origin,
        composition: ['rifleman']
      }),
      us = H.addSquad(r, b, {
        id: 'us-0',
        faction: 'us',
        ...plan.origin,
        objective: plan.origin,
        composition: ['rifleman']
      }),
      man = ge.members[0],
      foe = us.members[0];
    const snap = r.BattleCoverPositions.snapshot(b),
      per = {};
    for (const s of snap) {
      const t = tac[+String(s.id).split(':')[1]];
      if (t && String(t.physicalId).startsWith('patch-')) per[t.physicalId] = (per[t.physicalId] || 0) + 1;
    }
    const out = { per, from: {} };
    for (const [d, lat] of [
      [192, 0],
      [178, 0],
      [163, -16],
      [148, 5]
    ]) {
      const p = at(d, lat);
      man.root.position.x = p.x;
      man.root.position.z = p.z;
      const c = r.BattleCoverPositions.candidates(man, b, foe, 26) || [];
      out.from[d + '/' + lat] = {
        n: c.length,
        items: new Set(
          c.map(s => s.obstacle && s.obstacle.physicalId).filter(x => String(x).startsWith('patch-'))
        ).size,
        nearest: c.length ? Math.min(...c.map(s => s.distance)) : null
      };
    }
    return out;
  }
  const o = slots(off.field),
    a = slots(on.field);
  assert.deepEqual(o.per, {}, 'off: no patch slots');
  assert.equal(Object.keys(a.per).length, 12, 'on: every item has raw slots');
  assert.ok(
    Object.values(a.per).every(k => k >= 4),
    'on: at least 4 raw slots per item ' + JSON.stringify(a.per)
  );
  for (const [k, v] of Object.entries(a.from)) {
    assert.equal(o.from[k].n, 0, `off: no usable slot within 26 m of ${k}`);
    assert.ok(v.items >= 3 && v.nearest <= 16, `on: usable patch slots from ${k}: ${JSON.stringify(v)}`);
  }
  console.log('  raw patch slots ' + JSON.stringify(a.per) + '; usable from ' + JSON.stringify(a.from));
});

test('the cover-patch probe counts the zone in both arms and patch slots only where placed', () => {
  const PROBE = fs.readFileSync(path.join(REPO, 'scripts/probes/cover-patch.js'), 'utf8');
  function run(report) {
    const item = plan.items[0],
      inZone = { id: 1, faction: 'ge', dead: false, root: { position: { x: item.x + 3, z: item.z } } },
      outside = { id: 2, faction: 'ge', dead: false, root: { position: { x: item.x + 60, z: item.z } } },
      inCoverAt = { x: item.x + 3, z: item.z },
      root = {
        BattleModules: { unitsFor: s => s.men },
        BattleObstacleField: {
          coverPotentialAt: (o, x, z) => (Math.hypot(x - inCoverAt.x, z - inCoverAt.z) < 0.1 ? 0.5 : 1)
        },
        BattleTerrainFeatures: { coverPatchPlan: on.T.coverPatchPlan, coverPatch: () => report },
        BattleCoverPositions: {
          snapshot: () => [
            { x: item.x + 1, z: item.z, status: 'occupied', faction: 'ge', soldierId: 1 },
            { x: item.x - 1, z: item.z, status: 'free' },
            { x: item.x + 40, z: item.z, status: 'reserved', faction: 'us', soldierId: 9 }
          ]
        }
      },
      sim = { men: [inZone, outside], obstacles: [], scene: { metadata: { battleScenario: on.sc } } };
    new Function('window', PROBE)(root);
    const P = root.BattleProbes['cover-patch'];
    P.start(sim);
    for (let t = 0; t < 5; t++) P.sample(sim);
    return P.report(sim);
  }
  const a = run(rep),
    o = run(null);
  assert.equal(a.plan.items, 12);
  assert.equal(a.placed.placed, 12);
  assert.equal(a.rawPatchSlots, 2, 'two slots within 3 m of a placed item');
  assert.deepEqual(a.bySide.ge, {
    zoneSeconds: 5,
    zoneInCoverSeconds: 5,
    zoneMen: 1,
    slotReservedSeconds: 0,
    slotOccupiedSeconds: 5,
    slotMen: 1
  });
  assert.equal(o.placed, null, 'off: no placement report');
  assert.equal(o.rawPatchSlots, null, 'off: no patch slots counted');
  assert.equal(o.bySide.ge.zoneSeconds, 5, 'off: the same zone is counted');
  assert.equal(o.bySide.ge.slotOccupiedSeconds, 0);
});

console.log(
  'cover-patch-check: ' +
    n +
    ' passed; placed ' +
    JSON.stringify(rep.placed.map(p => [p.id, p.kind, +p.x.toFixed(1), +p.z.toFixed(1)]))
);
