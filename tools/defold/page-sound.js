/* The browser's sound for the game (listen.lua runs this in the page): Defold's mixer has no filter and no
   limiter, so in a browser each clip audio.js starts plays on the page's own Web Audio, wired as audio.js wires
   it in the Lab: a low-pass (the further, the duller), its gain and pan, then one gentle limiter over all, so a
   firefight cannot clip. ?soundFilter=0 leaves the low-pass out, ?soundLimit=0 the limiter; both: Defold's own
   mixer plays, as before. The clips are the Lab's own files, fetched as the Lab does. */
(function (filter, limit) {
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
    playing = new Map(); // id -> its source
  let loaded = [],
    ended = [];
  window.__braidSound = {
    load(name, url) {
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
      for (const [id, name, gain, pan, rate, delay, lowpass, skip] of list) {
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
          if (playing.delete(id)) ended.push(id);
        };
        s.start(ac.currentTime + delay, skip || 0);
      }
    },
    // The clips fetched (or not) and the plays ended since last asked.
    events() {
      const e = JSON.stringify({ loaded, ended });
      loaded = [];
      ended = [];
      return e;
    },
    // A new battle: silence.
    stop() {
      const all = [...playing.values()];
      playing.clear();
      ended = [];
      for (const s of all) s.stop();
    }
  };
  return 'ready';
});
