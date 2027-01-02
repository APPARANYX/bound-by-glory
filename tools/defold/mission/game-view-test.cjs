// U1. Probe the actual exported factories, without adding a game API or advancing any RNG.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const vm = require('node:vm');
const exporter = require('../export.cjs');
const stock = require('../live.cjs').bundle(exporter.labOptions());
const road = require('../road/field/build.cjs')(stock);
const cases = [
  ['meeting', 7],
  ['metropolitan', 107],
  ['countryside', 0],
  ['mission', 60710, 1]
];
const digest = o =>
  createHash('sha256')
    .update(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(6) : v)))
    .digest('hex');
function inspect(source) {
  const key = '  return tick;';
  assert.equal(source.split(key).length, 2);
  return vm.compileFunction('return ' + source.replace(key, '  tick.world=b;\n' + key))();
}
const factories = [inspect(stock), inspect(road)];
function capture([scenario, seed, chapter], mode) {
  const options = {
    scenario,
    seed,
    ...exporter.scenarios().get(scenario),
    road: chapter,
    destruction: true,
    trueFlight: true,
    logisticsFlow: false,
    sharedGameView: mode
  };
  const tick = factories[+!!chapter](JSON.stringify(options));
  const b = tick.world,
    t = b.terrain;
  const scene = digest([
    t.features,
    t.roads,
    t.scenery,
    b.objectives,
    chapter && require('../road/field/examples/m01.braid.json')
  ]);
  const samples = [];
  const packets = [];
  for (let i = 0; i <= 30; i++) {
    const raw = tick(JSON.stringify(i ? { packet: 2, views: 2 } : { peek: true, views: 2 }));
    packets.push(raw);
    if (i % 10 === 0) {
      const summary = b.summary();
      assert.equal(summary.time, i / 10);
      assert.equal(summary.seed, seed);
      samples.push(
        digest([
          summary,
          b.bodyList().map(u => [u.id, u.x, u.z, u.heading, u.hp, u.ammo, u.stance, u.alive]),
          b.rt.seq,
          b.rt.epoch,
          b.objectives,
          b.stats,
          b.rt.stats
        ])
      );
    }
  }
  return { scene, samples, packets: digest(packets) };
}
module.exports = function compare() {
  const { source, snapshots } = require('./game-control.json');
  for (const c of cases) {
    const control = capture(c);
    const { scene, samples } = control;
    assert.deepEqual({ scene, samples }, snapshots[c[0]], c[0] + ' drift from ' + source);
    console.log(c[0], c[1], 'control scene and world ticks 0, 10, 20, 30 matched');
  }
};
