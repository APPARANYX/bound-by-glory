// G presentation fixtures only. No browser, network, benchmark or frozen seeds.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { labOptions } = require('../tools/defold/export.cjs');
const { bundle } = require('../tools/defold/live.cjs');
const { createBattle } = require('./world');
const fx = require('./mortar-fx');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const make = q => ({
  ...labOptions('?' + q),
  scenario: 'meeting',
  seed: 4,
  squads: 1,
  enemySquads: 1,
  perSquad: 4
});
const settle = () => new Promise(resolve => setImmediate(resolve));
const clean = b =>
  JSON.stringify([b.stats, b.metrics(), b.bodyList().map(m => [m.x, m.z, m.hp]), b.order, b.rt.ledgers]);
async function check() {
  const ordinary = createBattle(make(''));
  assert.ok(ordinary.mortar);
  for (const off of ['0', 'false', 'off'])
    assert.equal(createBattle(make('mortarFX=' + off)).mortar, undefined);
  assert.equal(createBattle(make('recoveryBarrage=0')).mortar, undefined);
  assert.equal(ordinary.supportScene, undefined);
  assert.equal(ordinary.stats.barrages.length, 0);
  assert.deepEqual(ordinary.stats.airSupport.budget, [80, 80]);
  assert.deepEqual(createBattle(make('supportPoints=0')).stats.airSupport.budget, [1, 1]);
  for (const scene of ['T1', 'T2']) {
    const b = createBattle(make('supportScene=' + scene));
    assert.deepEqual(b.stats.airSupport.budget, [scene === 'T1' ? 45 : 60, 80]);
    const legacy = createBattle(make('supportPoints=0&supportScene=' + scene));
    assert.deepEqual(legacy.stats.airSupport.budget, [0, 1]);
    assert.equal(b.stats.barrages.length, 0);
    const h = b.rt.idOf('us-hq');
    let plane;
    for (let i = 0; i < 190; i++) {
      b.step();
      plane ??= b.stats.airSupport.planes[0];
    }
    assert.equal(plane.kind || 'bomb', scene === 'T1' ? 'bomb' : 'strafe');
    assert.equal(b.rt.adapter.airSupportResult(h, 'preview-0', b.rt.epoch)?.status, 'completed');
  }
  const normal = createBattle(make('supportScene=T3&mortarFX=0'));
  const opts = make('supportScene=T3');
  const b = createBattle(opts);
  assert.equal(b.stats.airSupport, undefined);
  assert.deepEqual(
    b.stats.supportPoints.map(r => r.points),
    [65, 80]
  );
  assert.equal(normal.mortar, undefined);
  const host = vm.runInNewContext(read('../tools/defold/sound.js') + ';createSoundHost()');
  const env = { window: host.window, fetch: host.fetch };
  vm.runInNewContext(read('audio.js'), env);
  const sound = env.BraidAudio.create({ base: host.base, foley: false });
  host.input(0, { categories: { grenades: { explosion: ['fallback.mp3'] } } });
  await sound.setEnabled(true, b);
  const ears = { x: 250, z: 250, alt: 20 };
  const update = () => sound.update(b, ears, 1);
  update();
  const { need } = host.drain();
  assert.equal(need.filter(p => p.startsWith('audio/mortar/')).length, 6);
  host.input(
    0,
    null,
    need.map(p => [p, true])
  );
  await settle();
  const falls = [],
    bursts = [];
  for (let i = 0; i < 120; i++) {
    b.step();
    normal.step();
    assert.equal(clean(b), clean(normal));
    for (const event of b.mortar.falls) assert.deepEqual(Object.keys(event), ['id', 't']);
    update();
    update();
    for (const [, key] of host.drain().play) {
      if (key.startsWith('audio/mortar/fall')) falls.push(b.time);
      if (key.startsWith('audio/mortar/burst')) bursts.push(b.time);
      assert.ok(!key.includes('fallback'));
    }
  }
  assert.deepEqual(falls, [4, 5.5, 7, 8.5]);
  assert.deepEqual(bursts, [5, 6.5, 8, 9.5]);
  assert.equal(b.stats.barrages[0].impacts, 4);
  assert.equal(b.mortar.bursts.length, 0);
  await sound.setEnabled(false, b);
  assert.ok(host.drain().stop?.length);
  const ac = {
    createBuffer(_, length) {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    }
  };
  for (const kind of ['fall', 'burst'])
    for (let i = 0; i < 3; i++) {
      const data = fx.synth(ac, 'mortar/' + kind + '-' + i).getChannelData(0);
      assert.ok(data.every(v => Number.isFinite(v) && Math.abs(v) < 1));
      assert.ok(data.some(v => Math.abs(v) > 0.1));
    }
  // Replay a bare burst through the packed Defold recorder, without the rectangular scenery prop.
  const recorder = vm.runInNewContext(read('../tools/defold/fx.js') + ';createRecorder');
  function dirt(variant, time) {
    const g = recorder(false, true);
    g.metre = 10;
    g.fillRect = () => assert.fail('square fragments');
    const hit = { t: 0, r: 16, variant, x: 250, z: 250 };
    fx.paint(g, () => [0, 0], 10, { time, mortar: { bursts: [hit] } }, true);
    const packet = JSON.stringify(g.lists.u);
    assert.doesNotMatch(packet, /null/);
    assert.ok(packet.length < 20000, 'bounded debris per impact');
    return packet;
  }
  // Defold embeds only synth.toString() on the page. Keep it self-contained.
  const web = vm.runInNewContext('(' + fx.synth + ')');
  const takes = new Set();
  for (let i = 0; i < 3; i++) {
    const key = 'mortar/fall-' + i;
    const clip = web(ac, key).getChannelData(0);
    assert.deepEqual(clip, fx.synth(ac, key).getChannelData(0));
    assert.equal(clip.length, 24000);
    assert.ok(Math.abs(clip[0]) < 0.001 && Math.abs(clip.at(-1)) < 0.001);
    takes.add(clip[18000]);
    const fragments = dirt(i, 0.3);
    assert.ok(
      JSON.parse(fragments).some(record => record[0] === 4),
      'soil facets'
    );
    assert.notEqual(fragments, dirt(i, 0.6));
    assert.equal(fragments, dirt(i, 0.3));
    assert.equal(dirt(i, 2), '[]');
  }
  assert.equal(takes.size, 3);
  const view = {
    cx: 250,
    cz: 250,
    s: 3,
    rot: 0,
    ax: 512,
    ay: 512,
    x0: 0,
    y0: 0,
    x1: 1024,
    y1: 1024,
    reach: 400,
    pack: true
  };
  const game = vm.runInNewContext(bundle({ ...opts, destruction: true }))('{}');
  let f;
  let replay;
  for (let i = 0; i < 51; i++) {
    f = JSON.parse(game(JSON.stringify({ packet: 2, view: i >= 49 ? view : undefined })));
    replay ??= f.impacts?.find(entry => entry[3] === 'shell');
  }
  assert.equal(replay[4], 1.8);
  assert.deepEqual(JSON.parse(game.paint(JSON.stringify({ impacts: [replay] }))), {});
  assert.equal(f.mortars.length, 1);
  const hit = f.mortars[0];
  assert.deepEqual(Object.keys(hit).sort(), ['age', 'variant', 'x', 'z']);
  assert.ok(hit.age >= 0 && hit.age <= 0.11);
  assert.ok(!f.air);
  const fallback = vm.runInNewContext(bundle({ ...opts, destruction: true }))('{"mortarFX":false}');
  let stock;
  for (let i = 0; i < 51; i++) stock = JSON.parse(fallback(JSON.stringify({ packet: 2, view })));
  assert.ok(!stock.mortars && stock.fx.e.length);
  assert.doesNotMatch(JSON.stringify(f.fx.e), /null/);
  console.log(
    'Meeting 4: single T1 and T2 receipts complete. T3 four whistle/impact pairs, 120 equivalent ticks, muted cleanup, six bounded synth clips and Defold FX packet passed.'
  );
}
check().catch(error => {
  console.error(error.stack);
  process.exitCode = 1;
});
