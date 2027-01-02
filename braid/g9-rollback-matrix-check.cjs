// G9 offline preflight, following #1180's prefix/off/repeat contract.
// Fixed small World fixture; never a battle benchmark or physical verdict.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const current = { ...require('./battle-setup.js'), ...require('./world.js') };
const prefix = ['logisticsMobility', 'logisticsEstimates', 'logisticsRelief'];
const SEED = 3,
  STEPS = 6;
const copy = value => structuredClone(value);

// Optional trusted predecessor source directories. Verify the bytes of
// the Node dependency closure, not just a directory name or supplied SHA.
// These digests bind the 26 files read by the fixture at the four accepted
// refs (pre-#1472 and merged #1472, #1474, #1476 respectively).
const sources = [
  [
    '375343eeeed3fbcc3b761b05e249af6854e3437e',
    'b9fac7b57707934bfccda657e6b848992ccf7d90401ecdb05de1223dd07baca1'
  ],
  [
    'f2c25b2df911ef8bfda810e8758f552957a425fc',
    'cb9e46a91036f40bf6bb042ef774cb6c087474ab490182600afd0773a94b8107'
  ],
  [
    '8caa6678fbde5a19ca1005082e916bd4946f41f7',
    '20c180f6b0d1ce9500baf959e8dcb0a3c6546ef1be0e94034f3398c6d9a8af9f'
  ],
  [
    'a0d2211d627fea15e50e146f1083a0029bb4a678',
    '82397aa7fdb45cb3c9767d8d6de459a3c58e8ea0839a13cea885a25ff4b2c9a5'
  ]
];
const sourceFiles = [
  'air-general.js',
  'air-support.js',
  'armor.js',
  'battle-setup.js',
  'braid.js',
  'cohesion.js',
  'countryside.js',
  'landscapes.js',
  'nests.js',
  'tactics.js',
  'tactics/core/tactics.js',
  'tactics/fire/tactics.js',
  'tactics/force/tactics.js',
  'tactics/force/terrain-intel.js',
  'tactics/force/terrain-ledger.js',
  'tactics/post/tactics.js',
  'tactics/soldier/tactics.js',
  'tactics/squad/mutual-support.js',
  'tactics/squad/route-cover.js',
  'tactics/squad/tactics.js',
  'terrain-art.js',
  'terrain.js',
  'trucks.js',
  'watercourse.js',
  'weapons.js',
  'world.js'
];
function sourceDigest(dir) {
  const hash = createHash('sha256');
  for (const file of sourceFiles) {
    const value = fs.readFileSync(path.resolve(dir, file));
    hash.update(file + '\0');
    hash.update(createHash('sha256').update(value).digest('hex') + '\n');
  }
  return hash.digest('hex');
}
const args = process.argv.slice(2);
assert.ok(args.length === 0 || args.length === 4, 'Provide all four predecessor braid directories or none');
const predecessors = args.map((dir, i) => {
  const [ref, expected] = sources[i];
  assert.equal(sourceDigest(dir), expected, 'Predecessor dependency bytes differ: ' + ref);
  const load = createRequire(path.resolve(dir, 'world.js'));
  return { ...load('./battle-setup.js'), ...load('./world.js') };
});

function search(depth, personal, respawn, explicit) {
  return (
    '?' +
    [
      'respawn=' + Number(respawn),
      ...(personal || explicit ? ['g8Visibility=' + Number(personal)] : []),
      ...prefix.flatMap((flag, i) => (i < depth ? [flag + '=1'] : explicit ? [flag + '=0'] : []))
    ].join('&')
  );
}
function launch(source, depth, personal, respawn, trucks, explicit) {
  const setup = source.battleOptions({
    scenario: 'meeting',
    seed: SEED,
    search: search(depth, personal, respawn, explicit)
  });
  assert.equal(setup.respawn, respawn);
  prefix.forEach((flag, i) => assert.equal(!!setup[flag], i < depth, flag + ' parser'));
  assert.equal(!!setup.g8Visibility, personal);
  const b = source.createBattle({ ...setup, squads: 2, perSquad: 4, trucks });
  const rt = b.rt;
  assert.equal(rt.cfg.ownForceReports, true);
  assert.equal(!!rt.flags.logisticsFlow, true);
  assert.equal(!!rt.flags.logisticsTiming, respawn);
  prefix.forEach((flag, i) => assert.equal(!!rt.flags[flag], respawn && i < depth, flag + ' World'));
  assert.equal(!!rt.flags.g8Visibility, personal);
  assert.equal(typeof b.observationAt, personal ? 'function' : 'undefined');
  assert.equal(!!b.reinforce, respawn);
  assert.equal(rt.cfg.issuedLifts, trucks);
  assert.equal(b.trucks?.trucks.length ?? 0, 2 * trucks);
  assert.ok(!rt.flags.fixMission);
  return b;
}

function stableState(b) {
  const rt = b.rt;
  return copy({
    summary: b.summary(),
    roster: b.bodyList(null, true).map(m => ({
      id: m.id,
      idx: m.idx,
      x: m.x,
      z: m.z,
      heading: m.heading,
      stance: m.stance,
      alive: m.alive,
      downed: m.downed,
      hp: m.hp,
      visible: [...(m.visible || [])],
      visibleDown: [...(m.visibleDown || [])]
    })),
    orders: rt.orders,
    tasks: rt.tasks,
    lastDirective: rt.lastDirective,
    reports: rt.reports,
    objBelief: rt.objBelief,
    traces: rt.traces,
    ...(b.observationAt
      ? {
          views: b.bodyList(null, true).map(m => b.observationAt(m))
        }
      : {}),
    random: [rt.rng.s, rt.radioRng.s],
    epoch: rt.epoch,
    t: rt.t
  });
}
function fullState(b) {
  // Same-build comparison only: include the current Runtime's complete
  // typed-array tables, even fields a historical predecessor did not have.
  const rt = b.rt;
  return copy({
    f: rt.f,
    i: rt.i,
    tr: rt.tr,
    flags: rt.flags,
    cfg: rt.cfg,
    player: rt.player,
    think: rt.thinkHeap,
    mail: rt.mailHeap
  });
}
function fixture(source, depth, personal, respawn, trucks, explicit, full = true) {
  const b = launch(source, depth, personal, respawn, trucks, explicit);
  const rt = b.rt,
    events = [],
    frames = [];
  for (const name of ['send', 'deliver']) {
    const prior = rt[name];
    rt[name] = function (...args) {
      events.push(copy([name, rt.t, args]));
      return prior.apply(this, args);
    };
  }
  assert.equal(b.time, 0);
  assert.equal(rt.t, 0);
  assert.equal(rt.player, -1);
  const initial = stableState(b),
    initialFull = full && fullState(b);
  for (let i = 0; i < STEPS; i++) {
    b.step();
    if (personal) {
      const m = b.bodyList(0, true)[0],
        frame = b.observationAt(m);
      assert.equal(frame.at, b.time);
      assert.strictEqual(b.observationAt(m), frame);
    }
    frames.push(stableState(b));
  }
  assert.ok(events.some(e => e[0] === 'send'));
  assert.ok(events.some(e => e[0] === 'deliver'));
  return {
    common: { initial, frames, events },
    ...(full ? { initialFull, finalFull: fullState(b) } : {})
  };
}

let cells = 0,
  history = 0;
for (const respawn of [false, true])
  for (const trucks of [0, 2])
    for (const personal of [false, true])
      for (let depth = 0; depth <= prefix.length; depth++) {
        const label = [respawn, trucks, personal, depth].join('/');
        const baseline = fixture(current, depth, personal, respawn, trucks, false);
        // A launch with the other visibility mode and a different prefix
        // between baseline and repeat must not affect the new World.
        fixture(current, depth === 3 ? 0 : 3, !personal, !respawn, trucks ? 0 : 2, true);
        const off = fixture(current, depth, personal, respawn, trucks, true);
        assert.deepEqual(off, baseline, 'explicit-off / repeat: ' + label);
        if (predecessors.length && !personal) {
          const prior = fixture(predecessors[depth], depth, false, respawn, trucks, false, false);
          assert.deepEqual(baseline.common, prior.common, 'predecessor: ' + label);
          history++;
        }
        cells++;
      }

// An observer object from a discarded World is not a valid observer in
// a new World, even when the same numeric seat is present.
for (const respawn of [false, true]) {
  for (const trucks of [0, 2]) {
    const old = launch(current, 3, true, respawn, trucks, true);
    old.step();
    const prior = old.bodyList(0, true)[0];
    const fresh = launch(current, 3, true, respawn, trucks, true);
    const newBody = fresh.bodyList(0, true)[0];
    assert.equal(newBody.idx, prior.idx);
    assert.equal(fresh.observationAt(newBody), null);
    fresh.step();
    assert.equal(fresh.observationAt(prior), null);
    assert.equal(fresh.observationAt(newBody).at, fresh.time);
    assert.notStrictEqual(fresh.observationAt(newBody), old.observationAt(prior));
  }
}

// Positive control for the comparison: a different active setting must
// actually be detected, not silently filtered out of the captured state.
const a = fixture(current, 2, false, true, 2, true);
const changed = fixture(current, 3, false, true, 2, true);
assert.notDeepEqual(a.finalFull.flags, changed.finalFull.flags);
assert.notDeepEqual(a, changed);
console.log(
  'G9 rollback matrix passed:',
  cells,
  'same-build cells,',
  history,
  'pinned predecessor cells,',
  STEPS,
  'fixed ticks per fixture; readiness remains HOLD'
);
