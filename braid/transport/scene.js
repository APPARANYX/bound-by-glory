// Aircraft-relative view before exit. Only the passenger timeline waits at green.
// Keep the extra distance flown while waiting when the camera follows the jumper.
function flightView(s) {
  const age = Math.max(0, s.t - 4.8);
  const travel = (s.elapsed - age - 4.8) * 2;
  const follow = Math.max(0, 1 - age / 1.4);
  return {
    age,
    travel,
    sway: follow * 0.075 * Math.sin(s.elapsed * 2.1),
    bob: follow * 0.095 * Math.sin(s.elapsed * 2.65)
  };
}
function scene(p, A, clips, s) {
  const { air, t } = s,
    focus = Math.max(0, s.focus),
    heroMan = s.crew[focus],
    watch = position(s, heroMan),
    x = heroMan.x,
    y = heroMan.y,
    W = p.canvas.width,
    H = p.canvas.height,
    D = Math.min(W, H),
    tau = 2 * Math.PI,
    cl = u => Math.min(1, Math.max(0, u)),
    ease = u => cl(u) ** 2 * (3 - 2 * cl(u)),
    mix = (a, b, u) => a + (b - a) * cl(u),
    sin = Math.sin,
    cos = Math.cos;
  function local(x, y, a, draw) {
    p.save();
    p.translate(x, y);
    p.rotate(a);
    draw();
    p.restore();
  }
  function box(x, y, w, h, c) {
    p.fillStyle = c;
    p.fillRect(x, y, w, h);
  }
  function oval(x, y, w, h, c, l) {
    p.beginPath();
    p.ellipse(x, y, w, h, 0, 0, tau);
    if (l) {
      p.lineWidth = l;
      p.strokeStyle = c;
      p.stroke();
    } else {
      p.fillStyle = c;
      p.fill();
    }
  }
  function line(x, y, u, v, c, d) {
    p.beginPath();
    p.moveTo(x, y);
    p.lineTo(u, v);
    p.lineWidth = d;
    p.strokeStyle = c;
    p.stroke();
  }
  function marker(x, y, r) {
    oval(x, y, r, r, '#1e1a12aa', 0.105);
    oval(x, y, r, r, '#ffde82', 0.054);
    box(x - 0.07, y - r - 0.2, 0.14, 0.14, '#ffe69d');
  }
  function man(x, y, a, moving, player, i, m) {
    let down = m && m.dead,
      low = m && m.stance !== 'stand';
    let f =
        clips.men[
          down
            ? 'death-front'
            : low
              ? m.stance + '-' + (moving ? (m.stance === 'prone' ? 'crawl' : 'walk') : 'idle')
              : moving
                ? 'run'
                : 'idle'
        ],
      j = Math.floor((t / f.duration + i * 0.27) * f.n) % f.n;
    if (down) {
      j = f.n - 1;
      oval(x, y, 0.43, 0.55, '#61292788');
    }
    oval(x + 0.07, y + 0.14, 0.36, 0.32, '#10130d70');
    local(x, y, a, () =>
      p.drawImage(
        A.men,
        j * f.pitch,
        f.y,
        f.w,
        f.h,
        (f.left - 38.5) / f.ppm,
        (f.top - 38.5) / f.ppm,
        f.w / f.ppm,
        f.h / f.ppm
      )
    );
    if (player) marker(x, y, 0.53);
  }
  function camera(cx, cy, span) {
    p.translate(W / 2, H / 2);
    p.scale(D / span, D / span);
    p.translate(-cx, -cy);
  }
  function craft(X, Y, a, phase, hero) {
    local(X, Y, a, () => {
      const ramp = ease((phase - 5.3) / 0.9),
        speed = 1 - ease((phase - 3.4) / 2);
      for (let k of [-1, 1])
        for (let j = 0; j < 92; j++) {
          let v = (j * 0.391 + s.clock * 0.67) % 1,
            d = 1.66 + v * 2.1 + 0.25 * sin(j * 45);
          oval(
            k * d,
            3 - v * 14,
            0.05 + 0.25 * v,
            0.13 + 0.56 * v,
            'rgba(231,249,242,' + 0.39 * (1 - v) * speed + ')'
          );
        }
      box(-1.56, -5.33, 3.35, 11.05, '#0c171880');
      box(-1.58, -5.58, 3.16, 10.98, '#233036');
      box(-1.42, -5.44, 2.84, 10.65, '#657275');
      box(-1.25, -2.88, 2.5, 8.19, '#242e31');
      for (let i = 0; i < 44; i++) {
        let yy = -2.79 + i * 0.183;
        box(-1.2, yy, 2.4, 0.167, i % 3 ? '#505a59' : '#535c5b');
        box(-1.2, yy, 2.4, 0.017, '#929994');
      }
      for (let k of [-1, 1]) {
        box(k * 1.5 - 0.073, -5.5, 0.15, 10.9, '#9ba5a0');
        box(k * 1.38 - 0.046, -5.4, 0.092, 10.7, '#303c42');
        for (let j = -5; j < 5.3; j += 0.51) {
          box(k * 1.25 - 0.09, j, 0.18, 0.082, '#828a86');
          oval(k * 1.5, j, 0.038, 0.038, '#343e40');
        }
        oval(k * 0.91, -4.62, 0.51, 0.51, '#283435');
        oval(k * 0.91, -4.62, 0.4, 0.4, '#151c20');
        man(k * 0.91, -4.62, 3.14, false, false, 1);
        line(k * 0.91, -4.5, k * 1.26, -5.75, '#11191b', 0.087);
        box(k * 0.76 - 0.05, -2.45, 0.1, 7.44, '#222c2e88');
      }
      box(-0.56, -5.27, 1.12, 2.24, '#354246');
      for (let i = 0; i < 11; i++) box(-0.48, -5.14 + i * 0.18, 0.96, 0.083, '#77817d');
      box(-1.51, 5.12, 3.02, 0.27 + 2.02 * ramp, '#273539');
      for (let i = 0; i < 9; i++) box(-1.39, 5.16 + i * 0.236 * ramp, 2.78, 0.18 * ramp, '#778179');
      for (let k of [-1, 1]) line(k * 1.53, 3.52, k * 1.38, 5.31 + 2 * ramp, '#262c2c', 0.048);
      for (let i = 7; i >= 0; i--) {
        let row = i >> 1,
          k = i % 2 ? 1 : -1,
          u = Math.max(0, phase - 6.2 - row * 0.42),
          end = 14.85 - row * 2.1,
          yy = Math.min(end, 3.84 - row * 1.39 + u * 3.42),
          xx = k * (0.54 + 1.8 * ease((yy - 7) / 4));
        const m = hero ? s.crew[i] : null,
          acting = hero && i === s.focus;
        let moving = u > 0 && yy < end;
        if (m) {
          let q = position(s, m);
          xx = q.x;
          yy = q.y;
          moving = q.moving || (acting && s.move);
        }
        if (moving && yy < 6.5) oval(xx, yy, 0.46, 0.25, '#f7ffef99', 0.05);
        man(
          xx,
          yy,
          acting && s.face != null
            ? s.face
            : Math.PI - (u > 0 ? k * 0.33 * sin(Math.PI * cl((yy - 7) / 4)) : 0),
          moving,
          acting,
          i,
          m
        );
      }
    });
  }
  function flashes(offset, hide) {
    for (const f of s.flashes) {
      const v = unit((s.elapsed - f.at) / 0.22),
        c = f.block ? '#fff0a4' : f.hit ? '#ff6c4e' : '#fbd7a5';
      const X = f.x,
        Y = f.y + offset;
      if (!hide || !f.block) line(X, Y, X + (f.a - X) * 0.06, Y + (f.b - f.y) * 0.06, c, 0.04);
      for (let n = 0; n < 9; n++)
        line(X, Y, X + v * 0.53 * sin(n * 7), Y + v * 0.53 * cos(n * 7), c, 0.045 * (1 - v));
    }
  }
  p.save();
  box(0, 0, W, H, air ? '#454f33' : '#16303d');
  if (!air) {
    let u = Math.max(0, t - 6.2),
      Y =
        3.15 - 4.95 * (Math.max(0, 3.75 - t) + (0.5 * Math.max(0, 1.55 - Math.max(0, t - 3.75)) ** 2) / 1.55);
    let span = 10.4 + 61 * (1 - ease(t / 3.4)) + 5 * ease(u / 3);
    camera(watch.x * ease(u / 2), Y + mix(0, watch.y, ease(u / 2)), span);
    p.drawImage(A.shore, -128.125, -182, 500, (500 * A.shore.height) / A.shore.width);
    for (let j = 0; j < 90; j++) {
      let v = (j * 0.618 + s.clock * 0.24) % 1;
      oval(
        ((j * 11.8) % 41) - 20,
        -3 + sin(j * 32) * 4 + v * 2,
        0.8 * v,
        0.26 * v,
        'rgba(240,255,251,' + 0.36 * (1 - v) + ')',
        0.05
      );
    }
    for (let i of [-30, 29.68, 208.75, 243.125, 274.375]) craft(i, Y - 1.7, 0.02 * sin(i), t - 0.46, false);
    let roll = 0.023 * sin(s.clock * 3) * (1 - ease(t / 5));
    craft(0, Y, roll, t, true);
    local(0, Y, roll, () => {
      if (watch.y <= 5.12 && heroMan.stance !== 'stand') {
        p.beginPath();
        p.rect(-140, -140, 280, 280);
        p.moveTo(-1.58, -5.58);
        p.lineTo(1.58, -5.58);
        p.lineTo(1.58, 5.12);
        if (t >= 6.2) {
          let k = 100 / (5.12 - watch.y + 0.001);
          p.lineTo(1.18, 5.12);
          p.lineTo(1.18 + (1.18 - watch.x) * k, 105.12);
          p.lineTo(-1.18 + (-1.18 - watch.x) * k, 105.12);
          p.lineTo(-1.18, 5.12);
        }
        p.lineTo(-1.58, 5.12);
        p.closePath();
        p.fillStyle = '#0b1820';
        p.fill('evenodd');
      }
      flashes(0, watch.y <= 5.12 && heroMan.stance !== 'stand');
    });
  } else {
    const { age, travel, sway, bob } = flightView(s),
      height = cl(1 - age / 33.3),
      zoom = ease(t / 3.5),
      out = ease(age / 2.6),
      cx = watch.x,
      cy = 3.86 * zoom + age * 2 + watch.y - 3.86,
      planeY = -age * 14;
    const span = 35 - 24 * zoom + 10 * out - 8 * ease((age - 29) / 5);
    camera(cx + sway, cy + bob, span);
    let size = 130 - 57 * height;
    // Mirror adjacent strips so waiting on the light cannot expose the edge.
    const top = 3.86 * zoom + age * 2 - (0.5 + 0.26 * height) * size + travel;
    const halfView = (span * H) / (2 * D) + 0.2;
    const first = Math.floor((cy - halfView - top) / size);
    for (let row = first; top + row * size < cy + halfView; row++) {
      p.save();
      p.translate(-size / 2 - 5, top + row * size);
      if (row % 2) {
        p.translate(0, size);
        p.scale(1, -1);
      }
      p.drawImage(A.fields, 0, 0, size, size);
      p.restore();
    }
    box(cx - 80, cy - 80, 160, 160, 'rgba(48,71,92,' + 0.36 * height + ')');
    for (let i = 0; i < 26; i++) {
      let v = (s.clock * 0.055 + i * 0.382) % 1,
        X = sin(i * 121) * 21,
        Y = cy - 28 + 56 * v;
      let g = p.createRadialGradient(X, Y, 0, X, Y, 7);
      g.addColorStop(0, 'rgba(230,239,235,' + 0.28 * height + ')');
      g.addColorStop(1, '#ffffff00');
      box(X - 7, Y - 7, 14, 14, g);
    }
    local(0, planeY, 0, () => {
      p.drawImage(A.plane, 0, 0, 528, 528, -15.4, -13, 30.8, 26);
      for (let k of [-1, 1]) {
        oval(k * 3.8, -6.7, 2.24, 0.37, '#ccccbb55');
        line(k * 3.8 - 2, -6.7, k * 3.8 + 2, -6.7, '#eeeade55', 0.16);
      }
      p.globalAlpha = ease((t - 0.65) / 1.75);
      box(-1.09, -5, 2.5, 10.4, '#141c1e');
      for (let i = 0; i < 24; i++) {
        box(-0.95, -4.91 + i * 0.42, 2.22, 0.392, i % 2 ? '#394142' : '#343e3c');
        box(0.96, -4.91 + i * 0.42, 0.26, 0.37, '#656350');
      }
      box(-1.61, 3.31, 0.69, 1.26, '#515a52');
      line(-0.44, -4.9, -0.44, 5, '#ccc599', 0.026);
      let light = t >= 4.8 ? '#89ff88' : '#ff4935';
      oval(-0.94, 2.89, 0.38, 0.38, light + '44');
      oval(-0.94, 2.89, 0.135, 0.135, light);
      for (let i = 7; i >= 0; i--) {
        let remain = i * 0.6 - age;
        if (remain < 0) continue;
        let u = cl(1 - remain / 0.6);
        man(0.14 - 1.39 * u, 3.86 - remain * 1.68, Math.PI + 1.57 * u, age > 0, i === s.focus, i, s.crew[i]);
      }
    });
    let a = clips.air;
    for (let i = 7; i >= 0; i--) {
      let d = age - i * 0.6;
      if (d <= 0) continue;
      let m = s.crew[i],
        q = position(s, m),
        X = q.x,
        Y = q.y + age * 2,
        acting = i === s.focus;
      if (d >= 33.3) man(X, Y, acting && s.face != null ? s.face : 0, acting && s.move, acting, i, m);
      else {
        let frame =
          d < 0.49
            ? a.clips.exit[Math.floor(d * 6)]
            : d < 2.1
              ? a.clips.deploy[Math.floor((d - 0.49) * 2.45)]
              : a.clips.descent[Math.floor(d * 2) % 4];
        if (d < 1.15) line(X, Y, -1.2, planeY + 3.9, '#e0d6a9', 0.048);
        if (d >= 0.49 && d < 2.24) {
          let lift = ease((d - 0.49) / 0.37) * (1 - ease((d - 0.49) / 1.75)) * 2;
          for (let k of [-1, 1]) line(X + k * 0.17, Y, X + k * 0.65, Y - lift, '#e3deb9', 0.025);
        }
        if (m.dead) man(X, Y, 0, false, false, i, m);
        else p.drawImage(A.jumpers, ...a.soldierRects[frame.soldier], X - 1.06, Y - 1.06, 2.12, 2.12);
        if (acting) marker(X, Y, 0.99);
      }
      if (d >= 0.49 && d < 36.8) {
        let fold = cl((d - 33.3) / 3.5),
          w = 7.24 * (0.22 + 0.78 * ease((d - 0.49) / 1.75)),
          j = Math.floor(((d - 0.49) / 1.75) * 15);
        let n = d < 2.24 ? j : 38 + Math.floor(fold * 34);
        let r =
          d >= 2.24 && d < 33.3
            ? a.canopyRects[3 + (Math.floor(d * 2) % 3)]
            : [168 * (n % 12), 168 * Math.floor(n / 12), 168, 168];
        local(
          X + fold * 5,
          Y - (1 - ease((d - 0.49) / 1.75)) * ease((d - 0.49) / 0.37) * 2 - fold * 3,
          0.11 * sin(d * 2),
          () => {
            p.globalAlpha = (0.56 + 0.44 * ease((d - 25) / 8)) * (1 - fold);
            p.drawImage(A.parachutes, ...r, -w / 2, -w / 2, w, w);
            if (acting && d < 33.3) oval(0, 0, w * 0.49, w * 0.49, '#ffebac', 0.049);
          }
        );
      }
    }
    flashes(age * 2, false);
  }
  p.restore();
  let g = p.createRadialGradient(W / 2, H / 2, D * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.54);
  g.addColorStop(0, '#09162300');
  g.addColorStop(1, '#040e19ae');
  box(0, 0, W, H, g);
}
