#!/usr/bin/env node
'use strict';
/* #869 (Ivan's call E): a dead man's drawn body moves to free ground within 0.6 m of where he fell, clear of
   other corpses, living men and solid cover. Presentation only: root.position (what gameplay and same-seed
   hashes read) never moves; only the pose root under it is offset. Deterministic; ?corpseSpacing=0 is off.
   Ivan (#920 follow-up): the body settles into that spot over 1.2 s as he falls rather than popping there, on
   every backend, to the spot's ground height; ?corpseSettle=0 places it at once. */
const assert = require('node:assert/strict');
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
function model(search) {
  const root = { BABYLON: stub(), GTLog() {}, location: { search: search || '' } };
  root.window = root;
  for (const f of ['battle/core-runtime.js', 'battle/terrain-features.js', 'battle/soldier.js'])
    new Function('window', 'globalThis', 'BABYLON', 'console', fs.readFileSync(path.join(REPO, f), 'utf8'))(
      root,
      root,
      root.BABYLON,
      { log() {}, warn() {} }
    );
  return root;
}
const v3 = (x, z) => ({ x, y: 0, z });
function man(id, x, z, yaw, dead) {
  return {
    id,
    faction: 'us',
    dead: !!dead,
    root: { position: v3(x, z), rotation: { y: yaw || 0 }, scaling: { x: 1 } },
    poseRoot: { position: v3(0, 0) },
    _corpseAt: dead ? { x, z } : null
  };
}
function battle(men, footprints) {
  const obstacles = [];
  obstacles.__physicalFootprints = footprints || [];
  return { _roster: { us: men, ge: [] }, obstacles, heightAt: () => 0 };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const drawn = s => ({
  x:
    s.root.position.x +
    s.poseRoot.position.x * Math.cos(s.root.rotation.y) +
    s.poseRoot.position.z * Math.sin(s.root.rotation.y),
  z:
    s.root.position.z -
    s.poseRoot.position.x * Math.sin(s.root.rotation.y) +
    s.poseRoot.position.z * Math.cos(s.root.rotation.y)
});
/* Run a dead man's animation steps (what killSoldier's frame loop does every step) for `seconds`. */
function settle(M, s, seconds, dt) {
  s.dead = true;
  for (let t = 0; t < seconds - 1e-9; t += dt) M.animateWalk(s, dt, 0);
}
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

test('a man who falls on another corpse is drawn clear of it; his position stays where he fell', () => {
  const R = model(''),
    M = R.BattleSoldierModel;
  for (const yaw of [0, 0.7, Math.PI]) {
    const first = man(1, 10, 10, 0, true),
      second = man(2, 10.2, 10.1, yaw, false),
      b = battle([first, second]);
    M.separateCorpse(second, b);
    assert.deepEqual(
      [second.root.position.x, second.root.position.z],
      [10.2, 10.1],
      'root.position unchanged'
    );
    const at = second._corpseAt;
    assert.ok(dist(at, { x: 10.2, z: 10.1 }) <= 0.6 + 1e-9, 'within 0.6 m of where he fell');
    assert.ok(
      dist(at, first._corpseAt) > dist({ x: 10.2, z: 10.1 }, first._corpseAt),
      'further from the other corpse'
    );
    settle(M, second, 2, 1 / 30);
    const d = drawn(second);
    assert.ok(dist(d, at) < 1e-9, 'the pose offset draws him at that spot (yaw ' + yaw + ')');
  }
});

test('he is drawn clear of a living man and of solid cover', () => {
  const R = model(''),
    M = R.BattleSoldierModel,
    living = man(3, 0, 0, 0, false),
    dead = man(4, 0.1, 0, 0, false);
  M.separateCorpse(dead, battle([living, dead]));
  assert.ok(dist(dead._corpseAt, living.root.position) >= 0.55 - 1e-9, 'not under a living man');
  const wall = { shape: 'circle', x: 5, z: 0, radius: 0.4 },
    byWall = man(5, 5.5, 0, 0, false);
  M.separateCorpse(byWall, battle([byWall], [wall]));
  assert.ok(dist(byWall._corpseAt, wall) >= 0.75 - 1e-9, 'not inside cover');
});

test('a body with free ground stays exactly where he fell', () => {
  const R = model(''),
    s = man(6, 3, 4, 0.3, false);
  R.BattleSoldierModel.separateCorpse(s, battle([s]));
  assert.deepEqual(s._corpseAt, { x: 3, z: 4 });
  assert.deepEqual([s.poseRoot.position.x, s.poseRoot.position.z], [0, 0]);
});

test('deterministic: the same deaths give the same spots', () => {
  const run = () => {
    const R = model(''),
      a = man(1, 0, 0, 0, true),
      b = man(2, 0.1, 0.1, 0, false),
      c = man(3, -0.1, 0.05, 0, false),
      bt = battle([a, b, c]);
    R.BattleSoldierModel.separateCorpse(b, bt);
    b.dead = true;
    R.BattleSoldierModel.separateCorpse(c, bt);
    return [b._corpseAt, c._corpseAt];
  };
  assert.deepEqual(run(), run());
});

test('the body settles into its spot over the fall instead of popping there', () => {
  const ends = [];
  for (const dt of [1 / 60, 0.1, 0.25]) {
    const R = model(''),
      M = R.BattleSoldierModel,
      first = man(1, 10, 10, 0, true),
      second = man(2, 10.2, 10.1, 0.7, false),
      fell = { x: 10.2, z: 10.1 };
    M.separateCorpse(second, battle([first, second]));
    second.dead = true;
    const spot = second._corpseAt;
    assert.ok(dist(spot, fell) > 0.1, 'the fixture needs a move');
    assert.ok(
      dist(drawn(second), fell) < 1e-9,
      'drawn where he fell at the moment of death, not at the spot'
    );
    let last = 0;
    for (let t = dt; t < 1.2 - 1e-9; t += dt) {
      M.animateWalk(second, dt, 0);
      const moved = dist(drawn(second), fell);
      assert.ok(moved > last && moved < dist(spot, fell), 'sliding toward the spot at t=' + t.toFixed(2));
      if (t <= 0.1 + 1e-9)
        assert.ok(moved < 0.1 * dist(spot, fell), 'slow start: a standing man does not skate');
      last = moved;
    }
    settle(M, second, 1.2, dt);
    assert.ok(dist(drawn(second), spot) < 1e-9, 'lying at the spot once the fall is over (dt ' + dt + ')');
    settle(M, second, 2, dt);
    assert.ok(dist(drawn(second), spot) < 1e-9, 'and stays there');
    assert.deepEqual(
      [second.root.position.x, second.root.position.z],
      [10.2, 10.1],
      'root.position unchanged'
    );
    ends.push(drawn(second));
  }
  assert.ok(dist(ends[0], ends[1]) < 1e-9 && dist(ends[0], ends[2]) < 1e-9, 'same spot at any step size');
});

test('the settle carries an FBX body (no procedural rig) to the ground height of its spot', () => {
  const R = model(''),
    M = R.BattleSoldierModel,
    first = man(1, 10, 10, 0, true),
    second = man(2, 10.2, 10.1, 0, false);
  second.rig = null;
  second.root.scaling.x = 1.04;
  second.animationBinding = { backend: 'fbx-skeletal-v1', update() {} };
  const b = battle([first, second]);
  b.heightAt = (x, z) => 0.1 * x + 0.05 * z;
  M.separateCorpse(second, b);
  const lift = (b.heightAt(second._corpseAt.x, second._corpseAt.z) - b.heightAt(10.2, 10.1)) / 1.04;
  assert.ok(Math.abs(lift) > 0.01, 'the fixture needs a height difference');
  assert.equal(second.poseRoot.position.y, 0, 'no lift at the moment of death');
  settle(M, second, 2, 1 / 30);
  assert.ok(Math.abs(second.poseRoot.position.y - lift) < 1e-9, 'pose root at the spot height in root units');
});

test('?corpseSettle=0 places the body at once, as #920 shipped', () => {
  const R = model('?corpseSettle=0'),
    M = R.BattleSoldierModel,
    first = man(1, 10, 10, 0, true),
    second = man(2, 10.2, 10.1, 0.7, false);
  M.separateCorpse(second, battle([first, second]));
  assert.ok(dist(second._corpseAt, { x: 10.2, z: 10.1 }) > 0.1, 'the fixture needs a move');
  assert.ok(dist(drawn(second), second._corpseAt) < 1e-9, 'at the spot at the moment of death');
  assert.equal(second._corpseSettle, undefined, 'no settle state');
  const before = [second.poseRoot.position.x, second.poseRoot.position.y, second.poseRoot.position.z];
  settle(M, second, 1, 1 / 30);
  assert.deepEqual(
    [second.poseRoot.position.x, second.poseRoot.position.y, second.poseRoot.position.z],
    before,
    'animation steps leave it alone'
  );
});

test('?corpseSpacing=0 leaves the body where he fell', () => {
  const R = model('?corpseSpacing=0'),
    first = man(1, 10, 10, 0, true),
    second = man(2, 10.2, 10.1, 0, false);
  R.BattleSoldierModel.separateCorpse(second, battle([first, second]));
  assert.deepEqual([second.poseRoot.position.x, second.poseRoot.position.z], [0, 0]);
});

const sim = fs.readFileSync(path.join(REPO, 'battle/battle-sim.js'), 'utf8');
test('killSoldier places the corpse after the death pose is chosen', () => {
  assert.match(
    sim,
    /BattleSoldierModel\.kill\(soldier\);\s*\/\*[^*]*\*\/\s*if \(BattleSoldierModel\.separateCorpse\)/
  );
});
console.log('corpse-spacing-check: ' + n + ' passed');
