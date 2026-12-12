#!/usr/bin/env node
/* Offline contract fixtures for BRAID per-man variety (world opts variety).
 * Run: node scripts/probes/braid-variety-check.js
 * Each man's build and six stats come from a hash of the seed and his place,
 * after the main game's soldier stats and individuality modules. No browser,
 * CI or benchmark.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
const KEYS = ['phy', 'mkm', 'for', 'tac', 'agi', 'tec'];
function men(opts) {
  const b = W.createBattle(Object.assign({ seed: 7, scenario: 'meeting', duration: 10 }, opts || {}));
  return { b, all: b.order.map(id => b.bodies[id]) };
}

check('every man has six stats in [0, 1] and a build; no two men alike', () => {
  const { b, all } = men();
  const seen = new Set();
  for (const m of all) {
    assert.ok(m.traits, m.id + ' has no stats');
    for (const k of KEYS) assert.ok(m.traits[k] >= 0 && m.traits[k] <= 1, m.id + ' ' + k);
    assert.ok(m.traits.height >= 0.94 && m.traits.height <= 1.06);
    assert.ok(m.traits.width >= 0.88 && m.traits.width <= 1.12);
    assert.ok(m.build >= 0.91 && m.build <= 1.09, 'drawn size ' + m.build);
    assert.ok(m.aimMul >= 0.6 && m.aimMul <= 1.4, 'aim ' + m.aimMul);
    assert.ok(b.rt.f.nerve[m.idx] > 0 && b.rt.f.react[m.idx] > 0);
    seen.add(KEYS.map(k => m.traits[k].toFixed(4)).join());
  }
  assert.equal(seen.size, all.length);
});

check('the same seed gives the same men; another seed other men', () => {
  const a = men().all.map(m => m.speedMul.toFixed(6) + m.aimMul.toFixed(6)),
    again = men().all.map(m => m.speedMul.toFixed(6) + m.aimMul.toFixed(6)),
    other = men({ seed: 8 }).all.map(m => m.speedMul.toFixed(6) + m.aimMul.toFixed(6));
  assert.deepEqual(a, again);
  assert.notDeepEqual(a, other);
});

check('roles get their stats as in the main game: the sergeant has the best FOR + TAC of his squad', () => {
  const { all } = men();
  const squads = {};
  for (const m of all) (squads[m.squad] = squads[m.squad] || []).push(m);
  for (const sq of Object.values(squads)) {
    const sgt = sq.find(m => m.role === 3),
      gun = sq.find(m => m.role === 1),
      sc = sq.find(m => m.role === 2);
    for (const m of sq) assert.ok(sgt.traits.for + sgt.traits.tac >= m.traits.for + m.traits.tac - 1e-12);
    for (const m of sq)
      if (m !== sgt) assert.ok(gun.traits.phy + gun.traits.tec >= m.traits.phy + m.traits.tec - 1e-12);
    for (const m of sq)
      if (m !== sgt && m !== gun)
        assert.ok(sc.traits.agi + sc.traits.mkm >= m.traits.agi + m.traits.mkm - 1e-12);
  }
});

check('main game roles: scouts quicker and lighter, gunners slower, sergeants tougher', () => {
  const by = r => men().all.filter(m => m.role === r);
  const mean = (l, f) => l.reduce((s, m) => s + f(m), 0) / l.length;
  assert.ok(by(2).every(m => m.maxHp === 90) && by(3).every(m => m.maxHp === 110));
  assert.ok(by(0).every(m => m.maxHp === 100) && by(1).every(m => m.maxHp === 100));
  assert.ok(mean(by(2), m => m.speedMul) > 1.05, 'scouts quicker');
  assert.ok(mean(by(1), m => m.speedMul) < 0.97, 'gunners slower');
  assert.ok(by(0).some(m => m.speedMul > 1.01) && by(0).some(m => m.speedMul < 0.99), 'riflemen vary');
});

check('the world moves a quicker man farther: a 6 m/s sprinter covers 0.6 m a tick', () => {
  const { b, all } = men();
  b.rt.tactics = null;
  const m = all[0];
  for (const o of all) if (o !== m) (o.x = 20 + (o.idx % 20) * 3), (o.z = 480);
  m.x = 250;
  m.z = 120;
  m.heading = 0;
  m.dashMul = 6 / 4.7;
  b.rt.move(m.idx, 250, 200, 'dash');
  b.rt.i.stance[m.idx] = 0;
  let best = 0;
  for (let k = 0; k < 30; k++) {
    const z = m.z;
    b.step();
    best = Math.max(best, m.z - z);
  }
  assert.ok(best > 0.55 && best <= 0.6 + 1e-6, 'step ' + best.toFixed(3));
});

check('variety:false: every man the same, as before', () => {
  const { b, all } = men({ variety: false });
  for (const m of all) {
    assert.equal(m.traits, null);
    assert.equal(m.aimMul, 1);
    assert.equal(m.build, 1);
    assert.equal(b.rt.f.nerve[m.idx], 1);
    assert.equal(b.rt.f.react[m.idx], 1);
    if (m.role !== 4) assert.ok(m.speedMul === 1 && m.dashMul === 1 && m.maxHp === 100, m.id);
  }
});

console.log(failed + ' variety contract failures');
process.exitCode = failed ? 1 : 0;
