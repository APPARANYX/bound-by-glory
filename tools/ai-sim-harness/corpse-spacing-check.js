#!/usr/bin/env node
'use strict';
/* #869 (Ivan's call E): a dead man's drawn body moves to free ground within 0.6 m of where he fell, clear of
   other corpses, living men and solid cover. Presentation only: root.position (what gameplay and same-seed
   hashes read) never moves; only the pose root under it is offset. Deterministic; ?corpseSpacing=0 is off. */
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
