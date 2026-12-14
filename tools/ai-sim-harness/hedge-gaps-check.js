#!/usr/bin/env node
'use strict';
/* #879 3g (?hedgeGaps=0 off): hedge firing gaps. A man behind a tall hedge (2.8-4.57 m, 2.2 m thick) can never see over
   it standing (eye 1.55 m), so hedge slots were shelter only (#937, #879 3f census). Along each run one render chunk in
   every HEDGE_GAP_EVERY is cut down to the earth bank; the 08 coalescer keeps the run one prism and records each gap
   as a notch, and the obstacle field's prism test uses the bank's top there. Sight and rounds pass over it standing, a
   prone man stays hidden, movement and the footprint stay the whole run, and module 19 puts a slot behind each gap.
   Real shipping seeds, terrain scatter and the coalescer, without WebGL; then one notched hedge through the real
   cover owner. */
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
function world(seed, search) {
  const root = { BABYLON: stub(), GTLog() {}, location: { search: search || '' } };
  root.window = root;
  for (const f of [
    'battle/core-runtime.js',
    'battle/obstacle-field.js',
    'battle/terrain-features.js',
    'battle/modules/08-m3c-hedge-volume-coalescer.js',
    'battle/scenario-generator.js'
  ])
    load(root, f);
  const scenario = root.BattleScenarioGenerator.activate(seed);
  const field = root.BattleTerrainFeatures.scatter({ metadata: { battleScenario: scenario } }, heightAt, {
    seed: root.BattleScenarioGenerator.hashSeed(seed + '|terrain-clutter'),
    fieldW: 2000,
    fieldD: 1200,
    keepoutZ: 528
  });
  return { root, field, F: root.BattleObstacleField };
}
const SEEDS = [
  'standard-benchmark-meeting-s1-b0001-0001',
  'standard-benchmark-us-defend-s1-b0002-0001',
  'standard-benchmark-ge-defend-s1-b0003-0001'
];
const hedgesOf = w => w.field.obstacles.__physicalFootprints.filter(p => p.type === 'hedge');
/* Physical and tactical layout, notches included, for same-seed hashes. */
function signature(w) {
  const phys = w.field.obstacles.__physicalFootprints.map(p => [
    p.id,
    p.type,
    p.shape,
    +(+p.x).toFixed(4),
    +(+p.z).toFixed(4),
    +(+(p.radius || p.hx || 0)).toFixed(4),
    p.height
  ]);
  const tac = w.field.obstacles.map(o => [
    o.type,
    +(+o.x).toFixed(4),
    +(+o.z).toFixed(4),
    o.cover,
    o.height,
    o.physicalId,
    JSON.stringify(o.notches || null)
  ]);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([phys, tac]))
    .digest('hex');
}
/* The point `side` (+1/-1 along v) `depth` m from the centreline at `along` on hedge p, and its ground. */
function at(p, along, depth) {
  const x = p.x + p.ux * along + p.vx * depth,
    z = p.z + p.uz * along + p.vz * depth;
  return { x, z, g: heightAt(x, z) };
}

test('every map type gets gaps; the coalescer keeps one prism per run (fails on main: no notches)', () => {
  for (const seed of SEEDS) {
    const on = hedgesOf(world(seed, '')),
      off = hedgesOf(world(seed, '?hedgeGaps=0')),
      notches = on.reduce((a, p) => a + (p.notches || []).length, 0);
    assert.equal(on.length, off.length, seed + ': as many hedge volumes as without gaps');
    assert.ok(notches >= 200, seed + ': ' + notches + ' gaps');
  }
});

test('a gap is a bank-high notch inside its run, never at a run end', () => {
  const w = world(SEEDS[1], '');
  for (const p of hedgesOf(w))
    for (const g of p.notches || []) {
      assert.ok(g.u1 > g.u0 + 1.5 && g.u1 - g.u0 < 3.2, p.id + ': a chunk long (' + (g.u1 - g.u0) + ')');
      assert.ok(g.u0 > -p.hx + 1.5 && g.u1 < p.hx - 1.5, p.id + ': inside the run');
      for (const top of [g.top0, g.top1])
        assert.ok(top >= 1.2 && top <= 1.5, p.id + ': the bank top above the base (' + top + ')');
    }
});

test('over a gap a standing man sees and shoots; prone he is hidden; the growth beside it still blinds', () => {
  const w = world(SEEDS[0], ''),
    F = w.F,
    obs = w.field.obstacles;
  let tried = 0,
    sees = 0,
    shoots = 0,
    hidden = 0,
    beside = 0,
    blinded = 0;
  for (const p of hedgesOf(w)) {
    for (const g of p.notches || []) {
      const mid = (g.u0 + g.u1) / 2,
        me = at(p, mid, 2.3),
        foe = at(p, mid, -40),
        ray = (e0, e1, from, to) => [
          { x: from.x, z: from.z, y: from.g + e0 },
          { x: to.x, z: to.z, y: to.g + e1 }
        ],
        stand = ray(F.EYE.stand, F.EYE.stand, me, foe);
      /* Only lines nothing else crosses: drop the gap's own hedge from the list. */
      const others = obs.filter(o => o !== p);
      others.__physicalFootprints = obs.__physicalFootprints;
      others.__physicalVersion = obs.__physicalVersion;
      if (F.sightBlocked(others, stand[0], stand[1])) continue;
      tried++;
      if (!F.sightBlocked(obs, stand[0], stand[1])) sees++;
      if (!F.sightBlocker(obs, stand[0], stand[1])) shoots++;
      if (F.sightBlocked(obs, ...ray(F.EYE.prone, F.EYE.stand, me, foe))) hidden++;
      const along = g.u1 + 3;
      if (along < p.hx - 1 && !(p.notches || []).some(m => along >= m.u0 - 1 && along <= m.u1 + 1)) {
        beside++;
        if (F.sightBlocked(obs, ...ray(F.EYE.stand, F.EYE.stand, at(p, along, 2.3), at(p, along, -40))))
          blinded++;
      }
      if (tried >= 80) break;
    }
    if (tried >= 80) break;
  }
  assert.ok(tried >= 60, 'fixture: ' + tried + ' clear lines');
  assert.equal(sees, tried, 'standing, he sees over every gap');
  assert.equal(shoots, tried, 'rounds pass the same line (sightBlocker, the ballistic test)');
  assert.equal(hidden, tried, 'prone, the bank hides him');
  assert.ok(beside > 20 && blinded === beside, 'the growth 3 m on still blinds: ' + blinded + '/' + beside);
});

/* Kiro on 4b9709eb: a notch elsewhere must not change any line that stays clear of it. His corner-tangent line, then
   3,000 seeded lines confined to the growth's end of the prism: the notched prism answers exactly as the plain one. */
test('a notch changes nothing for a line that stays clear of it, a corner-grazing line included', () => {
  const F = world(SEEDS[0], '?hedgeGaps=0').F,
    plain = {
      shape: 'obb',
      x: 0,
      z: 0,
      hx: 10,
      hz: 1,
      ux: 1,
      uz: 0,
      vx: 0,
      vz: 1,
      y: 0,
      y0: 0,
      y1: 0,
      height: 3
    },
    notched = { ...plain, notches: [{ u0: 5, u1: 6, top0: 1, top1: 1 }] },
    tangent = [
      { x: -11, z: -0.5, y: 1.5 },
      { x: -9, z: -1.5, y: 1.5 }
    ];
  assert.equal(F.sightHitT(plain, ...tangent), 0.5, 'fixture: the plain prism is hit at its corner');
  assert.equal(F.sightHitT(notched, ...tangent), 0.5, 'the corner still blocks with a notch elsewhere');
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let hits = 0;
  for (let i = 0; i < 3000; i++) {
    const a = { x: -12 + rnd() * 16, z: -3 + rnd() * 6, y: rnd() * 4 },
      b = { x: -12 + rnd() * 16, z: -3 + rnd() * 6, y: rnd() * 4 },
      p = F.sightHitT(plain, a, b),
      q = F.sightHitT(notched, a, b);
    if (p != null) hits++;
    assert.ok(p === q || (p != null && q != null && Math.abs(p - q) < 1e-9), JSON.stringify({ a, b, p, q }));
  }
  assert.ok(hits > 500, 'fixture: many lines hit the growth (' + hits + ')');
});

test('?hedgeGaps=0 cuts none, and the rest of the scatter is the same with gaps on', () => {
  for (const seed of SEEDS) {
    const on = world(seed, ''),
      off = world(seed, '?hedgeGaps=0');
    assert.ok(
      hedgesOf(off).every(p => !p.notches),
      seed + ': no notches under the flag'
    );
    const strip = w =>
      w.field.obstacles.__physicalFootprints.map(p => [p.id, p.type, p.x, p.z, p.hx || p.radius].join('|'));
    assert.deepEqual(strip(on), strip(off), seed + ': every footprint where it was');
  }
});

/* ?hedgeGaps=0 equals main e5f1b295: the full physical and tactical layout on each seed, after the coalescer.
   Produced from an e5f1b295 worktree; never regenerate it from a newer head. */
const MAIN = {
  'standard-benchmark-meeting-s1-b0001-0001':
    '472e392356b72ae605853483978606242274919f5089a4987bd4a299d3f2d999',
  'standard-benchmark-us-defend-s1-b0002-0001':
    'da8b25023a94c971b07b1b800f06d76b65e8797c02d18717d643a4ee9b97c764',
  'standard-benchmark-ge-defend-s1-b0003-0001':
    'b73c72d0264bca5f63ac53e916d338470a0e149b358365da5f29dff4e80473f6'
};
test('?hedgeGaps=0 equals main e5f1b295 on every seed', () => {
  for (const seed of SEEDS) {
    const off = signature(world(seed, '?hedgeGaps=0'));
    if (process.env.PRINT_HEDGE_GAP_SNAPSHOT) console.log('SNAPSHOT ' + seed + ' ' + off);
    else assert.equal(off, MAIN[seed], seed + ' off equals main');
  }
});

/* One notched hedge through the real cover owner: a slot sits behind the gap on each face, it is usable cover, and a
   standing man there sees the threat while one behind the growth does not. */
test('module 19 puts a usable slot behind each gap on each face', () => {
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
    hedge = {
      id: 'hedge-1',
      physicalId: 'hedge-1',
      type: 'hedge',
      shape: 'obb',
      volume: 'terrain-prism',
      x: 0,
      z: 0,
      hx: 15,
      hz: 1.1,
      ux: 1,
      uz: 0,
      vx: 0,
      vz: 1,
      y: -0.25,
      y0: -0.25,
      y1: -0.25,
      height: 3.75,
      visibleHeight: 3.5,
      radius: 1.1,
      cover: 0.62,
      notches: [{ u0: -1.5, u1: 1.5, top0: 1.25, top1: 1.25 }]
    };
  b.obstacles = [hedge];
  b.obstacles.__physicalFootprints = [hedge];
  b.obstacles.__physicalVersion = 1;
  const scenario = { buildings: [] };
  b.scene = { metadata: { battleScenario: scenario } };
  r.BattleNavigation.installScenario(scenario);
  const slots = r.BattleCoverPositions.snapshot(b),
    gapSlots = slots.filter(s => Math.abs(s.x) < 0.01 && Math.abs(Math.abs(s.z) - 2.3) < 0.2);
  assert.equal(gapSlots.length, 2, 'one behind the gap on each face: ' + JSON.stringify(gapSlots));
  const F = r.BattleObstacleField,
    me = gapSlots.find(s => s.z > 0),
    eye = F.EYE.stand,
    line = (x, z) => F.sightBlocked(b.obstacles, { x, z, y: eye }, { x, z: -40, y: eye });
  assert.ok(F.coverPotentialAt(b.obstacles, me.x, me.z) <= 0.88, 'usable cover behind the gap');
  assert.equal(line(me.x, me.z), false, 'standing behind the gap he sees the threat');
  assert.equal(line(6, me.z), true, 'standing behind the growth he does not');
});

console.log('hedge-gaps-check: ' + n + ' passed');
