// Self-contained stereo effects. The mixer reads snapshots and owns its own clock and RNG.
// Output runs at normal speed even in accelerated previews.
function transportMixer(report = () => {}) {
  const hz = 24000,
    tau = Math.PI * 2,
    sin = Math.sin,
    sat = x => Math.max(0, Math.min(1, x));
  let seed = 4081,
    now = 0,
    prev = -0.001,
    seen = new WeakSet(),
    voices = [],
    nextBoom = 0.65,
    nextGust = 0.2,
    nextSkid = 0,
    step = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bank = {};
  // Excite several damped steel resonances, with a separate filtered noise envelope.
  function sample(key, len, attack, decay, cut, noise, modes = []) {
    const pcm = new Float32Array(Math.ceil(len * hz));
    let lp = 0,
      slow = 0;
    for (let i = 0; i < pcm.length; i++) {
      const t = i / hz;
      lp += cut * (2 * rnd() - 1 - lp);
      slow += 0.008 * (lp - slow);
      let a = noise * (lp - slow) * Math.exp(-t / decay);
      for (const [f, g, d, sweep = 0] of modes)
        a += g * sin(tau * (f * t + sweep * (1 - Math.exp(-40 * t)))) * Math.exp(-t / d);
      pcm[i] = a * sat(t / attack) * sat((len - t) * 36);
    }
    bank[key] = pcm;
  }
  // Transient shapes measured from two steel impacts and a glancing flyby.
  // Noise through short, lossy reflections gives the plate a rough attack
  // without ringing at a fixed musical pitch. No recorded assets to fetch.
  function steel(key, variant) {
    const chain = key === 'link',
      ramp = key === 'plate';
    const pcm = new Float32Array(Math.ceil(hz * (chain ? 0.096 : ramp ? 0.52 : 0.19)));
    let body = 0,
      low = 0,
      edge = 0;
    const bands = [417, 1143, 2734, 4751].map((f, k) => {
      const r = 0.978 - k * 0.003;
      const b = 2 * r * Math.cos((tau * (f + variant * (k + 1) * 9)) / hz);
      let u = 0,
        v = 0;
      return x => {
        const y = x + b * u - r * r * v;
        const band = (y - v) * 0.18;
        v = u;
        u = y;
        return band;
      };
    });
    for (let i = 0; i < pcm.length; i++) {
      const t = i / hz,
        w = 2 * rnd() - 1;
      body += 0.064 * (w - body);
      low += 0.022 * (body - low);
      edge += 0.55 * (w - edge);
      const tail = chain ? 0.008 : ramp ? 0.063 : 0.019 + 0.006 * variant;
      const clack =
        Math.exp(-t / tail) +
        0.46 * Math.exp(-Math.abs(t - 0.015 - 0.003 * variant) / 0.004) +
        0.27 * Math.exp(-Math.abs(t - 0.05 - 0.009 * variant) / 0.005);
      const grit = 0.36 * bands[0](w) + 0.32 * bands[1](w) + 0.48 * bands[2](w) + 0.26 * bands[3](w);
      const transient = ((w - 0.65 * edge) * 0.42 + grit) * clack * (chain ? 0.66 : ramp ? 0.37 : 1.14);
      const slam = chain ? 0 : ((ramp ? 4 : 3.4) * body + 4 * low) * Math.exp(-t / (ramp ? 0.116 : 0.029));
      const reflections =
        0.31 * (pcm[i - 27 - variant] || 0) -
        0.21 * (pcm[i - 53 + variant] || 0) +
        0.13 * (pcm[i - 103] || 0);
      pcm[i] = Math.tanh(transient + slam + reflections) * sat((pcm.length - i) / 240);
    }
    bank[key] = pcm;
  }
  for (let k = 0; k < 4; k++) steel('steel' + k, k);
  steel('plate', 2);
  steel('link', 0);
  // Sweep the centre of a band of air noise, never a pure oscillator.
  function whip(key, glance) {
    const pcm = new Float32Array(hz * (glance ? 0.29 : 0.18));
    let a = 0,
      b = 0;
    for (let i = 0; i < pcm.length; i++) {
      const t = i / hz,
        f = (glance ? 1060 : 610) + (glance ? 4520 : 2350) * Math.exp(-17 * t);
      const radius = glance ? 0.933 : 0.82;
      const v = (rnd() - 0.5) * 0.235 + 2 * radius * Math.cos((tau * f) / hz) * a - radius * radius * b;
      const env = sat(t / 0.019) * Math.exp(-Math.max(0, t - 0.035) / 0.038);
      pcm[i] = Math.tanh((v - b) * 1.33) * env * sat((pcm.length - i) / 200);
      b = a;
      a = v;
    }
    bank[key] = pcm;
  }
  whip('skid', true);
  whip('pass', false);
  sample('surf', 1.4, 0.07, 0.35, 0.09, 0.65, [[49, 0.2, 0.16, 1]]);
  sample('spray', 0.55, 0.016, 0.116, 0.68, 0.51, [[126, 0.09, 0.05, 1.2]]);
  sample('boot', 0.21, 0.001, 0.041, 0.36, 0.42, [
    [81, 0.34, 0.04, 1],
    [258, 0.19, 0.06]
  ]);
  sample('flap', 0.29, 0.018, 0.065, 0.21, 0.74, [[98, 0.1, 0.041, 2]]);
  sample('snap', 0.71, 0.001, 0.093, 0.8, 0.55, [
    [70, 0.44, 0.126, 3],
    [149, 0.19, 0.088, 1.3]
  ]);
  sample('crack', 0.46, 0.0002, 0.055, 0.88, 0.8, [[105, 0.26, 0.076, 2.4]]);
  sample('boom', 2.15, 0.006, 0.46, 0.043, 1.45, [
    [41, 0.25, 0.29, 3],
    [72, 0.15, 0.18, 2]
  ]);
  function play(name, level, pan = 0, delay = 0, pitch = 1) {
    report(name.startsWith('steel') ? 'impact' : name);
    const x = Math.max(-1, Math.min(1, pan));
    voices.push({
      data: bank[name],
      i: -Math.round(delay * hz) * pitch,
      pitch,
      l: level * Math.sqrt(1 - x),
      r: level * Math.sqrt(1 + x)
    });
  }
  let rotor = 0,
    rotor2 = 0,
    low = 0,
    mid = 0,
    hiss = 0,
    other = 0,
    exterior = [0, 0],
    motor = 0,
    airflow = 0,
    open = 0;
  function render(s, n) {
    const { air, t = 0 } = s,
      focus = Math.max(0, s.focus),
      m = s.crew[focus],
      d = t - 4.8 - focus * 0.6;
    const down = s.focus < 0,
      inside = air ? d <= 0 : t < 6.2,
      lowStance = m.stance !== 'stand';
    const crossed = v => prev < v && t >= v;
    const left = new Float32Array(n),
      right = new Float32Array(n),
      farR = new Float32Array(n),
      nearL = new Float32Array(n);
    if (!air) {
      if (crossed(5.3)) {
        for (let i = 0, delay = 0; i < 17; i++) {
          play('link', 0.25 + 0.28 * rnd(), i % 2 ? 0.52 : -0.52, delay);
          delay += 0.009 + rnd() * 0.069;
        }
      }
      if (crossed(6.2)) {
        play('plate', 0.78);
        play('surf', 1, -0.25, 0.045);
        play('spray', 0.71, 0.42, 0.064);
      }
      for (const u of s.crew) {
        if (u.dead) continue;
        const start = 6.2 + (u.id >> 1) * 0.42,
          off = start + (5.12 - 3.84 + (u.id >> 1) * 1.39) / 3.42;
        const pan = u.id % 2 ? 0.46 : -0.46,
          vol = u.id === focus ? 0.76 : 0.24;
        if (crossed(start)) play('boot', vol, pan);
        if (crossed(off)) play('plate', vol * 0.22, pan);
        for (let j = 0; j < 3; j++)
          if (crossed(off + 0.56 + j * 0.28)) play('spray', vol, pan, rnd() * 0.045, 0.76 + rnd() * 0.45);
      }
    } else {
      if (crossed(3.25)) play('link', 0.6, -0.42);
      if (crossed(4.8)) play('boot', 0.85, -0.54);
      for (const u of s.crew) {
        const exit = 4.8 + u.id * 0.6,
          vol = u.id === focus ? 1 : 0.13,
          pan = u.id === focus ? 0 : u.id % 2 ? 0.7 : -0.7;
        if (crossed(exit + 0.01)) {
          play('flap', vol, pan);
          play('link', vol * 0.65, pan, 0.12);
        }
        if (crossed(exit + 0.49)) play('snap', vol * 0.48, pan, 0, 1.45);
        if (crossed(exit + 2.1)) {
          play('snap', vol, pan);
          play('flap', vol, -0.38, 0.073);
          play('flap', vol, 0.38, 0.18);
        }
        if (crossed(exit + 33.3)) {
          play('boot', vol, pan, 0, 0.73);
          play('snap', vol * 0.54, pan, 0.055, 0.66);
          for (let i = 0; i < 6; i++)
            play('flap', vol * 0.72, 0.14 * i, 0.24 + 0.147 * i, 0.62 + rnd() * 0.38);
          play('link', vol * 0.44, 0.2, 0.19);
        }
      }
    }
    for (const f of s.flashes) {
      if (seen.has(f)) continue;
      seen.add(f);
      const pan = Math.sign(f.a) * 0.59;
      if (f.block || (air && t <= 4.8)) {
        const side = Math.sign(f.x) * 0.64;
        play('steel' + Math.floor(rnd() * 4), 0.61 + 0.17 * rnd(), side);
        // Only shallow contacts on the boat can throw a departing zip.
        const dx = f.a - f.x,
          dy = f.b - f.y;
        const normal = Math.abs(f.x) >= 1.499 ? Math.abs(dx) : Math.abs(dy);
        if (f.block && normal < 0.68 * Math.hypot(dx, dy) && now >= nextSkid) {
          play('skid', 0.31, -side, 0.024);
          nextSkid = now + 2.2;
        }
      } else play(f.hit ? 'snap' : 'pass', f.hit ? 0.52 : 0.68, pan, 0, 0.8 + 0.43 * rnd());
      play('crack', 0.6, pan, 0.085, 0.81 + rnd() * 0.26);
    }
    if (now >= nextBoom) {
      play('boom', 0.55, rnd() * 1.6 - 0.8);
      nextBoom = now + 1.5 + 2.9 * rnd();
    }
    if (now >= nextGust) {
      if (air) {
        if (d < 0) play('link', 0.18, 0.46, 0, 0.6);
        else if (d < 33.3) {
          play('flap', 0.58, -0.56 + rnd(), 0, 0.72 + rnd() * 0.52);
          play('flap', 0.36, 0.4, 0.105);
        }
      } else play('surf', t < 5.3 ? 0.49 : 0.29, rnd() * 1.5 - 0.75);
      nextGust = now + 0.42 + rnd() * 1.14;
    }
    if (s.move && now >= step && (air ? d >= 33.3 : t > 9.6)) {
      play('boot', 0.39, 0, 0, 0.73);
      step = now + 0.31;
    }
    // Filter distant battle separately so a round on the hull stays sharp inside.
    const exposure = air
      ? inside
        ? 0.14
        : 0.42 + 0.58 * sat(d / 33.3)
      : inside
        ? lowStance
          ? 0.09
          : 0.31
        : 1;
    const speed = air ? 1 - 0.39 * sat(d / 3) : 1 + 0.14 * sin(now * 3.3) - 0.42 * sat((t - 3.5) / 1.8);
    const engine = air ? 1 - sat(d / 2.5) : 1 - 0.87 * sat((t - 4) / 4);
    const wind = air ? (inside ? 0.09 : d < 2.1 ? 1 : d < 33.3 ? 0.36 : 0.065) : 0.18 + 0.065 * sin(now * 3);
    for (const v of voices) {
      const outside = v.data === bank.crack || v.data === bank.boom;
      const a = outside ? left : right;
      for (let i = 0; i < n && v.i < v.data.length; i++, v.i += v.pitch) {
        if (v.i < 0) continue;
        const z = v.data[Math.floor(v.i)];
        if (outside) {
          a[i] += z * v.l;
          farR[i] += z * v.r;
        } else {
          nearL[i] += z * v.l;
          a[i] += z * v.r;
        }
      }
    }
    voices = voices.filter(v => v.i < v.data.length);
    for (let i = 0; i < n; i++) {
      const clock = now + i / hz,
        white = 2 * rnd() - 1;
      low += 0.014 * (white - low);
      mid += 0.12 * (white - mid);
      hiss += 0.42 * (white - hiss);
      other += 0.09 * (2 * rnd() - 1 - other);
      motor += 0.002 * (engine - motor);
      airflow += 0.003 * (wind - airflow);
      open += 0.003 * (exposure - open);
      rotor = (rotor + (tau * (air ? 79 : 46) * speed) / hz) % tau;
      rotor2 = (rotor2 + (tau * (air ? 80.3 : 23) * speed) / hz) % (2 * tau);
      const radial = x => 0.084 * sin(x) + 0.053 * sin(x * 2) + 0.036 * sin(3 * x) + 0.021 * sin(6 * x);
      const drive = air
        ? radial(rotor)
        : (0.12 * sin(rotor) + 0.074 * sin(rotor * 2) + 0.04 * sin(rotor * 4) + 0.12 * mid) *
          (0.63 + 0.37 * sin(rotor2));
      const gust = airflow * (0.81 + 0.16 * sin(clock * 8) + 0.12 * sin(clock * 16.4));
      const filter = 0.03 + 0.71 * open * open;
      exterior[0] += filter * (left[i] - exterior[0]);
      exterior[1] += filter * (farR[i] - exterior[1]);
      const bed = motor * 0.48 * low + gust * (1.13 * low + 0.26 * mid + 0.115 * hiss);
      const a = bed + gust * 0.19 * other + motor * (drive + (air ? 0.49 * radial(rotor2) : 0));
      const b = bed - gust * 0.19 * other + motor * (air ? radial(rotor2) + 0.49 * drive : drive);
      const gain = down ? 0.24 : 0.94;
      left[i] = 0.91 * Math.tanh(gain * (a + nearL[i] + open * exterior[0]));
      right[i] = 0.91 * Math.tanh(gain * (b + right[i] + open * exterior[1]));
    }
    now += n / hz;
    prev = t;
    return [left, right];
  }
  return {
    hz,
    render,
    seek(s) {
      prev = s.t || 0;
      for (const f of s.flashes) seen.add(f);
    }
  };
}

// Keep only a short queue. Flush it on replay, hide, mute and transport switches.
function transportOutput(ctx) {
  let mixer,
    bus,
    next,
    current,
    enabled = false;
  const pending = new Set();
  function flush() {
    for (const src of pending) {
      src.onended = null;
      src.stop();
      src.disconnect();
    }
    pending.clear();
    if (bus) bus.disconnect();
    current = null;
  }
  function update(s) {
    if (!enabled || ctx.state !== 'running') return;
    if (current !== s) {
      flush();
      current = s;
      mixer = transportMixer();
      mixer.seek(s);
      next = ctx.currentTime + 0.015;
      bus = ctx.createGain();
      bus.gain.value = 0.84;
      bus.connect(ctx.destination);
    }
    if (next > ctx.currentTime + 0.065) return;
    next = Math.max(next, ctx.currentTime + 0.008);
    const n = Math.ceil(0.055 * mixer.hz);
    const data = mixer.render(s, n);
    const b = ctx.createBuffer(2, n, mixer.hz);
    b.getChannelData(0).set(data[0]);
    b.getChannelData(1).set(data[1]);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(bus);
    pending.add(src);
    src.onended = () => {
      pending.delete(src);
      src.disconnect();
    };
    src.start(next);
    next += n / mixer.hz;
  }
  return {
    update,
    flush,
    set(v) {
      enabled = v;
      if (v) ctx.resume();
      else flush();
    }
  };
}
