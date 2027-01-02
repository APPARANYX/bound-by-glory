/* The browser's sound for the game (listen.lua runs this in the page): Defold's mixer has no filter and no
   limiter, so in a browser each clip audio.js starts plays on the page's own Web Audio, wired as audio.js wires
   it in the Lab: a low-pass (the further, the duller), its gain and pan, then one gentle limiter over all, so a
   firefight cannot clip. ?soundFilter=0 leaves the low-pass out, ?soundLimit=0 the limiter; both: Defold's own
   mixer plays, as before. The clips are the Lab's own files, fetched as the Lab does. */
(function (filter, limit, synth) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return 'none';
  const old = window.__braidSound;
  if (old) return 'ready';
  let ac;
  try {
    ac = new AC();
  } catch (e) {
    return 'none';
  }
  let out = ac.destination;
  if (limit) {
    out = ac.createDynamicsCompressor();
    out.threshold.value = -10;
    out.ratio.value = 6;
    out.connect(ac.destination);
  }
  // A browser lets a page sound only from a click, tap or key (and iOS stops it after a call).
  const unlock = () => {
    if (ac.state !== 'running') ac.resume().catch(() => {});
  };
  for (const kind of ['pointerdown', 'pointerup', 'touchend', 'keydown'])
    window.addEventListener(kind, unlock, { capture: true, passive: true });

  const clips = new Map(), // name -> its AudioBuffer
    playing = new Map(), // id -> its source
    seamless = new Map(), // name -> its AudioBuffer made to loop
    running = new Map(); // key -> a loop's nodes
  /* A clip that repeats without a gap: an MP3 decodes with some silence at both ends in some browsers, so 60 ms
     come off each, and the last quarter second fades into the first. */
  function loopOf(name) {
    if (seamless.has(name)) return seamless.get(name);
    const from = clips.get(name);
    if (!from) return null;
    const cut = Math.round(0.06 * from.sampleRate),
      fade = Math.round(0.25 * from.sampleRate),
      length = from.length - 2 * cut - fade;
    if (length < 2 * fade) return null;
    const to = ac.createBuffer(from.numberOfChannels, length, from.sampleRate);
    for (let c = 0; c < from.numberOfChannels; c++) {
      const a = from.getChannelData(c),
        b = to.getChannelData(c);
      for (let i = 0; i < length; i++) b[i] = a[cut + i];
      for (let i = 0; i < fade; i++) {
        const t = ((i / fade) * Math.PI) / 2;
        b[i] = b[i] * Math.sin(t) + a[cut + length + i] * Math.cos(t);
      }
    }
    seamless.set(name, to);
    return to;
  }
  let loaded = [],
    ended = [];
  // The field clock selects each tenth of a second. No independent clock,
  // music track or second context. Pausing the battle stops new buffers.
  let beachAt = 0,
    lastBeach = -1,
    beachSeed = 71,
    surf = 0;
  const sea = new Set();
  function quietBeach() {
    for (const source of sea) source.stop();
    sea.clear();
    beachAt = 0;
    lastBeach = -1;
    beachSeed = 71;
    surf = 0;
  }
  function beach(t) {
    if (t < lastBeach) quietBeach();
    if (t === lastBeach || t <= 0 || ac.state !== 'running') return;
    lastBeach = t;
    const rampAt = 14,
      openAt = rampAt + 0.9,
      coastAt = rampAt - 1.4;
    const rate = 24000;
    const buf = ac.createBuffer(2, rate / 10, rate);
    const left = buf.getChannelData(0),
      right = buf.getChannelData(1);
    const noise = () => (beachSeed = (beachSeed * 16807) % 2147483647) / 1073741824 - 1;
    for (let i = 0; i < left.length; i++) {
      const at = t - 0.1 + i / rate,
        w = 2 * Math.PI * at;
      const coast = Math.min(1, Math.max(0, (at - coastAt) / 1.4));
      const motor = 2 * Math.PI * (37 * at - 12 * coast * (at - coastAt - 0.7 * coast));
      const engine =
        (Math.sin(motor) + 0.36 * Math.sin(2 * motor) + 0.23 * Math.sin(5 * motor)) * (0.082 - 0.062 * coast);
      const fade = Math.max(0, Math.min(1, at * 8, (openAt + 2.8 - at) * 0.65));
      const hiss = noise();
      surf += 0.06 * (hiss - surf);
      const wave = surf * (0.14 + 0.05 * Math.sin(w * 0.62)) + 0.009 * hiss;
      const delay = at - openAt;
      const link = at >= rampAt && delay < 0 ? (at - rampAt) % 0.054 : -1;
      const chain = link < 0 ? 0 : 0.1 * Math.exp(-link * 100) * (Math.sin(link * 8510) + 0.55 * hiss);
      const impact =
        delay < 0
          ? 0
          : 0.18 * Math.exp(-delay * 9) * (Math.sin(437 * delay) + 0.62 * Math.sin(1093 * delay)) +
            0.12 * Math.exp(-delay * 3) * hiss;
      left[i] = fade * (engine + wave + chain + impact);
      right[i] = fade * (0.94 * engine + 0.78 * wave + 0.7 * chain + impact + 0.012 * noise());
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(out);
    src.onended = () => {
      sea.delete(src);
      src.disconnect();
    };
    sea.add(src);
    const when = Math.max(ac.currentTime, beachAt);
    src.start(when);
    beachAt = when + 0.1;
  }
  // Hand foley uses the same context and limiter as the countdown. Synthesize
  // each mono buffer once. Pitch and stereo movement belong to its source.
  const handBuffers = new Map(),
    handShots = new Set(),
    handBeds = new Map();
  function handBuffer(name, bed) {
    if (handBuffers.has(name)) return handBuffers.get(name);
    const rate = 22050,
      length = Math.round(rate * (bed ? 1.6 : name === 'glass' ? 0.68 : 0.38));
    const buf = ac.createBuffer(1, length, rate),
      samples = buf.getChannelData(0);
    let seed = 7189 + name.length,
      low = 0,
      mid = 0,
      tick = 0;
    const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) | 0) / 2147483648;
    const [object, surface] = name.split('-'),
      bag = object === 'bag';
    const tone = { stone: 1340, metal: 1990, wood: 480, water: 350, sand: 156, dirt: 216, grass: 120 }[
      surface
    ];
    const hard = surface === 'stone' || surface === 'metal' || surface === 'wood';
    const pop = name === 'snap' ? 170 : name === 'knock' ? 93 : 128;
    const tau = 2 * Math.PI;
    for (let i = 0; i < length; i++) {
      const t = i / rate,
        w = tau * t,
        n = noise();
      low += (n - low) * 0.075;
      mid += (n - mid) * 0.43;
      const high = n - mid;
      let v;
      if (bed) {
        const air = high * 0.43 + mid * 0.32;
        const wave = (tau * i) / length;
        if (name === 'hiss') v = air * (0.71 + 0.11 * Math.sin(wave * 3));
        else if (name === 'rush') v = low + mid * 0.49;
        else if (name === 'fizz') v = (high * 0.29 + mid * 0.24) * (0.75 + 0.14 * Math.sin(wave * 11));
        else if (name === 'rasp') {
          tick = n > 0.994 ? 1 : tick * 0.985;
          v = (mid * 0.47 + low * 0.52) * (0.52 + 0.73 * tick + 0.12 * Math.sin(wave * 5));
        } else if (name === 'rustle') v = (low + mid * 0.24) * (0.48 + 0.22 * Math.sin(wave * 7));
        else {
          const coarse = name === 'sputter';
          tick = n > (coarse ? 0.987 : 0.994) ? 1 : tick * (coarse ? 0.98 : 0.952);
          v = (coarse ? mid : high) * (0.19 + 0.67 * tick) + low * 0.43;
        }
        // Keep the seam quiet even on devices without sample-accurate fades.
        v *= Math.min(1, i / 96, (length - 1 - i) / 96);
      } else if (tone) {
        // Padded canvas dampens the same floor resonance as a metal shell.
        const thump =
          (0.44 * Math.sin(w * ((bag ? 78 : 138) + 60 * Math.exp(-40 * t))) + 0.59 * low) *
          Math.exp(-(bag ? 23 : 38) * t);
        const ring =
          (0.27 * Math.sin(w * tone) + 0.12 * Math.sin(w * tone * 1.73) + mid * 0.42) *
          Math.exp(-(hard ? 37 : 75) * t);
        const skitter = high * Math.exp(-Math.abs(t - 0.052) * 91);
        const splash = (0.8 * mid + 0.65 * low) * Math.exp(-Math.abs(t - 0.04) * 19);
        v =
          thump +
          (surface === 'water'
            ? splash
            : ring * (bag ? 0.24 : hard ? 1 : 0.46) + skitter * (bag ? 0.12 : hard ? 0.49 : 0.2));
        if (bag) v += mid * 0.29 * Math.exp(-Math.abs(t - 0.08) * 19);
        // Keep the floor response and mix the object's resonance into the same contact voice.
        const strength = surface === 'water' ? 0.14 : hard ? 1 : 0.52;
        if (object === 'steel') {
          const ping = 0.24 * Math.sin(w * 2420) + 0.13 * Math.sin(w * 3720);
          v += strength * (ping * Math.exp(-33 * t) + 0.42 * high * Math.exp(-95 * Math.abs(t - 0.037)));
        } else if (object === 'stick') {
          const knock = 0.46 * Math.sin(w * 289) + 0.22 * Math.sin(w * 543) + 0.53 * low;
          v = v * (1 - 0.47 * strength) + strength * knock * Math.exp(-39 * t);
          v += strength * (0.18 * Math.sin(w * 211) + 0.34 * mid) * Math.exp(-76 * Math.abs(t - 0.064));
        }
      } else if (name === 'glass') {
        v = n * 0.68 * Math.exp(-30 * t);
        for (let j = 0; j < 7; j++) {
          const d = t - 0.006 * j * j;
          if (d >= 0)
            v += (0.24 * Math.sin(tau * d * (1860 + 578 * j)) + 0.23 * high) * Math.exp(-d * (22 + j * 2));
        }
      } else if (name === 'toss') {
        v =
          0.95 * mid * Math.exp(-Math.abs(t - 0.079) * 35) +
          high * 0.37 * Math.exp(-Math.abs(t - 0.018) * 93);
      } else {
        v =
          (0.52 * Math.sin(w * (pop + 92 * Math.exp(-56 * t))) + low * 1.14) *
            Math.exp(-(name === 'knock' ? 24 : 32) * t) +
          n * (name === 'snap' ? 0.9 : 0.39) * Math.exp(-65 * t) +
          mid * 0.25 * Math.exp(-12 * t);
      }
      samples[i] = Math.max(-0.95, Math.min(0.95, v)) * Math.min(1, i / 10, (length - 1 - i) / 36);
    }
    handBuffers.set(name, buf);
    return buf;
  }
  function quietHand() {
    for (const v of handBeds.values()) v.src.stop();
    handBeds.clear();
    for (const src of handShots) src.stop();
    handShots.clear();
  }
  function hand(rows) {
    if (ac.state !== 'running') return quietHand();
    const now = ac.currentTime;
    for (const [key, v] of handBeds) {
      if (rows.some(row => row[0] === key)) continue;
      handBeds.delete(key);
      v.g.gain.setTargetAtTime(0, now, 0.012);
      v.src.stop(now + 0.06);
    }
    for (const [key, name, gain, pan, rate, hz] of rows) {
      const live = handBeds.get(key);
      if (live) {
        live.g.gain.setTargetAtTime(gain, now, 0.05);
        if (live.p) live.p.pan.setTargetAtTime(pan, now, 0.05);
        if (live.lp) live.lp.frequency.setTargetAtTime(hz, now, 0.05);
        continue;
      }
      if (!key && handShots.size >= 12) continue;
      const src = ac.createBufferSource(),
        g = ac.createGain();
      const p = ac.createStereoPanner ? ac.createStereoPanner() : null,
        lp = filter ? ac.createBiquadFilter() : null;
      src.buffer = handBuffer(name, !!key);
      src.playbackRate.value = rate;
      if (lp) {
        lp.type = 'lowpass';
        lp.frequency.value = hz;
      }
      if (p) p.pan.value = pan;
      const chain = [src, lp, g, p].filter(Boolean);
      chain.concat(out).reduce((from, to) => (from.connect(to), to));
      src.onended = () => {
        for (const n of chain) n.disconnect();
        handShots.delete(src);
        if (key && handBeds.get(key)?.src === src) handBeds.delete(key);
      };
      if (key) {
        src.loop = true;
        g.gain.value = 0;
        g.gain.setTargetAtTime(gain, now, 0.025);
        handBeds.set(key, { src, g, p, lp });
      } else {
        g.gain.value = gain;
        handShots.add(src);
      }
      src.start(now, key ? ((key * 0.618) % 1) * src.buffer.duration : 0);
    }
  }
  window.__braidSound = {
    hand,
    quietHand,
    beach,
    // Short clockwork clicks. Raise the pitch for the final three beats.
    tick(second, level) {
      if (ac.state !== 'running') return;
      const hz = second <= 3 ? 1230 : 830;
      const buf = ac.createBuffer(1, 2160, 24000);
      const samples = buf.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        const t = i / 24000,
          w = 2 * Math.PI * hz * t;
        const env = Math.min(1, t * 750) * Math.exp(-64 * t) * (1 - i / samples.length);
        samples[i] =
          level * env * (0.32 * Math.sin(w) + 0.18 * Math.sin(w * 2.72) + 0.1 * Math.sin(w * 4.17));
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      src.start();
    },
    load(name, url) {
      if (name.startsWith('audio/mortar/')) {
        try {
          const buffer = synth(ac, name.slice(6));
          if (buffer) clips.set(name, buffer);
          loaded.push([name, !!buffer]);
        } catch (_) {
          loaded.push([name, false]);
        }
        return;
      }
      fetch(url)
        .then(r => {
          if (!r.ok) throw new Error(r.status);
          return r.arrayBuffer();
        })
        // (Old Safari's decodeAudioData takes callbacks only.)
        .then(data => new Promise((done, fail) => ac.decodeAudioData(data, done, fail)))
        .then(buffer => {
          clips.set(name, buffer);
          loaded.push([name, true]);
        })
        .catch(() => loaded.push([name, false]));
    },
    // [id, clip, gain, pan, rate, delay s, low-pass Hz]; one that can't sound now ends at once.
    play(list) {
      for (const [id, name, gain, pan, rate, delay, lowpass, skip = 0] of list) {
        const buffer = clips.get(name);
        if (!buffer || ac.state !== 'running') {
          ended.push(id);
          continue;
        }
        const s = ac.createBufferSource();
        s.buffer = buffer;
        s.playbackRate.value = rate;
        const chain = [];
        if (filter && lowpass) {
          const lp = ac.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = lowpass;
          chain.push(lp);
        }
        const g = ac.createGain();
        g.gain.value = gain;
        chain.push(g);
        if (ac.createStereoPanner) {
          const p = ac.createStereoPanner();
          p.pan.value = pan;
          chain.push(p);
        }
        chain.push(out);
        chain.reduce((from, to) => (from.connect(to), to), s);
        playing.set(id, s);
        s.onended = () => {
          for (const n of chain) if (n !== out) n.disconnect();
          if (playing.get(id) === s && playing.delete(id)) ended.push(id);
        };
        s.start(ac.currentTime + delay, skip);
      }
    },
    // What runs on now: [key, clip, gain, pan, rate, low-pass Hz]; a loop no longer listed fades and stops.
    loops(list) {
      if (ac.state !== 'running') return;
      const on = new Set(),
        now = ac.currentTime;
      for (const [key, name, gain, pan, rate, lowpass] of list) {
        const buffer = loopOf(name);
        if (!buffer) continue;
        on.add(key);
        let l = running.get(key);
        if (!l) {
          l = { s: ac.createBufferSource(), lp: ac.createBiquadFilter(), g: ac.createGain() };
          l.s.buffer = buffer;
          l.s.loop = true;
          l.lp.type = 'lowpass';
          l.g.gain.value = 0;
          l.p = ac.createStereoPanner ? ac.createStereoPanner() : null;
          [l.s, l.lp, l.g, l.p, out].filter(Boolean).reduce((from, to) => (from.connect(to), to));
          l.s.start(now, Math.random() * buffer.duration);
          running.set(key, l);
        }
        l.g.gain.setTargetAtTime(gain, now, 0.12);
        l.s.playbackRate.setTargetAtTime(rate, now, 0.2);
        l.lp.frequency.value = filter ? lowpass : 24000;
        if (l.p) l.p.pan.setTargetAtTime(pan, now, 0.12);
      }
      for (const [key, l] of running)
        if (!on.has(key)) {
          running.delete(key);
          l.g.gain.setTargetAtTime(0, now, 0.08);
          l.s.onended = () => [l.s, l.lp, l.g, l.p].forEach(n => n && n.disconnect());
          l.s.stop(now + 0.5);
        }
    },
    // The clips fetched (or not) and the plays ended since last asked.
    events() {
      const e = JSON.stringify({ loaded, ended });
      loaded = [];
      ended = [];
      return e;
    },
    // The bundle has already released these ids. Do not acknowledge them a second time.
    cancel(ids) {
      for (const id of ids) {
        const s = playing.get(id);
        if (playing.delete(id)) s.stop();
      }
    },
    // A new battle: silence.
    stop() {
      quietHand();
      quietBeach();
      const all = [...playing.values()];
      playing.clear();
      ended = [];
      for (const s of all) s.stop();
      // The tanks' loops are running too: a new battle must not leave the last one's engines on.
      for (const l of running.values()) {
        l.s.onended = null;
        l.s.stop();
        for (const n of [l.s, l.lp, l.g, l.p]) if (n) n.disconnect();
      }
      running.clear();
    }
  };
  return 'ready';
});
