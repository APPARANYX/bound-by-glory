// Aircraft audio: node braid/air-audio-check.cjs. No actual recordings, network or browser required.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createBattle } = require('./world');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const make = (active = true) =>
  createBattle({ seed: 4, squads: 1, perSquad: 4, airSupport: true, airBombing: active, airDemo: true });
const ears = { x: 250, z: 250, alt: 20 };
const settle = () => new Promise(r => setImmediate(r));
const manifest = {
  categories: {
    grenades: { explosion: ['grenades/explosion-01.mp3'] },
    aircraft: {
      bomberPass: ['aircraft/bomber-pass-01.mp3', 'aircraft/bomber-pass-02.mp3'],
      bombDrop: ['aircraft/bomb-drop-01.mp3'],
      bombExplosion: ['aircraft/bomb-explosion-01.mp3', 'aircraft/bomb-explosion-02.mp3'],
      fighterPass: ['aircraft/fighter-pass-01.mp3']
    }
  }
};
async function run(missing) {
  const host = vm.runInNewContext(read('../tools/defold/sound.js') + ';createSoundHost()');
  const page = { window: host.window, fetch: host.fetch };
  vm.runInNewContext(read('audio.js'), page);
  const audio = page.BraidAudio.create({ base: host.base, foley: false });
  host.input(0, manifest);
  await audio.setEnabled(true);
  const b = make(),
    off = make(false),
    plays = [];
  const update = (battle, speed = 1) => audio.update(battle, ears, speed);
  async function preload(battle) {
    update(battle);
    const { need, play } = host.drain();
    assert.equal(play.length, 0);
    host.input(
      0,
      null,
      need.map(url => [url, !missing || !url.includes('aircraft/')])
    );
    await settle();
    return need.filter(url => url.includes('aircraft/'));
  }
  assert.equal((await preload(off)).length, 0);
  const idle = createBattle({ seed: 4, squads: 1, perSquad: 4, airSupport: true, airBombing: true });
  assert.equal((await preload(idle)).length, 0);
  idle.step();
  assert.ok(
    idle.rt.adapter.requestAirSupport(idle.rt.idOf('us-hq'), {
      id: 'late',
      epoch: idle.rt.epoch,
      kind: 'bomb',
      x: 160,
      z: 250
    })
  );
  assert.deepEqual(
    Array.from(await preload(idle)).sort(),
    ['bomberPass', 'bombDrop', 'bombExplosion']
      .flatMap(k => manifest.categories.aircraft[k].map(s => 'audio/' + s))
      .sort()
  );
  const worker = { self: {}, battle: null };
  vm.createContext(worker);
  vm.runInContext(read('sim-worker.js'), worker);
  worker.battle = b;
  const mirrored = [],
    whistleRates = [[], []];
  for (let i = 0; i < 125; i++) {
    b.step();
    host.input(b.time);
    update(b);
    update(b);
    const out = host.drain();
    if (!missing && out.play.length) {
      const cues = b.sounds.filter(e => e.air && e.t === b.time);
      out.play.forEach((p, index) => {
        const e = cues[index];
        const x = e.x + (e.air === 'bombExplosion' ? 0 : e.side ? 16 : -16);
        const d = Math.hypot(x - ears.x, e.z - ears.z, ears.alt);
        if (e.air === 'bombDrop') {
          whistleRates[e.side].push(p[4]);
          const gain = 0.35 * 1.3 * 0.8 * (1 - (d - 1) / 419);
          assert.ok(Math.abs(p[2] - gain) < 1e-6, 'release whistle gain');
        } else assert.equal(p[4], 1);
        assert.ok(Math.abs(p[6] - 20000 * Math.exp(-d / 420)) < 1e-6);
      });
    }
    plays.push(...out.play.map(p => p[1].split('/').pop()));
    assert.equal(out.need.length, 0);
    mirrored.push(...(worker.snapshot().sounds || []).filter(e => e.air));
  }
  if (!missing) {
    for (const rates of whistleRates) assert.deepEqual(rates.slice().sort(), [1, 1.035, 1.07]);
    assert.notEqual(whistleRates[0][0], whistleRates[1][0]);
  }
  const events = b.sounds.filter(e => e.air);
  assert.deepEqual(
    mirrored.map(e => e.seq),
    events.map(e => e.seq)
  );
  assert.deepEqual(
    events.map(e => e.t),
    [2, 2, 5, 5, 5.6, 5.6, 6.2, 6.2, 7, 7, 7.6, 7.6, 8.2, 8.2]
  );
  assert.equal(b.stats.explosions, 6);
  assert.deepEqual(
    plays,
    missing
      ? Array(6).fill('explosion-01.mp3')
      : [
          'bomber-pass-01.mp3',
          'bomber-pass-02.mp3',
          ...Array(6).fill('bomb-drop-01.mp3'),
          ...Array(3).fill(['bomb-explosion-01.mp3', 'bomb-explosion-02.mp3']).flat()
        ]
  );
  await audio.setEnabled(false);
  assert.equal(host.drain().stop.length, plays.length);
  const next = make();
  await audio.setEnabled(true);
  update(next);
  while (next.time < 2) next.step();
  update(next);
  assert.equal(host.drain().play.length, missing ? 0 : 2);
  await audio.setEnabled(false);
  host.drain();
  while (next.time < 5) next.step();
  await audio.setEnabled(true);
  update(next);
  assert.equal(host.drain().play.length, 0);
  while (next.time < 5.6) next.step();
  update(next, 4);
  update(next);
  assert.equal(host.drain().play.length, 0);
  while (next.time < 6.2) next.step();
  next.rt.reset(4);
  update(next);
  assert.equal(host.drain().play.length, 0);
}
// Stream the full catalog in batches, as a cold preview does. The selected mission
// must get priority before the first pass. Repeated render updates cannot replay cues.
async function coldStart(options, schedule, { invalidBuild = false, oldCatalog = false } = {}) {
  const search = invalidBuild ? '?airAudioBuild=../no' : '?airAudioBuild=air-qa';
  const host = vm.runInNewContext(read('../tools/defold/sound.js') + ';createSoundHost()');
  const page = {
    window: host.window,
    fetch: host.fetch,
    URLSearchParams,
    location: { pathname: '/game/preview/pr-1246/braid/', search }
  };
  vm.runInNewContext(read('audio.js'), page);
  const catalog = JSON.parse(read('../Assets/audio/manifest.json'));
  // The hosted manifest may still predate the transport clips. Verify pinned
  // preview names against the current project catalog in either case.
  const files = { ...catalog.categories.aircraft };
  if (oldCatalog) {
    for (const key of ['transportPass', 'canopyOpen', 'canopyCloth', 'touchdown', 'anM2', 'mg131', 'mg151'])
      delete catalog.categories.aircraft[key];
  }
  const audio = page.BraidAudio.create();
  const b = createBattle({ seed: 4, squads: 1, perSquad: 4, airSupport: true, airDemo: true, ...options });
  host.input(0, catalog);
  assert.ok(await audio.setEnabled(true, b));
  audio.update(b, ears, 1);
  const prefix = invalidBuild ? '/game/Assets/audio/' : '/game/defold/air-qa/air-audio/';
  const expected = Object.keys(schedule).flatMap(key => files[key].map(f => prefix + f));
  const need = Array.from(host.drain().need);
  assert.deepEqual(need.slice(0, expected.length).sort(), expected.sort());
  assert.ok(
    need.slice(expected.length).every(p => p.startsWith('/game/Assets/audio/') && !p.includes('/aircraft/'))
  );
  const worker = { self: {}, battle: null };
  vm.createContext(worker);
  vm.runInContext(read('sim-worker.js'), worker);
  worker.battle = b;
  const mirrored = [],
    plays = [];
  let ended = [];
  for (let i = 0; i < (options.airDrop ? 392 : 125); i++) {
    b.step();
    host.input(
      b.time,
      null,
      need.splice(0, 8).map(path => [path, true]),
      ended
    );
    await settle();
    audio.update(b, ears, 1);
    audio.update(b, ears, 1);
    const out = host.drain();
    ended = out.play.map(p => p[0]);
    assert.ok(out.need.every(p => !p.includes('/aircraft/')));
    for (const p of out.play) if (p[1].includes('/aircraft/')) plays.push([b.time, p[1]]);
    mirrored.push(...(worker.snapshot().sounds || []).filter(e => e.air));
  }
  const events = b.sounds.filter(e => e.air);
  assert.deepEqual(
    mirrored.map(e => e.seq),
    events.map(e => e.seq)
  );
  const times = Object.entries(schedule).flatMap(([key, ticks]) => ticks.map(t => [key, t]));
  for (const side of [0, 1]) {
    assert.deepEqual(
      events.filter(e => e.side === side).map(e => [e.air, e.t]),
      times.filter(([key]) => (side ? key !== 'anM2' : key !== 'mg131' && key !== 'mg151'))
    );
  }
  assert.deepEqual(
    plays,
    events.map(e => [e.t, prefix + (files[e.air][e.side] || files[e.air][0])])
  );
}
async function check() {
  const bombs = { bomberPass: [2], bombDrop: [5, 5.6, 6.2], bombExplosion: [7, 7.6, 8.2] };
  await coldStart({ airDemo: false, airBombing: true, airDrop: true, airStrafe: true, respawn: true }, {});
  await coldStart({ airBombing: true }, bombs);
  await coldStart({ airBombing: true }, bombs, { invalidBuild: true });
  await coldStart({ airBombing: false }, {});
  const drop = { scenario: 'meeting', airDrop: true, respawn: true };
  const descent = { transportPass: [2], canopyOpen: [5.2], canopyCloth: [6.8], touchdown: [38.7] };
  await coldStart(drop, descent);
  await coldStart(drop, descent, { oldCatalog: true });
  await coldStart({ ...drop, respawn: false }, {});
  await coldStart({ ...drop, airSupport: false }, {});
  await coldStart({ ...drop, airDrop: false }, {});
  const fighter = { scenario: 'open-cover', airStrafe: true };
  for (const stale of [true, false])
    await coldStart(
      { ...fighter, airBattery: true },
      { fighterPass: [2], dive: [3.6], anM2: [4.1], mg131: [4.1], mg151: [4.1] },
      { oldCatalog: stale }
    );
  await coldStart(fighter, { fighterPass: [2], dive: [3.6], strafing: [4.6, 5.4, 6.2] });
  await coldStart({ ...fighter, airSupport: false }, {});
  await coldStart({ ...fighter, airStrafe: false }, {});
  await run(false);
  await run(true);
  console.log(
    'Aircraft audio: bombs, drops, strafing, isolated loads, timed playback, worker mirror, fallback, mute/skip/reset passed.'
  );
}
check();
