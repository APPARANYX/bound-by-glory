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

// Cosmetic only: observe the objects already stepped by the world. Never consume
// sound sequence numbers or battle RNG, or tie playback to an interpolated frame.
function createHandFoley(b, groundAt) {
  const sources = new WeakMap();
  let serial = 0,
    last = -1,
    active = false;
  function source(obj) {
    let v = sources.get(obj);
    if (!v) {
      v = { foleyId: ++serial, x: obj.x, z: obj.z };
      sources.set(obj, v);
    }
    return v;
  }
  // Wire format: [loop id (0 for a transient), sound, gain, pan, pitch, low-pass].
  return function sample(ears, man) {
    if (b.time === last) return;
    last = b.time;
    const listener = man || ears;
    const on = ears.on && ears.foley !== false;
    const dt = b.dt + 1e-6;
    if (!b.grenades.length && !b.smokes.length && !b.engineers && !active) return;
    const shots = [],
      beds = [];
    function cue(obj, name, level, loop = false, reach = 38) {
      if (!on || level <= 0) return;
      const dx = obj.x - listener.x,
        dz = obj.z - listener.z;
      const d = Math.hypot(dx, dz);
      if (!(d < reach)) return;
      const id = obj.foleyId || source(obj).foleyId;
      const gain = (level * (1 - d / reach)) / (1 + 0.045 * d);
      if (gain < 0.003) return;
      const pan = Math.max(-0.85, Math.min(0.85, dx / Math.max(14, (man ? 0 : ears.alt || 0) * 1.4)));
      const rate = 0.94 + ((id * 37 + name.length * 11) % 13) * 0.01;
      const list = loop ? beds : shots;
      list.push([
        loop ? id : 0,
        name,
        +gain.toFixed(4),
        +pan.toFixed(3),
        +rate.toFixed(2),
        Math.round(14500 - (d / reach) * 11900)
      ]);
    }
    function body(g) {
      if (g.kind === 'satchel') return 'bag-';
      if (g.kind === 'smoke') return 'can-';
      return g.side === 0 ? 'steel-' : g.side === 1 ? 'stick-' : 'can-';
    }
    function contact(g, material, placed) {
      if (!on || Math.hypot(g.x - listener.x, g.z - listener.z) >= 38) return;
      const floor = g.on ? 'metal' : groundAt(b.terrain, g.x, g.z);
      const surface =
        floor === 'cobbles'
          ? 'stone'
          : ['metal', 'wood', 'water', 'sand', 'dirt'].includes(floor)
            ? floor
            : 'grass';
      cue(g, material + surface, placed ? 0.48 : 0.76);
    }
    for (const g of b.grenades) {
      if (g.kind === 'bottle') continue; // The new glass cloud owns the single shatter.
      const bag = g.kind === 'satchel',
        smoke = g.kind === 'smoke';
      const state = source(g);
      if (smoke && !state.thrown && g.t <= dt)
        cue({ x: g.sx, z: g.sz, foleyId: state.foleyId }, 'toss', 0.48, false, 24);
      state.thrown = true;
      if (g.bounced && !state.hit && g.t >= g.flightA) {
        state.hit = true;
        if (g.t - g.flightA < dt) cue({ x: g.ix, z: g.iz, foleyId: state.foleyId }, body(g) + 'stone', 0.52);
      }
      if (!g.landed) continue;
      if (!state.landed) {
        state.landed = true;
        if (g.t - g.flight < dt) contact(g, body(g), g.placed && !g.dropped);
      }
      if (!smoke) cue(g, bag ? 'rustle' : g.side === 1 ? 'rasp' : 'fizz', bag ? 0.105 : 0.155, true, 17);
    }
    for (const site of b.engineers?.sites || []) {
      const bag = site.charge;
      if (!bag || site.armedUntil == null || site.armedUntil <= b.time) continue;
      const state = source(bag);
      if (!state.landed) {
        state.landed = true;
        if (b.time - bag.at < dt) contact(bag, 'bag-', true);
      }
      cue(bag, 'rustle', 0.105, true, 17);
    }
    for (const cloud of b.smokes) {
      // Keep the sound at its origin even as the visual drifts away.
      const anchor = source(cloud);
      const glass = cloud.still,
        bright = cloud.look === 'M15',
        rough = cloud.look === 'Nb 39B';
      if (!anchor.opened) {
        anchor.opened = true;
        if (cloud.age <= dt)
          cue(anchor, glass ? 'glass' : bright ? 'snap' : rough ? 'knock' : 'pop', 0.83, false, 54);
      }
      const tail = glass ? 1 - cloud.age / 1.3 : Math.min(1, cloud.life / 4);
      cue(
        anchor,
        glass ? 'rush' : bright ? 'crackle' : rough ? 'sputter' : 'hiss',
        // The sustained hiss alone gets a quarter of its former linear gain.
        tail * (glass ? 0.62 : bright || rough ? 0.35 : 0.35 * 0.25),
        true,
        33
      );
    }
    // Bound both the bridge packet and the mixer. One empty update retires the final bed.
    function loudest(rows, cap) {
      if (rows.length > cap) {
        rows.sort((a, b) => b[2] - a[2]);
        rows.length = cap;
      }
    }
    loudest(beds, 4);
    loudest(shots, 6);
    const send = active || shots.length || beds.length;
    active = beds.length > 0;
    if (send) return shots.concat(beds);
  };
}
