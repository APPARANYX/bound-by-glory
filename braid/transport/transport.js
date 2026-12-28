const unit = v => Math.min(1, Math.max(0, v)),
  smooth = v => unit(v) ** 2 * (3 - 2 * unit(v));
function hull(x, y, a, b, open) {
  if (y > 5.12 || Math.abs(x) > 1.5 || y < -5.5) return null;
  const dx = a - x,
    dy = b - y;
  const u = Math.min(
    dx ? (Math.sign(dx) * 1.5 - x) / dx : Infinity,
    dy ? ((dy > 0 ? 5.12 : -5.5) - y) / dy : Infinity
  );
  if (u > 1) return null;
  const X = x + dx * u,
    Y = y + dy * u;
  if (open && Y >= 5.119999 && Math.abs(X) < 1.18) return null;
  return [X, Y];
}
function deck(t, i) {
  const row = i >> 1,
    u = Math.max(0, t - 6.2 - row * 0.42),
    end = 14.85 - row * 2.1;
  const y = Math.min(end, 3.84 - row * 1.39 + u * 3.42);
  return { x: (i % 2 ? 1 : -1) * (0.54 + 1.8 * smooth((y - 7) / 4)), y, moving: u > 0 && y < end };
}
function position(s, m) {
  if (m.dead) return m.dead;
  const i = m.id;
  if (!s.air) {
    const q = deck(s.t, i);
    return { x: q.x + m.x, y: q.y + m.y, moving: q.moving, h: 0 };
  }
  const age = Math.max(0, s.t - 4.8),
    d = age - i * 0.6;
  return {
    x: -1.25 - 4.8 * smooth(d / 2.6) + Math.sin(i * 27) * 4 * smooth(d / 2) + m.x,
    y: 3.86 - i * 9.6 + m.y,
    h: 182.88 * unit(1 - d / 33.3),
    d
  };
}
function combat(air, seed = 71) {
  let z = seed;
  const random = () => (z = (z * 16807) % 2147483647) / 2147483647;
  return {
    air,
    random,
    elapsed: 0,
    focus: 0,
    blocked: 0,
    hits: 0,
    lost: 0,
    plane: 100,
    flashes: [],
    crew: Array.from({ length: 8 }, (_, id) => ({ id, hp: 100, stance: 'stand', x: 0, y: 0 })),
    guns: [-65, -4, 10, 76].map((a, i) => ({
      a,
      b: air ? 165 + i * 7 : 80 + i * 9,
      next: 0.4 + i * 0.5,
      sight: createSight(random),
      lock: null
    }))
  };
}
function casualty(s, m, q) {
  if (m.dead) return;
  m.hp = 0;
  m.dead = { ...q, moving: false };
  m.fellAt = s.elapsed;
  s.lost++;
  if (m.id === s.focus) {
    s.focus = s.crew.findIndex(o => o.hp > 0);
    s.move = false;
    s.face = null;
  }
}
function fireAt(s, g, m) {
  const q = position(s, m),
    dist = Math.hypot(g.a - q.x, g.b - q.y);
  const top = m.stance === 'prone' ? 0.43 : m.stance === 'crouch' ? 1.08 : 1.72;
  const dy = q.h + top * 0.55 - 1.55,
    angle = Math.atan2(dy, dist);
  if (Math.abs(angle) > Math.PI / 4 || Math.hypot(dist, dy) > 450) return;
  const shot = g.sight.shot(m.id, s.elapsed, dist, dy, Math.atan2(q.y - g.b, q.x - g.a), dist * 0.0042);
  const X = q.x + ((g.b - q.y) / dist) * shot.lateral,
    Y = q.y - ((g.a - q.x) / dist) * shot.lateral;
  const block = s.air ? null : hull(X, Y, g.a, g.b, s.t >= 6.2);
  const hit = !block && Math.abs(shot.vertical) < top * 0.46 && Math.abs(shot.lateral) < 0.29;
  const [x, y] = block || [X, Y];
  if (block) s.blocked++;
  // A burst against steel tells him nothing about the target behind it.
  shot.observe(!block && (hit || !s.air || Math.abs(shot.lateral) < 1.2));
  s.flashes.push({ x, y, a: g.a, b: g.b, at: s.elapsed, hit, block });
  s.feedback = { ...shot, at: s.elapsed, hit, block };
  if (hit) {
    s.hits++;
    m.hp = Math.max(0, m.hp - (shot.vertical > top * 0.3 ? 100 : 54));
    if (!m.hp) casualty(s, m, q);
  }
}
function advance(s, dt) {
  s.elapsed += dt;
  s.flashes = s.flashes.filter(f => s.elapsed - f.at < 0.22);
  for (const g of s.guns) {
    if (s.elapsed < g.next) continue;
    g.next = s.elapsed + (s.air ? 3.6 : 1.38) + s.random() * 0.55;
    if (s.air && s.t <= 4.8) {
      if (s.random() < 0.26) {
        s.plane = Math.max(0, s.plane - 6);
        s.flashes.push({
          x: s.random() * 6 - 3,
          y: s.random() * 8 - 4,
          a: g.a,
          b: g.b,
          at: s.elapsed,
          hit: true
        });
        if (!s.plane) {
          for (const m of s.crew) casualty(s, m, position(s, m));
          return;
        }
      }
      continue;
    }
    // The closed vessel is the target. No passenger lock or ranging feedback through steel.
    if (!s.air && s.t < 6.2) {
      const [x, y] = hull(0, 0, g.a, g.b, false);
      s.blocked++;
      s.flashes.push({ x, y, a: g.a, b: g.b, at: s.elapsed, block: true });
      s.feedback = { block: true, at: s.elapsed };
      continue;
    }
    const available = s.crew.filter(
      m =>
        !m.dead &&
        (s.air ? position(s, m).d > 0.24 : !hull(position(s, m).x, position(s, m).y, g.a, g.b, true))
    );
    if (!available.length) {
      g.lock = null;
      g.sight.reset();
      if (!s.air) {
        const wall = hull(0, 0, g.a, g.b, true);
        if (wall) {
          s.blocked++;
          s.flashes.push({ x: wall[0], y: wall[1], a: g.a, b: g.b, at: s.elapsed, block: true });
        }
      }
      continue;
    }
    if (!available.includes(g.lock)) g.lock = available[Math.floor(s.random() * available.length)];
    fireAt(s, g, g.lock);
  }
}
