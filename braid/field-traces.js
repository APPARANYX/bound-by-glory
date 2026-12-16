// Local presentation history. Never attach a trail to the simulation or its replay.
(function (root, create) {
  if (typeof module === 'object' && module.exports) module.exports = create;
  else root.BraidFieldTraces = create;
})(globalThis, function create(options, still) {
  'use strict';
  const wet = options.weather === 'rain' || options.weather === 'storm';
  const snow = options.season === 'winter';
  const marks = new Array(1536);
  const feet = new Map();
  let owner, observer, clock = -1, next = 0, count = 0;

  function sample(battle, viewer) {
    const now = battle.time, map = battle.terrain;
    if (battle !== owner || observer !== viewer || now < clock || now - clock > 1) {
      owner = battle;
      observer = viewer;
      feet.clear();
      count = next = 0;
      clock = -1;
    }
    if (now === clock) return;
    clock = now;
    function walk(m) {
      if (!m.alive || m.downed || m.stance === 'prone' || !Number.isFinite(m.x + m.z)) {
        feet.delete(m.id);
        return;
      }
      let p = feet.get(m.id);
      const dx = p ? m.x - p.x : 0, dz = p ? m.z - p.z : 0;
      const distance = Math.hypot(dx, dz);
      if (!p || distance > (now - p.time) * 8 + 0.3) {
        feet.set(m.id, { x: m.x, z: m.z, time: now, side: 1, remaining: 0.38 });
        return;
      }
      if (distance > 0) {
        const ux = dx / distance, uz = dz / distance;
        const stride = m.stance === 'crouch' ? 0.48 : 0.72;
        while (p.remaining <= distance) {
          const x = p.x + ux * p.remaining + p.side * uz * 0.115;
          const z = p.z + uz * p.remaining - p.side * ux * 0.115;
          const stamp = now - (now - p.time) * (1 - p.remaining / distance);
          p.remaining += stride;
          p.side *= -1;
          const surface = map.watercourse ? map.watercourse.surface(x, z) : 'land';
          if (surface === 'deck' || surface === 'deep' || map.buildingAtPoint(x, z)) continue;
          const water = surface === 'surf' || surface === 'ford';
          const type = water ? 'water' : surface === 'sand' ? 'sand' : snow ? 'snow' :
            wet || map.onRoad(x, z) ? 'mud' : 'grass';
          if (water && still) continue;
          const life = water ? 1.45 : type === 'grass' ? 5 : type === 'snow' ? 35 : wet ? 11 : 23;
          marks[next] = { x, z, stamp, type, life, angle: Math.atan2(ux, uz) };
          next = (next + 1) % marks.length;
          count = Math.min(count + 1, marks.length);
        }
        p.remaining -= distance;
        p.x = m.x;
        p.z = m.z;
      }
      p.time = now;
    }
    // The full map can see all bodies. In player view even a friendly may only be heard.
    if (viewer) walk(viewer);
    else for (const id of battle.order) walk(battle.bodies[id]);
  }

  function ring(g, size, opacity) {
    g.globalAlpha = opacity;
    g.strokeStyle = '#e6faf9';
    g.lineWidth = 0.026;
    g.beginPath();
    g.ellipse(0, 0, size, size * 0.91, 0, 0, 2 * Math.PI);
    g.stroke();
  }
  function paint(g, xy, view, time) {
    if (view.ppm < 5) return;
    const s = view.ppm, x1 = view.x0 + view.w / s, z0 = view.z1 - view.h / s;
    const origin = xy(0, 0);
    g.save();
    g.translate(origin[0], origin[1]);
    g.scale(s, s);
    for (let i = 0; i < count; i++) {
      const m = marks[(next - count + i + marks.length) % marks.length];
      const age = time - m.stamp;
      if (age < 0 || age >= m.life || m.x < view.x0 - 2 || m.x > x1 + 2 ||
          m.z < z0 - 2 || m.z > view.z1 + 2) continue;
      const k = age / m.life, fade = 1 - k * k;
      g.save();
      g.translate(m.x, -m.z);
      g.rotate(m.angle);
      if (m.type === 'water') {
        ring(g, 0.15 + k * 1.14, 0.68 * (1 - k));
        ring(g, 0.08 + k * 0.82, 0.47 * (1 - k));
        if (k < 0.32) {
          g.fillStyle = '#edfffb';
          g.globalAlpha = 0.9 * (1 - k / 0.32);
          for (let j = 0; j < 9; j++) {
            const r = (0.14 + k) * (1 + (j % 3) * 0.32);
            g.fillRect(Math.cos(j * 2.4) * r, Math.sin(j * 2.4) * r, 0.04, 0.056);
          }
        }
      } else if (m.type === 'grass') {
        g.globalAlpha = 0.28 * (1 - k);
        for (let j = 0; j < 13; j++) {
          g.fillStyle = j % 3 ? '#1e2d19' : '#c2ac63';
          g.fillRect(Math.sin(5 * j) * 0.22, -0.28 + 0.18 * Math.cos(j), 0.046, 0.35);
        }
      } else {
        const ice = m.type === 'snow';
        for (let pass = 0; pass < 2; pass++) {
          g.globalAlpha = (pass ? 0.64 : 0.45) * fade;
          g.fillStyle = pass ? (ice ? '#415573' : '#382b20') : (ice ? '#ffffff' : '#e3c698');
          g.beginPath();
          g.ellipse(0, -0.069, 0.078, 0.112, 0, 0, 2 * Math.PI);
          g.fill();
          g.fillRect(-0.061, 0.061, 0.122, 0.105);
          if (!pass) g.translate(-0.019, -0.028);
        }
        if (s >= 23) {
          g.globalAlpha = 0.39 * fade;
          g.fillStyle = ice ? '#d5e3ed' : '#b9a37d';
          for (let j = 0; j < 4; j++) g.fillRect(-0.056, -0.14 + j * 0.045, 0.112, 0.014);
        }
      }
      g.restore();
    }
    g.restore();
  }
  return { sample, paint };
});
