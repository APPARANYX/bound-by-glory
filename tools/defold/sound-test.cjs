// The browser's sound (page-sound.js, on what sound.js records of audio.js) against audio.js itself on the
// same Web Audio, as the Lab runs it: two identical battles must start the same clips at the same moments
// through the same low-pass, gain, pan and limiter; each flag takes out its own part only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createBattle } = require('../../braid/world.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

// A Web Audio that notes each start: the nodes on its way out, in order, with their values.
function webAudio() {
  const plays = [],
    live = [];
  let stops = 0;
  // A clip's decoded form: enough for the page's loop maker (sample rate, channels, samples), and a name.
  const audioBuffer = (url, length = 48000, sampleRate = 48000) => ({
    url,
    length,
    sampleRate,
    numberOfChannels: 1,
    duration: length / sampleRate,
    getChannelData: () => new Float32Array(length)
  });
  class AudioContext {
    constructor() {
      Object.assign(this, { state: 'suspended', currentTime: 0, destination: { kind: 'out' } });
      AudioContext.last = this;
    }
    node(kind, values = {}) {
      const n = { kind, to: null, connect: to => (n.to = to), disconnect: () => (n.to = null) };
      for (const k of Object.keys(values)) n[k] = { value: values[k], setTargetAtTime(v) { this.value = v; } };
      return n;
    }
    createGain = () => this.node('gain', { gain: 1 });
    createBiquadFilter = () => this.node('filter', { frequency: 350 });
    createStereoPanner = () => this.node('pan', { pan: 0 });
    createDynamicsCompressor = () => this.node('limiter', { threshold: -24, ratio: 12 });
    createBuffer = (channels, length, sampleRate) => audioBuffer('made', length, sampleRate);
    createBufferSource() {
      const s = this.node('source', { playbackRate: 1 });
      s.start = at => {
        const one = { clip: s.buffer.url, at: +at.toFixed(4), rate: s.playbackRate.value, gain: 1 };
        for (let n = s.to; n; n = n.to) {
          if (n.kind === 'gain') one.gain *= n.gain.value;
          if (n.kind === 'filter') Object.assign(one, { type: n.type, lowpass: n.frequency.value });
          if (n.kind === 'pan') one.pan = n.pan.value;
          if (n.kind === 'limiter') one.limit = [n.threshold.value, n.ratio.value];
          one.end = n.kind;
        }
        one.gain = +one.gain.toFixed(9);
        plays.push(one);
        live.push({ s, until: at + 1.5 });
      };
      s.stop = () => {
        stops++;
      };
      return s;
    }
    decodeAudioData(data, done) {
      done(audioBuffer(data.url));
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
  }
  return {
    AudioContext,
    plays,
    stops: () => stops,
    // audio.js times the guns' tails by the wall clock: the battle's here.
    Date: { now: () => 1e6 + 1000 * AudioContext.last.currentTime },
    advance(t) {
      AudioContext.last.currentTime = t;
      for (let i = live.length - 1; i >= 0; i--) if (live[i].until <= t) live.splice(i, 1)[0].s.onended();
    }
  };
}
const manifest = JSON.parse(read('../../Assets/audio/manifest.json'));
const SITE = 'https://site/audio/';
const fetched = url =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve(manifest),
    arrayBuffer: () => Promise.resolve({ url: String(url).replace(SITE, '') })
  });
const battle = () => createBattle({ scenario: 'meeting', seed: 7 });
const TICKS = 900;
const listener = i => ({ x: 250 + 40 * Math.sin(i / 90), z: 250, alt: 20 + (i % 300) / 5 });

// The Lab: audio.js on the page's own Web Audio.
async function lab() {
  const web = webAudio(),
    page = { window: { AudioContext: web.AudioContext }, fetch: fetched, Date: web.Date };
  vm.runInNewContext(read('../../braid/audio.js'), page);
  const audio = page.BraidAudio.create({ base: SITE }),
    b = battle();
  audio.setEnabled(true);
  for (let i = 0; i < 5; i++) await settle();
  for (let i = 0; i < TICKS; i++) {
    b.step();
    web.advance(i / 10);
    audio.update(b, listener(i), 1);
    await settle();
  }
  return web.plays;
}
// The game in a browser: audio.js on sound.js in the bundle, its plays handed to page-sound.js in the page.
async function game(filter, limit) {
  const web = webAudio(),
    keys = {},
    window = { AudioContext: web.AudioContext, addEventListener: (k, f) => (keys[k] = f) },
    host = vm.runInNewContext(read('sound.js') + ';createSoundHost()', {}),
    bundle = { window: host.window, fetch: host.fetch, Date: web.Date };
  vm.runInNewContext(read('../../braid/audio.js'), bundle);
  const start = vm.runInNewContext(read('page-sound.js').trim().replace(/;$/, ''), {
    window,
    fetch: fetched
  });
  assert.equal(start(filter, limit), 'ready');
  const page = window.__braidSound,
    audio = bundle.BraidAudio.create({ base: host.base }),
    b = battle();
  // Until the page is clicked nothing sounds, and nothing waits either.
  page.play([[99, 'none', 1, 0, 1, 0, 900]]);
  assert.deepEqual(JSON.parse(page.events()).ended, [99]);
  assert.equal(web.plays.length, 0);
  keys.pointerdown();
  const hear = (at, m) => {
    const e = JSON.parse(page.events());
    host.input(at, m, e.loaded, e.ended);
  };
  const answer = () => {
    const out = JSON.parse(JSON.stringify(host.drain()));
    for (const name of out.need) page.load(name, SITE + name.replace(/^audio\//, ''));
    page.play(out.play);
  };
  hear(0, manifest);
  audio.setEnabled(true);
  for (let i = 0; i < 5; i++) {
    await settle();
    answer();
    await settle();
    hear(0);
  }
  for (let i = 0; i < TICKS; i++) {
    b.step();
    web.advance(i / 10);
    hear(i / 10);
    audio.update(b, listener(i), 1);
    answer();
    for (let k = 0; k < 2; k++) await settle();
  }
  page.stop();
  return web.plays;
}

// A tank's engine/tracks run on loops; a new battle's stop must silence those too (page-sound.js stop).
async function loopsStop() {
  const web = webAudio(),
    keys = {},
    window = { AudioContext: web.AudioContext, addEventListener: (k, f) => (keys[k] = f) };
  const start = vm.runInNewContext(read('page-sound.js').trim().replace(/;$/, ''), {
    window,
    fetch: fetched
  });
  assert.equal(start(true, true), 'ready');
  keys.pointerdown(); // Web Audio unlocked, as a tap
  const page = window.__braidSound;
  page.load('tank/engine-idle-us-01.mp3', 'tank-audio/tank-engine-idle-us-01.mp3');
  for (let i = 0; i < 5; i++) await settle();
  const beforePlays = web.plays.length;
  page.loops([['engine', 'tank/engine-idle-us-01.mp3', 1, 0, 1, 24000]]);
  assert.ok(web.plays.length > beforePlays, 'the loop is running');
  const before = web.stops();
  page.stop();
  assert.ok(web.stops() > before, 'stop silences the loop');
}

(async () => {
  const want = await lab(),
    [got, open, bare] = await Promise.all([game(true, true), game(false, true), game(true, false)]);
  assert.ok(want.length > 50, 'the battle sounds: ' + want.length);
  // A clip first needed in the battle comes a tick later in the game (it is asked of the page): those plays
  // may be missing on one side.
  const key = p => JSON.stringify([p.clip, p.at, p.rate, p.gain, p.pan, p.lowpass, p.type, p.limit, p.end]);
  const have = new Set(got.map(key)),
    same = want.filter(p => have.has(key(p))).length;
  assert.ok(same >= want.length * 0.98, same + ' of ' + want.length + ' plays the same');
  assert.ok(got.length <= want.length * 1.02, 'no more plays than the Lab: ' + got.length);
  const low = got.map(p => p.lowpass);
  assert.ok(got.every(p => p.type === 'lowpass' && p.limit[0] === -10 && p.limit[1] === 6));
  assert.ok(open.length && open.every(p => p.lowpass === undefined && p.limit));
  assert.ok(bare.length && bare.every(p => p.lowpass && !p.limit && p.end === 'out'));
  await loopsStop();
  console.log(
    `sound: ${same} of the Lab's ${want.length} plays the same in the game's page (${got.length}); low-pass ${Math.round(Math.min(...low))} to ${Math.round(Math.max(...low))} Hz`
  );
})();
// Drive the actual page sound functions with a fake audio clock and no network.
function handFoley() {
  const listen = vm.runInNewContext(read('sound.js') + ';createHandFoley');
  const state = { time: 0, dt: 0.1, smokes: [], grenades: [] };
  const ears = { on: true, x: 0, z: 0, alt: 2 };
  let surface = 'wood';
  const sample = listen(state, () => surface);
  function step() {
    state.time += 0.1;
    return JSON.parse(JSON.stringify(sample(ears) || []));
  }
  const names = () => step().map(r => r[1]);
  const gr = { sx: 0, sz: 0, x: 5, z: 2, t: 0.1, flight: 1, kind: 'smoke' };
  state.grenades.push(gr);
  assert.deepEqual(names(), ['toss']);
  assert.equal(sample(ears), undefined, 'no duplicate at the same tick');
  Object.assign(gr, { t: 1, landed: true });
  assert.deepEqual(names(), ['can-wood']);
  assert.deepEqual(names(), []);
  const web = webAudio(), keys = {};
  const window = { AudioContext: web.AudioContext, addEventListener: (k, f) => (keys[k] = f) };
  vm.runInNewContext(read('page-sound.js').trim().replace(/;$/, ''), { window })(true, true);
  const page = window.__braidSound;
  keys.pointerdown();
  const buffers = [];
  web.AudioContext.last.createBuffer = (_, length, sampleRate) => {
    const data = new Float32Array(length);
    buffers.push(data);
    return { duration: length / sampleRate, getChannelData: () => data };
  };
  state.grenades.length = 0;
  for (const [look, opening, tail] of [
    ['M15', 'snap', 'crackle'], ['AN-M8', 'pop', 'hiss'], ['Nb 39B', 'knock', 'sputter'], ['B2H', 'glass', 'rush']
  ]) {
    const cloud = { look, x: -4, z: 1, age: 0.1, life: 10, still: look === 'B2H' };
    state.smokes = [cloud];
    const rows = step(), n = web.plays.length;
    assert.deepEqual(rows.map(r => r[1]), [opening, tail]);
    assert(rows[1][3] < 0 && rows[1][0] > 0);
    page.hand(rows);
    cloud.x = 98;
    const next = step();
    assert.deepEqual(next, [rows[1]], 'the source stays behind the drifting cloud');
    page.hand(next);
    assert.equal(web.plays.length, n + 2, 'no restarting the same loop');
    const before = web.stops();
    ears.on = false;
    page.hand(step());
    assert.equal(web.stops(), before + 1);
    cloud.age = 2;
    ears.on = true;
    assert.deepEqual(names(), cloud.still ? [] : [tail], 'no replay on unmute');
    state.smokes = [];
    assert.deepEqual(names(), []);
    page.quietHand();
  }
  // Compare the direct mix, fade and distance law without altering other smoke voices.
  for (const [look, level] of [['AN-M8', 0.0875], [undefined, 0.0875], ['M15', 0.35], ['Nb 39B', 0.35]]) {
    const cloud = { look, x: 0, z: 0, age: 0, life: 10 };
    state.smokes = [cloud];
    assert.deepEqual(step().map(row => row[2]), [0.83, level]);
    cloud.life = 2;
    assert.equal(step()[0][2], +(level / 2).toFixed(4));
    cloud.life = 10;
    ears.x = 11;
    assert.equal(step()[0][2], +((level * (1 - 11 / 33)) / (1 + 0.045 * 11)).toFixed(4));
    ears.x = 0;
    state.smokes = [];
    step();
  }
  // Replay the same contact on each side. The material stays audible under both signatures.
  for (const floor of ['wood', 'metal', 'dirt', 'water', 'cobbles', 'grass', 'sand']) {
    surface = floor;
    const hits = [];
    for (const [side, body, tail] of [[0, 'steel', 'fizz'], [1, 'stick', 'rasp']]) {
      const g = { side, t: 0.6, flight: 1, flightA: 0.6, bounced: true, ix: 5, iz: 0, x: 4, z: 1 };
      state.grenades = [g];
      assert.deepEqual(names(), [body + '-stone']);
      Object.assign(g, { landed: true, t: 1 });
      const rows = step();
      assert.deepEqual(rows.map(r => r[1]), [body + '-' + (floor === 'cobbles' ? 'stone' : floor), tail]);
      const n = buffers.length;
      page.hand(rows);
      hits.push(buffers[n]);
      assert.deepEqual(names(), [tail]);
      page.quietHand();
    }
    assert.notDeepEqual(hits[0], hits[1]);
  }
  const regular = { t: 0.6, flight: 1, flightA: 0.6, bounced: true, ix: 5, iz: 0, x: 4, z: 1 };
  state.grenades = [regular];
  assert.deepEqual(names(), ['can-stone']);
  Object.assign(regular, { landed: true, t: 1 });
  surface = 'grass';
  assert.deepEqual(names(), ['can-grass', 'fizz']);
  assert.deepEqual(names(), ['fizz']);
  state.grenades = [];
  assert.deepEqual(names(), []);
  for (const floor of ['wood','metal','dirt','water','cobbles','grass','sand']) {
    surface = floor;
    const bag = { x: 1, z: 2, kind: 'satchel', t: 1, flight: 1, landed: true };
    state.grenades = [bag];
    const rows = step();
    assert.deepEqual(rows.map(r => r[1]), ['bag-' + (surface === 'cobbles' ? 'stone' : surface), 'rustle']);
    page.hand(rows);
    page.quietHand();
  }
  state.grenades = [];
  state.engineers = { sites: [{ armedUntil: state.time + 10, charge: { at: state.time, x: 2, z: 0 } }] };
  assert.deepEqual(names(), ['bag-sand', 'rustle']);
  assert.deepEqual(names(), ['rustle']);
  state.engineers.sites = [];
  state.smokes = [{ x: 90, z: 0, age: 0.1, life: 2 }];
  assert.deepEqual(names(), []);
  state.smokes = Array.from({ length: 20 }, (_, i) => ({ x: 20 - i, z: 0, age: 0.1, life: 10 }));
  const many = step();
  assert.equal(many.filter(r => r[0]).length, 4);
  assert.equal(many.length, 10);
  const before = web.stops();
  page.hand(many);
  page.stop();
  assert.equal(web.stops(), before + 10);
  assert(web.plays.every(p => p.gain >= 0 && p.rate >= 0.94 && p.rate <= 1.06 && Number.isFinite(p.pan)));
  assert(buffers.length >= 16);
  for (const data of buffers) {
    assert(data.some(v => Math.abs(v) > 0.05));
    assert(data.every(v => Number.isFinite(v) && Math.abs(v) < 1));
    assert.equal(Math.abs(data[0]), 0);
    assert.equal(Math.abs(data[data.length - 1]), 0);
  }
  console.log('Hand foley: four clouds, bounce, landing, placed and thrown bags, range, overlap cap, mute and reset passed');
}
handFoley();

async function fragMix(missing) {
  const host = vm.runInNewContext(read('sound.js') + ';createSoundHost()');
  const bundle = { window: host.window, fetch: host.fetch };
  vm.runInNewContext(read('../../braid/audio.js'), bundle);
  const mix = bundle.BraidAudio.create({ base: host.base });
  const b = { sounds: [], order: [], time: 0 }, ear = { x: 0, z: 0, alt: 1, handSound: true };
  const takes = manifest.categories.grenades.explosion;
  host.input(0, { categories: { grenades: { explosion: takes } } });
  assert(await mix.setEnabled(true, b));
  mix.update(b, ear, 1);
  host.input(1, null, host.drain().need.map(url => [url, !missing || url.endsWith(takes[2])]));
  await settle();
  function hear(event) {
    b.sounds.push({ kind: 'explosion', x: 8, z: 0, seq: b.sounds.length + 1, ...event });
    mix.update(b, ear, 1);
    mix.update(b, ear, 1);
    return host.drain().play;
  }
  for (const side of [0, 1]) {
    const plays = hear({ frag: true, side });
    assert.equal(plays.length, 1);
    const [, path, gain, pan, rate, delay] = plays[0];
    assert.equal(path, 'audio/' + takes[missing ? 2 : side]);
    assert(gain > 0 && pan > 0 && delay > 0 && (side ? rate < 1 : rate > 1));
  }
  if (!missing) {
    assert.equal(hear({ side: 1 })[0][4], 1);
    ear.handSound = false;
    assert.equal(hear({ frag: true, side: 1 })[0][4], 1);
    ear.handSound = true;
    await mix.setEnabled(false, b);
    assert.equal(hear({ frag: true, side: 0 }).length, 0);
  }
}
Promise.all([fragMix(false), fragMix(true)]).then(() => console.log('Frag mix and fallback OK'));

