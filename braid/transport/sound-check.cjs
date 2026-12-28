// Node-only transport mixer fixture. No Web Audio, browser, or network required.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const source = ['transport.js', 'sound.js'].map(k => readFileSync(__dirname + '/' + k, 'utf8')).join('\n');
const { combat, advance, transportMixer, transportOutput } = Function(
  'createSight',
  source + ';return {combat,advance,transportMixer,transportOutput}'
)(require('../world.js').createSight);
for (const air of [false, true]) {
  const s = combat(air),
    control = combat(air),
    events = [];
  const mix = transportMixer(name => events.push([s.t, name]));
  let peak = 0,
    stereo = 0;
  for (let i = 1; i <= (air ? 870 : 250); i++) {
    s.t = control.t = i / 20;
    advance(s, 0.05);
    advance(control, 0.05);
    const [l, r] = mix.render(s, 1200);
    for (let j = 0; j < l.length; j++) {
      peak = Math.max(peak, Math.abs(l[j]), Math.abs(r[j]));
      stereo += Math.abs(l[j] - r[j]);
    }
  }
  assert.deepEqual(s.crew, control.crew);
  assert.equal(s.random(), control.random());
  assert(peak > 0.1 && peak < 1 && stereo > 20);
  const has = (name, t) => events.some(([at, k]) => k === name && Math.abs(at - t) < 0.051);
  if (air) {
    assert(has('link', 4.85) && has('snap', 5.29) && has('snap', 6.9) && has('boot', 38.1));
    assert(!events.some(([, k]) => k === 'spray'));
  } else {
    assert(has('link', 5.3) && has('plate', 6.2) && has('spray', 6.2));
    assert(events.filter(([t, k]) => k === 'spray' && t > 6.2).length > 2);
    assert.equal(events.filter(([, k]) => k === 'impact').length, s.blocked);
  }
  console.log(air ? 'air' : 'sea', events.length, 'cues, peak', peak);
}
const s = combat(false),
  log = [],
  mix = transportMixer(k => log.push(k));
s.t = 6.2;
mix.seek(s);
mix.render(s, 64);
assert(!log.includes('plate'));
s.flashes = [{ block: true, x: 1, a: 20 }];
mix.render(s, 64);
mix.render(s, 64);
assert.equal(log.filter(k => k === 'impact').length, 1);
const muted = transportMixer(),
  loud = transportMixer();
function battle(stance, mixer) {
  const scene = combat(false);
  scene.crew[0].stance = stance;
  scene.flashes = [{ block: false, a: 18, x: 1 }];
  const samples = mixer.render(scene, 6000)[0];
  assert(samples.every(Number.isFinite));
  return samples;
}
assert.notDeepEqual(battle('prone', muted), battle('stand', loud));
let queued = 0;
const ctx = {
  state: 'running',
  currentTime: 0,
  resume() {},
  createGain() {
    return { gain: {}, connect() {}, disconnect() {} };
  },
  createBuffer(_, n) {
    return {
      getChannelData() {
        return new Float32Array(n);
      }
    };
  },
  createBufferSource() {
    return {
      connect() {},
      disconnect() {},
      start() {
        queued++;
      },
      stop() {
        queued--;
      }
    };
  }
};
const output = transportOutput(ctx);
output.update(s);
assert.equal(queued, 0);
output.set(true);
output.update(s);
assert.equal(queued, 1);
output.update(combat(true));
assert.equal(queued, 1);
output.set(false);
assert.equal(queued, 0);
console.log('No stale cues or duplicate impacts. Stance, RNG isolation, replay and mute passed.');
// Same contact point, different approach. Only the shallow path can produce a departing ricochet.
const strikeLog = [];
const steelMix = transportMixer(k => strikeLog.push(k));
const deckState = combat(false);
deckState.t = 2;
for (const a of [0, 95, 95]) {
  deckState.flashes = [{ block: true, x: 0, y: 5.12, a, b: 40 }];
  steelMix.render(deckState, 1200);
  if (!a) assert(!strikeLog.includes('skid'));
}
assert.equal(strikeLog.filter(k => k === 'impact').length, 3);
assert.equal(strikeLog.filter(k => k === 'skid').length, 1);
console.log('Direct hits, shallow deflections and ricochet cooldown passed.');
