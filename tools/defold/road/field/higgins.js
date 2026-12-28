// One straight approach per authored shore craft. Distances on deck are
// measured from the hull centre, positive towards the bow (world -Z).
function omahaLanding(raw) {
  const distance = 60,
    approach = 14,
    coast = 1.4,
    lower = 0.9;
  const tide = raw.objects.filter(o => o.skin === 'tide');
  const berths = raw.objects.filter(o => o.skin === 'craft' && o.z < raw.size * 0.7);
  const markers = raw.objects.filter(o => o.type === 'us');
  if (berths.length !== markers.length) throw Error('Review Omaha landing berths');
  const shore = x => {
    const p = tide.find(p => p.x <= x && x <= p.x2);
    if (!p) throw Error('Missing tide line');
    return p.z + ((p.z2 - p.z) * (x - p.x)) / (p.x2 - p.x);
  };
  const boats = markers.map(marker => {
    const nearest = berths.reduce((a, b) => (Math.abs(b.x - marker.x) < Math.abs(a.x - marker.x) ? b : a));
    berths.splice(berths.indexOf(nearest), 1);
    const x = (nearest.x + nearest.x2) / 2;
    const end = Math.min(raw.size * 0.636, shore(x - 1.3), shore(x), shore(x + 1.3)) - 2;
    return { x, stop: end + 7.2, z: end + 7.2 + distance, people: [] };
  });
  const map = { ...raw, objects: raw.objects.filter(o => o.skin !== 'craft' || o.z >= raw.size * 0.7) };
  const riders = new Map(),
    leaving = new Map();
  // All six craft share one straight approach. Keep both endpoints for
  // the renderer, even on the first tick or when a hull enters the view.
  let now = 0,
    previous = distance,
    offset = distance;
  let open = false,
    ramp = 0;
  function place(spawn) {
    spawn.positions[0].forEach((p, i) => {
      const boat = boats[i];
      p.x = boat.x;
      p.z = boat.z;
      p.heading = Math.PI;
      p.members.forEach((m, j) => {
        m.x = p.x + (j % 2 ? 0.81 : -0.81);
        m.z = p.z - 3.65 + Math.floor(j / 2) * 1.68;
      });
    });
    spawn.centres[0] = boats.reduce((s, v) => s + v.x, 0) / boats.length;
    spawn.usZ = spawn.hqUsZ = boats.reduce((s, v) => s + v.z, 0) / boats.length;
  }
  function board(men, terrain) {
    for (const m of men) {
      const boat = boats.find(v => Math.abs(v.x - m.x) < 1.25);
      if (!boat || Math.abs(m.z - boat.z) > 4) throw Error('Passenger outside deployment');
      const seat = { m, boat, place: boat.people.length, x: m.x - boat.x, d: boat.z - m.z };
      riders.set(m, seat);
      boat.people.push(seat);
    }
    for (const boat of boats)
      for (const dx of [-1, 0, 1]) {
        if (!terrain.free(boat.x + dx, boat.stop - 7.2, 0.65)) throw Error('Obstructed ramp ' + boat.x);
      }
  }
  function advance(t) {
    // The 0.1 s field tick can land just below the ramp boundary.
    now = t = Math.round(t * 1e6) / 1e6;
    if (open) return;
    const remaining = Math.max(0, approach - t);
    // Cruise, then coast to rest over the final 1.4 seconds.
    ramp = Math.max(0, Math.min(1, (t - approach) / lower));
    open = t >= approach + lower;
    const run = remaining > coast ? remaining - coast / 2 : (remaining * remaining) / (2 * coast);
    previous = offset;
    offset = (distance * run) / (approach - coast / 2);
    for (const v of boats) v.z = v.stop + offset;
    for (const { m, boat, x, d } of riders.values()) {
      m.x = boat.x + x;
      m.z = boat.z - d;
    }
  }
  function walk(m, it, dt, player, speed) {
    const seat = riders.get(m);
    const { boat } = seat;
    const oldX = seat.x,
      oldD = seat.d;
    const dx = player ? it.x - m.previous.x : 0,
      dd = player ? m.previous.z - it.z : 1;
    const len = Math.hypot(dx, dd);
    const step = it.move && len > 0 ? speed * dt : 0;
    // Body clearance in the two files leaves an aisle down the middle.
    // A waiting player can occupy either lane, so let AI sidestep around him.
    function clear(x, d) {
      return !boat.people.some(
        o =>
          o !== seat &&
          riders.has(o.m) &&
          o.m.alive &&
          !o.m.downed &&
          (x - o.x) ** 2 + (d - o.d) ** 2 < 0.56 ** 2
      );
    }
    const clamp = (v, r) => Math.max(-r, Math.min(r, v));
    const limit = oldD > 4.55 ? 1 : 1.17;
    if (step) {
      const x = clamp(oldX + (step * dx) / len, limit);
      if (clear(x, oldD)) seat.x = x;
      const d = Math.max(-2.85, Math.min(open ? 7.2 : 4.55, oldD + (step * dd) / len));
      if (d <= 4.55 || Math.abs(seat.x) <= 1) {
        if (clear(seat.x, d)) seat.d = d;
        else if (!player) {
          for (const sign of [oldX > 0 ? -1 : 1, oldX > 0 ? 1 : -1]) {
            const side = clamp(oldX + step * sign, 1);
            if (Math.abs(side - oldX) > 0.01 && clear(side, oldD)) {
              seat.x = side;
              break;
            }
          }
        }
      } else {
        // Slide against the narrowing bow instead of sticking at a rail.
        const side = clamp(seat.x, 1);
        if (clear(side, oldD)) seat.x = side;
      }
    }
    m.x = boat.x + seat.x;
    m.z = boat.z - seat.d;
    m.vx = (seat.x - oldX) / dt;
    m.vz = (oldD - seat.d) / dt;
    m.moving = Math.abs(m.vx) + Math.abs(m.vz) > 1e-6;
    if (seat.d >= 7.2) {
      riders.delete(m);
      // Leading pairs go farther so the next pair has room at the foot.
      // Ordinary ground movement owns every step after the ramp.
      if (!player) {
        const row = Math.floor(seat.place / 2);
        const side = seat.x < 0 ? -1 : 1;
        leaving.set(m, { x: boat.x + side * (1.4 + row * 0.85), z: m.z - (8 - row * 1.2), until: now + 4 });
      }
    }
    return Math.hypot(seat.x - oldX, seat.d - oldD);
  }
  function clearRamp(m, player) {
    const exit = leaving.get(m);
    if (!exit) return;
    if (player || now >= exit.until || Math.hypot(m.x - exit.x, m.z - exit.z) <= 1) {
      leaving.delete(m);
      return;
    }
    return exit;
  }
  // Reuse the trench mask, in metres, for just the passenger well. The
  // exposed ramp lies outside the gunwales. Never register a terrain trench.
  function fog(m, alpha) {
    const seat = riders.get(m);
    if (!seat || seat.d > 5.12 || (m.stance !== 'crouch' && m.stance !== 'prone')) return null;
    const { x, stop } = seat.boat;
    const z = stop + previous + (offset - previous) * alpha;
    return [2, x, z - 3.7, 1.55, x, z + 1.9];
  }
  const sheet = { width: 726, height: 2167, __art: { name: 'higgins', key: 'higgins' } };
  function draw(g, L, offView) {
    const lift = Math.sin((ramp * Math.PI) / 2);
    const wash = now < approach + 2.5;
    for (const [index, boat] of boats.entries()) {
      if (offView(boat.x, boat.z, wash ? 21 : 10)) continue;
      // One retained quad behind each hull. The painter supplies the sea
      // foam already used by the Normandy coast. Phase follows berth ID.
      if (wash) g.lists.boat.push([9, 'normandy-tide', boat.x, boat.stop, index]);
      g.save();
      // Cull in world space, record in berth space. Defold moves the
      // whole layer with the same interpolation as the passenger poses.
      g.translate(boat.x * L, -boat.stop * L);
      g.scale(L, L);
      g.drawImage(sheet, 0, 0, 726, 1803, -1.8, -5.58, 3.6, 10.76);
      g.drawImage(sheet, 96, 1803, 534, 364, -1.33, 5.12, 2.66, 0.18 + 1.9 * lift);
      if (lift < 1) {
        g.fillStyle = 'rgba(12,21,24,0.56)';
        g.fillRect(-1.23, 5.12 - 0.8 * (1 - lift), 2.46, 0.8 * (1 - lift));
      }
      g.restore();
    }
  }
  return {
    map,
    place,
    board,
    advance,
    walk,
    clearRamp,
    fog,
    get wash() {
      return now < approach + 2.5 ? [approach, coast] : undefined;
    },
    get shift() {
      return [previous, offset];
    },
    get phase() {
      return open ? 'open' : now >= approach ? 'lowering' : 'riding';
    },
    draw,
    has: m => riders.has(m),
    get open() {
      return open;
    }
  };
}
