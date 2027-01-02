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
  return vm.compileFunction(
    'return ' + source.replace(key, '  tick.world=b; tick.selected=gameView.status;\n' + key)
  )();
}
const factories = [inspect(stock), inspect(road)];
function makeOptions([scenario, seed, chapter], mode) {
  return {
    scenario,
    seed,
    ...exporter.scenarios().get(scenario),
    road: chapter,
    destruction: true,
    trueFlight: true,
    logisticsFlow: false,
    sharedGameView: mode
  };
}
function capture(c, mode) {
  const options = makeOptions(c, mode);
  const { road: chapter, seed } = options;
  const tick = factories[+!!chapter](JSON.stringify(options));
  const status = tick.selected;
  const active = mode === '1' || mode === 'shadow';
  assert.equal(status.mode, mode === '1' ? 'shared' : mode === 'shadow' ? 'shadow' : 'legacy');
  assert.equal(status.frames, active ? 95 : 0);
  assert.equal(status.mismatch, '');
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
module.exports = async function compare() {
  const { data, selectView: select, expected } = require('./game-view.cjs');
  const selectView = (mode, old, view) => select(mode, old, view, false, expected);
  const original = structuredClone(data.tables);
  for (const off of [undefined, 0, '0', 'off', false, 'false', 'unknown']) {
    assert.equal(selectView(off, original, data).tables, original);
  }
  assert.equal(selectView('shadow', original, data).tables, original);
  assert.equal(selectView('1', original, data).tables, data.tables);
  for (const [table, values] of Object.entries(data.tables)) {
    const bad = structuredClone(data);
    bad.tables[table][Object.keys(values)[0]][0]++;
    const view = selectView('1', original, bad);
    assert.equal(view.status.mismatch, table);
    assert.equal(view.tables, original);
  }
  const shared = selectView('1', original, data);
  assert.equal(expected.length, 22);
  for (const key of expected) {
    const [kind, name] = key.split('/');
    assert.equal(shared.variant(kind, name), name);
  }
  assert.throws(() => shared.variant('house', 'missing'), /Unknown game variant/);
  const stale = structuredClone(data);
  delete stale.variants['house/tin'];
  assert.equal(selectView('1', original, stale).tables, original);
  // Replay the game-owned crops of the M5 scene in both emitted factories.
  // Landscape-only overlays and vehicle components retain their existing owners.
  for (const code of [stock, road]) {
    const at = 'function startBattle(options) {';
    assert.equal(code.split(at).length, 2);
    const view = vm.compileFunction('return ' + code.replace(at, 'return gameView;\n' + at))()(
      '{"sharedGameView":"1"}'
    );
    const frames = view.tables['terrain-art.frames'],
      village = view.tables['terrain-art.villageFrames'],
      garden = view.tables['climate.gardenCuts'];
    assert.equal(view.status.mode, 'shared');
    assert.deepEqual(
      [
        frames.oak,
        frames.ash,
        frames.spruce,
        frames.trench,
        village.clay,
        village.limestone,
        garden.fence,
        garden.flowers
      ],
      [
        [0, 0, 414, 417],
        [418, 0, 411, 417],
        [840, 0, 414, 417],
        [848, 940, 382, 224],
        [277, 24, 332, 367],
        [20, 840, 1214, 83],
        [10, 1025, 1232, 197],
        [619, 416, 307, 318]
      ]
    );
  }
  const render = require('./game-pixels.cjs');
  const { source, snapshots } = require('./game-control.json');
  for (const c of cases) {
    const control = capture(c);
    const { scene, samples } = control;
    assert.deepEqual({ scene, samples }, snapshots[c[0]], c[0] + ' drift from ' + source);
    for (const mode of ['0', 'shadow', '1'])
      assert.deepEqual(capture(c, mode), control, c[0] + ' mode ' + mode);
    const script = c[2] ? road : stock;
    const old = await render(script, makeOptions(c, '0'));
    assert.deepEqual(await render(script, makeOptions(c, '1')), old, c[0] + ' pixel mismatch');
    console.log(c[0], c[1], 'scene, world ticks 0, 10, 20, 30, all packets and four paints matched');
  }
};
