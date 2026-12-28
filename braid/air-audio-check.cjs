// A2 audio: node braid/air-audio-check.cjs. No actual recordings, network or browser required.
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
  assert.deepEqual(
    Array.from(await preload(b)).sort(),
    ['bomberPass', 'bombDrop', 'bombExplosion']
      .flatMap(k => manifest.categories.aircraft[k].map(s => 'audio/' + s))
      .sort()
  );
  const worker = { self: {}, battle: null };
  vm.createContext(worker);
  vm.runInContext(read('sim-worker.js'), worker);
  worker.battle = b;
  const mirrored = [];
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
        assert.ok(Math.abs(p[6] - 20000 * Math.exp(-d / 420)) < 1e-6);
      });
    }
    plays.push(...out.play.map(p => p[1].split('/').pop()));
    assert.equal(out.need.length, 0);
    mirrored.push(...(worker.snapshot().airSounds || []));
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
// With a full catalog, waiting behind all the general samples can lose the
// one-shot pass before t=2. Only the five A2 paths get this priority.
async function coldStart(search, enabled, preview) {
  const host = vm.runInNewContext(read('../tools/defold/sound.js') + ';createSoundHost()');
  const page = {
    window: host.window,
    fetch: host.fetch,
    URLSearchParams,
    location: { pathname: '/game/preview/pr-1246/braid/lab.html', search }
  };
  vm.runInNewContext(read('audio.js'), page);
  const catalog = JSON.parse(read('../Assets/audio/manifest.json'));
  const audio = page.BraidAudio.create(),
    b = make(enabled);
  host.input(0, catalog);
  await audio.setEnabled(true, b);
  audio.update(b, ears, 1);
  const need = Array.from(host.drain().need);
  const air = need.filter(u => u.includes('/aircraft/'));
  if (!enabled) {
    assert.equal(air.length, 0);
    return;
  }
  const prefix = preview ? '/game/defold/air-qa/air-audio/' : '/game/Assets/audio/';
  assert.deepEqual(
    air,
    ['bomberPass', 'bombDrop', 'bombExplosion'].flatMap(k =>
      catalog.categories.aircraft[k].map(f => prefix + f)
    )
  );
  assert.deepEqual(need.slice(0, 5), air);
  assert.ok(need.slice(5).every(p => p.startsWith('/game/Assets/audio/')));
  const plays = [];
  while (b.time < 2.1) {
    b.step();
    host.input(
      b.time,
      null,
      need.splice(0, 8).map(path => [path, true])
    );
    await settle();
    audio.update(b, ears, 1);
    plays.push(...host.drain().play.filter(p => p[1].includes('/aircraft/')));
  }
  assert.deepEqual(
    plays.map(p => p[1]),
    air.slice(0, 2)
  );
}
coldStart('?airAudioBuild=air-qa', true, true)
  .then(() => coldStart('?airAudioBuild=../no', true, false))
  .then(() => coldStart('?airAudioBuild=air-qa', false, false))
  .then(() => run(false))
  .then(() => run(true))
  .then(() =>
    console.log(
      'A2 audio: gated loads, worker mirror, two passes, six releases, six impacts, fallback, mute/skip/reset passed.'
    )
  );
