/* Tanks in the battle (world.js opts.armor; off by default, and then nothing here runs).
 *
 * This owns the tanks: their orders, driving, turrets, guns, shells, armor and loss, one step() per tick after the
 * men have moved. It owns no man. What a tank does to one goes through the world's own rules (world.js armorHooks):
 * a burst is resolved by the code that resolves a grenade's, a machine gun's round by the wound table, and a death
 * by kill(), so wounds, medics, credit and corpses stay in one place.
 *
 * Metres, seconds, headings clockwise from north. The random numbers are its own, so the men's are not touched.
 * The figures in KINDS (armor, penetration, reload, speed, traverse) are rounded from the usual references and are
 * there to be tuned; the sizes are the drawn tanks' (tools/defold/tank-pack.cjs).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./braid.js'));
  else root.BraidArmor = factory(root.Braid);
})(globalThis, function (Braid) {
  'use strict';
  const PI = Math.PI,
    TAU = 2 * PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
    hypot = Math.hypot,
    wrap = a => a - TAU * Math.round(a / TAU);

  /* half: half length and width of the hull; aft: how far its middle lies behind the turret ring (x, z); track:
     [the tracks' middles from the centre line, half a track's width, half its length]; muzzle and hatch: from the
     turret ring, [right, forward]; reach: from the hatch to the roof gun's muzzle. armor: mm, [front, side, rear] of the hull. pen: mm of solid shot at the muzzle,
     and lost each metre. he: [damage at the core, radius of the core, reach, m], or null for a gun whose shells are
     too small to burst with effect. speed m/s, turn and traverse rad/s, reload s, rounds [he, ap, smoke]. */
  const KINDS = {
    'M5A1 Stuart': {
      side: 'us',
      cls: 'light',
      half: [2.4, 1.48],
      aft: 0.54,
      track: [1.29, 0.37, 2.3],
      muzzle: 2.69,
      hatch: [0.66, -0.3],
      roof: true,
      reach: 1.4,
      prongs: true,
      armor: [44, 29, 25],
      pen: [60, 0.02],
      he: [95, 1.2, 8],
      speed: 5,
      turn: 0.7,
      traverse: 0.42,
      reload: 4,
      rounds: [50, 60, 6],
      terrain: 'ap'
    },
    'M4A3 Sherman': {
      side: 'us',
      cls: 'medium',
      half: [2.95, 1.78],
      aft: 0.77,
      track: [1.53, 0.48, 2.75],
      muzzle: 3.64,
      hatch: [0.73, 0],
      roof: true,
      reach: 1.84,
      prongs: true,
      armor: [92, 38, 38],
      pen: [90, 0.025],
      he: [150, 2.4, 15],
      speed: 4,
      turn: 0.5,
      traverse: 0.42,
      reload: 6,
      rounds: [48, 34, 8],
      terrain: 'shell'
    },
    // With the 76 mm gun some were given in the field: with the 75 the side's heavy could not answer a Tiger.
    'M4A3E2 Jumbo': {
      side: 'us',
      cls: 'heavy',
      half: [3.1, 2.03],
      aft: 1.01,
      track: [1.73, 0.59, 2.95],
      muzzle: 3.9,
      hatch: [0.83, -0.16],
      roof: true,
      reach: 1.77,
      prongs: true,
      armor: [140, 76, 38],
      pen: [116, 0.03],
      he: [150, 2.4, 15],
      speed: 3.2,
      turn: 0.4,
      traverse: 0.42,
      reload: 6.5,
      rounds: [48, 34, 8],
      terrain: 'shell'
    },
    'Panzer II Luchs': {
      side: 'ge',
      cls: 'light',
      half: [2.3, 1.43],
      aft: 0.12,
      track: [1.24, 0.38, 2.18],
      muzzle: 2.55,
      hatch: [0.48, 0],
      roof: false,
      armor: [36, 20, 20],
      pen: [36, 0.03],
      he: [45, 0.6, 4],
      speed: 5,
      turn: 0.7,
      traverse: 0.35,
      reload: 1.6,
      rounds: [180, 130, 6],
      terrain: 'ap'
    },
    'Panzer IV H': {
      side: 'ge',
      cls: 'medium',
      half: [2.95, 1.88],
      aft: 0.27,
      track: [1.64, 0.48, 2.78],
      muzzle: 4.11,
      hatch: [-0.25, -0.59],
      roof: false,
      armor: [82, 30, 20],
      pen: [130, 0.035],
      he: [145, 2.3, 14.5],
      speed: 3.8,
      turn: 0.45,
      traverse: 0.26,
      reload: 6.5,
      rounds: [44, 34, 8],
      terrain: 'shell'
    },
    'Tiger I': {
      side: 'ge',
      cls: 'heavy',
      half: [3.15, 1.9],
      aft: 0.63,
      track: [1.6, 0.59, 2.9],
      muzzle: 4.26,
      hatch: [-0.63, -0.2],
      roof: false,
      armor: [104, 82, 82],
      pen: [158, 0.035],
      he: [175, 2.8, 16.5],
      speed: 3,
      turn: 0.35,
      traverse: 0.18,
      reload: 8,
      rounds: [46, 40, 6],
      terrain: 'shell'
    }
  };
  // One a side is the medium, and more bring the heavy and then the light.
  const ORDER = {
    us: ['M4A3 Sherman', 'M4A3E2 Jumbo', 'M5A1 Stuart'],
    ge: ['Panzer IV H', 'Tiger I', 'Panzer II Luchs']
  };
  const HEIGHT = 2.4, // m: a hull and turret, to sight, rounds and cover
    BORE = 1.95, // m: the gun over the ground
    EYE_UP = 2.7, // m: the commander's eye standing in his hatch, and under it
    EYE_SHUT = 2.3,
    SHELL_V = 620, // m/s
    SHELL_FAR = 450, // m
    SIGHT_UP = 150, // m a crew sees a man standing; shut in, SIGHT_SHUT and only near where the turret looks
    SIGHT_SHUT = 95,
    SIGHT_TANK = 135, // the battle's own scale: a man sees a man at 112
    KNOWN_S = 8, // s a crew goes on from where it last saw someone
    TRUCK_H = 1.9, // m: the height a crew must see of a troop truck (its tilt)
    MG = { range: 110, rate: 9, burst: 0.9, rest: 1.1, chance: 0.1 },
    CLOSE_FRIEND = 13, // m: no shell is put this near a friend (as a grenade)
    STAND_OFF = 32, // m from an objective's middle, where a tank stops and covers it
    AHEAD = 45, // m: farther than this from any friend on his feet it waits for them, WAIT_S at most
    WAIT_S = 25,
    CELL = 3, // m: its own way-finding grid
    CLEAR = 2.35, // m kept from walls on a planned way
    LIES = new Set(['building', 'floor', 'crater', 'foxhole', 'trench']), // on the map, and in no tank's way
    HEARD = 150, // m: another tank's engine and tracks, roughly placed
    HUNT_AFTER = 15, // s in place without a tank to fight before it goes after one it hears
    HUNT_S = 70,
    NEW_CREW_S = 12,
    SHOWN_S = 20, // s the marks of an outcome last (kit)
    // A satchel charge (Ivan 2026-12-23): m a man goes for a tank from, and with its turret turned from him; m from
    // its middle he throws from; and how big it goes off, for the presentation (a 75 mm shell is 15).
    BAG_NEAR = 45,
    BAG_FAR = 70,
    BAG_FROM = 9,
    BAG_REACH = 20,
    /* Rifle grenades (Ivan 2026-12-24): the American M9A1 off the M7 launcher, and the German big armor-piercing one
       off the Schiessbecher. pen: mm of armor its shaped charge goes through, however far it flew. The M9A1's is "over
       2 inches"; the German's an estimate for its 46 mm head. FROM and TO: m a man fires from (100 yards was its
       effective range); SEEK: m he looks for a tank, WALK: m he goes for a better place; V: m/s, which at 45 degrees
       carries it the 250 m both launchers were sighted for. BLAST: to men, as a gun's `he`. */
    RIFLE_GRENADE = [
      { name: 'M9A1', pen: 60 },
      { name: 'Gr. G. Pzgr.', pen: 70 }
    ],
    RG = { FROM: 18, TO: 92, SEEK: 125, WALK: 40, V: 50, G: 9.81, BLAST: [80, 0.8, 6] },
    /* Tanks and infantry together (Ivan 2026-12-24). In the open a tank leads and men walk behind its hull, two files of
       them well apart, for one shell took a squad that bunched there, at a pace they keep: JOIN: m he comes over from;
       FILES: men at most. A tank drawing another's fire is no cover: they leave it. It fights standing for FIGHT_S and they
       spread out and fight too. Between houses they go first and it covers them. */
    SCREEN = { JOIN: 40, KEEP: 55, FILES: 5, PACE: 2.2, FIGHT_S: 3, SAME_WAY: 75 },
    TOWN = { AHEAD: 12, NEAR: 26, HOUSES: 2, MEN: 2 },
    /* Men it knows of within NEAR m, MEN of them and more than the friends within GUARD m: it backs off along the way
       it came, up to FAR m, and waits STAND_S for its own to come up. */
    SWARM = { NEAR: 45, MEN: 3, GUARD: 25, FAR: 40, S: 16, STAND_S: 20 },
    /* Between houses it holds a long view toward the enemy with as little else open to it as may be. RAYS directions,
       tried at LOOKS m; a place within REACH m. */
    ANGLE = { RAYS: 16, LOOKS: [20, 40, 65, 90, 115], REACH: 36, HOLD_S: 15 },
    /* The commander's gun on the roof (Ivan 2026-12-24: it turns on its own, not with the turret). TURN: rad/s on its
       ring; TAKE: s from reaching for it to the first round; KEEP: s he stays at it, looking for the next, after
       the last man he saw; SHUT: m, an enemy on foot nearer than this and he closes his hatch (35 without the gun). */
    ROOF = { TURN: 3, TAKE: 0.8, KEEP: 30, SHUT: 20 },
    /* Hedgerows (Ivan's notes of 2026-12-21; the drill is the 29th Division's of July 1944, Doubler, "Busting the
       Bocage"). Where its way crosses a hedgerow into a field ACROSS[0] to ACROSS[1] m wide, within NEAR m of ground it
       is to take, a tank stops with its gun through the brush, puts smoke in the far corners and rakes the far
       bank; men form LINE m apart along the near bank and walk over, firing; when MEN of them are across, or
       after CROSS_S, it follows: through the bank itself if it has prongs, else by the gate.
       RAM: what going through a bank costs its way, a cell of 3 m, and TIGHT what a gate or a lane does: both are watched.
       SAP_S: s one without prongs waits, backed off, for a man with a satchel charge to blow it a way through.
       FORM_S: s it waits for men to form up; REACH: m a man comes over from. */
    HEDGE = {
      ACROSS: [32, 100],
      NEAR: 135,
      SHORT: 0.35,
      RUN_UP: 5,
      LINE: 5.5,
      MEN: 3,
      MOST: 8,
      REACH: 45,
      FORM_S: 22,
      CROSS_S: 50,
      SAP_S: 25,
      PACE: 2.1,
      RAM: 8,
      TIGHT: 7,
      SWEEP: 0.55
    },
    EVENTS = 64, // the newest outcomes kept for the presentation
    DEBRIS = 40;
  // What solid shot loses in passing through, mm. Not here: it stops.
  const THROUGH = { hedge: 6, hedgerow: 12, sill: 15, bwall: 45, wall: 40, cwall: 60, log: 10 };

  // The kinds each side has, from the option: true or a number (that many a side), or {us: [names], ge: [names]}.
  function roster(opt) {
    if (opt && typeof opt === 'object')
      return ['us', 'ge'].map(side => {
        const names = opt[side] || [];
        for (const n of names)
          if (!KINDS[n] || KINDS[n].side !== side) throw Error('armor: no ' + side + ' tank ' + n);
        return names;
      });
    const n = clamp(opt === true ? 1 : Math.floor(+opt) || 0, 0, 3);
    return [ORDER.us.slice(0, n), ORDER.ge.slice(0, n)];
  }

  /* Do the tracks touch a man between two ticks? v: {prev, next: poses of the tracks' middle, offset, halfWidth,
     halfLength}; b: {prev, x, z, r}. The gap between the tracks is left out on purpose. From the owner's
     destruction kit (bridge/impact.js), corners and all: a body's circle is taken as a square, so SKIN trims r. */
  function sweptTracks(v, b) {
    const a = v.prev,
      c = v.next,
      da = wrap(c.heading - a.heading),
      dx = b.x - b.prev.x - (c.x - a.x),
      dz = b.z - b.prev.z - (c.z - a.z),
      reach = hypot(v.halfLength, v.offset + v.halfWidth) + b.r,
      n = Math.max(1, Math.ceil((Math.abs(da) * reach) / 0.08));
    const local = u => {
      const x = b.prev.x - a.x + u * dx,
        z = b.prev.z - a.z + u * dz,
        h = a.heading + u * da;
      return [x * Math.cos(h) - z * Math.sin(h), x * Math.sin(h) + z * Math.cos(h)];
    };
    let p = local(0);
    for (let i = 1; i <= n; i++) {
      const q = local(i / n);
      for (const side of [-1, 1]) {
        let enter = 0,
          exit = 1;
        for (let axis = 0; axis < 2; axis++) {
          const mid = axis === 0 ? side * v.offset : 0,
            w = (axis === 0 ? v.halfWidth : v.halfLength) + b.r,
            d = q[axis] - p[axis];
          if (Math.abs(d) < 1e-12) {
            if (Math.abs(p[axis] - mid) > w) exit = -1;
            continue;
          }
          const lo = (mid - w - p[axis]) / d,
            hi = (mid + w - p[axis]) / d;
          enter = Math.max(enter, Math.min(lo, hi));
          exit = Math.min(exit, Math.max(lo, hi));
        }
        if (enter <= exit) return { side, u: (i - 1 + enter) / n };
      }
      p = q;
    }
    return null;
  }

  /* Where a flight from A to B enters a hull (box: x, z its middle, h its heading, hl, hw): {t, out: where it would
     leave, face: 0 front, 1 side, 2 rear, cos: of the angle it strikes at}, or null. */
  function strikeBox(ax, az, bx, bz, box) {
    const s = Math.sin(box.h),
      c = Math.cos(box.h),
      along = (x, z) => (x - box.x) * s + (z - box.z) * c,
      across = (x, z) => (x - box.x) * c - (z - box.z) * s,
      p = [along(ax, az), across(ax, az)],
      d = [along(bx, bz) - p[0], across(bx, bz) - p[1]],
      w = [box.hl, box.hw];
    let t0 = -Infinity,
      t1 = Infinity,
      axis = 0;
    for (let k = 0; k < 2; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (Math.abs(p[k]) > w[k]) return null;
        continue;
      }
      const lo = Math.min((-w[k] - p[k]) / d[k], (w[k] - p[k]) / d[k]),
        hi = Math.max((-w[k] - p[k]) / d[k], (w[k] - p[k]) / d[k]);
      if (lo > t0) {
        t0 = lo;
        axis = k;
      }
      t1 = Math.min(t1, hi);
    }
    if (t0 > t1 || t0 < 0 || t0 > 1) return null;
    return {
      t: t0,
      out: t1,
      face: axis === 1 ? 1 : d[0] < 0 ? 0 : 2,
      cos: Math.abs(d[axis]) / (hypot(d[0], d[1]) || 1)
    };
  }

  function create(w) {
    const T = w.terrain,
      rng = new Braid.Rng((w.seed ^ 0x7a3c91d5) >>> 0),
      tanks = [],
      shells = [],
      /* What each shell flew in the last tick, a straight piece at a time: from (x, z) to (tx, tz), between u and v
         of the way through the tick. For its tracer; the simulation never reads this. */
      paths = [],
      events = [],
      debris = [],
      stats = {
        shells: { he: 0, ap: 0, smoke: 0 },
        mgRounds: 0,
        mgHits: 0,
        truckRounds: 0, // machine-gun rounds at troop trucks, and those that struck one
        truckHits: 0,
        burstHits: 0,
        kills: { shell: 0, direct: 0, track: 0, mg: 0 },
        armorHits: 0,
        ricochets: 0,
        stopped: 0,
        penetrations: 0,
        commanders: 0,
        lost: { us: 0, ge: 0 },
        satchels: { thrown: 0, on: 0, lost: 0 },
        rifleGrenades: { fired: 0, hit: 0, through: 0, lost: 0 },
        tactics: { screened: 0, fellBack: 0, angles: 0, townWait: 0 }, // man-seconds, times, times, s
        hedges: { drills: 0, rammed: 0, blown: 0, smoke: 0, crossed: 0, raked: 0 }
      };
    let round = 0,
      serial = 0,
      time = 0;

    /* What happened, once, in order, for whoever draws or plays it: {n, t, kind, x, z, heading, ...}. A reader
       keeps the last n it took. The simulation never reads this. */
    function emit(e) {
      e.n = ++serial;
      e.t = time;
      events.push(e);
      if (events.length > EVENTS) events.shift();
      return e;
    }
    // What an impact leaves lying there for good (the newest DEBRIS): {art, x, z, heading, size}.
    function litter(art, x, z, heading, size) {
      debris.push({ art, x, z, heading, size });
      if (debris.length > DEBRIS) debris.shift();
    }

    // ---- a tank's own geometry
    const at = (k, right, forward, a) => [
      k.x + right * Math.cos(a) + forward * Math.sin(a),
      k.z - right * Math.sin(a) + forward * Math.cos(a)
    ];
    const middle = (k, x, z, h) => [x - k.spec.aft * Math.sin(h), z - k.spec.aft * Math.cos(h)];
    function box(k) {
      const m = middle(k, k.x, k.z, k.heading);
      return { x: m[0], z: m[1], h: k.heading, hl: k.spec.half[0], hw: k.spec.half[1] };
    }
    // Its hull among the terrain's solids: what sight, rounds, cover and men on foot meet.
    function settle(k) {
      const m = middle(k, k.x, k.z, k.heading);
      for (const f of [k.solid, k.solid.end]) {
        f.x = m[0];
        f.z = m[1];
      }
      k.solid.a = PI / 2 - k.heading;
      k.solid.end.a = -k.heading;
    }
    // Something asked of the map as if this tank were not on it.
    function without(k, ask) {
      k.solid.off = true;
      try {
        return ask();
      } finally {
        k.solid.off = false;
      }
    }
    // The hull's outline at a pose, clear of everything solid?
    function fits(k, x, z, h, ok = (px, pz) => T.free(px, pz, 0.05)) {
      const m = middle(k, x, z, h),
        [L, W] = k.spec.half,
        s = Math.sin(h),
        c = Math.cos(h);
      return without(k, () => {
        for (const f of [-1, -0.5, 0, 0.5, 1])
          for (const r of [-1, 0, 1]) {
            const px = m[0] + f * L * s + r * W * c,
              pz = m[1] + f * L * c - r * W * s;
            if (!ok(px, pz) || wet(px, pz)) return false;
          }
        return true;
      });
    }
    function wet(x, z) {
      const c = T.watercourse;
      if (!c) return false;
      const s = c.surface(x, z);
      return s === 'deep' || s === 'surf' || s === 'ford';
    }

    // ---- its way (a grid of its own: a tank needs 5 m where a man needs 1)
    const N = Math.ceil(w.size / CELL),
      grid = new Int8Array(N * N);
    let gridAt = -1;
    function open(cx, cz) {
      if (cx < 1 || cz < 1 || cx >= N - 1 || cz >= N - 1) return false;
      const i = cz * N + cx;
      if (!grid[i]) {
        const x = (cx + 0.5) * CELL,
          z = (cz + 0.5) * CELL;
        for (const f of T.solids) if (f.type === 'hull') (f.was = f.off), (f.off = true);
        // 3: ground it could have but for a hedgerow.
        grid[i] = wet(x, z)
          ? 2
          : T.free(x, z, CLEAR)
            ? 1
            : w.hedges && T.free(x, z, CLEAR, 'hedgerow')
              ? 3
              : 2;
        for (const f of T.solids) if (f.type === 'hull') f.off = f.was;
      }
      return grid[i] === 1;
    }
    const banked = (cx, cz) => !open(cx, cz) && grid[cz * N + cx] === 3;
    // Between two hedgerows close by: a gate, or a lane.
    function tight(cx, cz) {
      const shut = (dx, dz) => [1, 2].some(q => banked(cx + q * dx, cz + q * dz));
      return (shut(1, 0) && shut(-1, 0)) || (shut(0, 1) && shut(0, -1));
    }
    /* A way from (ax, az) to within `near` m of (bx, bz), as points, or null. Round the other tanks and wrecks as
       they stand, and round `avoid` (points). None that costs more than `most`. To find that there is none
       takes a look at the whole map: half a second in which the battle stands still. */
    function route(k, bx, bz, near, avoid, most = Infinity) {
      const rev = T.damage ? T.damage.revision : 0;
      if (rev !== gridAt) {
        grid.fill(0);
        gridAt = rev;
      }
      // Beside another already, it may start anywhere farther from it: else there is no way at all, to anywhere.
      const room = o => (w.apart ? Math.min(5.5, hypot(o.x - k.x, o.z - k.z)) : 5.5),
        stand = tanks.filter(o => o !== k).map(o => [o.x, o.z, room(o)]),
        shun = stand.concat((avoid || []).map(p => [p[0], p[1], 3.6]));
      const ram = w.hedges && k.spec.prongs && !!T.damage;
      const shut = (cx, cz, through) => {
        if (!open(cx, cz) && !(through && banked(cx, cz))) return true;
        const x = (cx + 0.5) * CELL,
          z = (cz + 0.5) * CELL;
        for (const p of shun) if (hypot(p[0] - x, p[1] - z) < p[2]) return true;
        return false;
      };
      let s = null;
      const sx = Math.floor(k.x / CELL),
        sz = Math.floor(k.z / CELL);
      for (let r = 0; r <= 4 && !s; r++)
        for (let j = -r; j <= r && !s; j++)
          for (let i = -r; i <= r && !s; i++)
            if (Math.max(Math.abs(i), Math.abs(j)) === r && open(sx + i, sz + j)) s = [sx + i, sz + j];
      if (!s) return null;
      const cost = new Float64Array(N * N).fill(Infinity),
        from = new Int32Array(N * N).fill(-1),
        done = new Uint8Array(N * N),
        heap = new Heap(),
        rest = (cx, cz) => Math.max(0, hypot((cx + 0.5) * CELL - bx, (cz + 0.5) * CELL - bz) - near);
      const first = s[1] * N + s[0];
      cost[first] = 0;
      heap.push(rest(s[0], s[1]), first);
      let end = -1;
      while (heap.size()) {
        const i = heap.pop();
        if (done[i]) continue;
        done[i] = 1;
        const cx = i % N,
          cz = (i - cx) / N;
        if (rest(cx, cz) <= 0) {
          end = i;
          break;
        }
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            // Through a bank it goes square on.
            if ((!dx && !dz) || shut(cx + dx, cz + dz, ram && !(dx && dz))) continue;
            if (dx && dz && (shut(cx + dx, cz) || shut(cx, cz + dz))) continue;
            const j = (cz + dz) * N + cx + dx,
              road = T.onRoad((cx + dx + 0.5) * CELL, (cz + dz + 0.5) * CELL) ? 0.8 : 1,
              risk = !w.hedges
                ? 0
                : !open(cx + dx, cz + dz)
                  ? HEDGE.RAM
                  : tight(cx + dx, cz + dz)
                    ? HEDGE.TIGHT
                    : 0,
              g = cost[i] + hypot(dx, dz) * CELL * road + risk;
            if (g <= most && g < cost[j] - 1e-9) {
              cost[j] = g;
              from[j] = i;
              heap.push(g + 0.8 * rest(cx + dx, cz + dz), j);
            }
          }
      }
      if (end < 0) return null;
      const cells = [];
      for (let i = end; i >= 0; i = from[i])
        cells.push([((i % N) + 0.5) * CELL, (Math.floor(i / N) + 0.5) * CELL]);
      cells.reverse();
      // Straightened: the farthest point it can drive straight at from each.
      const out = [];
      let p = [k.x, k.z],
        i = 0;
      while (i < cells.length) {
        let far = i;
        for (let j = Math.min(cells.length - 1, i + 25); j > i; j--)
          if (straight(p, cells[j], shut)) {
            far = j;
            break;
          }
        out.push(cells[far]);
        p = cells[far];
        i = far + 1;
      }
      return out;
    }
    function straight(a, b, shut) {
      const n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 1.5);
      for (let q = 1; q <= n; q++)
        if (
          shut(
            Math.floor((a[0] + ((b[0] - a[0]) * q) / n) / CELL),
            Math.floor((a[1] + ((b[1] - a[1]) * q) / n) / CELL)
          )
        )
          return false;
      return true;
    }
    // Least first; equal costs by cell, so a way never depends on the order they were found in.
    class Heap {
      constructor() {
        this.a = [];
      }
      size() {
        return this.a.length;
      }
      less(p, q) {
        return p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
      }
      push(f, i) {
        const a = this.a;
        a.push([f, i]);
        let c = a.length - 1;
        while (c > 0) {
          const p = (c - 1) >> 1;
          if (!this.less(a[c], a[p])) break;
          [a[c], a[p]] = [a[p], a[c]];
          c = p;
        }
      }
      pop() {
        const a = this.a,
          top = a[0][1],
          last = a.pop();
        if (a.length) {
          a[0] = last;
          let c = 0;
          for (;;) {
            let m = 2 * c + 1;
            if (m >= a.length) break;
            if (m + 1 < a.length && this.less(a[m + 1], a[m])) m++;
            if (!this.less(a[m], a[c])) break;
            [a[c], a[m]] = [a[m], a[c]];
            c = m;
          }
        }
        return top;
      }
    }

    // ---- the men and what a crew sees
    const TALL = { stand: 1.65, crouch: 1.05, prone: 0.45 },
      SHOWS = { stand: 1, crouch: 0.75, prone: 0.5 };
    // Clear sight from a crew's eye to a height at (x, z): smoke, houses, walls and other hulls stop it.
    function clear(k, x, z, h) {
      const eye = k.crew.exposed ? EYE_UP : EYE_SHUT;
      return without(
        k,
        () =>
          !w.smokeBlocks(k.x, k.z, x, z) && !w.throughHouse(k.x, k.z, x, z) && T.los(k.x, k.z, x, z, eye, h)
      );
    }
    /* Does a man see this tank? Its middle or either end, over what stands between, its own hull not counted. The
       caller has settled how far he looks and which way. */
    function shows(m, k) {
      const eye = T.eye(m.x, m.z, m.stance),
        ends = [
          [k.x, k.z],
          at(k, 0, k.spec.half[0] * 0.8 - k.spec.aft, k.heading),
          at(k, 0, -k.spec.half[0] * 0.8 - k.spec.aft, k.heading)
        ];
      // Its gun through a hedge: the far face of it.
      if (k.nose) ends.push(k.nose);
      return without(k, () =>
        ends.some(
          p =>
            !w.smokeBlocks(m.x, m.z, p[0], p[1]) &&
            !w.throughHouse(m.x, m.z, p[0], p[1]) &&
            T.los(m.x, m.z, p[0], p[1], eye, HEIGHT - 0.2)
        )
      );
    }
    /* blendkorper (world.js): a Blendkoerper's cloud at (x, z), r m wide, over the hull. Until `until` it stands still,
       its commander under the hatch, the crew seeing and firing nothing. had: whom that cloud has had already. */
    function blind(x, z, r, until, had) {
      for (const k of tanks) {
        if (k.wreck || had[k.id] || hypot(k.x - x, k.z - z) > r + k.spec.half[1]) continue;
        had[k.id] = 1;
        k.blindUntil = until;
        stats.blinded = (stats.blinded || 0) + 1;
      }
    }
    function look(k, men) {
      if (k.blindUntil > time) return;
      const up = k.crew.exposed && !k.crew.down;
      const knows = (key, x, z, what) => {
        const e = k.known.get(key) || {};
        k.known.set(key, Object.assign(e, { key, x, z, t: time }, what));
      };
      for (const o of tanks) {
        if (o.side === k.side || o.wreck) continue;
        const d = hypot(o.x - k.x, o.z - k.z);
        if (
          d <= SIGHT_TANK * (up ? 1 : 0.8) &&
          facing(k, o.x, o.z, d, up) &&
          without(o, () => clear(k, o.x, o.z, HEIGHT - 0.2))
        )
          knows(o.id, o.x, o.z, { tank: o });
      }
      // A troop truck: as big as a tank to the eye, and as plain (world hook trucks; none when they are off).
      for (const t of (w.trucks && w.trucks()) || []) {
        if (t.side === k.side || t.wreck) continue;
        const d = hypot(t.x - k.x, t.z - k.z);
        if (d <= SIGHT_TANK * (up ? 1 : 0.8) && facing(k, t.x, t.z, d, up) && clear(k, t.x, t.z, TRUCK_H))
          knows(t.id, t.x, t.z, { truck: t });
      }
      for (const m of men) {
        if (m.side === k.side || m.downed) continue;
        const d = hypot(m.x - k.x, m.z - k.z);
        if (d > (up ? SIGHT_UP : SIGHT_SHUT) * SHOWS[m.stance] * (m.moving ? 1.18 : 1)) continue;
        if (m.protectedMedic && !m.medicOut) continue; // a medic it can make out is not a target
        if (facing(k, m.x, m.z, d, up) && clear(k, m.x, m.z, T.eye(m.x, m.z, m.stance)))
          knows(m.id, m.x, m.z, { man: m });
      }
      for (const [key, e] of k.known)
        if (
          time - e.t > KNOWN_S ||
          (e.tank ? e.tank.wreck : e.truck ? e.truck.wreck : !e.man.alive || (e.man.downed && e.t === time))
        )
          k.known.delete(key);
    }
    // In the hatch he looks all round. Shut in, the crew sees where the turret and the hull point.
    function facing(k, x, z, d, up) {
      if (up || d < 6) return true;
      const a = Math.atan2(x - k.x, z - k.z);
      return Math.abs(wrap(a - k.turret)) < 0.7 || Math.abs(wrap(a - k.heading)) < 0.35;
    }

    /* What to shoot at and with. A tank first, with solid shot; then a troop truck it sees now (Ivan 2026-12-25: as
       crews did), with the machine gun within its reach, else high explosive; men together, or behind something,
       with high explosive unless a friend is too near; anyone else with the machine gun. */
    function choose(k, men) {
      let foe = null,
        bestT = Infinity,
        lorry = null;
      const seen = [];
      for (const e of k.known.values()) {
        const d = hypot(e.x - k.x, e.z - k.z),
          now = time - e.t < 0.35;
        if (e.tank) {
          if (d < bestT) {
            bestT = d;
            foe = { e, d, now, ammo: 'ap', h: 1.3 };
          }
        } else if (e.truck) {
          if (now && (!lorry || d < lorry.d)) lorry = { e, d, now };
        } else seen.push({ e, d, now });
      }
      if (lorry)
        lorry.ammo =
          lorry.d > MG.range && k.rounds.he > 0 && k.spec.he && safe(k, lorry.e.x, lorry.e.z, men)
            ? 'he'
            : null;
      k.mgTruck = !foe && lorry && lorry.d <= MG.range ? lorry.e.truck : null;
      if (lorry) lorry.h = 0;
      seen.sort((p, q) => p.d - q.d || (p.e.key < q.e.key ? -1 : 1));
      let crowd = null,
        many = 1;
      if (k.rounds.he > 0 && k.spec.he)
        for (const p of seen) {
          if (p.d < 14 || !p.now) continue;
          const n = seen.filter(q => hypot(q.e.x - p.e.x, q.e.z - p.e.z) < 6).length,
            dug = T.blastProtection(p.e.x, p.e.z, k.x, k.z) < 0.9;
          if (n + (dug ? 0.5 : 0) <= many || !safe(k, p.e.x, p.e.z, men)) continue;
          many = n + (dug ? 0.5 : 0);
          crowd = { e: p.e, d: p.d, now: true, ammo: 'he', h: 0 };
        }
      const man = seen.find(p => p.now && p.d <= MG.range) || null;
      k.mgAt = man && man.e.man;
      const was = k.aimAt && k.aimAt.e.key;
      k.aimAt = foe || lorry || crowd || seen.find(p => p.now) || seen[0] || null;
      if (k.aimAt && !k.aimAt.ammo) k.aimAt.ammo = null; // turned toward, not worth a shell
      // Its smoke for the corners goes before anything but a tank.
      const lay = !foe && k.drill && k.drill.lay && k.drill.lay[0];
      if (lay) k.aimAt = lay;
      if (!k.aimAt || k.aimAt.e.key !== was) {
        k.ranged = 0;
        if (foe) k.reload = Math.max(k.reload, rng.range(1.2, 2.6)); // the gun is laid on it
      }
    }
    // No friend, on his feet or lying wounded, inside what the burst reaches, unless something shields him.
    function safe(k, x, z, men) {
      for (const m of men)
        if (
          m.side === k.side &&
          hypot(m.x - x, m.z - z) < CLOSE_FRIEND &&
          T.blastProtection(m.x, m.z, x, z) > 0.4
        )
          return false;
      return true;
    }

    /* An enemy tank it hears and has not seen: once it has done what it came for, it goes to the nearest place that
       looks onto where it thinks the other is, and fights nothing but tanks with its main gun on the way. */
    function hunt(k) {
      if (k.hunt && (time > k.hunt.until || k.aimAt?.e.tank)) {
        k.hunt = null;
        k.huntAt = time + HUNT_AFTER;
        if (!k.aimAt?.e.tank) k.goal = k.way = null; // no way without a goal: in a drill order() waits
      }
      if (k.hunt || k.drill || !k.tracks || !k.gun || k.rounds.ap <= 0) return;
      if (!k.arrived || k.aimAt?.e.tank) {
        k.huntAt = time + HUNT_AFTER;
        return;
      }
      // One that holds an angle lets the other come to it, for longer.
      if (time < k.huntAt + (k.post ? 25 : 0)) return;
      k.huntAt = time + HUNT_AFTER;
      let foe = null,
        d = HEARD;
      for (const o of tanks) {
        const q = hypot(o.x - k.x, o.z - k.z);
        if (o.side !== k.side && !o.wreck && q < d) {
          d = q;
          foe = o;
        }
      }
      if (!foe) return;
      // By ear: within a tenth of the distance.
      const hx = foe.x + rng.range(-0.1, 0.1) * d,
        hz = foe.z + rng.range(-0.1, 0.1) * d,
        spots = [];
      for (const r of [28, 42, 58])
        for (let j = 0; j < 16; j++) {
          const x = hx + r * Math.sin((j * PI) / 8),
            z = hz + r * Math.cos((j * PI) / 8);
          if (!open(Math.floor(x / CELL), Math.floor(z / CELL))) continue;
          if (w.throughHouse(x, z, hx, hz) || !T.los(x, z, hx, hz, EYE_SHUT, HEIGHT - 0.2)) continue;
          spots.push({ x, z, d: hypot(x - k.x, z - k.z) + (r < 40 ? 12 : 0) });
        }
      spots.sort((p, q) => p.d - q.d);
      for (const p of spots.slice(0, 3))
        if (plan(k, p.x, p.z, 3)) {
          k.hunt = { until: time + HUNT_S };
          k.goal = { id: 'hunt', x: p.x, z: p.z, near: 3 };
          k.post = k.search = null;
          k.arrived = false;
          return;
        }
    }

    // ---- orders: where its general sends it; without that the nearest ground its side does not hold, then what it holds
    function order(k) {
      if (k.hunt || k.drill || (k.post && k.arrived && time < k.post.until)) return;
      // Where its general sends it comes first, unless it found no way there in the last minute.
      const led = w.led(k.side);
      let best = led && !(k.shut[led.id] > time) ? led : null,
        cost = best ? -Infinity : Infinity;
      for (const o of w.objectives) {
        const mine = o.owner === w.sideName(k.side),
          c =
            hypot(o.x - k.x, o.z - k.z) / (o.priority || 1) +
            (mine ? 400 : 0) -
            // Where men near it are sent: they go together.
            (w.screen && w.sent(k.side, k.x, k.z, 90, o) ? 60 : 0) +
            (k.shut[o.id] > time ? 900 : 0);
        if (c < cost) {
          cost = c;
          best = o;
        }
      }
      if (!best || (k.goal && k.goal.id === best.id)) return;
      k.goal = { id: best.id, x: best.x, z: best.z, near: best.near };
      k.way = k.post = k.search = null;
      k.arrived = false;
    }

    // ---- with the infantry
    let houses = null;
    function built(x, z, r) {
      if (!houses) houses = T.features.filter(f => f.type === 'building');
      let n = 0;
      for (const f of houses) if (hypot(f.x - x, f.z - z) < r) n++;
      return n >= TOWN.HOUSES;
    }
    // Between houses, or about to be: a little way on toward the next point of its way.
    function inTown(k) {
      const p = k.way && k.way[0],
        a = p ? Math.atan2(p[0] - k.x, p[1] - k.z) : k.heading;
      return built(k.x + TOWN.AHEAD * Math.sin(a), k.z + TOWN.AHEAD * Math.cos(a), TOWN.NEAR);
    }
    const backing = k => !k.wreck && k.tracks && (!!k.falling || k.backUntil > time);
    const leads = k =>
      !k.wreck &&
      k.tracks &&
      k.way &&
      !k.arrived &&
      !k.hunt &&
      !k.town &&
      !backing(k) &&
      time >= k.standBy &&
      k.foughtFor < SCREEN.FIGHT_S &&
      ![...k.known.values()].some(e => e.tank);
    // The place of the n-th man behind it, left and right by turns.
    const file = (k, n) => at(k, n % 2 ? 1.2 : -1.2, -k.spec.aft - k.spec.half[0] - 2.2 - 2.8 * n, k.heading);
    /* Where man m, sent to (tx, tz), walks behind a tank of his: {x, z: the place, heading: its, v: its speed, gap: m he
       is short of it}, or null: also when the enemy he knows of (foe: {x, z}) is not in front of it. A tank backing his way wants him aside instead: {aside: true, x, z}. */
    function screenFor(m, tx, tz, foe) {
      let best = null,
        bd = Infinity;
      for (const k of tanks) {
        if (k.side !== m.side) continue;
        const d = hypot(m.x - k.x, m.z - k.z);
        if (w.screen && d < 22 && backing(k)) {
          const c = middle(k, k.x, k.z, k.heading),
            f = (m.x - c[0]) * Math.sin(k.heading) + (m.z - c[1]) * Math.cos(k.heading),
            r = (m.x - c[0]) * Math.cos(k.heading) - (m.z - c[1]) * Math.sin(k.heading),
            W = k.spec.half[1];
          if (f < 0 && Math.abs(r) < W + 1.2) {
            const p = at(k, (r < 0 ? -1 : 1) * (W + 3), f - k.spec.aft, k.heading);
            return { aside: true, x: p[0], z: p[1] };
          }
        }
        // The man who is to blow it a way through has that to do.
        if (k.drill && k.drill.sapper && k.drill.sapper.id === m.id && time - k.drill.sapper.t < 2)
          return null;
        const mine = k.screen.get(m.id);
        if (tx != null && k.drill) {
          const p = inLine(k, m, tx, tz);
          if (p) return p;
        }
        if (!w.screen || tx == null || !leads(k) || d > (mine ? SCREEN.KEEP : SCREEN.JOIN)) continue;
        if (!mine && k.screen.size >= SCREEN.FILES) continue;
        // It goes where he is sent.
        const gx = k.goal.x - k.x,
          gz = k.goal.z - k.z,
          hx = tx - m.x,
          hz = tz - m.z,
          far = hypot(hx, hz);
        if (hypot(k.goal.x - tx, k.goal.z - tz) > SCREEN.SAME_WAY || far < 12) continue;
        if (gx * hx + gz * hz < 0.5 * far * hypot(gx, gz)) continue;
        if (foe) {
          const p = file(k, 2),
            ex = foe.x - p[0],
            ez = foe.z - p[1];
          if (ex * (k.x - p[0]) + ez * (k.z - p[1]) < 0.6 * hypot(ex, ez) * hypot(k.x - p[0], k.z - p[1]))
            continue;
        }
        if (d - (mine ? 25 : 0) < bd) {
          bd = d - (mine ? 25 : 0);
          best = k;
        }
      }
      if (!best) return null;
      let e = best.screen.get(m.id);
      if (!e) {
        const taken = [...best.screen.values()].map(o => o.n);
        let n = 0;
        while (taken.includes(n)) n++;
        best.screen.set(m.id, (e = { n, m }));
      }
      e.t = time;
      const p = file(best, e.n),
        s = Math.sin(best.heading),
        c = Math.cos(best.heading);
      return {
        x: p[0],
        z: p[1],
        heading: best.heading,
        v: Math.max(0, best.v),
        gap: (p[0] - m.x) * s + (p[1] - m.z) * c
      };
    }
    // How fast it may drive on for the men behind it.
    function pace(k) {
      let late = 0;
      for (const [id, e] of k.screen) {
        if (time - e.t > 1.6 || !e.m.alive || e.m.downed) k.screen.delete(id);
        else {
          const p = file(k, e.n);
          if (hypot(p[0] - e.m.x, p[1] - e.m.z) > 9) late++;
        }
      }
      if (!k.screen.size) return k.spec.speed;
      stats.tactics.screened += k.screen.size * w.dt;
      return late > 1 && late * 2 >= k.screen.size ? 0.8 : SCREEN.PACE;
    }
    // Too many men about it and too few of its own: back the way it came, its gun and its front to them.
    function swarm(k, men) {
      if (k.falling) {
        const f = k.falling;
        let close = false;
        for (const e of k.known.values())
          if (e.man && time - e.t < 3 && hypot(e.x - k.x, e.z - k.z) < SWARM.NEAR + 8) close = true;
        if (time < f.until && close && f.run < SWARM.FAR && k.tracks) return;
        k.falling = null;
        k.standBy = time + SWARM.STAND_S;
        k.way = null;
        k.arrived = false;
        return;
      }
      if (!k.tracks || k.backUntil > time) return;
      let near = 0,
        guards = 0;
      for (const e of k.known.values())
        if (e.man && !e.man.downed && time - e.t < 2.5 && hypot(e.x - k.x, e.z - k.z) < SWARM.NEAR) near++;
      for (const m of men)
        if (m.side === k.side && !m.downed && hypot(m.x - k.x, m.z - k.z) < SWARM.GUARD) guards++;
      if (k.standBy > time && guards >= SWARM.MEN) k.standBy = time; // they are up
      if (near < SWARM.MEN || near <= guards) return;
      leave(k);
      k.falling = { until: time + SWARM.S, run: 0, stuck: 0 };
      k.hunt = null;
      stats.tactics.fellBack++;
      emit({ kind: 'back', x: k.x, z: k.z, heading: k.heading, tank: k.id });
    }

    // ---- hedgerows (HEDGE has the drill)
    const local = (f, x, z) => {
        const c = Math.cos(f.a || 0),
          s = Math.sin(f.a || 0);
        return [(x - f.x) * c + (z - f.z) * s, (z - f.z) * c - (x - f.x) * s];
      },
      hedgerows = (x, z, r) => T.region(x, z, r).filter(f => f.type === 'hedgerow');
    /* The next hedgerow its way goes through within 26 m: {x, z: where, on the bank's middle line, nx, nz: square across it, the
       way it goes, hd, ram: through the bank, not a gate}, or null. */
    function crossing(k) {
      let x = k.x,
        z = k.z,
        run = 0;
      for (const p of k.way || []) {
        const d = hypot(p[0] - x, p[1] - z) || 1,
          ux = (p[0] - x) / d,
          uz = (p[1] - z) / d;
        for (let q = 0; q < d; q++, run++) {
          if (run > 26) return null;
          const qx = x + ux * q,
            qz = z + uz * q;
          let best = null;
          for (const f of hedgerows(qx, qz, 7)) {
            const [u, v] = local(f, qx, qz),
              gap = Math.abs(u) - f.hw,
              side = uz * Math.cos(f.a) - ux * Math.sin(f.a);
            if (Math.abs(v) > 0.8 || gap > 5.5 || Math.abs(side) < 0.5) continue;
            if (!best || gap < best.gap) best = { f, u, gap, side: Math.sign(side) };
          }
          if (!best) continue;
          const { f, u, gap, side } = best,
            c = Math.cos(f.a),
            s = Math.sin(f.a),
            at = {
              x: f.x + u * c,
              z: f.z + u * s,
              nx: -s * side,
              nz: c * side,
              hd: 1.7,
              ram: !!k.spec.prongs && gap < 2.1,
              f
            };
          // The one it has just dealt with, wherever along it.
          const o = k.passed;
          if (
            o &&
            time - o.t < 40 &&
            Math.abs((o.x - at.x) * at.nx + (o.z - at.z) * at.nz) < 4 &&
            Math.abs((o.x - at.x) * at.nz - (o.z - at.z) * at.nx) < 50
          )
            continue;
          return at;
        }
        x = p[0];
        z = p[1];
      }
      return null;
    }
    // The field past a hedgerow at c: how far over the next one is, its corners, and places for men in line; or null.
    function field(c) {
      const { nx, nz } = c,
        tx = nz,
        tz = -nx, // to the right of the way across
        cast = (x, z, dx, dz, far) => {
          const h = T.firstHit(x, z, 1.6, x + dx * far, z + dz * far, 1.6);
          return h && { d: h.t * far, hedge: h.f.type === 'hedgerow' };
        },
        sx = c.x + nx * (c.hd + 1),
        sz = c.z + nz * (c.hd + 1);
      let far = Infinity;
      for (const q of [0, -9, 9]) {
        const h = cast(sx + tx * q, sz + tz * q, nx, nz, HEDGE.ACROSS[1]);
        // (Off to a side it may be in the field's own side bank already.)
        if (h && h.hedge && (!q || h.d > 10)) far = Math.min(far, h.d);
      }
      if (far === Infinity || far < HEDGE.ACROSS[0]) return null;
      far += c.hd + 1; // from the near bank's middle to the far one's face
      const side = q => {
        const h = cast(c.x + nx * (far - 4), c.z + nz * (far - 4), tx * q, tz * q, 48);
        return q * Math.max(4, (h ? h.d : 48) - 4);
      };
      const ends = [side(-1), side(1)],
        spots = [];
      for (let j = 0; j < 9; j++)
        for (const q of [-1, 1]) {
          const u = q * (6 + HEDGE.LINE * j);
          if (spots.length >= HEDGE.MOST || u < ends[0] || u > ends[1]) continue;
          const at = v => [c.x + tx * u + nx * v, c.z + tz * u + nz * v],
            from = at(-c.hd - 1.6),
            to = at(far - 1.8);
          if (T.free(from[0], from[1], 0.8) && T.free(to[0], to[1], 0.8)) spots.push({ from, to });
        }
      return { far, ends, spots, tx, tz };
    }
    /* A hedgerow ahead: line up on it, and if the field past it is worth it, the whole drill; one with prongs that has
       nothing to fear goes straight through. */
    function hedges(k, men) {
      const s = k.drill;
      if (!s) {
        if (!k.way || k.arrived || k.falling || k.backUntil > time || !k.tracks) return;
        const c = crossing(k);
        if (!c) return;
        const o = w.objectives.find(q => q.id === k.goal.id),
          hot =
            (o && o.owner !== w.sideName(k.side) && hypot(o.x - c.x, o.z - c.z) < HEDGE.NEAR) ||
            k.known.size > 0,
          across = hot && k.gun ? field(c) : null,
          f = across && over(k, men, c, across) < HEDGE.MEN ? across : null; // nor one his own have crossed
        if (!f && !c.ram) return;
        const p = { x: c.x, z: c.z };
        if (!c.ram) {
          // It fires from beside the gate, over the bank.
          const u = clamp(local(c.f, c.x, c.z)[0], 4.8 - c.f.hw, c.f.hw - 4.8);
          if (c.f.hw < 3) return;
          p.x = c.f.x + u * Math.cos(c.f.a);
          p.z = c.f.z + u * Math.sin(c.f.a);
        }
        const a = Math.atan2(c.nx, c.nz),
          reach = k.spec.half[0] - k.spec.aft + c.hd,
          back = q => [p.x - c.nx * (reach + q), p.z - c.nz * (reach + q)];
        if (![HEDGE.SHORT, HEDGE.RUN_UP].every(q => fits(k, ...back(q), a))) return;
        k.drill = {
          state: 'near',
          since: time,
          c,
          p,
          a,
          reach,
          start: back(HEDGE.RUN_UP),
          field: f,
          lay: null,
          keep: null,
          line: new Map()
        };
        if (f) stats.hedges.drills++;
        return;
      }
      if (!k.tracks && s.state !== 'fire' && s.state !== 'cross') return leave(k);
      const past = time - s.since,
        to = state => {
          s.state = state;
          s.since = time;
        };
      for (const [id, e] of s.line) if (time - e.t > 2.5 || !e.m.alive || e.m.downed) s.line.delete(id);
      if (s.state === 'near' && past > 40) {
        k.passed = { x: s.c.x, z: s.c.z, t: time };
        leave(k);
      } else if (s.state === 'fire') {
        const ready = [...s.line.values()].filter(e => hypot(e.m.x - e.at[0], e.m.z - e.at[1]) < 7).length;
        if ((!s.lay.length || past > 20) && (ready >= HEDGE.MEN || past > HEDGE.FORM_S)) {
          s.lay = null;
          clearLay(k);
          to('cross');
        }
      } else if (s.state === 'cross') {
        // The smoke thins before they are all over.
        if (past > 14 && !s.again && k.rounds.smoke >= 4) {
          s.again = true;
          s.lay = corners(s);
          clearLay(k);
        }
        // One goes while the other fires.
        const other = tanks.some(
          o =>
            o !== k &&
            o.side === k.side &&
            o.drill &&
            (o.drill.state === 'back' || o.drill.state === 'ram') &&
            hypot(o.x - k.x, o.z - k.z) < 70
        );
        if (
          (over(k, men, s.c, s.field) >= HEDGE.MEN || past > HEDGE.CROSS_S || (!s.line.size && past > 12)) &&
          !other &&
          k.tracks
        ) {
          k.nose = null;
          to('back');
        }
      } else if (s.state === 'ram' && past > 25) leave(k);
    }
    // How many of its side are at the far bank of field f past c, or beyond it.
    function over(k, men, c, f) {
      let n = 0;
      for (const m of men) {
        if (m.side !== k.side || m.downed) continue;
        const on = (m.x - c.x) * c.nx + (m.z - c.z) * c.nz,
          r = (m.x - c.x) * f.tx + (m.z - c.z) * f.tz;
        if (on > f.far - 6 && on < f.far + 40 && Math.abs(r) < 60) n++;
      }
      return n;
    }
    // What it lays its gun on first: a smoke round short of each far corner.
    function corners(s) {
      const { far, ends, tx, tz } = s.field,
        { x, z, nx, nz } = s.c;
      return ends.map((u, j) => ({
        lay: true,
        e: { key: 'corner' + j, x: x + nx * (far - 5) + tx * u, z: z + nz * (far - 5) + tz * u },
        d: far,
        now: true,
        ammo: 'smoke',
        h: 0
      }));
    }
    // Done with it, or called away.
    function clearLay(k) {
      if (k.aimAt && k.aimAt.lay) k.aimAt = null;
    }
    function leave(k) {
      if (!k.drill) return;
      k.drill = k.nose = null;
      k.way = null;
      k.plannedAt = -9;
      clearLay(k);
    }
    // Driving, at a hedgerow: [speed, turn] wanted.
    function atHedge(k, men, dt) {
      const s = k.drill,
        spec = k.spec,
        { nx, nz } = s.c,
        // How far short of the bank's face its bow is, and how far to the right of its line.
        short = (s.p.x - k.x) * nx + (s.p.z - k.z) * nz - s.reach,
        right = (k.x - s.p.x) * nz - (k.z - s.p.z) * nx,
        steer = a => clamp(wrap(a - k.heading) / dt, -spec.turn, spec.turn),
        on = steer(s.a - clamp(right * 0.25, -0.25, 0.25)), // back onto its line as it goes
        next = state => {
          s.state = state;
          s.since = time;
        };
      if (s.state === 'near') {
        const dx = s.start[0] - k.x,
          dz = s.start[1] - k.z,
          d = hypot(dx, dz);
        if (!s.lined && d > 1.3 && !(Math.abs(right) < 0.5 && short < HEDGE.RUN_UP + 1)) {
          const a = Math.atan2(dx, dz),
            off = Math.abs(wrap(a - k.heading));
          return [off > 0.5 ? 0 : Math.min(spec.speed * clamp(d / 6, 0.25, 1), support(k, men)), steer(a)];
        }
        s.lined = true;
        if (Math.abs(wrap(s.a - k.heading)) > 0.3) return [0, steer(s.a)];
        if (!s.field) {
          next('ram');
          return [0, 0];
        }
        if (short > HEDGE.SHORT + 0.1) return [clamp(short - HEDGE.SHORT, 0.3, 1.2), on];
        next('fire');
        s.lay = k.rounds.smoke >= 4 ? corners(s) : [];
        clearLay(k);
        const out = s.c.hd + 0.5;
        k.nose = {
          0: s.p.x + nx * out,
          1: s.p.z + nz * out,
          brush: hedgerows(s.p.x, s.p.z, 9).filter(f => {
            const [u, v] = local(f, s.p.x, s.p.z);
            return Math.abs(v) < 2 && Math.abs(u) < f.hw + 7;
          })
        };
        return [0, 0];
      }
      if (s.state === 'back') {
        if (short < HEDGE.RUN_UP - 0.4 && time - s.since < 9) return [-0.4 * spec.speed, on * -0.3];
        if (s.c.ram) {
          next('ram');
          return [0, 0];
        }
        if (w.charges && !k.spec.prongs && men.some(m => sapper(k, m))) {
          next('sap');
          return [0, 0];
        }
        k.passed = { x: s.c.x, z: s.c.z, t: time };
        leave(k);
        return [0, 0];
      }
      if (s.state === 'sap' && time - s.since > HEDGE.SAP_S && !s.lit) {
        // Nobody came: the gate after all.
        k.passed = { x: s.c.x, z: s.c.z, t: time };
        leave(k);
        return [0, 0];
      }
      if (s.state === 'ram') {
        if (short < 0.5 && !s.broke) {
          s.broke = true;
          spoil(s.p.x, s.p.z, k.heading, 'ram', 0);
          stats.hedges.rammed++;
          emit({ kind: 'ram', x: s.p.x, z: s.p.z, heading: k.heading, tank: k.id });
          w.noise(k.x, k.z, k.side, 150);
        }
        if (short < -2 * s.c.hd - 2 * spec.half[0] - 0.5) {
          k.passed = { x: s.c.x, z: s.c.z, t: time };
          leave(k);
          return [k.v, 0];
        }
        return [s.broke ? 1.6 : 0.7 * spec.speed, on];
      }
      return [0, 0];
    }
    /* Engineers' work (`w.charges`), for a tank that has backed off a hedgerow and has no prongs: a man of its side
       with a satchel charge sets it at the foot of the bank where the tank stood, and it drives through the hole. */
    const sapper = (k, m) =>
      m.side === k.side &&
      m.alive &&
      !m.downed &&
      m.satchels > 0 &&
      hypot(m.x - k.x, m.z - k.z) < HEDGE.REACH;
    /* Man m's part in that: {x, z: where the charge goes, goX, goZ: where he sets it from}, or null. One man a hole, the
       nearest; anyone once SAP_S is a third gone. */
    function sapFor(m) {
      for (const k of tanks) {
        const s = k.drill;
        if (!s || s.state !== 'sap' || s.lit || k.wreck || !sapper(k, m)) continue;
        if (s.sapper && s.sapper.id !== m.id && time - s.sapper.t < 2) continue;
        const from = q => hypot(q.x - s.p.x, q.z - s.p.z);
        if (
          !(s.sapper && s.sapper.id === m.id) &&
          time - s.since < HEDGE.SAP_S / 3 &&
          w.men().some(q => q !== m && sapper(k, q) && from(q) < from(m) - 3)
        )
          continue;
        s.sapper = { id: m.id, t: time };
        const foot = q => [s.p.x - s.c.nx * (s.c.hd + q), s.p.z - s.c.nz * (s.c.hd + q)],
          [x, z] = foot(0.4),
          [goX, goZ] = foot(1.3);
        return { x, z, goX, goZ };
      }
      return null;
    }
    // A placed charge at (x, z), lit or gone off: the tank that waits for it knows.
    function sapped(x, z, off) {
      for (const k of tanks) {
        const s = k.drill;
        if (!s || s.state !== 'sap' || hypot(x - s.p.x, z - s.p.z) > 3) continue;
        s.lit = true;
        if (!off) continue;
        stats.hedges.blown++;
        s.state = 'ram';
        s.since = time;
        s.broke = true;
      }
    }
    // The place along the far bank its machine guns are on, or null: while men cross.
    function raking(k) {
      const s = k.drill;
      if (!s || s.state !== 'cross' || !k.gun) return null;
      const { far, ends, tx, tz } = s.field,
        u = (ends[0] + ends[1]) / 2 + ((ends[1] - ends[0]) / 2) * Math.sin((time - s.since) * HEDGE.SWEEP);
      return { x: s.c.x + s.c.nx * (far - 0.5) + tx * u, z: s.c.z + s.c.nz * (far - 0.5) + tz * u };
    }
    /* Man m, sent to (tx, tz), in the line across the field: {line: true, go: over it now, x, z: his place on the near
       bank or the far one, heading, v, gap, fx, fz: what he fires at as he walks}; or null. */
    function inLine(k, m, tx, tz) {
      const s = k.drill;
      if (!s.field || s.state === 'near') return null;
      let e = s.line.get(m.id);
      const { nx, nz } = s.c,
        f = (m.x - s.c.x) * nx + (m.z - s.c.z) * nz;
      // No prongs: one with a charge stays by the tank, to blow it a way through when they are over (sapFor).
      if (w.charges && !k.spec.prongs && m.satchels > 0 && !e && f < 0 && s.state !== 'ram') {
        if (!s.keep || !s.keep.alive || s.keep.downed || !s.keep.satchels) {
          if (hypot(m.x - k.x, m.z - k.z) < HEDGE.REACH) s.keep = m;
        }
        if (s.keep === m) {
          const side = Math.sign((m.x - s.p.x) * nz - (m.z - s.p.z) * nx) || 1,
            q = s.c.hd + 1.6,
            x = s.p.x - nx * q + nz * side * 6,
            z = s.p.z - nz * q - nx * side * 6;
          return {
            line: true,
            go: false,
            x,
            z,
            heading: s.a,
            v: 0,
            gap: 5,
            fx: x + nx * 40,
            fz: z + nz * 40
          };
        }
      }
      if (!e) {
        if (
          s.state === 'back' ||
          s.state === 'ram' ||
          m.role === w.gunner ||
          hypot(m.x - k.x, m.z - k.z) > HEDGE.REACH ||
          f > 0
        )
          return null;
        if ((tx - m.x) * nx + (tz - m.z) * nz < 12) return null;
        const taken = [...s.line.values()].map(o => o.n);
        let best = -1,
          bd = Infinity;
        s.field.spots.forEach((p, n) => {
          const d = hypot(p.from[0] - m.x, p.from[1] - m.z);
          if (!taken.includes(n) && d < bd) {
            bd = d;
            best = n;
          }
        });
        if (best < 0) return null;
        s.line.set(m.id, (e = { n: best, m, over: false }));
      }
      e.t = time;
      const go = s.state !== 'fire',
        spot = s.field.spots[e.n],
        far = spot.to;
      e.at = go ? far : spot.from;
      if (e.over) return null;
      if (go && hypot(m.x - far[0], m.z - far[1]) < 4) {
        e.over = true; // there: he fights for himself again
        stats.hedges.crossed++;
        return null;
      }
      return {
        line: true,
        go,
        x: e.at[0],
        z: e.at[1],
        heading: s.a,
        v: go ? HEDGE.PACE : 0,
        gap: go ? 0 : 5,
        fx: far[0] + nx * 3,
        fz: far[1] + nz * 3
      };
    }

    // ---- an angle down a street
    // How far a crew shut in sees from (x, z) along a, m: the farthest of LOOKS with nothing in the way.
    function view(k, x, z, a) {
      let far = 0;
      for (const d of ANGLE.LOOKS) {
        const px = x + d * Math.sin(a),
          pz = z + d * Math.cos(a);
        if (px < 0 || pz < 0 || px > w.size || pz > w.size) break;
        if (w.throughHouse(x, z, px, pz) || !without(k, () => T.los(x, z, px, pz, EYE_SHUT, 1.4))) break;
        far = d;
      }
      return far;
    }
    function rate(k, x, z) {
      const line = w.start(1 - k.side),
        axis = Math.atan2(line.x - x, line.z - z),
        rays = [];
      for (let j = 0; j < ANGLE.RAYS; j++) {
        const a = wrap(axis + (j * TAU) / ANGLE.RAYS);
        rays.push({ a, off: Math.abs(wrap(a - axis)), far: view(k, x, z, a) });
      }
      let best = null;
      for (const r of rays) {
        if (r.off > 1.25) continue;
        let q = r.far * Math.cos(0.6 * r.off);
        if ([20, 40].every(d => T.onRoad(x + d * Math.sin(r.a), z + d * Math.cos(r.a)))) q += 25;
        // Not the street another already watches: from two sides their fire crosses.
        for (const o of tanks)
          if (o !== k && o.side === k.side && !o.wreck && o.post && Math.abs(wrap(o.post.a - r.a)) < 0.5)
            if (hypot(o.x - x, o.z - z) < 70) q -= 40;
        if (!best || q > best.q) best = { q, a: r.a };
      }
      for (const r of rays) if (r.far >= 40 && Math.abs(wrap(r.a - best.a)) > 0.45) best.q -= 9;
      best.q -= 0.6 * hypot(x - k.x, z - k.z);
      return Object.assign(best, { x, z });
    }
    /* Into the objective (Ivan 2026-12-28: they stopped short of it). STAND_OFF m from its middle is outside a small circle, or at
       its edge: from there a tank covers those who clear it. Once it knows of no enemy in the circle it drives in, all of its hull,
       and holds it with them. */
    const inside = (k, o, x, z) => hypot(o.x - x, o.z - z) <= o.r - k.spec.half[0];
    function enter(k) {
      if (
        !w.inside ||
        k.wreck ||
        !k.arrived ||
        k.hunt ||
        k.drill ||
        k.falling ||
        !k.goal ||
        !k.tracks ||
        time < k.enterAt
      )
        return;
      const o = w.objectives.find(x => x.id === k.goal.id);
      if (!o || inside(k, o, k.x, k.z)) return;
      for (const e of k.known.values()) if (!e.truck && hypot(e.x - o.x, e.z - o.z) <= o.r) return;
      k.enterAt = time + ANGLE.HOLD_S;
      // It stops within 2.2 m of the end of its way (drive).
      const r = o.r - k.spec.half[0] - 2.2;
      if (!plan(k, o.x, o.z, r, null, 2 * STAND_OFF)) return;
      k.goal = { id: o.id, x: o.x, z: o.z, near: r };
      k.post = k.search = null;
      k.arrived = false;
      stats.tactics.entered = (stats.tactics.entered || 0) + 1;
    }
    // Where it has come to, one place tried a tick; then it goes to the best and stays.
    function angle(k) {
      if (!k.arrived || k.hunt || k.post || k.drill || k.falling || !k.goal || !k.tracks) return;
      if (!k.search) {
        if (!built(k.x, k.z, 45)) return;
        const c = [Math.floor(k.x / CELL), Math.floor(k.z / CELL)],
          list = [],
          // Once inside the objective it stays inside.
          o = w.inside && w.objectives.find(x => x.id === k.goal.id),
          within = o && inside(k, o, k.x, k.z) ? o : null;
        for (let j = -12; j <= 12; j += 3)
          for (let i = -12; i <= 12; i += 3) {
            const x = (c[0] + i + 0.5) * CELL,
              z = (c[1] + j + 0.5) * CELL;
            if (hypot(x - k.x, z - k.z) > ANGLE.REACH || hypot(x - k.goal.x, z - k.goal.z) > 55) continue;
            if (within && !inside(k, within, x, z)) continue;
            if ((i || j) && open(c[0] + i, c[1] + j)) list.push([x, z]);
          }
        k.search = { list, here: rate(k, k.x, k.z), best: null };
        return;
      }
      const q = k.search,
        p = q.list.pop();
      if (p) {
        const r = rate(k, p[0], p[1]);
        if (!q.best || r.q > q.best.q) q.best = r;
        return;
      }
      k.search = null;
      const far = w.near ? 2 * ANGLE.REACH : Infinity,
        go =
          q.best && q.best.q > q.here.q + 12 && plan(k, q.best.x, q.best.z, 2.5, null, far) ? q.best : null,
        to = go || q.here;
      k.post = { x: to.x, z: to.z, a: to.a, until: time + ANGLE.HOLD_S + (go ? 20 : 0) };
      stats.tactics.angles++;
      if (go) {
        k.goal = { id: k.goal.id, x: go.x, z: go.z, near: 2.5 };
        k.arrived = false;
      }
    }
    function plan(k, x, z, near, avoid, most) {
      k.way = route(k, x, z, near, avoid, most);
      k.plannedAt = time;
      return !!k.way;
    }

    /* Driving: toward the next point of its way, turning first when it lies well off the bow; slowing to fight,
       for friends in front, and at the end. */
    function drive(k, men, dt) {
      k.prev = { x: k.x, z: k.z, heading: k.heading };
      if (k.wreck) return;
      const spec = k.spec;
      let want = 0,
        turn = 0;
      const fights =
        k.aimAt &&
        k.aimAt.ammo &&
        k.aimAt.now &&
        (!k.hunt || k.aimAt.e.tank) &&
        k.rounds[k.aimAt.ammo] > 0 &&
        k.gun;
      k.foughtFor = fights ? k.foughtFor + dt : Math.max(0, k.foughtFor - 2 * dt);
      if (!k.tracks || k.blindUntil > time) want = 0;
      else if (k.falling) {
        // Backward over its own tracks, as far as it remembers them, then straight back.
        const t = k.trail;
        while (t.length && hypot(t[t.length - 1][0] - k.x, t[t.length - 1][1] - k.z) < 3) t.pop();
        const p = t[t.length - 1],
          off = p ? wrap(Math.atan2(p[0] - k.x, p[1] - k.z) + PI - k.heading) : 0;
        turn = clamp(off / dt, -spec.turn, spec.turn);
        want = Math.abs(off) > 0.8 ? 0 : -0.6 * spec.speed * (1 - 0.6 * Math.abs(off));
      } else if (k.backUntil > time || k.outUntil > time) {
        want = (k.backUntil > time ? -0.45 : 0.45) * spec.speed;
      } else if (k.drill && !(fights && k.aimAt.e.tank)) {
        [want, turn] = atHedge(k, men, dt);
      } else if (!fights && !k.arrived && k.goal && time >= k.standBy) {
        const find = avoid => plan(k, k.goal.x, k.goal.z, k.goal.near || STAND_OFF, avoid);
        // What it is to go round may lie on the only way there, as in a lane (tankApart): then that way once more.
        if (
          !k.way &&
          time - (k.plannedAt || -9) > 3 &&
          !find(k.avoid) &&
          !(w.apart && k.avoid && find((k.avoid = null)))
        ) {
          k.shut[k.goal.id] = time + 60; // no way for a tank: another objective, for a minute
          k.goal = null;
        }
        while (k.way && k.way.length && hypot(k.way[0][0] - k.x, k.way[0][1] - k.z) < 2.2) k.way.shift();
        if (k.way && !k.way.length) {
          k.way = null;
          k.arrived = true;
        }
        if (k.way) {
          const p = k.way[0],
            off = wrap(Math.atan2(p[0] - k.x, p[1] - k.z) - k.heading),
            left = hypot(p[0] - k.x, p[1] - k.z) + (k.way.length > 1 ? 6 : 0);
          turn = clamp(off / dt, -spec.turn, spec.turn);
          want = Math.abs(off) > 0.5 ? 0 : spec.speed * (1 - Math.abs(off)) * clamp(left / 6, 0.25, 1);
          want = Math.min(want, support(k, men));
        }
      } else if (k.arrived || fights) {
        // Front to what it fights: the thick armor.
        if (k.aimAt && k.aimAt.e.tank)
          turn = clamp(
            wrap(Math.atan2(k.aimAt.e.x - k.x, k.aimAt.e.z - k.z) - k.heading) / dt,
            -0.5 * spec.turn,
            0.5 * spec.turn
          );
        else if (k.post && k.arrived)
          turn = clamp(wrap(k.post.a - k.heading) / dt, -0.5 * spec.turn, 0.5 * spec.turn);
        if (Math.abs(turn * dt) < 0.02) turn = 0;
      }
      const hold = want && friendAhead(k, men, Math.sign(want));
      if (hold) {
        want = 0;
        k.heldFor = (k.heldFor || 0) + dt;
        // Somebody lying there will not move: round him.
        if (k.heldFor > 4 && k.goal && k.backUntil <= time) {
          k.heldFor = 0;
          k.avoid = [[hold.x, hold.z]];
          plan(k, k.goal.x, k.goal.z, k.goal.near || STAND_OFF, k.avoid);
        }
      } else if (want) k.heldFor = 0;
      const gain = (want < k.v ? 4 : 1.6) * dt;
      k.v += clamp(want - k.v, -gain, gain);
      if (!k.v && !turn) return;
      const h = wrap(k.heading + turn * dt),
        mid = k.heading + (turn * dt) / 2,
        nx = k.x + Math.sin(mid) * k.v * dt,
        nz = k.z + Math.cos(mid) * k.v * dt;
      const hulls = w.apart
        ? T.solids.filter(f => f.type === 'hull' && f !== k.solid && hypot(f.x - k.x, f.z - k.z) < 10)
        : [];
      const foul = w.apart
        ? (x, z, a) => nearer(k, x, z, a, hulls, 0.2) || (!fits(k, x, z, a) && !leaves(k, x, z, a))
        : (x, z, a) => !fits(k, x, z, a) || tanks.some(o => o !== k && overlap(k, x, z, a, o));
      if (!foul(nx, nz, h)) pose(k, nx, nz, h, k.v * dt, turn * dt);
      else if (turn && !foul(k.x, k.z, h)) {
        k.v = 0;
        pose(k, k.x, k.z, h, 0, turn * dt);
      } else if (k.v && !foul(nx, nz, k.heading)) pose(k, nx, nz, k.heading, k.v * dt, 0);
      else {
        // Up against something: back off a little and find another way. No way back either: forward, the next time.
        const back = k.backUntil > time;
        k.v = 0;
        k.stuck = (k.stuck || 0) + 1;
        if (back || k.outUntil > time) {
          k.backUntil = k.outUntil = 0;
          k.boxed = w.apart && back;
        } else if (k.stuck > 5 && !k.falling) {
          k.stuck = 0;
          k[k.boxed ? 'outUntil' : 'backUntil'] = time + 1.5;
          k.avoid = [at(k, 0, k.spec.half[0] + 1, k.heading)];
          k.way = null;
        }
        if (k.falling && ++k.falling.stuck > 8) k.falling.until = 0;
        return;
      }
      if (Math.abs(k.v) > 0.5) k.stuck = 0;
      if (k.falling) k.falling.run += Math.abs(k.v) * dt;
      else if (w.fallback && k.v > 0) {
        const t = k.trail,
          e = t[t.length - 1];
        if (!e || hypot(e[0] - k.x, e[1] - k.z) > 4) t.push([k.x, k.z]);
        if (t.length > 14) t.shift();
      }
    }
    function pose(k, x, z, h, run, turned) {
      k.x = x;
      k.z = z;
      k.heading = h;
      // The turret goes round with the hull; each track runs its own length.
      k.turret = wrap(k.turret + turned);
      k.left += run + turned * k.spec.track[0];
      k.right += run - turned * k.spec.track[0];
      settle(k);
    }
    /* tankApart: what a tank touches must not hold it for good. Its outline refuses every pose that touches something, the
       way out too. So two tanks whose ways met stood there for the rest of the battle, and so did one with a truck shot to a
       wreck under it, or with the end of a wall between two points of its outline. Now a pose is refused only if it brings
       the tank nearer: nearer than `keep` m to something, and nearer than it is. */
    function nearer(k, x, z, h, things, keep) {
      return things.some(f => {
        const d = gap(k, x, z, h, f);
        return d < keep && d < gap(k, k.x, k.z, k.heading, f) - 1e-9;
      });
    }
    // Refused by its outline, a pose may still be the way out of what it stands in already.
    function leaves(k, x, z, h) {
      const inside = (px, pz) => px > 2 && pz > 2 && px < w.size - 2 && pz < w.size - 2,
        stands = T.region(x, z, 8).filter(f => f.type !== 'hull' && !LIES.has(f.type));
      return fits(k, x, z, h, inside) && !nearer(k, x, z, h, stands, 0.05);
    }
    // m between its hull at a pose and a thing, round or square, along the side that parts them best; below 0 inside it.
    function gap(k, x, z, h, f) {
      const m = middle(k, x, z, h),
        dx = f.x - m[0],
        dz = f.z - m[1],
        [L, W] = k.spec.half;
      const off = (a, l, b, l2, b2) =>
        Math.max(
          Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - l - l2,
          Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - b - b2
        );
      if (f.hw == null) {
        // Round: the true distance to its outline, not the square around it. A square's corner is outside the circle,
        // so a tank clear of a hedge there could move onto its side and be let in with the same `gap`.
        const along = dx * Math.sin(h) + dz * Math.cos(h),
          across = dx * Math.cos(h) - dz * Math.sin(h),
          q = [Math.abs(along) - L, Math.abs(across) - W];
        return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - f.r;
      }
      const way = PI / 2 - (f.a || 0),
        c = Math.abs(Math.cos(h - way)),
        s = Math.abs(Math.sin(h - way));
      return Math.max(
        off(h, L, W, f.hw * c + f.hd * s, f.hw * s + f.hd * c),
        off(way, f.hw, f.hd, L * c + W * s, L * s + W * c)
      );
    }
    // Before that (?tankApart=0): two hulls, by the circles along their length.
    function overlap(k, x, z, h, o) {
      if (hypot(o.x - x, o.z - z) > 9) return false;
      const a = middle(k, x, z, h),
        b = middle(o, o.x, o.z, o.heading),
        now = middle(k, k.x, k.z, k.heading);
      const near = (m, hh) => {
        let best = Infinity;
        for (const f of [-1, 0, 1])
          for (const g of [-1, 0, 1]) {
            const r = k.spec.half[0] - k.spec.half[1],
              q = o.spec.half[0] - o.spec.half[1];
            best = Math.min(
              best,
              hypot(
                m[0] + f * r * Math.sin(hh) - b[0] - g * q * Math.sin(o.heading),
                m[1] + f * r * Math.cos(hh) - b[1] - g * q * Math.cos(o.heading)
              )
            );
          }
        return best;
      };
      const d = near(a, h);
      // Already touching (a wreck shoved by nobody): only a move nearer is refused.
      return d < k.spec.half[1] + o.spec.half[1] + 0.2 && d <= near(now, k.heading) + 1e-9;
    }
    // Infantry it goes with: too far ahead of every friend on his feet, it slows and waits, for a while.
    function support(k, men) {
      const most = w.screen ? pace(k) : k.spec.speed;
      /* Between houses the men go first: it waits, its gun over them, until some are ahead of it. */
      if (w.screen && k.town && !k.hunt) {
        let ahead = 0,
          by = 0;
        for (const m of men) {
          if (m.side !== k.side || m.downed) continue;
          const dx = m.x - k.x,
            dz = m.z - k.z,
            f = dx * Math.sin(k.heading) + dz * Math.cos(k.heading),
            r = Math.abs(dx * Math.cos(k.heading) - dz * Math.sin(k.heading));
          if (f > 3 && f < 60 && r < 30) ahead++;
          if (hypot(dx, dz) < 70) by++;
        }
        if (by >= TOWN.MEN) {
          if (ahead >= TOWN.MEN) {
            k.waited = Math.max(0, (k.waited || 0) - w.dt);
            return Math.min(most, SCREEN.PACE);
          }
          k.waited = (k.waited || 0) + w.dt;
          if (k.waited < WAIT_S) {
            stats.tactics.townWait += w.dt;
            return 0;
          }
          return Math.min(most, SCREEN.PACE);
        }
      }
      let near = Infinity,
        any = false;
      for (const m of men)
        if (m.side === k.side && !m.downed) {
          any = true;
          near = Math.min(near, hypot(m.x - k.x, m.z - k.z));
        }
      if (!any || near < AHEAD) {
        k.waited = Math.max(0, (k.waited || 0) - w.dt);
        return most;
      }
      k.waited = (k.waited || 0) + w.dt;
      return k.waited < WAIT_S ? 0 : most;
    }
    // The first friend in the next few metres of its way, forward or back.
    function friendAhead(k, men, way) {
      const L = k.spec.half[0],
        W = k.spec.half[1] + 0.5,
        far = L + 1.2 + Math.abs(k.v) * 0.9;
      const m0 = middle(k, k.x, k.z, k.heading),
        s = Math.sin(k.heading),
        c = Math.cos(k.heading);
      for (const m of men) {
        if (m.side !== k.side) continue;
        const f = ((m.x - m0[0]) * s + (m.z - m0[1]) * c) * way,
          r = Math.abs((m.x - m0[0]) * c - (m.z - m0[1]) * s);
        if (f > 0 && f < far && r < W) return m;
      }
      return null;
    }

    // ---- the turret, the crew and the guns
    function serve(k, men, dt) {
      if (k.wreck) return;
      const c = k.crew;
      if (c.down && time >= c.backAt) {
        c.down = false;
        c.crew++;
        c.exposed = false;
        c.upAt = time + 6;
      }
      if (k.blindUntil > time) {
        c.exposed = c.firing = false;
        c.role = 'scan';
        c.upAt = time + 4;
        k.burst = 0;
        k.reload = Math.max(0, k.reload - dt);
        if (w.roofGun && k.spec.roof) roofGun(k, dt);
        return;
      }
      const foe = k.aimAt && k.aimAt.now ? k.aimAt : null,
        free = w.roofGun && k.spec.roof, // his gun turns on its own
        shut = time - k.firedOnAt < 7 || (foe && (foe.e.tank || foe.d < (free ? ROOF.SHUT : 35)));
      if (!c.down) {
        if (shut) {
          c.exposed = false;
          c.upAt = time + 4;
        } else if (time >= c.upAt) c.exposed = true;
        // At men out where no rifle has yet found him, he takes the roof gun himself.
        c.role =
          c.exposed && k.spec.roof && (k.mgAt || (free && time < c.keep))
            ? 'gun'
            : c.exposed && k.v < 0.2 && !k.aimAt
              ? 'observe'
              : 'scan';
        if (k.aimAt) c.look = Math.atan2(k.aimAt.e.x - k.x, k.aimAt.e.z - k.z);
        else c.look = wrap(k.heading + 0.9 * Math.sin(time * 0.35 + k.n * 2));
      }
      if (free) roofGun(k, dt);
      // The turret: at what it fights, or slowly about the way it goes.
      const to = k.aimAt
        ? Math.atan2(k.aimAt.e.x - k.x, k.aimAt.e.z - k.z)
        : k.post && k.arrived
          ? wrap(k.post.a + 0.2 * Math.sin(time * 0.22 + k.n))
          : wrap(k.heading + 0.45 * Math.sin(time * 0.22 + k.n));
      const off = wrap(to - k.turret),
        rate = k.spec.traverse * (k.aimAt ? 1 : 0.4) * dt;
      k.turret = wrap(k.turret + clamp(off, -rate, rate));
      if (free && c.manned == null) c.aim = wrap(k.turret + c.rest);
      k.reload = Math.max(0, k.reload - dt);
      if (k.gun && !k.reload && k.aimAt && k.aimAt.now) fire(k, men);
      gunner(k, men, dt);
    }
    /* The roof gun's own heading, crew.aim: he swings it where he will, however the turret and the hull turn under
       it: onto the man he fires at, along a hedge he rakes, else round about where he last saw one. Let go
       of, it lies on the turret as he left it (rest). */
    function roofGun(k, dt) {
      const c = k.crew,
        at = k.mgAt || raking(k);
      c.free = true;
      if (at) {
        c.keep = time + ROOF.KEEP;
        c.on = Math.atan2(at.x - k.x, at.z - k.z);
      }
      if (c.role !== 'gun' || !c.exposed || c.down) {
        if (c.manned != null) c.rest = wrap(c.aim - k.turret);
        c.manned = null;
        return;
      }
      if (c.manned == null) c.manned = time;
      const to = at ? c.on : wrap((c.on || 0) + 0.7 * Math.sin((time - c.manned) * 0.9)),
        most = ROOF.TURN * dt;
      c.aim = wrap(c.aim + clamp(wrap(to - c.aim), -most, most));
      c.look = c.aim;
    }
    function gauss() {
      return rng.next() + rng.next() + rng.next() + rng.next() - 2;
    }
    function fire(k, men) {
      const a = k.aimAt;
      if (!a) return;
      // A lay belongs to the drill and the corner list it was chosen from: once the drill leaves or its corners
      // change, that aim is stale (it used to fire at nothing, and a null drill or corner list crashed here).
      if (a.lay && (!k.drill || !k.drill.lay || k.drill.lay[0] !== a)) {
        k.aimAt = null;
        return;
      }
      let ammo = a.ammo,
        x = a.e.x,
        z = a.e.z;
      if (!ammo) return;
      /* Struck by a gun it cannot answer from the front: smoke between them, once, and back out of it. */
      if (a.e.tank && k.shaken > time && k.rounds.smoke > 0 && !k.screened) {
        ammo = 'smoke';
        x = k.x + (x - k.x) * 0.55;
        z = k.z + (z - k.z) * 0.55;
      }
      if (k.rounds[ammo] <= 0) return;
      const d = hypot(x - k.x, z - k.z);
      if (Math.abs(wrap(Math.atan2(x - k.x, z - k.z) - k.turret)) > Math.min(0.03, 1.2 / d)) return;
      if (Math.abs(k.v) > 0.6 && ammo !== 'smoke') return; // it halts to shoot
      if (ammo === 'he' && !safe(k, x, z, men)) return;
      const spec = k.spec,
        muzzle = at(k, 0, spec.muzzle, k.turret),
        // A friend across the muzzle: it waits.
        dir =
          Math.atan2(x - k.x, z - k.z) + gauss() * (ammo === 'he' ? 0.008 : 0.003 + 0.011 / (1 + k.ranged)),
        // (Solid shot: the first round at a tank finds the range, the next are closer.)
        reach = Math.max(4, d * (1 + (ammo === 'ap' ? 0 : gauss() * 0.045)));
      for (const m of men) {
        if (m.side !== k.side || m.downed) continue;
        const f = (m.x - k.x) * Math.sin(dir) + (m.z - k.z) * Math.cos(dir),
          r = Math.abs((m.x - k.x) * Math.cos(dir) - (m.z - k.z) * Math.sin(dir));
        if (f > 0 && f < d - 1 && r < 0.9 + 0.01 * f) return;
      }
      if (ammo === 'ap') k.ranged++;
      k.rounds[ammo]--;
      k.cannon++;
      k.reload = spec.reload * rng.range(0.92, 1.15);
      stats.shells[ammo]++;
      if (a.lay) {
        k.drill.lay.shift();
        k.aimAt = null;
        stats.hedges.smoke++;
      } else if (ammo === 'smoke') {
        k.screened = true;
        k.backUntil = time + 5;
      }
      const lands = Math.max(1, reach - spec.muzzle),
        end = ammo === 'ap' ? a.h + gauss() * 0.004 * d : 0;
      launch(k, ammo, muzzle, dir, (end - BORE) / lands); // a flat line to where it is aimed
      w.noise(k.x, k.z, k.side, 260);
    }
    function launch(k, ammo, from, heading, fall) {
      shells.push({
        id: ++round,
        from: k,
        side: k.side,
        ammo,
        x: from[0],
        z: from[1],
        h: BORE,
        heading,
        fall, // m of height a metre
        flown: k.spec.muzzle,
        pen: k.spec.pen[0],
        contact: 0,
        past: (k.nose && k.nose.brush.slice()) || [] // its muzzle is through the hedge it stands at
      });
    }
    // The machine gun: the commander's on the roof while he stands at it, else the one beside the main gun.
    function gunner(k, men, dt) {
      const roof = k.crew.role === 'gun' && k.crew.exposed && !k.crew.down,
        free = roof && w.roofGun;
      // Nobody to see: along the far bank, while his own cross.
      // A truck before a man on foot (choose): its rounds go to the world's mgTruck.
      const lorry = k.mgTruck && !k.mgTruck.wreck ? k.mgTruck : null,
        sweep = k.mgAt || lorry ? null : raking(k),
        m = lorry || k.mgAt || sweep;
      k.crew.firing = false;
      if (!m || (!sweep && !lorry && (!m.alive || m.downed))) {
        k.burst = 0;
        return;
      }
      const a = Math.atan2(m.x - k.x, m.z - k.z),
        d = hypot(m.x - k.x, m.z - k.z);
      if (free) {
        if (time - k.crew.manned < ROOF.TAKE || Math.abs(wrap(a - k.crew.aim)) > 0.06) return;
      } else if (roof) k.crew.aim = a;
      else if (Math.abs(wrap(a - k.turret)) > 0.06) return;
      if (time < k.mgNext) return;
      if (!k.burst) {
        k.burst = time + MG.burst * rng.range(0.7, 1.3);
        k.due = 1;
      }
      if (time > k.burst) {
        k.burst = 0;
        k.mgNext = time + MG.rest * rng.range(0.7, 1.4);
        return;
      }
      if (!sweep && !clear(k, m.x, m.z, lorry ? TRUCK_H : T.eye(m.x, m.z, m.stance))) return;
      for (const f of men) {
        if (f.side !== k.side || f.downed) continue;
        const q = (f.x - k.x) * Math.sin(a) + (f.z - k.z) * Math.cos(a),
          r = Math.abs((f.x - k.x) * Math.cos(a) - (f.z - k.z) * Math.sin(a));
        if (q > 0 && q < d - 1 && r < (sweep ? 1.5 : 0.6)) return;
        if (sweep && hypot(f.x - m.x, f.z - m.z) < 12) return; // they are nearly there
      }
      k.crew.firing = true;
      k.due += MG.rate * dt;
      while (k.due >= 1 && (sweep || (lorry ? !lorry.wreck : m.alive && !m.downed))) {
        k.due--;
        stats.mgRounds++;
        k.mg++;
        if (roof) k.crew.shots++;
        const p = roof
          ? at(k, k.spec.hatch[0], k.spec.hatch[1] + (free ? 0 : 1), k.turret)
          : at(k, 0.4, k.spec.half[1], k.turret);
        if (free) {
          // From its own muzzle, whichever way the turret points.
          p[0] += k.spec.reach * Math.sin(k.crew.aim);
          p[1] += k.spec.reach * Math.cos(k.crew.aim);
        }
        if (lorry) {
          stats.truckRounds++;
          if (w.mgTruck(k, lorry, MG.chance * 4 * clamp(1.15 - d / 160, 0.35, 1))) stats.truckHits++;
        } else if (sweep) {
          stats.hedges.raked++;
          w.mgSweep(k, m.x, m.z, p[0], p[1], k.mgNoise !== time);
        } else if (
          w.mgRound(k, m, p[0], p[1], MG.chance * clamp(1.15 - d / 160, 0.35, 1), k.mgNoise !== time)
        ) {
          stats.mgHits++;
          if (!m.alive) stats.kills.mg++;
        }
        k.mgNoise = time;
      }
    }

    // ---- shells
    /* One tick of a shell's flight: whatever it meets first on this stretch, nearest first; a tie goes to the
       ground, then armor, then a man, then the lower number. Solid shot may go on with what force it has left. */
    function fly(s, men, dt) {
      // A rifle grenade is slow and drops: this tick's stretch, straight, at the slope it has halfway through it.
      if (s.arc) {
        s.fall = (s.arc.up - (RG.G * dt) / 2) / s.arc.v;
        s.arc.up -= RG.G * dt;
      }
      const whole = (s.arc ? s.arc.v : SHELL_V) * dt;
      let left = whole;
      while (left > 1e-6) {
        const ux = Math.sin(s.heading),
          uz = Math.cos(s.heading);
        let go = Math.min(left, SHELL_FAR - s.flown),
          hit = null;
        const lands = s.fall < 0 ? -s.h / s.fall : Infinity; // m to the ground
        if (lands <= go) {
          go = Math.max(1e-3, lands);
          hit = { t: 1, rank: 3, on: 'ground' };
        }
        const bx = s.x + ux * go,
          bz = s.z + uz * go,
          hb = s.h + s.fall * go;
        const take = c => {
          if (!hit || c.t < hit.t - 1e-9 || (c.t < hit.t + 1e-9 && c.rank < hit.rank)) hit = c;
        };
        const f = T.firstHit(s.x, s.z, s.h, bx, bz, hb, s.past);
        if (f) take({ t: f.t, rank: 0, on: 'solid', f: f.f });
        if (w.aa && !s.arc && (s.ammo === 'ap' || s.ammo === 'he')) w.aa.contact(s.x, s.z, bx, bz, take);
        for (const k of tanks) {
          if (k === s.from || s.past.indexOf(k) >= 0) continue;
          const q = strikeBox(s.x, s.z, bx, bz, box(k));
          if (q && s.h + s.fall * go * q.t <= HEIGHT) take({ t: q.t, rank: 1, on: 'armor', k, q });
        }
        for (const m of men) {
          if (!m.alive || s.past.indexOf(m) >= 0) continue;
          const t = ((m.x - s.x) * ux + (m.z - s.z) * uz) / go;
          if (t < 0 || t > 1 || Math.abs((m.x - s.x) * uz - (m.z - s.z) * ux) > 0.32) continue;
          const hole = T.featureAt(m.x, m.z);
          if (hole && (hole.type === 'trench' || hole.type === 'foxhole')) continue; // it goes over him
          if (
            s.h + s.fall * go * t <=
            (m.downed ? 0.45 : { stand: 1.75, crouch: 1.2, prone: 0.45 }[m.stance])
          )
            take({ t, rank: 2, on: 'man', m });
        }
        const run = hit ? go * hit.t : go,
          path = { from: s.from.id, side: s.side, ammo: s.ammo, x: s.x, z: s.z, u: 1 - left / whole };
        if (s.arc) path.h = s.h;
        s.x += ux * run;
        s.z += uz * run;
        s.h += s.fall * run;
        s.flown += run;
        s.pen -= s.from.spec.pen[1] * run;
        left -= run;
        s.u = path.v = 1 - left / whole;
        path.tx = s.x;
        path.tz = s.z;
        if (s.arc) path.th = s.h;
        paths.push(path);
        if (!hit) {
          if (s.flown >= SHELL_FAR - 1e-6 || s.x < 0 || s.z < 0 || s.x > w.size || s.z > w.size) return false;
          continue;
        }
        if (!contact(s, hit, men)) return false;
      }
      return true;
    }
    // What a contact does; true if the shell flies on. Each has an id of its own: round/contact.
    function contact(s, hit, men) {
      const e = {
        kind: 'shell',
        id: s.id + '/' + ++s.contact,
        ammo: s.ammo,
        x: s.x,
        z: s.z,
        heading: s.heading,
        on: hit.on,
        from: s.from.id,
        u: s.u, // how far through the tick
        reach: s.from.spec.he[2]
      };
      if (s.ammo === 'smoke') {
        w.smoke(s.x, s.z);
        emit(e);
        return false;
      }
      if (hit.on === 'site') w.aa.tank(hit.site);
      if (s.ammo === 'he') {
        if (hit.on === 'man') direct(s, hit.m);
        // The blast is met by the cover as it stood; only then does that cover break.
        burst(s.side, s.x, s.z, s.from.spec.he, men);
        if (hit.on === 'armor') jolt(hit.k, s);
        spoil(s.x, s.z, s.heading, s.from.spec.terrain, s.from.spec.he[2]);
        emit(e);
        return false;
      }
      if (s.ammo === 'heat') return shaped(s, hit, e, men);
      if (hit.on === 'ground' || hit.on === 'site') {
        e.result = 'stop';
        emit(e);
        return false;
      }
      if (hit.on === 'man') {
        direct(s, hit.m);
        s.past.push(hit.m);
        e.result = 'through';
        emit(e);
        return true;
      }
      if (hit.on === 'solid') {
        const cost = THROUGH[hit.f.type];
        s.pen -= cost == null ? Infinity : cost;
        // It is spoiled where it struck, a hand's breadth in.
        spoil(s.x + 0.05 * Math.sin(s.heading), s.z + 0.05 * Math.cos(s.heading), s.heading, 'ap', 0);
        s.past.push(hit.f);
        e.result = s.pen > 0 ? 'through' : 'stop';
        e.solid = hit.f.type;
        emit(e);
        return s.pen > 0;
      }
      return pierce(s, hit, e);
    }
    /* A rifle grenade meets something: its shaped charge goes off there, a small burst to the men about. On armor square
       enough to set it off (else it skids away, a dud) it goes through or not by the plate and the angle alone. A
       hole that small does less inside than a shell's: the first seldom finishes a tank, a second does. */
    function shaped(s, hit, e, men) {
      const k = hit.on === 'armor' ? hit.k : null;
      if (k && hit.q.cos < 0.3) {
        e.ammo = 'ap';
        e.tank = k.id;
        e.result = 'ricochet';
        emit(e);
        return false;
      }
      if (hit.on === 'man') direct(s, hit.m);
      burst(s.side, s.x, s.z, RG.BLAST, men);
      spoil(s.x, s.z, s.heading, 'grenade', RG.BLAST[2]);
      e.ammo = 'he'; // to see and hear: a small burst
      if (k) {
        const through = s.pen * rng.range(0.92, 1.08) > k.spec.armor[hit.q.face] / hit.q.cos;
        k.strikes++;
        stats.armorHits++;
        stats.rifleGrenades.hit++;
        k.firedOnAt = time;
        e.tank = k.id;
        e.result = through ? 'through' : 'stop';
        if (through && !k.wreck) {
          stats.penetrations++;
          stats.rifleGrenades.through++;
          hurt(k, s.heading, 0.3);
          if (k.wreck) stats.rifleGrenades.lost++;
        } else if (!through) stats.stopped++;
      }
      emit(e);
      return false;
    }
    // Solid shot on armor: glances off, stops, or goes in, and out of the far side if it has the force.
    function pierce(s, hit, e) {
      const k = hit.k,
        plate = k.spec.armor[hit.q.face],
        cos = Math.max(0.05, hit.q.cos);
      s.past.push(k);
      k.strikes++;
      stats.armorHits++;
      struck(k, s.from);
      e.tank = k.id;
      if (cos < 0.34 && s.pen < 3 * plate) {
        // Along the plate, and on, spent.
        const side = hit.q.face === 1 ? k.heading : k.heading + PI / 2,
          along = Math.cos(wrap(s.heading - side)) < 0 ? side + PI : side;
        s.heading = wrap(along + clamp(wrap(s.heading - along), -1, 1) * -0.5);
        s.pen *= 0.35;
        s.fall = Math.min(s.fall, -0.02);
        stats.ricochets++;
        e.result = 'ricochet';
        e.heading = s.heading;
        emit(e);
        return true;
      }
      const need = plate / cos,
        force = s.pen * rng.range(0.92, 1.08);
      if (force <= need) {
        stats.stopped++;
        e.result = 'stop';
        e.heading = wrap(s.heading + PI); // the sparks come back
        emit(e);
        return false;
      }
      stats.penetrations++;
      e.result = 'through';
      emit(e);
      if (!k.wreck) hurt(k, s.heading);
      // The far plate, and what is inside.
      s.pen = force - need - 0.8 * k.spec.armor[1] - 15;
      return s.pen > 0;
    }
    function struck(k, by) {
      k.firedOnAt = time;
      if (k.wreck) return;
      if (!k.known.has(by.id) && !by.wreck)
        k.known.set(by.id, { key: by.id, x: by.x, z: by.z, t: time - 0.5, tank: by });
      const front = by.spec.pen[0] > k.spec.armor[0] && k.spec.pen[0] <= by.spec.armor[0];
      if (front) k.shaken = time + 12;
    }
    // High explosive on armor: the crew is shaken; a big one may break a track or catch the commander.
    function jolt(k, s) {
      k.strikes++;
      stats.armorHits++;
      struck(k, s.from);
      if (k.wreck) return;
      if (s.from.spec.cls !== 'light' && rng.next() < 0.15) k.tracks = false;
    }
    // dead: the chance that a first hole finishes it.
    function hurt(k, heading, dead = 0.5) {
      k.holed++;
      const roll = rng.next();
      if (k.holed > 1 || roll < dead) lose(k, heading);
      else if (roll < 0.7) k.tracks = false;
      else if (roll < 0.85) k.gun = false;
      else commanderHit(k);
    }
    function commanderHit(k) {
      if (k.crew.down || k.wreck) return;
      k.crew.down = true;
      k.crew.firing = false;
      k.crew.backAt = time + NEW_CREW_S;
      stats.commanders++;
    }
    // The tank is lost: how is decided here, once, and kept. A cook-off throws the turret where there is room.
    function lose(k, heading) {
      const roll = rng.next(),
        hot = k.spec.cls === 'light' ? 0.2 : 0.4;
      k.wreck = true;
      k.v = 0;
      k.loss = roll < hot ? 'cookoff' : roll < hot + 0.35 ? 'burn' : 'cold';
      k.destroyedAt = time;
      k.throwSide = rng.next() < 0.5 ? -1 : 1;
      k.crew.exposed = k.crew.firing = false;
      k.aimAt = k.mgAt = k.mgTruck = null;
      stats.lost[w.sideName(k.side)]++;
      T.resettle(k.x, k.z, 5);
      grid.fill(0);
      if (k.loss === 'cookoff') {
        k.land = landing(k);
        // The one secondary: its own ammunition, on whoever stands beside it.
        burst(1 - k.side, k.x, k.z, [90, 3, 9], w.men(), k);
      }
      emit({ kind: 'lost', x: k.x, z: k.z, heading, tank: k.id, loss: k.loss });
      w.noise(k.x, k.z, 1 - k.side, 260);
    }
    // Where the turret comes down: beside the hull, on open ground nobody is on, else back on its ring.
    function landing(k) {
      const men = w.men(),
        far = 2 * k.spec.half[0];
      for (const m of [1, 0.8, 1.25])
        for (let j = 0; j < 8; j++) {
          const a = k.heading + k.throwSide * (PI / 2 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.4),
            x = k.x + Math.sin(a) * far * m,
            z = k.z + Math.cos(a) * far * m;
          if (!T.free(x, z, 1.3) || wet(x, z)) continue;
          if (men.some(b => hypot(b.x - x, b.z - z) < 1.8)) continue;
          return { x, z };
        }
      return { x: k.x, z: k.z };
    }

    // ---- what they do to men and ground, through the world
    function burst(side, x, z, he, men, by) {
      const r = w.burst(x, z, side, { damage: he[0], core: he[1], reach: he[2] });
      stats.burstHits += r.hits;
      stats.kills.shell += r.kills;
      // A commander standing in his hatch close by.
      for (const k of tanks)
        if (k !== by && !k.wreck && k.crew.exposed && hypot(k.x - x, k.z - z) < he[2] * 0.5) {
          k.firedOnAt = time;
          if (rng.next() < 0.5) commanderHit(k);
        }
    }
    function direct(s, m) {
      if (!m.alive) return;
      const side = m.side;
      w.kill(m, s.from, 'shell');
      stats.kills.direct++;
      emit({ kind: 'direct', x: m.x, z: m.z, heading: s.heading, side: w.sideName(side), man: m.id });
    }
    function spoil(x, z, heading, mode, reach) {
      if (mode !== 'ap' && reach) w.scorch(x, z, 1.4 + reach * 0.06);
      const gone = T.impact(x, z, time, mode) || [];
      for (const f of gone) {
        const tree = f.type === 'hedge' && f.h >= 4;
        if (tree) {
          // The stump, and the trunk away from the burst: low cover, where it fits.
          litter('stump', f.x, f.z, 0, 1.1);
          const a = heading,
            hw = 2.4,
            tx = f.x + Math.sin(a) * (hw + 0.8),
            tz = f.z + Math.cos(a) * (hw + 0.8);
          litter('felled', tx, tz, a, 6);
          if (T.free(tx, tz, 0.6) && !w.men().some(m => hypot(m.x - tx, m.z - tz) < hw + 0.6)) {
            T.solids.push({
              type: 'log',
              x: tx,
              z: tz,
              a: PI / 2 - a,
              hw,
              hd: 0.35,
              h: 0.65,
              reach: hw + 0.5
            });
            T.resettle(tx, tz, hw + 1.5);
          }
        } else if (f.type === 'bwall' || f.type === 'sill') litter('brick', f.x, f.z, f.a, 3);
        else if (f.type === 'hedgerow' || f.type === 'hedge') litter('hedge', f.x, f.z, f.a, 4);
        else litter('concrete', f.x, f.z, f.a, 2.4);
      }
      if (gone.length) w.ground(x, z);
    }

    /* Men and hulls. Whoever is on his feet gets out of the way of a tank coming at him (steps aside, at a run at
       most: part of the world's clearance step, before the speed cap), and nobody stands inside one. */
    function part(men, step) {
      for (const k of tanks) {
        const L = k.spec.half[0],
          W = k.spec.half[1] + 0.75,
          m0 = middle(k, k.x, k.z, k.heading),
          s = Math.sin(k.heading),
          c = Math.cos(k.heading),
          lead = k.wreck ? 0 : k.v * 1.3,
          front = L + 0.75 + Math.max(0, lead),
          back = L + 0.75 + Math.max(0, -lead);
        for (const m of men) {
          const dx = m.x - m0[0],
            dz = m.z - m0[1];
          if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
          const f = dx * s + dz * c,
            r = dx * c - dz * s;
          if (f > front || f < -back || Math.abs(r) > W) continue;
          if (m.downed) continue; // he cannot
          const inside = f < L + 0.75 && f > -L - 0.75,
            speed = m.stance === 'prone' && Math.abs(k.v) > 0.3 ? 0.1 : step,
            aside = r >= 0 ? 1 : -1,
            // The shorter way out: off to a side, or past an end he is already at.
            ends = inside && Math.min(L + 0.75 - f, f + L + 0.75) < W - Math.abs(r) && Math.abs(k.v) < 0.3;
          const tries = ends
            ? [
                [0, f > 0 ? 1 : -1],
                [aside, 0]
              ]
            : [
                [aside, 0],
                [-aside, 0]
              ];
          for (const [q, g] of tries) {
            const need = g ? (g > 0 ? L + 0.76 - f : f + L + 0.76) : W + 0.01 - q * r,
              go = Math.min(speed, need),
              x = m.x + (q * c + g * s) * go,
              z = m.z + (-q * s + g * c) * go;
            if (!without(k, () => w.canStep(m, x, z))) continue;
            m.x = x;
            m.z = z;
            break;
          }
        }
      }
    }
    // Under the tracks this tick: once for each time a man comes under them, between two ticks' places of both.
    function crush(k, men) {
      if (!k.prev) return;
      const moved = hypot(k.x - k.prev.x, k.z - k.prev.z) + Math.abs(wrap(k.heading - k.prev.heading)),
        now = new Set();
      if (!k.wreck && moved > 1e-6) {
        const a = middle(k, k.prev.x, k.prev.z, k.prev.heading),
          b = middle(k, k.x, k.z, k.heading),
          [offset, halfWidth, halfLength] = k.spec.track,
          v = {
            prev: { x: a[0], z: a[1], heading: k.prev.heading },
            next: { x: b[0], z: b[1], heading: k.heading },
            offset,
            halfWidth,
            halfLength
          };
        for (const m of men) {
          if (!m.alive || hypot(m.x - b[0], m.z - b[1]) > 6) continue;
          const p = m.previous || m;
          if (hypot(m.x - p.x, m.z - p.z) > 2) continue; // placed there, not walked
          const flat = m.downed || m.stance === 'prone';
          if (!sweptTracks(v, { prev: p, x: m.x, z: m.z, r: flat ? 0.12 : 0.05 })) continue;
          now.add(m.id);
          if (k.under.has(m.id)) continue;
          // On his feet beside one that creeps, he is pushed (part), not run down.
          if (!flat && Math.abs(k.v) < 1) continue;
          w.kill(m, k, 'track');
          stats.kills.track++;
          emit({ kind: 'runover', x: m.x, z: m.z, heading: k.heading, side: w.sideName(m.side), man: m.id });
        }
      }
      k.under = now;
    }
    // Men who see an enemy tank near, or have it point their way, take it as fire from there: they get down.
    function daunt(k, men) {
      if (k.wreck) return;
      for (const m of men) {
        if (m.side === k.side || m.downed || (m.idx + k.n * 7) % 25 !== tick % 25) continue;
        const d = hypot(m.x - k.x, m.z - k.z);
        if (d > 85) continue;
        const ahead = ((k.x - m.x) * Math.sin(m.heading) + (k.z - m.z) * Math.cos(m.heading)) / (d || 1);
        if (d > 25 && ahead < 0.2) continue; // behind him and not near enough to hear which way it comes
        if (shows(m, k)) w.threat(m, k.x, k.z);
      }
    }

    // ---- one tick
    let tick = 0;
    function step(now) {
      time = now;
      tick++;
      if (w.support) replaceLost();
      let men = w.men();
      for (const k of tanks) {
        if (!k.wreck && (tick + k.n) % 3 === 0) {
          look(k, men);
          choose(k, men);
          hunt(k);
          if (w.fallback) swarm(k, men);
          if (w.screen) k.town = inTown(k);
          if ((tick + k.n) % 30 === 0 || !k.goal) order(k);
        }
        if (w.hedges) hedges(k, men);
        enter(k);
        if (w.angles) angle(k);
        // Between looks, what it aims at is where it was seen; a man or tank gone since is dropped.
        if (
          k.aimAt &&
          !k.aimAt.lay &&
          (k.aimAt.e.tank
            ? k.aimAt.e.tank.wreck
            : k.aimAt.e.truck
              ? k.aimAt.e.truck.wreck
              : !k.aimAt.e.man.alive)
        )
          k.aimAt = null;
        drive(k, men, w.dt);
        crush(k, men);
      }
      men = w.men();
      for (const k of tanks) {
        serve(k, men, w.dt);
        daunt(k, men);
        // Men plan their ways round it where it stands; while it drives they only step aside.
        const halted = !k.v && !k.wreck;
        if (halted !== k.halted) {
          k.halted = halted;
          T.resettle(k.x, k.z, 6);
          if (k.stood) T.resettle(k.stood[0], k.stood[1], 6);
          k.stood = [k.x, k.z];
        }
      }
      paths.length = 0;
      for (let i = 0; i < shells.length; ) {
        if (fly(shells[i], men, w.dt)) i++;
        else shells.splice(i, 1);
      }
    }

    /* A rifle round along (ux, uz) from (x, z), at the player's man's: where a hull stops it, m, before `stop`. The
       commander, in his hatch, can be hit over it. */
    function round_(x, z, ux, uz, stop) {
      let best = null;
      for (const k of tanks) {
        const q = strikeBox(x, z, x + ux * stop, z + uz * stop, box(k));
        if (q && (!best || q.t * stop < best.t)) best = { t: q.t * stop, k };
      }
      if (!best) return null;
      const k = best.k,
        p = at(k, k.spec.hatch[0], k.spec.hatch[1], k.turret),
        lat = Math.abs((p[0] - x) * uz - (p[1] - z) * ux);
      k.firedOnAt = time;
      if (!k.wreck && k.crew.exposed && !k.crew.down && lat < 0.3) commanderHit(k);
      return best.t;
    }

    // ---- satchel charges (world.js throws them): which tank a man goes for, from where, and what one does to it
    /* The nearest enemy tank he can see and might get to: within 45 m, or 70 if its turret is turned from him. */
    function foeFor(m) {
      let best = null,
        bd = BAG_FAR;
      for (const k of tanks) {
        if (k.wreck || k.side === m.side) continue;
        const d = hypot(m.x - k.x, m.z - k.z);
        if (d >= bd) continue;
        if (d > BAG_NEAR && Math.abs(wrap(Math.atan2(m.x - k.x, m.z - k.z) - k.turret)) < 1) continue;
        if (!shows(m, k)) continue;
        bd = d;
        best = k;
      }
      return best;
    }
    // Metres from (x, z) to its hull, 0 on it.
    function gapTo(k, x, z) {
      const c = middle(k, k.x, k.z, k.heading),
        s = Math.sin(k.heading),
        o = Math.cos(k.heading),
        f = (x - c[0]) * s + (z - c[1]) * o,
        r = (x - c[0]) * o - (z - c[1]) * s;
      return hypot(Math.max(0, Math.abs(f) - k.spec.half[0]), Math.max(0, Math.abs(r) - k.spec.half[1]));
    }
    /* Where he throws from: on open ground round it with a clear throw, the nearest, but rather not before its nose or
       its gun. `last`: where he was going, kept while it is about as good. Null: nowhere. */
    function standFor(k, m, last) {
      const c = middle(k, k.x, k.z, k.heading);
      let best = null,
        cost = Infinity;
      for (let j = 0; j < 16; j++) {
        const a = (j * PI) / 8,
          x = c[0] + Math.sin(a) * BAG_FROM,
          z = c[1] + Math.cos(a) * BAG_FROM;
        if (!T.free(x, z, 0.5) || w.throughHouse(x, z, k.x, k.z)) continue;
        if (!without(k, () => T.los(x, z, k.x, k.z, 1.6, HEIGHT))) continue;
        let q = hypot(m.x - x, m.z - z);
        if (Math.abs(wrap(a - k.heading)) < 0.9) q += 12;
        if (Math.abs(wrap(a - k.turret)) < 0.7) q += 10;
        if (last && hypot(last.x - x, last.z - z) < 4) q -= 3;
        if (q < cost) {
          cost = q;
          best = { x, z };
        }
      }
      return best;
    }
    // The tank under (x, z), a wreck too, or null; and what `ask` answers with that one's hull out of the way.
    const on = (x, z) => tanks.find(k => gapTo(k, x, z) === 0) || null,
      past = (k, ask) => (k ? without(k, ask) : ask());
    // Its engine deck, `ahead` seconds from now.
    function deck(k, ahead) {
      const p = at(k, 0, -k.spec.half[0] * 0.35 - k.spec.aft, k.heading),
        run = k.v * (ahead || 0);
      return { x: p[0] + Math.sin(k.heading) * run, z: p[1] + Math.cos(k.heading) * run };
    }
    /* A charge goes off at (x, z), lying on `bearer` (a tank) or on the ground. On the deck it finishes any tank but, one
       time in four, a heavy one, which is holed and halted; against the side it takes a track off and may do more. */
    // Air blasts enter the armor owner, never a second damage writer.
    function airBlast(x, z) {
      for (const k of tanks) {
        if (k.wreck) continue;
        const gap = gapTo(k, x, z);
        if (gap > 8) continue;
        k.firedOnAt = time;
        k.strikes++;
        stats.armorHits++;
        if (gap <= 3) hurt(k, Math.atan2(k.x - x, k.z - z), 0.75);
        else {
          k.tracks = false;
          k.shaken = time + 12;
        }
      }
    }
    function charge(x, z, side, bearer) {
      emit({
        kind: 'shell',
        x,
        z,
        ammo: 'he',
        satchel: true, // Presentation tag on the existing event.
        heading: bearer ? bearer.heading : 0,
        on: bearer ? 'armor' : 'ground',
        reach: BAG_REACH
      });
      for (const k of tanks) {
        if (k.wreck) continue;
        const gap = k === bearer ? 0 : gapTo(k, x, z),
          roll = rng.next();
        if (gap >= 3) continue;
        const kill =
          k === bearer
            ? k.spec.cls === 'heavy'
              ? 0.75
              : 1
            : gap < 1.2
              ? k.spec.cls === 'light'
                ? 0.6
                : 0.3
              : 0;
        k.firedOnAt = time;
        k.strikes++;
        if (roll < kill) {
          if (k.side !== side) stats.satchels.lost++;
          lose(k, k.heading);
        } else {
          k.tracks = false;
          if (k === bearer) k.holed++;
          k.shaken = time + 12;
        }
      }
    }

    // ---- rifle grenades (world.js fires them): which tank, from where, and the shot
    // Would one from (x, z) go through the side of the tank it meets there?
    function holes(k, side, x, z) {
      const c = middle(k, k.x, k.z, k.heading),
        q = strikeBox(x, z, c[0], c[1], box(k));
      return !!q && q.cos > 0.45 && RIFLE_GRENADE[side].pen * 0.95 > k.spec.armor[q.face] / q.cos;
    }
    /* The nearest enemy tank he sees that one of his could go through from some side, and what he does about it:
       {k, x, z, go}: go null, he fires from where he is; else he goes there first, the nearest open place with the
       tank in range, a plate he can hole and a clear line, rather not where its gun points. `last`: where he was
       going, kept while it is about as good. Null: no such tank, or no such place near. */
    function rifleFoe(m, last) {
      const pen = RIFLE_GRENADE[m.side].pen * 0.95;
      const list = tanks
        .filter(k => !k.wreck && k.side !== m.side && Math.min(...k.spec.armor) < pen)
        .map(k => ({ k, d: hypot(m.x - k.x, m.z - k.z) }))
        .filter(o => o.d < RG.SEEK)
        .sort((p, q) => p.d - q.d);
      for (const { k, d } of list) {
        if (!shows(m, k)) continue;
        if (d >= RG.FROM && d <= RG.TO && holes(k, m.side, m.x, m.z)) return { k, x: k.x, z: k.z, go: null };
        let best = null,
          cost = RG.WALK;
        for (const r of [30, 48, 66, 84])
          for (let j = 0; j < 16; j++) {
            const a = (j * PI) / 8,
              x = k.x + Math.sin(a) * r,
              z = k.z + Math.cos(a) * r;
            let q = hypot(m.x - x, m.z - z);
            if (Math.abs(wrap(a - k.turret)) < 0.5) q += 12;
            if (last && hypot(last.x - x, last.z - z) < 6) q -= 4;
            if (q >= cost || !holes(k, m.side, x, z) || !T.free(x, z, 0.5)) continue;
            if (w.throughHouse(x, z, k.x, k.z) || !without(k, () => T.los(x, z, k.x, k.z, 1.2, HEIGHT - 0.4)))
              continue;
            cost = q;
            best = { x, z };
          }
        if (best) return { k, x: k.x, z: k.z, go: best };
      }
      return null;
    }
    // Where a grenade let go now from (x, z) would meet it, driving on as it does.
    function lead(k, x, z) {
      const c = middle(k, k.x, k.z, k.heading),
        run = (k.v * hypot(c[0] - x, c[1] - z)) / RG.V;
      return { x: c[0] + Math.sin(k.heading) * run, z: c[1] + Math.cos(k.heading) * run };
    }
    /* m fires one at `at`, to come down there `up` metres over the ground (a tank's side), as true as his nerves
       allow (shake: 0 to 1). Past its reach it flies as far as it can. */
    function rifle(m, at, up, shake) {
      const d = Math.max(4, hypot(at.x - m.x, at.z - m.z) - 0.8),
        h = m.stance === 'crouch' ? 1.05 : 1.5,
        from = [m.x + (0.8 * (at.x - m.x)) / (d + 0.8), m.z + (0.8 * (at.z - m.z)) / (d + 0.8)],
        loose = 1 + 1.5 * shake,
        dir = Math.atan2(at.x - m.x, at.z - m.z) + gauss() * 0.014 * loose,
        reach = d * (1 + gauss() * 0.03 * loose),
        // The flatter of the two ways up to it: tan(angle), from the drop over the reach.
        c = (RG.G * reach) / (RG.V * RG.V),
        s2 = 1 - c * (c - (2 * (h - up)) / reach),
        slope = s2 > 0 ? (1 - Math.sqrt(s2)) / c : 1,
        flat = 1 / hypot(1, slope);
      launch(
        {
          id: m.id,
          side: m.side,
          x: m.x,
          z: m.z,
          spec: { pen: [RIFLE_GRENADE[m.side].pen, 0], he: RG.BLAST, muzzle: 0.8 }
        },
        'heat',
        from,
        dir,
        slope
      );
      const s = shells[shells.length - 1];
      s.h = h;
      s.arc = { v: RG.V * flat, up: RG.V * flat * slope };
      stats.rifleGrenades.fired++;
      return s;
    }

    // ---- to begin with: on open ground behind its own start line
    const lineup = roster(w.option);
    lineup.forEach((names, side) => names.forEach((name, j) => spawn(side, j)));
    function ready(k, now) {
      return (
        k.wreck &&
        !k.replaced &&
        k.destroyedAt != null &&
        now - k.destroyedAt >= 60 &&
        now >= (k.retryAt || 0)
      );
    }
    function replaceLost() {
      for (const k of tanks) {
        if (!ready(k, time) || !w.support.replacement(k.side, 'tank')) continue;
        const next = spawn(k.side, k.slot, true);
        if (!next) {
          k.retryAt = time + 1;
          continue;
        }
        w.support.pay(k.side, 'tank');
        k.replaced = next.id;
        w.ground(next.x, next.z);
      }
    }
    function spawn(side, j, replacement = false) {
      const names = lineup[side],
        name = names[j];
      const spec = KINDS[name],
        line = w.start(side),
        k = {
          id: w.sideName(side) + '-t' + j + (replacement ? '-r' + tanks.length : ''),
          ...(w.support ? { slot: j } : {}),
          n: tanks.length,
          kind: name,
          spec,
          side,
          x: 0,
          z: 0,
          heading: line.north ? PI : 0,
          turret: line.north ? PI : 0,
          v: 0,
          left: 0,
          right: 0,
          tracks: true,
          gun: true,
          holed: 0,
          strikes: 0,
          cannon: 0,
          mg: 0,
          reload: spec.reload,
          rounds: { he: spec.rounds[0], ap: spec.rounds[1], smoke: spec.rounds[2] },
          wreck: false,
          loss: null,
          destroyedAt: null,
          throwSide: 1,
          land: null,
          known: new Map(),
          shut: {},
          aimAt: null,
          mgAt: null,
          mgTruck: null,
          mgNext: 0,
          burst: 0,
          due: 0,
          firedOnAt: -99,
          shaken: 0,
          backUntil: 0,
          hunt: null,
          ranged: 0,
          huntAt: 0,
          screen: new Map(), // the men behind it: id to {n: his place, m, t}
          town: false,
          foughtFor: 0,
          falling: null,
          standBy: 0,
          trail: [],
          post: null, // {x, z, a: the way it watches, until}
          enterAt: 0, // when it may look again for a way into the objective
          search: null,
          drill: null, // at a hedgerow (hedges)
          nose: null, // its gun through one: {0, 1: the far face before it, brush: the pieces it is through}
          passed: null,
          under: new Set(),
          crew: {
            crew: 1,
            exposed: true,
            upAt: 0,
            role: 'scan',
            down: false,
            look: 0,
            aim: w.roofGun && line.north ? PI : 0,
            shots: 0,
            firing: false,
            // The roof gun: when he took it, how it lies on the turret, where he last had someone, until when he stays.
            manned: null,
            rest: 0,
            on: line.north ? PI : 0,
            keep: 0
          }
        };
      const [hl, hw] = spec.half,
        reach = hypot(hl, hw);
      k.solid = {
        type: 'hull',
        x: 0,
        z: 0,
        a: 0,
        hw: hl,
        hd: hw,
        h: HEIGHT,
        reach,
        off: false,
        end: { type: 'hull', x: 0, z: 0, a: 0, hw, hd: hl, h: HEIGHT, reach }
      };
      const back = line.north ? 1 : -1,
        men = w.men(),
        // Not nose to nose, and each side the other's mirror image: medium toward medium, heavy across from heavy.
        home = line.x + (side ? -1 : 1) * ((j - (names.length - 1) / 2) * 60 + 45);
      search: for (let r = 0; r < 60; r++)
        for (const sx of [1, -1])
          for (const dz of [6, 0, -8, 14]) {
            const x = home + sx * r * 4,
              z = clamp(line.z + back * dz, 8, w.size - 8);
            if (x < 8 || x > w.size - 8 || !T.free(x, z, 3.2) || !fits(k, x, z, k.heading)) continue;
            if (men.some(m => hypot(m.x - x, m.z - z) < 5.5)) continue;
            if (tanks.some(o => hypot(o.x - x, o.z - z) < 9)) continue;
            k.x = x;
            k.z = z;
            break search;
          }
      if (!k.x) return; // no room on this map
      settle(k);
      T.solids.push(k.solid);
      T.resettle(k.x, k.z, 6);
      tanks.push(k);
      return k;
    }

    /* For checks: a tank put somewhere, and a shell sent from its gun along a heading, to come down (or, solid
       shot, to pass at 1.3 m) after `range` m. */
    function place(k, x, z, heading) {
      k.x = x;
      k.z = z;
      k.heading = k.turret = heading;
      k.prev = null;
      k.way = null;
      k.v = 0;
      settle(k);
    }
    function send(k, ammo, heading, range) {
      const m = at(k, 0, k.spec.muzzle, heading),
        end = ammo === 'ap' ? 1.3 : 0;
      launch(k, ammo, m, heading, (end - BORE) / Math.max(1, range - k.spec.muzzle));
    }

    const satchel = { foeFor, standFor, deck, on, past, charge, sapFor, sapped };
    return {
      tanks,
      replacementDue: (side, now) => tanks.some(k => k.side === side && ready(k, now)),
      shells,
      paths,
      events,
      debris,
      stats,
      step,
      part,
      blind,
      shows,
      round: round_,
      place,
      send,
      satchel,
      airBlast,
      screenFor,
      rifle: { foeFor: rifleFoe, lead, fire: rifle }
    };
  }

  return { create, KINDS, ORDER, RIFLE_GRENADE, roster, sweptTracks, strikeBox, SHOWN_S };
});
