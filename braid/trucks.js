/* Troop trucks in the battle (world.js opts.trucks; off by default, and then nothing here runs).
 *
 * Ivan 2026-12-25: main's trucks in the Braid Defold game, for faster troop movement. A truck fetches a squad that has
 * far to go, carries it toward the ground it is sent to and puts it down 50 m short of it. Shot at on the way, it
 * stops and the men get down and fight; once the enemy they know of is gone they get back on and it goes on. Only a
 * relief (the reserve sent in, a squad of reinforcements) is driven at the fast speed. A truck can be destroyed, with
 * whoever is in it; another comes up from the rear a while later.
 *
 * This owns the trucks: their missions, driving, damage and loss, one step() per tick after the men have moved. It
 * owns no man. Who gets on, sits where and gets off is decided here, and done by the world (w.board, w.carry,
 * w.alight), whose movement is the only one that places a man; a soldier's own actions ('board', 'ride',
 * tactics/soldier) walk him to the tailboard and keep him seated. What hurts a man goes through the world's own rules
 * (w.burst), so wounds and kills stay in one place.
 *
 * Metres, seconds, headings clockwise from north. The random numbers are its own, so the men's are not touched. The
 * truck is main's (Assets/vehicles/german_transport.fbx, an Opel Blitz, 6.2 m long), for both sides as on main; the
 * seats are its ten (battle/modules/59-strategic-truck-visual.js), less the driver's and the cab passenger's.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./braid.js'));
  else root.BraidTrucks = factory(root.Braid);
})(globalThis, function (Braid) {
  'use strict';
  const PI = Math.PI,
    TAU = 2 * PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
    hypot = Math.hypot,
    wrap = a => a - TAU * Math.round(a / TAU);

  /* The truck. half: half its length and width (the body, m); base: from the middle to the front and rear axles;
     speeds m/s: CRUISE on a road and off it, FAST the same for a relief (main's road speed was 12); turn: its
     tightest radius, m; ACCEL and BRAKE m/s/s. */
  const TRUCK = {
      half: [3.1, 1.25],
      front: 2.17,
      rear: -1.79,
      wheel: 0.55,
      CRUISE: [7, 4.5],
      FAST: [12, 6.5],
      turn: 7,
      ACCEL: 1.4,
      BRAKE: 4,
      HP: 100,
      HEIGHT: 2.2
    },
    /* The benches (main's seats, in the truck's frame: right, forward from its middle; facing as a heading turned
       from the truck's). Four a side facing in. */
    SEATS = [
      [0.65, -0.33, -PI / 2],
      [0.9, -1.03, -PI / 2],
      [0.9, -1.8, -PI / 2],
      [0.55, -2.48, -PI / 2],
      [-0.9, -0.34, PI / 2],
      [-0.9, -1.05, PI / 2],
      [-0.55, -1.88, PI / 2],
      [-0.9, -2.57, PI / 2]
    ],
    DRIVER = [-0.45, 0.7],
    TAIL = 3.9, // m behind its middle: where men climb up and drop off
    /* Missions. LIFT: m a squad must have to go before it is fetched; REACH: m a truck goes to fetch one; DROP: m short
       of the ground it is sent to where the men get down (Ivan); BOARD: m from the tailboard a man climbs up from;
       LOAD_S: s it waits for the men; OFF_S: s between two men getting down; FIRE: m within which an enemy a rider
       makes out (or rounds on him or on the truck) stops it; CLEAR_S: s a squad that got down under fire must have
       been without an enemy before it gets back on; WAIT_S: s it waits for them at most; BACK: m behind the start line
       its park lies; RESPAWN_S: s from a truck's loss to the next one coming up. */
    MISSION = {
      LIFT: 140,
      REACH: 240,
      DROP: 50,
      BOARD: 2.4,
      LOAD_S: 30,
      OFF_S: 0.35,
      FIRE: 150,
      SPOT: 90, // m: an enemy a rider makes out nearer than this stops it (farther, only his fire does)
      HIT_S: 1.5,
      CLEAR_S: 12,
      GATHER: 60,
      WAIT_S: 90,
      BACK: 18,
      RESPAWN_S: 60,
      STUCK_S: 6,
      GIVE_S: 30,
      FIGHT_S: 2, // s of fire that make a fight
      QUIET_S: 10, // s without one before a squad is fetched
      SHUN_S: 30 // s a truck leaves a squad it gave up on
    },
    /* What hurts it: hit points a rifle round and a machine gun's take off (soft skin: the round goes on), what a
       grenade does within NEAR (and within FAR), a tank's high explosive within SHELL m, and (as the world's burst
       does to the men in it) its loss. */
    /* Shot at with nobody to aim at (Ivan 2026-12-25: empty trucks are shot at too; ?truckTargets=0 off): AIM m within
       which a man who sees an enemy truck fires at it; ODDS: a round's chance of striking it, close in, falling off to
       a third of that at AIM (the box is far bigger than a man). */
    SHOOT = { AIM: 115, ODDS: 0.6 },
    HARM = {
      round: 3,
      mg: 4,
      nearHit: 70,
      NEAR: 2.6,
      farHit: 25,
      FAR: 5,
      SHELL: 4.5,
      BURN: { damage: 90, core: 1.1, reach: 5 }
    },
    CELL = 2, // m: its own way-finding grid
    CLEAR = 1.7, // m kept from walls on a planned way
    EVENTS = 32;
  /* How many a side, from the option: true (2), or a number 1 to 4. */
  function count(opt) {
    return clamp(opt === true ? 2 : Math.floor(+opt) || 0, 0, 4);
  }

  function create(w) {
    const GAIN = w.gain !== false, // ?truckGain=0: only standing still counts as stuck (unstick)
      /* ?truckRoute=0: a straightened stretch of its way only checked cell by cell (it could graze a hedge or a wall
         by a few cm, and its corner caught there), and a blocked corner backed off the same way whichever side it was. */
      ROUTE = w.route !== false,
      PAD = TRUCK.half[1] + 0.45, // m kept clear each side of a straightened stretch (ROUTE)
      /* Grace in the hedges (Ivan 2026-12-27, bocage lanes; ?laneGrace=0 off): its corners may brush GRACE m into a
         hedge or a hedgerow bank (never a wall, a house or a tree). Its ways keep their clearance: lanes it could not plan
         before stay unplanned (letting it plan nearer sent it into lanes too tight and doubled the give-ups). */
      GRACE = w.grace !== false ? 0.4 : 0,
      TREE_H = 4, // hedge circles at or above this are orchard or forest trees, not hedge to brush
      /* (ROUTE) Where a corner caught: kept off for S s within R m on its next ways (at most N such places). JAM_S: s
         behind a stopped vehicle before it looks for a way round; BACK_S: before it backs off to let it by. */
      AVOID = { R: 3, S: 90, N: 8, JAM_S: 4, BACK_S: 10 },
      T = w.terrain,
      rng = new Braid.Rng((w.seed ^ 0x51c3a7e9) >>> 0),
      trucks = [],
      events = [],
      stats = {
        lifts: 0,
        drops: 0,
        halts: 0,
        stuck: 0, // times one gave up a way it could not make (unstick)
        reboards: 0,
        lost: { us: 0, ge: 0 },
        riders: { carried: 0, killed: 0 },
        relief: 0,
        respawned: 0,
        rounds: 0
      };
    let time = 0,
      tick = 0,
      serial = 0,
      made = [0, 0];
    function emit(e) {
      e.n = ++serial;
      e.t = time;
      events.push(e);
      if (events.length > EVENTS) events.shift();
      return e;
    }

    // ---- its own geometry
    const at = (k, right, forward, a = k.heading) => [
      k.x + right * Math.cos(a) + forward * Math.sin(a),
      k.z - right * Math.sin(a) + forward * Math.cos(a)
    ];
    // Metres from (x, z) to its body, 0 on it.
    function gapTo(k, x, z) {
      const s = Math.sin(k.heading),
        o = Math.cos(k.heading),
        f = (x - k.x) * s + (z - k.z) * o,
        r = (x - k.x) * o - (z - k.z) * s;
      return hypot(Math.max(0, Math.abs(f) - TRUCK.half[0]), Math.max(0, Math.abs(r) - TRUCK.half[1]));
    }
    function wet(x, z) {
      const c = T.watercourse;
      if (!c) return false;
      const s = c.surface(x, z);
      return s === 'deep' || s === 'surf' || s === 'ford';
    }
    // Its body at a pose clear of what stands (other vehicles' hulls are not counted: it waits for those).
    function fits(x, z, h) {
      return !clash(x, z, h);
    }
    // Orchard and forest trees are hedge circles too. Grace is for low hedge and banks only: a tree keeps
    // its full collision margin, unlike the hedge it stands in.
    function treeAt(x, z) {
      const near = T.region ? T.region(x, z, 0.05) : [];
      for (const f of near)
        if (f.type === 'hedge' && f.h >= TREE_H && Math.hypot(x - f.x, z - f.z) <= f.r + 0.05) return true;
      return false;
    }
    // The first of its corners (f: 1 front, 0 middle, -1 rear; r: 1 right, -1 left) that would be in something, or null.
    function clash(x, z, h) {
      const s = Math.sin(h),
        c = Math.cos(h);
      for (const f of [-1, 0, 1])
        for (const r of [-1, 1]) {
          const px = x + f * TRUCK.half[0] * s + r * TRUCK.half[1] * c,
            pz = z + f * TRUCK.half[0] * c - r * TRUCK.half[1] * s;
          if (px < 2 || pz < 2 || px > w.size - 2 || pz > w.size - 2 || wet(px, pz)) return { f, r };
          if (T.free(px, pz, 0.05)) continue;
          // In a hedge, not far: the corner drawn GRACE in (along and across) is clear, and only greenery is here.
          if (
            GRACE &&
            !treeAt(px, pz) &&
            (T.free(px, pz, 0.05, 'hedgerow') || T.free(px, pz, 0.05, 'hedge'))
          ) {
            const ix = px - f * GRACE * s - r * GRACE * c,
              iz = pz - f * GRACE * c + r * GRACE * s;
            if (T.free(ix, iz, 0.05)) continue;
          }
          return { f, r };
        }
      return null;
    }

    // ---- its way: a grid of its own (it needs 3.4 m where a man needs 1), roads preferred
    const N = Math.ceil(w.size / CELL),
      grid = new Int8Array(N * N),
      edges = new Uint8Array(N * N),
      occupied = new Uint8Array(N * N),
      diagonal = hypot(1, 1) * CELL;
    let gridAt = -1;
    function open(cx, cz) {
      if (cx < 1 || cz < 1 || cx >= N - 1 || cz >= N - 1) return false;
      const i = cz * N + cx;
      if (!grid[i]) {
        const x = (cx + 0.5) * CELL,
          z = (cz + 0.5) * CELL;
        // Vehicles are handled per route below. Do not toggle every hull for every grid query.
        grid[i] = !wet(x, z) && T.free(x, z, CLEAR, 'hull') ? 1 : 2;
      }
      return grid[i] === 1;
    }
    // Beside something solid: it keeps to the middle of a gap or a lane, where a long body can turn.
    function edge(cx, cz) {
      const i = cz * N + cx;
      if (edges[i]) return (edges[i] - 1) * 2.5;
      let n = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && !open(cx + dx, cz + dz)) n++;
      edges[i] = n + 1; // zero means unmeasured, including after terrain damage
      return n * 2.5;
    }
    function exclude(o, radius) {
      const x0 = Math.max(1, Math.floor((o.x - radius) / CELL)),
        x1 = Math.min(N - 2, Math.floor((o.x + radius) / CELL)),
        z0 = Math.max(1, Math.floor((o.z - radius) / CELL)),
        z1 = Math.min(N - 2, Math.floor((o.z + radius) / CELL));
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++)
          if (hypot(o.x - (x + 0.5) * CELL, o.z - (z + 0.5) * CELL) < radius) occupied[z * N + x] = 1;
    }
    /* A way from where k stands to within `near` m of (bx, bz), as points, or null; round the tanks and the other
       trucks as they stand. */
    function route(k, bx, bz, near) {
      const rev = T.damage ? T.damage.revision : 0;
      if (rev !== gridAt) {
        grid.fill(0);
        edges.fill(0);
        gridAt = rev;
      }
      // Rebuild the small exclusion discs for this search. A stopped truck can move again
      // without a terrain revision. Keep the strict radius test at cell centres, even on a diagonal.
      occupied.fill(0);
      for (const o of trucks) if (o !== k && (o.wreck || !o.v)) exclude(o, 4.5);
      for (const t of w.tanks()) exclude(t, 6);
      // (ROUTE) Where its corner caught lately: round it, this truck only (a gap too tight to turn into, say).
      if (k.avoid) for (const a of k.avoid) if (a.until > time) exclude(a, AVOID.R);
      const shut = (cx, cz) => !open(cx, cz) || occupied[cz * N + cx];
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
      let end = -1,
        best = first,
        bestRest = rest(s[0], s[1]);
      while (heap.size()) {
        const i = heap.pop();
        if (done[i]) continue;
        done[i] = 1;
        const cx = i % N,
          cz = (i - cx) / N,
          left = rest(cx, cz);
        if (left < bestRest) {
          bestRest = left;
          best = i;
        }
        if (left <= 0) {
          end = i;
          break;
        }
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const j = (cz + dz) * N + cx + dx;
            if (done[j] || shut(cx + dx, cz + dz)) continue;
            if (dx && dz && (shut(cx + dx, cz) || shut(cx, cz + dz))) continue;
            const road = T.onRoad((cx + dx + 0.5) * CELL, (cz + dz + 0.5) * CELL) ? 0.55 : 1,
              g = cost[i] + (dx && dz ? diagonal : CELL) * road + edge(cx + dx, cz + dz);
            if (g < cost[j] - 1e-9) {
              cost[j] = g;
              from[j] = i;
              heap.push(g + 0.55 * rest(cx + dx, cz + dz), j);
            }
          }
      }
      // Not all the way: as near as it can get, if that is nearer by a good deal.
      if (end < 0) {
        if (best === first || bestRest > near + 60) return null;
        end = best;
      }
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
        for (let j = Math.min(cells.length - 1, i + 20); j > i; j--)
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
      // Its own width clear all along, not only the cells' middles (ROUTE).
      if (ROUTE && T.segmentBlocked && T.segmentBlocked(a[0], a[1], b[0], b[1], PAD)) return false;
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

    // ---- the park: behind its side's start line, where trucks wait and new ones come up
    function parkFor(side, j) {
      const line = w.start(side),
        back = line.north ? 1 : -1,
        home = line.x + (j - 0.5) * 14 * (side ? -1 : 1);
      for (let r = 0; r < 60; r++)
        for (const sx of [1, -1])
          for (const dz of [MISSION.BACK, MISSION.BACK - 8, MISSION.BACK + 8, 4]) {
            const x = home + sx * r * 3,
              z = clamp(line.z + back * dz, 8, w.size - 8);
            if (x < 8 || x > w.size - 8 || !fits(x, z, line.north ? PI : 0)) continue;
            if (trucks.some(o => !o.wreck && o.park && hypot(o.park[0] - x, o.park[1] - z) < 7)) continue;
            return [x, z];
          }
      return null;
    }
    function spawn(side, j) {
      const line = w.start(side),
        park = parkFor(side, j);
      if (!park) return null;
      const k = {
        id: w.sideName(side) + '-truck' + ++made[side],
        n: trucks.length,
        slot: j,
        side,
        x: park[0],
        z: park[1],
        heading: line.north ? PI : 0,
        v: 0,
        steer: 0,
        roll: 0, // m its wheels have run
        park,
        hp: TRUCK.HP,
        wreck: false,
        destroyedAt: null,
        mission: 'park',
        since: time,
        squad: null, // the squad it carries or is to: its runtime index
        dest: null, // {x, z, id}: where the men are to go
        fast: false,
        way: null,
        goal: null,
        seats: SEATS.map(() => null), // who sits where (body ids)
        hitAt: -99,
        clearSince: 0,
        blocked: 0,
        still: 0, // s it has stood when it should drive
        backUntil: 0,
        backSteer: 0,
        fullLock: 0,
        offNext: 0,
        hits: 0,
        shun: {}, // squad index -> until when it does not go for it again
        why: null
      };
      trucks.push(k);
      return k;
    }
    for (let side = 0; side < 2; side++) for (let j = 0; j < count(w.option); j++) spawn(side, j);

    const riders = k => k.seats.filter(Boolean).map(id => w.body(id));
    const aboard = k => k.seats.some(Boolean);
    function setMission(k, m, why) {
      k.mission = m;
      k.since = time;
      k.why = why || null;
      if (m !== 'drive' && m !== 'fetch' && m !== 'return') k.way = k.goal = null;
    }
    function goTo(k, x, z, near) {
      k.goal = { x, z, near };
      k.way = route(k, x, z, near);
      k.planned = time;
      return !!k.way;
    }

    // ---- which squad, and whether it is still one to carry
    function squadOf(k) {
      return k.squad == null ? null : w.squad(k.squad);
    }
    function taken(s) {
      return trucks.some(o => !o.wreck && o.squad === s);
    }
    /* Is a squad in a fight: any of its men on his feet under fire, or making out an enemy within FIRE m? A round
       past one man now and then is not a fight: since (s) it has been, and quiet (s) it has not. */
    const fights = new Map(); // squad index -> {since, last, at}
    function fight(q) {
      let f = fights.get(q.idx);
      if (!f) fights.set(q.idx, (f = { since: -1, last: -99, at: -1 }));
      if (f.at !== time) {
        f.at = time;
        if (q.men.some(m => w.contact(m, MISSION.FIRE))) {
          if (f.since < 0) f.since = time;
          f.last = time;
        } else if (time - f.last > 2) f.since = -1;
      }
      return f;
    }
    const fighting = q => fight(q).since >= 0 && time - fight(q).since >= MISSION.FIGHT_S;
    const quiet = q => time - fight(q).last;
    function assign(k) {
      let best = null,
        score = -Infinity;
      for (const q of w.squads(k.side)) {
        if (!q.dest || taken(q.idx) || q.men.length < 3) continue;
        const lead = q.men[0],
          far = hypot(lead.x - q.dest.x, lead.z - q.dest.z),
          reach = hypot(lead.x - k.x, lead.z - k.z);
        if (far < MISSION.LIFT || reach > MISSION.REACH) continue;
        // Not back toward the rear for men already well on their way.
        if (hypot(k.x - q.dest.x, k.z - q.dest.z) < far - 60) continue;
        if (quiet(q) < MISSION.QUIET_S || (k.shun[q.idx] || 0) > time) continue;
        const sc = (q.relief ? 1000 : 0) + far - reach * 0.5;
        if (sc > score) {
          score = sc;
          best = q;
        }
      }
      if (!best) return false;
      k.squad = best.idx;
      k.fast = best.relief;
      k.dest = { x: best.dest.x, z: best.dest.z, id: best.dest.id };
      const lead = best.men[0];
      if (hypot(lead.x - k.x, lead.z - k.z) < 14) setMission(k, 'load', 'fetched');
      else {
        setMission(k, 'fetch');
        if (!goTo(k, lead.x, lead.z, 8)) {
          release(k);
          setMission(k, 'park');
          return false;
        }
      }
      return true;
    }

    // ---- getting on and off
    function tail(k) {
      return at(k, 0, -TAIL);
    }
    function freeSeat(k) {
      return k.seats.indexOf(null);
    }
    /* Where man m is to climb up on a truck that is waiting for him: {x, z, truck}, or null. Asked by his own action
       ('board'), and by the player's controls. */
    function boardFor(m) {
      if (m.aboard || m.downed) return null;
      for (const k of trucks) {
        if (k.wreck || k.mission !== 'load' || k.squad == null || freeSeat(k) < 0) continue;
        if (w.squadIdx(m) !== k.squad || (w.played(m) && !m.wantsRide)) continue;
        const p = tail(k);
        return { x: p[0], z: p[1], truck: k.id, near: hypot(m.x - p[0], m.z - p[1]) <= MISSION.BOARD };
      }
      return null;
    }
    // The played man, at any truck of his side waiting for men, may get on it (his controls: F / X).
    function rideNear(m) {
      for (const k of trucks) {
        if (k.wreck || k.side !== m.side || freeSeat(k) < 0) continue;
        if (k.mission !== 'load' && k.mission !== 'wait' && k.mission !== 'park') continue;
        const p = tail(k);
        if (hypot(m.x - p[0], m.z - p[1]) <= MISSION.BOARD + 0.8) return k;
      }
      return null;
    }
    function climb(k, m) {
      const i = freeSeat(k);
      if (i < 0) return false;
      k.seats[i] = m.id;
      w.board(m, k.id, i);
      stats.riders.carried++;
      seat(k, m, i);
      return true;
    }
    // The played man gets on (his controls): the truck becomes his squad's if it was free.
    function climbIn(m, k) {
      if (!k || m.aboard) return false;
      if (k.squad == null && k.mission === 'park') {
        k.squad = w.squadIdx(m);
        const q = squadOf(k);
        k.dest = q && q.dest ? { x: q.dest.x, z: q.dest.z, id: q.dest.id } : null;
        k.fast = !!(q && q.relief);
        setMission(k, 'load', 'player');
      }
      return climb(k, m);
    }
    function seat(k, m, i) {
      const s = SEATS[i],
        p = at(k, s[0], s[1]);
      w.carry(m, p[0], p[1], k.heading + s[2], Math.abs(k.v) > 0.3);
    }
    // One man down from it, at the tailboard or its side, on open ground.
    function getOff(k, i) {
      const m = w.body(k.seats[i]);
      k.seats[i] = null;
      if (!m) return;
      w.released?.(k.side, w.squadIdx(m));
      const side = SEATS[i][0] > 0 ? 1 : -1,
        tries = [
          [side * (TRUCK.half[1] + 0.8), SEATS[i][1]],
          [0.6 * side, -TAIL - 0.6],
          [-side * (TRUCK.half[1] + 0.8), SEATS[i][1]],
          [0, -TAIL - 1.6]
        ];
      for (const [r, f] of tries) {
        const p = at(k, r, f);
        if (T.free(p[0], p[1], 0.3) && !wet(p[0], p[1])) return w.alight(m, p[0], p[1]);
      }
      const p = tail(k);
      w.alight(m, p[0], p[1]);
    }
    function emptyAll(k) {
      for (let i = 0; i < k.seats.length; i++) if (k.seats[i]) getOff(k, i);
    }

    // ---- driving: a car's steering toward a point ahead on its way, speed for the bend and the way ahead clear
    function cruise(k) {
      const road = T.onRoad(k.x, k.z),
        sp = k.fast && aboard(k) ? TRUCK.FAST : TRUCK.CRUISE;
      return sp[road ? 0 : 1];
    }
    /* What is in front of it: {gap: m to the nearest, men: true if that is only men on foot}, or null. It slows for
       them and stops for a vehicle; men it creeps up to, and they step aside (part). */
    function ahead(k, v) {
      const reach = TRUCK.half[0] + 2 + Math.max(0, v) * 1.4,
        s = Math.sin(k.heading),
        c = Math.cos(k.heading);
      let near = Infinity,
        men = true;
      const check = (x, z, r, man) => {
        const dx = x - k.x,
          dz = z - k.z,
          f = dx * s + dz * c,
          l = dx * c - dz * s;
        if (f > TRUCK.half[0] - 0.5 && f < reach && Math.abs(l) < TRUCK.half[1] + r) {
          near = Math.min(near, f);
          if (!man) men = false;
        }
      };
      for (const m of w.men()) if (!m.aboard && !m.downed) check(m.x, m.z, 0.5, true);
      for (const o of trucks) if (o !== k) check(o.x, o.z, TRUCK.half[1] + 0.3, false);
      for (const t of w.tanks()) check(t.x, t.z, 2, false);
      return near === Infinity ? null : { gap: near - TRUCK.half[0], men };
    }
    function drive(k, dt) {
      const way = k.way;
      let want = 0,
        steer = 0;
      if (way && way.length) {
        // Past a point (or about to be): the next.
        while (way.length > 1 && hypot(way[0][0] - k.x, way[0][1] - k.z) < Math.max(4, k.v * 0.9))
          way.shift();
        const end = way[way.length - 1],
          left = hypot(end[0] - k.x, end[1] - k.z) + (way.length > 1 ? 10 : 0),
          L = Math.max(5, k.v * 1.3),
          p = lookAhead(k, way, L),
          a = wrap(Math.atan2(p[0] - k.x, p[1] - k.z) - k.heading),
          base = TRUCK.front - TRUCK.rear;
        steer = clamp(Math.atan2(2 * base * Math.sin(a), L), -0.6, 0.6);
        if (k.fullLock > time && Math.abs(a) > 0.15) steer = a > 0 ? 0.6 : -0.6;
        if (k.nudge && k.nudge.until > time) steer = k.nudge.steer; // (ROUTE) the way out it found
        // Its way starts behind it: it backs round first, the wheels the other way, as in a three-point turn.
        if (Math.abs(a) > 1.9 && k.v < 0.5 && k.backUntil <= time) {
          k.backUntil = time + 2.5;
          k.backSteer = a > 0 ? 0.6 : -0.6;
          k.fullLock = time + 4;
        }
        // Slow for the bend and for the end of the way.
        const bend = Math.abs(a) > 1.2 ? 1.5 : clamp(cruise(k) * (1 - Math.abs(a) / 1.6), 2, cruise(k));
        want = Math.min(bend, Math.sqrt(2 * TRUCK.BRAKE * 0.6 * Math.max(0, left - 1)));
        if (hypot(end[0] - k.x, end[1] - k.z) < 3 && way.length <= 1) {
          k.way = null;
          want = 0;
        }
      }
      const front = ahead(k, k.v);
      // (ROUTE) Nose to nose with another vehicle, or behind one that does not move: a way round it, then room for it.
      if (ROUTE && front && !front.men && want > 0 && front.gap < 3) {
        k.jam = (k.jam || 0) + dt;
        if (k.jam > AVOID.JAM_S && (tick + k.n) % 20 === 0 && k.goal)
          goTo(k, k.goal.x, k.goal.z, k.goal.near);
        if (k.jam > AVOID.BACK_S && k.backUntil <= time) {
          k.backUntil = time + 2.5;
          k.backSteer = (k.n % 2 ? 1 : -1) * 0.6;
          k.jam = AVOID.JAM_S;
        }
      } else k.jam = 0;
      if (front) want = Math.min(want, Math.max(front.men && want > 0 ? 0.6 : 0, (front.gap - 1.5) * 1.2));
      if (k.blindUntil > time) want = k.backUntil = 0;
      const dv = want - k.v;
      k.v += clamp(dv, -TRUCK.BRAKE * dt, TRUCK.ACCEL * dt);
      if (k.v < 0.05 && want === 0) k.v = 0;
      k.steer += clamp(steer - k.steer, -1.2 * dt, 1.2 * dt);
      if (k.fullLock > time || (k.nudge && k.nudge.until > time)) k.steer = steer;
      if (k.backUntil > time) {
        // Backing out of a corner it could not take: turned the other way, slowly.
        if (!move(k, -1.2, -k.backSteer, dt)) k.backUntil = 0;
        return;
      }
      if (!k.v) return;
      if (move(k, k.v, k.steer, dt)) {
        k.blocked = 0;
        return;
      }
      // Its corner against something: it backs off a little with the wheels the other way, and tries again on full lock.
      const hit = ROUTE ? clash(...pose(k, k.v, k.steer, dt)) : null;
      k.v = 0;
      k.blocked += dt;
      k.backUntil = time + 2.5;
      k.backSteer = (steer >= 0 ? 1 : -1) * 0.6;
      // (ROUTE) A front corner caught: backed so the nose swings away from that side. The same corner again soon after:
      // a new way from where it stands, since the old one keeps bringing it back there.
      /* (ROUTE) Which way to back: each lock tried ahead of time, backing as far as it can (2.5 s at most) and then
         turning for its way on full lock: the one that gets on farthest toward the way, as a driver works a tight
         turn. Backing blocked at once every way: forward on whichever lock goes on. */
      if (ROUTE && k.way && k.way.length) {
        const plan = backPlan(k);
        if (plan) k.backSteer = plan.backSteer;
        else {
          const out = wayOut(k);
          if (out) {
            k.backUntil = 0;
            k.nudge = { steer: out.steer, until: time + 1.5 };
          }
        }
      }
      if (hit) {
        const [x, z, h] = pose(k, 0, 0, 0),
          sn = Math.sin(h),
          cs = Math.cos(h);
        k.avoid = (k.avoid || []).filter(a => a.until > time).slice(-(AVOID.N - 1));
        k.avoid.push({
          x: x + hit.f * TRUCK.half[0] * sn + hit.r * TRUCK.half[1] * cs,
          z: z + hit.f * TRUCK.half[0] * cs - hit.r * TRUCK.half[1] * sn,
          until: time + AVOID.S
        });
      }
      if (ROUTE) {
        if (
          k.lastBlock &&
          time - k.lastBlock.at < 12 &&
          hypot(k.x - k.lastBlock.x, k.z - k.lastBlock.z) < 3 &&
          k.goal
        )
          goTo(k, k.goal.x, k.goal.z, k.goal.near);
        k.lastBlock = { at: time, x: k.x, z: k.z };
      }
      k.fullLock = time + 4;
    }
    /* The point L m on along its way from where it stands (the way from its place through the points left): it turns
       into a bend before it gets to the corner, as a driver does. */
    function lookAhead(k, way, L) {
      let ax = k.x,
        az = k.z,
        left = L;
      for (const p of way) {
        const d = hypot(p[0] - ax, p[1] - az);
        if (d >= left) return [ax + ((p[0] - ax) * left) / d, az + ((p[1] - az) * left) / d];
        left -= d;
        ax = p[0];
        az = p[1];
      }
      return way[way.length - 1];
    }
    // One step at speed v (backward if negative) with the wheels at lock `steer`, if its body fits there.
    function move(k, v, steer, dt) {
      const [x, z, h] = pose(k, v, steer, dt);
      if (!fits(x, z, h)) return false;
      k.x = x;
      k.z = z;
      k.heading = wrap(h);
      k.roll += v * dt;
      return true;
    }
    // Can it go on at v with the wheels at `steer` for s seconds from where it stands?
    function runs(k, v, steer, s) {
      const p = { x: k.x, z: k.z, heading: k.heading };
      for (let t = 0; t < s; t += 0.1) {
        const [x, z, h] = pose(p, v, steer, 0.1);
        if (!fits(x, z, h)) return false;
        p.x = x;
        p.z = z;
        p.heading = h;
      }
      return true;
    }
    // The first way forward that goes on for 1.5 s: straight, then either lock.
    function wayOut(k) {
      for (const steer of [0, 0.6, -0.6]) if (runs(k, 1.2, steer, 1.5)) return { steer };
      return null;
    }
    /* backSteer for the backing that best sets it up for its way (drive's blocked corner), or null when it cannot back
       at all. Each: back on that lock while it fits (up to 2.5 s), then forward on the lock its way wants for 4 s;
       scored by how near that brings it to the point 8 m along its way, less a little for backing. */
    function backPlan(k) {
      const goal = lookAhead(k, k.way, 8);
      let best = null;
      for (const lock of [0.6, 0, -0.6]) {
        const p = { x: k.x, z: k.z, heading: k.heading };
        let backed = 0;
        for (; backed < 2.5; backed += 0.1) {
          const [x, z, h] = pose(p, -1.2, -lock, 0.1);
          if (!fits(x, z, h)) break;
          p.x = x;
          p.z = z;
          p.heading = h;
        }
        if (backed < 0.3) continue;
        let near = hypot(goal[0] - p.x, goal[1] - p.z);
        for (let t = 0; t < 4; t += 0.1) {
          const a = wrap(Math.atan2(goal[0] - p.x, goal[1] - p.z) - p.heading),
            [x, z, h] = pose(p, 1.5, clamp(a * 2, -0.6, 0.6), 0.1);
          if (!fits(x, z, h)) break;
          p.x = x;
          p.z = z;
          p.heading = h;
          near = Math.min(near, hypot(goal[0] - p.x, goal[1] - p.z));
        }
        const score = near + backed * 0.3;
        if (!best || score < best.score - 1e-9) best = { score, backSteer: lock };
      }
      return best;
    }
    // Where one step at speed v with the wheels at `steer` takes it: [x, z, heading].
    function pose(k, v, steer, dt) {
      const base = TRUCK.front - TRUCK.rear,
        h = k.heading + ((v * Math.tan(steer)) / base) * dt,
        mid = k.heading + (h - k.heading) / 2;
      return [k.x + Math.sin(mid) * v * dt, k.z + Math.cos(mid) * v * dt, h];
    }
    /* Standing when it should drive, for whatever reason (a corner, men or a tank in its way): after STUCK_S a new way
       round what stands there; after GIVE_S its men get down and walk, and an empty one goes home. */
    function unstick(k, dt) {
      const going = k.mission === 'drive' || k.mission === 'fetch' || k.mission === 'return';
      /* Ground gained (?truckGain=0 off): rocking against a corner (back off, forward, the same corner) never stands
         still long enough for GIVE_S, so a truck that has not got a truck length from where it was GIVE_S ago gives
         up the same way. */
      if (!going || !GAIN) k.gain = null;
      else if (!k.gain || hypot(k.x - k.gain.x, k.z - k.gain.z) >= 2 * TRUCK.half[0])
        k.gain = { x: k.x, z: k.z, at: time };
      else if (time - k.gain.at > MISSION.GIVE_S) return giveUp(k);
      if (!going || Math.abs(k.v) > 0.2 || k.backUntil > time) {
        if (!going) k.still = 0;
        else if (Math.abs(k.v) > 0.5) k.still = Math.max(0, k.still - dt * 2);
        return;
      }
      k.still += dt;
      if (k.still > MISSION.GIVE_S) return giveUp(k);
      if (k.goal && k.still > MISSION.STUCK_S && (tick + k.n) % 40 === 0)
        goTo(k, k.goal.x, k.goal.z, k.goal.near);
    }

    function giveUp(k) {
      k.still = 0;
      k.gain = null;
      stats.stuck++;
      if (k.mission === 'drive') return setMission(k, 'halt', 'drop');
      if (k.mission === 'fetch') return home(k, 'could not get there');
      k.park = [k.x, k.z]; // home is where it got to
      return setMission(k, 'park');
    }

    // ---- under fire
    function underFire(k) {
      if (time - k.hitAt < MISSION.HIT_S) return true;
      for (const m of riders(k)) if (m && w.contact(m, MISSION.SPOT)) return true;
      return false;
    }

    // ---- missions, one tick
    function think(k, dt) {
      const q = squadOf(k);
      switch (k.mission) {
        case 'park': {
          if (k.squad != null && !aboard(k)) release(k);
          if ((tick + k.n) % 10 === 0) assign(k);
          // Not in its place (a new truck, or back from a run): to it.
          if (
            k.mission === 'park' &&
            !k.way &&
            hypot(k.x - k.park[0], k.z - k.park[1]) > 6 &&
            (tick + k.n) % 30 === 0
          )
            goTo(k, k.park[0], k.park[1], 3);
          break;
        }
        case 'fetch': {
          if (!q) return home(k, 'squad gone');
          if (!q.dest) return home(k, 'no orders');
          if (fighting(q)) {
            k.shun[q.idx] = time + MISSION.SHUN_S;
            return home(k, 'squad fighting');
          }
          // Shot at on the way, empty: it turns back, and leaves them for a while.
          if (time - k.hitAt < MISSION.HIT_S) {
            k.shun[q.idx] = time + MISSION.SHUN_S;
            return home(k, 'shot at');
          }
          const lead = q.men[0];
          if (q.men.some(m => hypot(m.x - k.x, m.z - k.z) < 14)) return setMission(k, 'load', 'fetched');
          if (!k.way || (time - k.planned > 3 && hypot(lead.x - k.goal.x, lead.z - k.goal.z) > 20))
            if (!goTo(k, lead.x, lead.z, 8)) return home(k, 'no way to them');
          break;
        }
        case 'load': {
          k.way = null;
          if (q && q.dest) k.dest = { x: q.dest.x, z: q.dest.z, id: q.dest.id };
          const want = q ? q.men.filter(m => !m.aboard && (!w.played(m) || m.wantsRide)) : [];
          for (const m of want) {
            const p = tail(k);
            if (k.v < 0.3 && hypot(m.x - p[0], m.z - p[1]) <= MISSION.BOARD && freeSeat(k) >= 0) climb(k, m);
          }
          const left = q ? q.men.filter(m => !m.aboard && (!w.played(m) || m.wantsRide)).length : 0,
            fight = q && fighting(q);
          if (fight && aboard(k)) {
            // The enemy came to them while they climbed up: down again, and fight.
            stats.halts++;
            return setMission(k, 'unload', 'fire');
          }
          if (!q || fight) return aboard(k) ? setMission(k, 'unload', 'drop') : home(k, 'no squad');
          // No ground to go to yet (the played man got on before his squad had orders): it waits for them.
          if (!k.dest) {
            if (time - k.since > MISSION.LOAD_S * 2)
              return aboard(k) ? setMission(k, 'unload', 'drop') : home(k, 'no orders');
            break;
          }
          if (left === 0 || freeSeat(k) < 0 || (time - k.since > MISSION.LOAD_S && aboard(k))) {
            if (!aboard(k)) return home(k, 'nobody came');
            if (hypot(k.x - k.dest.x, k.z - k.dest.z) <= MISSION.DROP + 10)
              return setMission(k, 'unload', 'drop');
            if (!goTo(k, k.dest.x, k.dest.z, MISSION.DROP - 5)) return setMission(k, 'unload', 'no way');
            if (k.why !== 'again') stats.lifts++;
            if (k.fast) stats.relief++;
            setMission(k, 'drive');
            emit({ kind: 'go', id: k.id, x: k.x, z: k.z, fast: k.fast });
          } else if (time - k.since > MISSION.LOAD_S * 2 && !aboard(k)) return home(k, 'nobody came');
          break;
        }
        case 'drive': {
          if (!aboard(k)) return home(k, 'empty');
          if (underFire(k)) {
            stats.halts++;
            emit({ kind: 'halt', id: k.id, x: k.x, z: k.z });
            return setMission(k, 'halt', 'fire');
          }
          // The ground they are sent to moved (their orders changed): there.
          if (q && q.dest && hypot(q.dest.x - k.dest.x, q.dest.z - k.dest.z) > 20) {
            k.dest = { x: q.dest.x, z: q.dest.z, id: q.dest.id };
            if (!goTo(k, k.dest.x, k.dest.z, MISSION.DROP - 5)) return setMission(k, 'halt', 'no way');
          }
          if (hypot(k.x - k.dest.x, k.z - k.dest.z) <= MISSION.DROP || !k.way)
            return setMission(k, 'halt', 'drop');
          break;
        }
        case 'halt': {
          k.way = null;
          if (k.v < 0.3) setMission(k, 'unload', k.why);
          break;
        }
        case 'unload': {
          k.way = null;
          if (k.v > 0.3) break;
          if (time >= k.offNext) {
            const i = k.seats.findIndex(Boolean);
            if (i >= 0) {
              getOff(k, i);
              k.offNext = time + (k.why === 'fire' ? MISSION.OFF_S * 0.6 : MISSION.OFF_S);
            }
          }
          if (!aboard(k)) {
            if (k.why === 'drop') {
              stats.drops++;
              emit({ kind: 'drop', id: k.id, x: k.x, z: k.z });
              return home(k, 'dropped');
            }
            k.clearSince = time;
            setMission(k, 'wait', k.why);
          }
          break;
        }
        case 'wait': {
          if (!q) return home(k, 'squad gone');
          if (fighting(q)) k.clearSince = time;
          const near = q.men.filter(m => hypot(m.x - k.x, m.z - k.z) < MISSION.GATHER);
          const far = q.dest ? hypot(k.x - q.dest.x, k.z - q.dest.z) : 0;
          if (time - k.clearSince >= MISSION.CLEAR_S && near.length >= 2) {
            // On again, unless what is left of the way is a walk.
            if (!q.dest || far < MISSION.LIFT * 0.6) return home(k, 'close enough to walk');
            stats.reboards++;
            return setMission(k, 'load', 'again');
          }
          if (time - k.since > MISSION.WAIT_S) return home(k, 'waited');
          break;
        }
        case 'return': {
          if (hypot(k.x - k.park[0], k.z - k.park[1]) < 6) setMission(k, 'park');
          else if (!k.way && (tick + k.n) % 30 === 0 && !goTo(k, k.park[0], k.park[1], 3))
            setMission(k, 'park');
          break;
        }
      }
    }
    function release(k) {
      if (k.squad != null) w.released?.(k.side, k.squad);
      k.squad = null;
    }
    function home(k, why) {
      if (aboard(k)) return setMission(k, 'unload', 'drop');
      release(k);
      k.dest = null;
      k.fast = false;
      setMission(k, 'return', why);
      // Its park, or a new one if that one is taken.
      if (!goTo(k, k.park[0], k.park[1], 3)) {
        const p = parkFor(k.side, k.slot);
        if (p) k.park = p;
        goTo(k, k.park[0], k.park[1], 3);
      }
    }

    // ---- what hurts it
    // A rifle or machine gun round that struck it (world.js, a round at a man on it that his cover took).
    function struck(id, heavy) {
      const k = trucks.find(t => t.id === id);
      if (!k || k.wreck) return;
      stats.rounds++;
      k.hits++;
      k.hitAt = time;
      harm(k, heavy ? HARM.mg : HARM.round, 'rounds');
    }
    /* What a man with nobody to aim at fires at (world adapter truckMark): the nearest enemy truck he sees (sees(k)
       true), within SHOOT.AIM; a wreck is nothing. */
    function markFor(m, sees) {
      let best = null,
        bd = SHOOT.AIM;
      for (const k of trucks) {
        if (k.wreck || k.side === m.side) continue;
        const d = hypot(k.x - m.x, k.z - m.z);
        if (d < bd && sees(k, d)) {
          best = k;
          bd = d;
        }
      }
      return best;
    }
    // A round of his into the ground at (x, z), d m from him: the truck there, if any, is struck at SHOOT.ODDS.
    function shotAt(x, z, d, heavy) {
      for (const k of trucks) {
        if (k.wreck || gapTo(k, x, z) > 0.8) continue;
        const odds = SHOOT.ODDS * Math.max(1 / 3, 1 - (d / SHOOT.AIM) * (2 / 3));
        if (rng.next() < odds) struck(k.id, heavy);
        else k.hitAt = time; // a near miss is fire on it too
        return k;
      }
      return null;
    }
    /* A burst at (x, z): a grenade (shell false) or a tank's high explosive, a satchel or a rifle grenade
       (shell true: its loss within SHELL m). */
    function blast(x, z, shell, reach) {
      for (const k of trucks) {
        if (k.wreck) continue;
        const d = gapTo(k, x, z);
        if (shell) {
          if (d <= (reach || HARM.SHELL)) harm(k, TRUCK.HP * 2, 'shell');
          else if (d <= 2 * (reach || HARM.SHELL)) harm(k, HARM.farHit, 'shell');
        } else if (d <= HARM.NEAR) harm(k, HARM.nearHit, 'grenade');
        else if (d <= HARM.FAR) harm(k, HARM.farHit, 'grenade');
        if (d <= 2 * HARM.FAR) k.hitAt = time;
      }
    }
    function harm(k, n, how) {
      k.hp -= n;
      if (k.hp <= 0) lose(k, how);
    }
    function lose(k, how) {
      if (k.wreck) return;
      k.wreck = true;
      k.hp = 0;
      k.v = 0;
      k.way = null;
      k.destroyedAt = time;
      k.loss = how;
      stats.lost[w.sideName(k.side)]++;
      const inside = riders(k).filter(Boolean),
        killedBefore = inside.filter(m => !m.alive).length;
      emit({ kind: 'lost', id: k.id, x: k.x, z: k.z, how });
      // It goes up, and the men on it with it as a burst would take them; who can, gets down.
      w.burst(k.x, k.z, 1 - k.side, HARM.BURN);
      stats.riders.killed += inside.filter(m => !m.alive).length - killedBefore;
      emptyAll(k);
      setMission(k, 'wreck', how);
      release(k);
      // The wreck stays where it stopped, blocks and gives cover.
      k.solid = {
        type: 'hull',
        x: k.x,
        z: k.z,
        a: PI / 2 - k.heading,
        hw: TRUCK.half[0],
        hd: TRUCK.half[1],
        h: 1.6,
        reach: hypot(TRUCK.half[0], TRUCK.half[1]),
        off: false,
        end: {
          type: 'hull',
          x: k.x,
          z: k.z,
          a: -k.heading,
          hw: TRUCK.half[1],
          hd: TRUCK.half[0],
          h: 1.6,
          reach: hypot(TRUCK.half[0], TRUCK.half[1])
        }
      };
      T.solids.push(k.solid);
      T.resettle(k.x, k.z, 6);
      w.ground(k.x, k.z);
    }
    // The next truck up from the rear for one lost RESPAWN_S ago.
    function ready(k, now) {
      return k.wreck && !k.replaced && now - k.destroyedAt >= MISSION.RESPAWN_S;
    }
    function respawn() {
      for (const k of trucks) {
        if (!ready(k, time)) continue;
        if (w.support && !w.support.replacement(k.side, 'truck')) continue;
        const n = spawn(k.side, k.slot);
        if (!n) continue;
        if (w.support) w.support.pay(k.side, 'truck');
        k.replaced = n.id;
        stats.respawned++;
        emit({ kind: 'up', id: n.id, x: n.x, z: n.z });
      }
    }

    // ---- men in its way step aside (as from a tank: armor.js part), and those on it sit
    // blendkorper (world.js): its driver is blinded by a Blendkoerper's cloud at (x, z), and it stands still until `until`.
    function blind(x, z, r, until, had) {
      for (const k of trucks) {
        if (k.wreck || had[k.id] || hypot(k.x - x, k.z - z) > r + TRUCK.half[1]) continue;
        had[k.id] = 1;
        k.blindUntil = until;
      }
    }
    function part(men, step) {
      for (const k of trucks) {
        if (k.wreck || Math.abs(k.v) < 0.2) continue;
        const L = TRUCK.half[0] + 0.5,
          W = TRUCK.half[1] + 0.5,
          s = Math.sin(k.heading),
          c = Math.cos(k.heading);
        for (const m of men) {
          if (m.aboard || m.downed) continue;
          const dx = m.x - k.x,
            dz = m.z - k.z;
          if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
          const f = dx * s + dz * c,
            r = dx * c - dz * s;
          if (Math.abs(f) > L || Math.abs(r) > W) continue;
          const aside = r >= 0 ? 1 : -1;
          for (const q of [aside, -aside]) {
            const go = Math.min(step, W + 0.01 - q * r),
              x = m.x + q * c * go,
              z = m.z - q * s * go;
            if (!w.canStep(m, x, z)) continue;
            m.x = x;
            m.z = z;
            break;
          }
        }
      }
    }

    // ---- one tick
    function step(now) {
      time = now;
      tick++;
      for (const k of trucks) {
        if (k.wreck) continue;
        // A man on it killed or downed (he is not there for long: he falls off).
        for (let i = 0; i < k.seats.length; i++) {
          const m = k.seats[i] && w.body(k.seats[i]);
          if (m && (!m.alive || m.downed)) {
            k.hitAt = time;
            getOff(k, i);
          } else if (m && w.played(m) && !m.wantsRide && k.v < 3) getOff(k, i); // the played man jumps down
        }
        think(k, w.dt);
        if (k.mission === 'drive' || k.mission === 'fetch' || k.mission === 'return' || k.mission === 'park')
          drive(k, w.dt);
        else {
          k.v = Math.max(0, k.v - TRUCK.BRAKE * w.dt);
          if (k.v > 0) drive(k, w.dt);
        }
        unstick(k, w.dt);
        for (let i = 0; i < k.seats.length; i++) {
          const m = k.seats[i] && w.body(k.seats[i]);
          if (m) seat(k, m, i);
        }
        if (k.v > 0.5 && (tick + k.n) % 5 === 0) w.noise(k.x, k.z, k.side, 120);
      }
      respawn();
    }

    // G7d quotes a direct leg only. The dispatch router includes live traffic
    // from both sides, so it cannot be used to answer a planning question.
    // Use the terrain width of a planned way and ordinary cruise speeds.
    function directSeconds(a, b, footPace) {
      const length = hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.ceil(length / 1.5));
      let seconds = 0;
      for (let i = 0; i <= n; i++) {
        const x = a.x + ((b.x - a.x) * i) / n,
          z = a.z + ((b.z - a.z) * i) / n;
        if (
          x < 2 ||
          z < 2 ||
          x > w.size - 2 ||
          z > w.size - 2 ||
          wet(x, z) ||
          !T.free(x, z, footPace ? 0.3 : CLEAR, 'hull')
        )
          return null;
        if (!i) continue;
        const speed = footPace ? footPace * T.moveCost(x, z) : TRUCK.CRUISE[T.onRoad(x, z) ? 0 : 1];
        if (!(speed > 0 && Number.isFinite(speed))) return null;
        seconds += length / n / speed;
      }
      return seconds;
    }
    function quotes(side, j, r, o, quietSince, pace) {
      const men = Math.ceil(r.size * r.strength);
      const far = hypot(r.x - o.x, r.z - o.z);
      if (
        !Number.isSafeInteger(men) ||
        men < 3 ||
        men > SEATS.length ||
        !Number.isFinite(quietSince) ||
        quietSince < 0 ||
        !Number.isFinite(r.src) ||
        r.src - quietSince < MISSION.QUIET_S ||
        !Number.isFinite(far) ||
        far < MISSION.LIFT ||
        !(o.r > 0 && o.r < MISSION.DROP) ||
        !(Number.isFinite(pace) && pace > 0)
      )
        return [];
      const candidates = trucks.filter(
        k =>
          k.side === side &&
          !k.wreck &&
          k.mission === 'park' &&
          k.squad == null &&
          !aboard(k) &&
          !k.way &&
          Math.abs(k.v) < 0.3 &&
          !(k.shun[j] > time) &&
          hypot(k.x - r.x, k.z - r.z) <= MISSION.REACH &&
          hypot(k.x - o.x, k.z - o.z) >= far - 60
      );
      if (!candidates.length) return [];
      const short = radius => ({
        x: o.x + ((r.x - o.x) * radius) / far,
        z: o.z + ((r.z - o.z) * radius) / far
      });
      const drop = short(MISSION.DROP);
      const transit = directSeconds(r, drop),
        footFinish = directSeconds(drop, short(o.r), pace);
      if (!(transit > 0 && footFinish > 0)) return [];
      // Budget the pickup window and unloading cadence. The cruise legs
      // are estimates. A delay, local refusal or replan can invalidate them.
      const load = MISSION.LOAD_S;
      const dismount = TRUCK.CRUISE[0] / TRUCK.BRAKE + men * Math.ceil(MISSION.OFF_S / w.dt) * w.dt;
      const offers = [];
      for (const k of candidates) {
        const fetch = directSeconds(k, r);
        if (fetch == null) continue;
        offers.push(
          Object.freeze({ slot: k.slot, capacity: SEATS.length, fetch, load, transit, dismount, footFinish })
        );
      }
      return offers;
    }
    // A parked empty truck is inventory, never a promise of a ride.
    // Include other squads' riders even when the primary claim differs.
    function mobility(side) {
      const busy = new Set();
      let vehicles = 0,
        parked = 0;
      for (const k of trucks) {
        if (k.wreck || k.side !== side) continue;
        vehicles++;
        if (k.squad != null) busy.add(k.squad);
        if (k.squad == null && k.mission === 'park' && !aboard(k)) parked++;
        for (const m of riders(k)) if (m) busy.add(w.squadIdx(m));
      }
      return { vehicles, parked, seats: parked * SEATS.length, busy };
    }
    return {
      trucks,
      mobility,
      quotes,
      replacementDue: (side, now) =>
        trucks.some(k => k.side === side && ready(k, now) && parkFor(side, k.slot)),
      events,
      stats,
      step,
      part,
      blind,
      struck,
      fits, // (checks) is its body clear at (x, z, heading)
      markFor,
      shotAt,
      blast,
      boardFor,
      rideNear,
      climbIn,
      gapTo,
      lose,
      TRUCK,
      SEATS
    };
  }

  return { create, TRUCK, SEATS, DRIVER, MISSION, SHOOT, HARM, count };
});
