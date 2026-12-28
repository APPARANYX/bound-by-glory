// Called inside the generated game. No timers, DOM or Node dependencies.
/* The Lab's sound (braid/audio.js) runs here unchanged, on a Web Audio of its own: every clip it starts is
   recorded (its file, gain, pan, rate, low-pass and delay) for the game to play, and every clip it loads is
   asked of the game, which streams it from the site as the Lab does (listen.lua). Nothing is copied into the
   repo or the build. The host hands audio.js a window with this AudioContext and a fetch for its manifest
   and clips; the battle (battle.js) passes the listener each tick and gets back what to play. */
/* local: manifest categories ({category: {key: [clip]}}) the site's manifest may not have yet: the soldier foley
   (live.cjs takes them from Assets/audio/manifest.json), whose clips the game's web build carries beside its page
   until the site has them. A key the site's manifest has is the site's; the others are named local/<clip> for
   the game to fetch from there (listen.lua). */
function createSoundHost(local) {
  let manifest = null,
    clock = 0, // seconds: the game's wall clock (Web Audio's currentTime)
    nextId = 1;
  const waiting = new Map(), // clip url -> the fetch's resolvers, until the game has it (or not)
    asked = [],
    played = [],
    stopped = [],
    sources = new Map(); // id -> source, until the game says it ended

  function node(extra) {
    const n = Object.assign({ out: null }, extra);
    n.connect = to => {
      n.out = to;
      return to;
    };
    return n;
  }
  const param = v => ({ value: v });
  const context = {
    state: 'running',
    get currentTime() {
      return clock;
    },
    destination: node({ kind: 'destination' }),
    resume: () => Promise.resolve(),
    createGain: () => node({ kind: 'gain', gain: param(1) }),
    createDynamicsCompressor: () => node({ kind: 'compressor', threshold: param(-24), ratio: param(12) }),
    createBiquadFilter: () => node({ kind: 'filter', type: 'lowpass', frequency: param(24000) }),
    createStereoPanner: () => node({ kind: 'pan', pan: param(0) }),
    createBufferSource() {
      const s = node({ kind: 'source', buffer: null, playbackRate: param(1), onended: null });
      s.start = (when, offset) => {
        // Down the chain audio.js built: low-pass, gain, pan, then the master (whose gain is the volume).
        const one = {
          id: nextId++,
          url: s.buffer && s.buffer.url,
          rate: s.playbackRate.value,
          gain: 1,
          pan: 0
        };
        for (let n = s.out; n; n = n.out) {
          if (n.kind === 'filter') one.lowpass = n.frequency.value;
          else if (n.kind === 'gain') one.gain *= n.gain.value;
          else if (n.kind === 'pan') one.pan = n.pan.value;
        }
        one.delay = Math.max(0, (when || 0) - clock);
        if (!one.url) return;
        sources.set(one.id, s);
        // AudioBufferSource.stop(): only the requested one-shot, never a tank or soldier.
        s.stop = () => {
          if (!sources.delete(one.id)) return;
          stopped.push(one.id);
          if (s.onended) s.onended();
        };
        played.push([one.id, one.url, one.gain, one.pan, one.rate, one.delay, one.lowpass || 0]);
        // A clip started past its first offset seconds (audio.js: a take's lead-in): 8th.
        if (offset > 0) played[played.length - 1].push(offset);
      };
      return s;
    },
    // A clip the game has: a name, decoded where it plays.
    decodeAudioData: (data, done) => done({ url: data.url })
  };
  function AudioContext() {
    return context;
  }
  function fetch(url) {
    url = String(url);
    if (/manifest\.json$/.test(url.split('?')[0]))
      return manifest
        ? Promise.resolve({ ok: true, json: () => Promise.resolve(manifest) })
        : Promise.reject(new Error('no manifest yet'));
    return new Promise(resolve => {
      if (!waiting.has(url)) asked.push(url);
      const list = waiting.get(url) || [];
      list.push(resolve);
      waiting.set(url, list);
    });
  }
  return {
    base: 'audio/', // the clips' names as audio.js asks for them; the game maps them to the site (listen.lua)
    window: { AudioContext },
    fetch,
    // The game's input each tick: its clock (s), the manifest once, the clips it has fetched ([url, ok]) and
    // the plays that have ended (ids).
    input(at, m, loaded, ended) {
      if (at != null) clock = at;
      if (m && !manifest) {
        manifest = m;
        const cats = (m.categories = m.categories || {});
        for (const [name, keys] of Object.entries(local || {})) {
          const into = (cats[name] = cats[name] || {});
          for (const [key, clips] of Object.entries(keys))
            if (!into[key] || !into[key].length) into[key] = clips.map(c => 'local/' + c);
        }
      }
      for (const [url, ok] of loaded || []) {
        const list = waiting.get(url) || [];
        waiting.delete(url);
        for (const resolve of list)
          resolve({ ok: !!ok, status: ok ? 200 : 404, arrayBuffer: () => ({ url }) });
      }
      for (const id of ended || []) {
        const s = sources.get(id);
        sources.delete(id);
        if (s && s.onended) s.onended();
      }
    },
    hasManifest: () => !!manifest,
    // What to play ([id, url, gain, pan, rate, delay s, low-pass Hz]) and the clips to fetch, since last asked.
    drain() {
      const out = { play: played.splice(0), need: asked.splice(0) };
      if (stopped.length) out.stop = stopped.splice(0);
      return out;
    }
  };
}
