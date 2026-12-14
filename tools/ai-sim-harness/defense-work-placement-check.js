#!/usr/bin/env node
'use strict';
/* #414 placement authority. Real shipping seeds + terrain scatter, the prepared-defense planner (00) and the runtime
   engineer's siting (21 via 00 siteWork), without WebGL. With the rule on (default) every slab and post of every
   work keeps #413's exact footprint rule against solid terrain cover, buildings, other works, roads and the flag
   corridors, with a 1.6 m passage (W3); the roadblock is exempt from road reservation and leaves a 2 m foot lane
   (W1). Fallback siting is deterministic (two fixed offset rings, then omit) and draws no RNG. ?workPlacement=0 is
   the old planner: it fails these assertions on real seeds and hashes equal to main. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const REPO = path.resolve(__dirname, '../..');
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
  const code = fs.readFileSync(path.join(REPO, filename), 'utf8');
  new Function('window', 'globalThis', 'BABYLON', 'console', 'location', code)(
    root,
    root,
    root.BABYLON,
    { log() {}, warn() {} },
    root.location
  );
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
  /* Module 21 for its garrison fallback reader: no battle runs here, so its system registry is a stub. */
  root.BattleModules = root.BattleModules || { registerSystem() {} };
  root.SquadAI = root.SquadAI || { ROLES: {}, COMPOSITION: [] };
  load(root, 'battle/modules/21-defender-engineers.js');
  const scenario = root.BattleScenarioGenerator.activate(seed);
  const field = root.BattleTerrainFeatures.scatter({ metadata: { battleScenario: scenario } }, heightAt, {
    seed: root.BattleScenarioGenerator.hashSeed(seed + '|terrain-clutter'),
    fieldW: 2000,
    fieldD: 1200,
    keepoutZ: 528
  });
  const sides = root.BattleSides.build(scenario, { defender: defender });
  const plan = root.BattleDefensePlan.build(scenario, sides, { heightAt, obstacles: field.obstacles });
  return { root, scenario, field, sides, plan, T: root.BattleTerrainFeatures, DP: root.BattleDefensePlan };
}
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
const circle = (o, r) => ({ shape: 'circle', x: o.x, z: o.z, radius: r == null ? o.radius : r });
/* Every violation of the #414 contract in a plan, as strings. Independent of the module's own predicate. */
function violations(w) {
  const { T, scenario, plan } = w,
    phys = w.field.obstacles.__physicalFootprints,
    bs = (scenario.buildings || []).map(b => T.rectFootprint(b.x, b.z, b.w / 2, b.d / 2, b.rot || 0)),
    flags = keepouts(scenario.objectives || []),
    out = [];
  const solid = (c, gap, own) => {
    if (!T.placementClear(phys, c, gap)) return 'cover';
    if (bs.some(b => T.footprintOverlap(c, b, gap))) return 'building';
    for (const o of plan.works)
      if (o.id !== own && o.obstacles.some(s => T.footprintOverlap(c, circle(s), gap))) return 'work';
    return null;
  };
  for (const work of plan.works) {
    const road = work.type === 'roadblock';
    for (const s of work.obstacles) {
      const c = circle(s),
        why = solid(c, 1.6, work.id); // the passage applies to the roadblock too (Kiro #918)
      if (why) out.push(work.id + ' ' + work.type + ' slab ' + why);
      if (!road && !T.roadClear(scenario.roads, c, 1.1)) out.push(work.id + ' ' + work.type + ' slab road');
      if (!T.placementClear(flags, c, 0)) out.push(work.id + ' ' + work.type + ' slab flag');
    }
    for (const p of work.posts) {
      const why = solid(circle(p, 0.45), 0, work.id);
      if (why) out.push(work.id + ' post ' + why);
    }
    if (road) {
      if (!work.lane) out.push(work.id + ' roadblock has no foot lane');
      else {
        const why = solid(circle(work.lane, 1), 0, work.id);
        if (why) out.push(work.id + ' roadblock lane ' + why);
      }
    }
  }
  return out;
}
function signature(plan) {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify(
        plan.works.map(w => [
          w.id,
          w.type,
          w.x,
          w.z,
          +(w.ang || 0).toFixed(5),
          w.len || null,
          w.obstacles.map(o => [+o.x.toFixed(4), +o.z.toFixed(4), o.radius]),
          w.posts.map(p => [p.id, p.x, p.z])
        ])
      ) +
        '|' +
        plan.stats.omitted
    )
    .digest('hex');
}
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

const DEFEND = [
  ['standard-benchmark-us-defend-s1-b0002-0001', 'us'],
  ['standard-benchmark-ge-defend-s1-b0003-0001', 'ge'],
  ['default', 'ge'],
  ['default', 'us']
];

test('the old planner (?workPlacement=0) places works on roads on real seeds (negative control)', () => {
  let total = 0;
  for (const [seed, d] of DEFEND) total += violations(world(seed, d, '?workPlacement=0')).length;
  assert.ok(total > 0, 'the old planner breaks the contract somewhere');
});

test('every slab, post and roadblock lane is legal on every defend seed', () => {
  for (const [seed, d] of DEFEND) {
    const w = world(seed, d, '');
    assert.equal(w.DP.workPlacement(), true, 'fixture: the rule is on');
    assert.ok(w.plan.works.length > 5, seed + ' ' + d + ': a real plan');
    assert.deepEqual(violations(w), [], seed + ' ' + d);
  }
});

test('the plan keeps its works (relocated, not dropped) and reports its diagnostics', () => {
  for (const [seed, d] of DEFEND) {
    const off = world(seed, d, '?workPlacement=0').plan,
      on = world(seed, d, '').plan,
      st = on.stats.placement;
    assert.ok(st && st.rejected && st.omitted && st.relocated >= 0, 'placement stats present');
    assert.ok(on.works.length >= off.works.length - 1, seed + ' ' + d + ': at most one work omitted');
    assert.equal(off.stats.placement, undefined, '?workPlacement=0 reports no placement stats');
  }
});

test('the roadblock stays across its road and leaves a 2 m lane past its open end (W1)', () => {
  let seen = 0;
  const segDist = (p, r) => {
    const vx = r.bx - r.ax,
      vz = r.bz - r.az,
      l2 = vx * vx + vz * vz || 1,
      t = Math.max(0, Math.min(1, ((p.x - r.ax) * vx + (p.z - r.az) * vz) / l2));
    return Math.hypot(p.x - (r.ax + vx * t), p.z - (r.az + vz * t));
  };
  for (const [seed, d] of DEFEND) {
    const w = world(seed, d, '');
    for (const rb of w.plan.works.filter(x => x.type === 'roadblock')) {
      seen++;
      const near = Math.min(...w.scenario.roads.map(r => segDist(rb, r)));
      assert.ok(near <= 1.25, rb.id + ' sits across a road (' + near.toFixed(2) + ' m off its centreline)');
      const across = { x: Math.sin(rb.ang), z: Math.cos(rb.ang) },
        along = o => (o.x - rb.x) * across.x + (o.z - rb.z) * across.z,
        reach = Math.max(...rb.obstacles.map(along)) + 1.35;
      assert.ok(rb.lane, rb.id + ' names its lane');
      assert.ok(along(rb.lane) - reach >= 1 - 1e-6, rb.id + ' lane is at least 2 m wide past the open end');
    }
  }
  assert.ok(seen > 0, 'fixture: the seeds place roadblocks');
});

test('the same seed gives the same plan; fallback siting draws no RNG', () => {
  for (const [seed, d] of DEFEND.slice(0, 2)) {
    assert.equal(signature(world(seed, d, '').plan), signature(world(seed, d, '').plan), seed + ' replay');
  }
});

test('a runtime engineer work on a road is relocated to a legal site or omitted, never built illegally', () => {
  const w = world('standard-benchmark-us-defend-s1-b0002-0001', 'us', ''),
    road = w.scenario.roads[0],
    ctx = {
      scenario: w.scenario,
      buildings: w.scenario.buildings,
      obstacles: w.field.obstacles,
      heightAt,
      frameFor: p => w.root.BattleSides.tacticalFrame(w.sides, p),
      placement: { rejected: {}, relocated: 0, omitted: {}, postsDropped: 0 }
    };
  const work = {
    id: 'eng-us-test-1',
    type: 'sandbags',
    x: (road.ax + road.bx) / 2,
    z: (road.az + road.bz) / 2,
    ang: 0,
    len: 6,
    objectiveId: 'x',
    sectorId: 'x'
  };
  const got = w.DP.siteWork(ctx, work, w.plan.works);
  assert.ok(ctx.placement.rejected.road > 0, 'the road site was rejected');
  if (got) {
    w.plan.works.push(got);
    assert.deepEqual(violations(w), [], 'the relocated work is legal');
    assert.equal(ctx.placement.relocated, 1);
  } else assert.equal(ctx.placement.omitted.sandbags, 1);
});

/* Kiro #918: a garrison fallback position with no free point near it is dropped (and counted), not kept. */
test('a garrison fallback post with no free point is dropped and counted; one with room is moved clear', () => {
  const w = world('standard-benchmark-us-defend-s1-b0002-0001', 'us', ''),
    post = { x: w.scenario.objectives[0].x, z: w.scenario.objectives[0].z, yaw: 0 },
    blocked = [];
  blocked.__physicalFootprints = [{ shape: 'circle', x: post.x, z: post.z, radius: 60 }];
  const sim = { scene: { metadata: { battleScenario: w.scenario } }, obstacles: blocked, _defensePlans: {} },
    plan = { stats: { placement: { rejected: {}, relocated: 0, omitted: {}, postsDropped: 0 } } };
  assert.equal(
    w.root.BattleDefenseWorks.fallbackPost(sim, Object.assign({}, post), plan),
    null,
    'no free point'
  );
  assert.equal(plan.stats.placement.postsDropped, 1, 'counted as dropped');
  const roomy = [];
  roomy.__physicalFootprints = [{ shape: 'circle', x: post.x, z: post.z, radius: 2 }];
  const moved = w.root.BattleDefenseWorks.fallbackPost(
    { scene: sim.scene, obstacles: roomy, _defensePlans: {} },
    Object.assign({}, post),
    plan
  );
  assert.ok(moved && Math.hypot(moved.x - post.x, moved.z - post.z) > 2, 'moved to a free offset');
  assert.equal(plan.stats.placement.postsDropped, 1);
});

test('a meeting battle builds no plan under either arm (control)', () => {
  for (const q of ['', '?workPlacement=0']) {
    const w = world('standard-benchmark-meeting-s1-b0001-0001', null, q);
    assert.equal(w.plan.works.length, 0);
  }
});

/* ?workPlacement=0 equals main 1c57eb04 on every defend seed: work ids, types, sites, slabs and posts, and the
   omitted count. Produced from a 1c57eb04 worktree; never regenerate it from a newer head. */
const MAIN = {
  'standard-benchmark-us-defend-s1-b0002-0001|us':
    'dfcecb6d0e1c2f5a7d1ed90b6dc25fd546489fd7502bb074b4497516282f62fc',
  'standard-benchmark-ge-defend-s1-b0003-0001|ge':
    '99c20268634d3ca1eb027c43d930dca7a4a15840c08cdc64c95763e86ea95012',
  'default|ge': 'ac1418442c3d954a2f5062b7d72333246f58443d6f69ee28a49e4ca5d83600ea',
  'default|us': 'ef5779736f8ba26cf73b4fd81b13906d138a44f8ac2a5bd6089e8e01a63c641a'
};
test('?workPlacement=0 equals main 1c57eb04 on every defend seed', () => {
  for (const [seed, d] of DEFEND) {
    /* #879 3b: the snapshot predates shell holes, which the planner avoids, so they go off too. */
    const off = signature(world(seed, d, '?workPlacement=0&shellHoles=0').plan);
    if (process.env.PRINT_WORK_PLACEMENT_SNAPSHOT) console.log('SNAPSHOT ' + seed + '|' + d + ' ' + off);
    else assert.equal(off, MAIN[seed + '|' + d], seed + ' ' + d + ' off equals main');
  }
});

console.log('defense-work-placement-check: ' + n + ' passed');
