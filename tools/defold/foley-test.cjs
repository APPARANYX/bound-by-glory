// Soldier foley (braid/audio.js: footsteps by ground, cloth at a change of stance, gear and buckles): what each
// map's ground is under a man's boots; that a man heard close by steps as often as the distance he covers says,
// on the clips of the ground he is on; that the game's bundle (sound.js) hears the same as the Lab; and that
// foley off (?foley=0) takes out only the foley, every other play the same.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createBattle } = require('../../braid/world.js');
const { groundAt, foleyLevel, foleyTrim } = require('../../braid/audio.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

// The ground of each map: what it has, sampled every 2 m.
function grounds(scenario, climate) {
  const b = createBattle({ scenario, seed: 7 }),
    T = b.terrain,
    seen = {};
  globalThis.BraidClimate = climate ? { enabled: true, options: climate } : undefined;
  for (let x = 1; x < T.size; x += 2) for (let z = 1; z < T.size; z += 2) seen[groundAt(T, x, z)] = 1;
  delete globalThis.BraidClimate;
  return Object.keys(seen).sort();
}
const has = (list, ...want) => want.forEach(g => assert.ok(list.includes(g), g + ' in ' + list));
has(grounds('meeting'), 'grass');
has(grounds('urban-town'), 'cobbles', 'wood');
has(grounds('ardennes'), 'dirt');
has(grounds('desert'), 'sand');
has(grounds('polders'), 'mud');
has(grounds('landing'), 'water', 'sand', 'wood');
// Rivers: a ford is waded, bridges carry the deck climate.js draws (planks, stone, steel).
const river = ['tuscany', 'urban-village', 'polders', 'ardennes'].find(
  s =>
    createBattle({ scenario: s, seed: 7 }).terrain.watercourse &&
    !createBattle({ scenario: s, seed: 7 }).terrain.watercourse.sea
);
if (river) has(grounds(river, { weather: 'clear' }), 'water', 'metal');
const winter = grounds('urban-town', { weather: 'snow' });
has(winter, 'snow', 'wood');
assert.ok(!winter.includes('grass') && !winter.includes('cobbles'), 'snow lies outdoors: ' + winter);
has(grounds('ardennes', { weather: 'rain' }), 'mud');

// Loudness by distance: the inverse-distance law at a man's ear height, whatever the camera's height (Ivan
// 2026-12-24: a man 10 m off must not sound on top of you). -6 dB a doubling; gone by 30 m.
const dB = h => 20 * Math.log10(foleyLevel(h) / foleyLevel(0));
assert.ok(
  Math.abs(dB(1.7 * Math.sqrt(3)) + 6) < 0.2,
  '-6 dB at twice the ear distance: ' + dB(1.7 * Math.sqrt(3))
);
assert.ok(dB(10) < -15 && dB(10) > -16.5, 'a man 10 m off: ' + dB(10).toFixed(1) + ' dB');
assert.ok(foleyLevel(30) === 0 && foleyLevel(26) > 0, 'faded out at 30 m');

// The game build's own clips are named local/<clip> (sound.js) until the site's manifest has them. The
// mastered takes' lead-in and gain must still be found for that name, or a step lands late and quiet.
assert.deepEqual(foleyTrim('footsteps/dirt/walk-03.mp3'), [0.22, 1]);
assert.deepEqual(foleyTrim('local/footsteps/dirt/walk-03.mp3'), [0.22, 1]);
assert.deepEqual(foleyTrim('local/footsteps/metal/walk-02.mp3'), [0, 2]);
assert.deepEqual(foleyTrim('local/footsteps/mud/walk-02.mp3'), [0.4, 1]);
assert.equal(foleyTrim('local/footsteps/sand/walk-01.mp3'), null);

// A Web Audio that notes each start (clip, when, gain).
function webAudio() {
  const plays = [],
    live = [];
  class AudioContext {
    constructor() {
      Object.assign(this, { state: 'suspended', currentTime: 0, destination: { kind: 'out' } });
      AudioContext.last = this;
    }
    node(kind, values = {}) {
      const n = { kind, to: null, connect: to => (n.to = to) };
      for (const k of Object.keys(values)) n[k] = { value: values[k] };
      return n;
    }
    createGain = () => this.node('gain', { gain: 1 });
    createBiquadFilter = () => this.node('filter', { frequency: 350 });
    createStereoPanner = () => this.node('pan', { pan: 0 });
    createDynamicsCompressor = () => this.node('limiter', { threshold: -24, ratio: 12 });
    createBufferSource() {
      const s = this.node('source', { playbackRate: 1 });
      s.start = at => {
        let gain = 1;
        for (let n = s.to; n; n = n.to) if (n.kind === 'gain') gain *= n.gain.value;
        plays.push({
          clip: s.buffer.url,
          at: +at.toFixed(4),
          gain: +gain.toFixed(9),
          rate: s.playbackRate.value
        });
        live.push({ s, until: at + 1.2 });
      };
      return s;
    }
    decodeAudioData(data, done) {
      done({ url: data.url });
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
  }
  return {
    AudioContext,
    plays,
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
    json: () => Promise.resolve(JSON.parse(JSON.stringify(manifest))),
    arrayBuffer: () => Promise.resolve({ url: String(url).replace(SITE, '') })
  });
const TICKS = 600;
const MAN = 3; // heard from just above him, as in the player view

// The Lab's audio.js (or the game's bundle: sound.js hands it the manifest and the clips) following one man.
async function run(scenario, foley, bundle) {
  const web = webAudio();
  let audio,
    host,
    clock = 0;
  const Date = { now: () => 1e6 + 1000 * clock };
  if (bundle) {
    // The site's manifest without the foley: sound.js adds it from the game's own (local/<clip>).
    const site = JSON.parse(JSON.stringify(manifest)),
      local = { footsteps: site.categories.footsteps, foley: site.categories.foley };
    delete site.categories.foley;
    site.categories.footsteps = Object.fromEntries(
      Object.entries(site.categories.footsteps).filter(([, l]) => /^footsteps\/0/.test(l[0]))
    );
    host = vm.runInNewContext(read('sound.js') + ';createSoundHost(' + JSON.stringify(local) + ')', {});
    const ctx = { window: host.window, fetch: host.fetch, Date };
    vm.runInNewContext(read('../../braid/audio.js'), ctx);
    audio = ctx.BraidAudio.create({ base: host.base, foley });
    host.input(0, site);
  } else {
    const ctx = { window: { AudioContext: web.AudioContext }, fetch: fetched, Date };
    vm.runInNewContext(read('../../braid/audio.js'), ctx);
    audio = ctx.BraidAudio.create({ base: SITE, foley });
  }
  const b = createBattle({ scenario, seed: 7 });
  let man = null,
    walked = 0,
    last = null;
  let playing = [];
  const answer = at => {
    if (!host) return;
    const out = host.drain(),
      ended = playing.filter(p => p.until <= at).map(p => p.id);
    playing = playing.filter(p => p.until > at);
    host.input(
      at,
      null,
      out.need.map(u => [u, true]),
      ended
    );
    for (const p of out.play) {
      web.plays.push({ clip: p[1], at: +(at + p[5]).toFixed(4), gain: p[2] });
      playing.push({ id: p[0], until: at + p[5] + 1.2 });
    }
  };
  audio.setEnabled(true);
  for (let i = 0; i < 6; i++) {
    await settle();
    answer(0);
    await settle();
  }
  for (let i = 0; i < TICKS; i++) {
    b.step();
    if (man == null || !b.bodies[man].alive) {
      man = b.order.find(k => b.bodies[k].alive && b.bodies[k].moving);
      last = null;
    }
    const m = man != null ? b.bodies[man] : null;
    if (m && last) walked += Math.hypot(m.x - last.x, m.z - last.z);
    last = m && { x: m.x, z: m.z };
    clock = i / 10;
    if (!bundle) web.advance(i / 10);
    audio.update(b, m ? { x: m.x, z: m.z, alt: MAN } : { x: 0, z: 0, alt: 999 }, 1);
    answer(i / 10);
    for (let k = 0; k < 2; k++) await settle();
  }
  return { plays: web.plays, walked };
}
const isFoley = p => /(^|\/)(footsteps|foley)\//.test(p.clip);

(async () => {
  const out = [];
  for (const scenario of ['meeting', 'urban-town', 'desert']) {
    const on = await run(scenario, true),
      off = await run(scenario, false),
      steps = on.plays.filter(p => /footsteps\//.test(p.clip)),
      foley = on.plays.filter(p => /\/foley\/|^foley\//.test(p.clip));
    // A stride per 0.75 to 1.4 m of what he covered (the man followed, and men near him), at most 8 a look.
    assert.ok(
      steps.length >= on.walked / 1.4,
      `${scenario}: ${steps.length} steps for ${on.walked.toFixed(0)} m`
    );
    assert.ok(
      off.plays.every(p => !isFoley(p)),
      scenario + ': foley off plays none'
    );
    // Off, everything else is as it was: the same clips at the same moments.
    const key = p => p.clip + '@' + p.at + '#' + p.gain;
    const rest = new Set(on.plays.filter(p => !isFoley(p)).map(key)),
      kept = off.plays.filter(p => rest.has(key(p))).length;
    assert.ok(
      kept >= off.plays.length * 0.99,
      `${scenario}: ${kept} of ${off.plays.length} other plays kept`
    );
    const kinds = {};
    for (const p of steps) kinds[p.clip.split('/')[1]] = (kinds[p.clip.split('/')[1]] || 0) + 1;
    out.push(
      `${scenario} ${steps.length} steps (${JSON.stringify(kinds)}), ${foley.length} cloth/gear, ${on.walked.toFixed(0)} m`
    );
    if (scenario === 'desert') assert.ok(kinds.sand, 'desert steps are sand');
    if (scenario === 'urban-town')
      assert.ok(kinds['004-cobbled-street'] || kinds.wood, 'town steps are paved or floors');
  }
  // The game's bundle: foley the site's manifest lacks comes as local/<clip>, the rest from the site.
  const game = await run('desert', true, true),
    lab = await run('desert', true);
  const gs = game.plays.filter(isFoley);
  assert.ok(gs.length >= lab.plays.filter(isFoley).length * 0.9, `game ${gs.length} foley plays`);
  assert.ok(
    gs.some(p => p.clip.startsWith('audio/local/footsteps/sand/')),
    'sand steps come from the game build'
  );
  console.log('foley: ' + out.join('; ') + `; game bundle ${gs.length} foley plays`);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
