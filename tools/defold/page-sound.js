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
  window.__braidSound = {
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
