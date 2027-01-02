// BRAID air support: finite, world-owned missions. No AI orders, targeting,
// RNG, renderer callbacks, or autonomous contact queries. All times are game seconds.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAirSupport = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const BLAST_LIFE = 3.6,
    LIMIT = 1,
    // Port-side visual offsets from the transported aircraft atlases.
    // The Ju 52 hull and tail are wider than the C-47's at these stations.
    DOOR_SIDE = [0.62, 1.15],
    TAIL_CLEARANCE = [4.8, 5.4],
    // Mission altitude sets door-to-ground time. The effective average
    // includes the opening, so the static line still snaps taut on time.
    STANDARD_FT = 600,
    DESCENT_FT_PER_SECOND = 18,
    FIRST_EXIT = 2.8,
    EXIT_TIME = 0.4,
    OPEN_TIME = 2,
    FLARE_TIME = 0.6,
    SILK_TIME = 3.2,
    // sizedDrop (spec 023): a flight of more than 16 men needs a second plane. The two fly side by side, this far apart (m).
    PER_PLANE = 16,
    WING = 22;
  const copy = v => JSON.parse(JSON.stringify(v));
  const cap = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = t => +t.toFixed(6);
  // A4.1 fighter kit. Stations in the 528 px atlas, rotated with each
  // 18 m sprite. Preserve sub-tick order and attach flashes to the plane
  // shown on the first 10 Hz world tick that can deliver each round.
  const SPEED = 32;
  // Pure map geometry shared with the offline request validator.
  function fighterLine(x, z, bearing, size, dense) {
    const margin = Math.min(size / 2, dense ? 1.5 * SPEED : 20);
    const ux = Math.sin(bearing),
      uz = Math.cos(bearing);
    // Shift along the chosen line only, never sideways off the report.
    // If a corner clips both ends, the remaining marks stop at the boundary.
    const room = (x, u) => (Math.abs(u) < 1e-10 ? Infinity : (u > 0 ? size - x : x) / Math.abs(u));
    const before = Math.min(room(x, -ux), room(z, -uz));
    const after = Math.min(room(x, ux), room(z, uz));
    const shift =
      before + after < 2 * margin ? (after - before) / 2 : cap(0, margin - before, after - margin);
    return { ux, uz, x: x + shift * ux, z: z + shift * uz };
  }
  function batteryRounds(side, dir, launch, center, z, size) {
    const stations = side
      ? [
          [14, 91],
          [44, 131],
          [118, 149]
        ]
      : [
          [96, 146],
          [109, 150],
          [122, 154],
          [135, 158]
        ];
    const rounds = [];
    for (let g = 0; g < stations.length * 2; g++) {
      const [x, y] = stations[Math.floor(g / 2)];
      const lateral = ((g % 2 ? 1 : -1) * x * 18) / 528;
      const cannon = side === 1 && g >= 2;
      const model = side ? (cannon ? 'mg151' : 'mg131') : 'anM2';
      for (let i = 0; i < (cannon ? 36 : 40); i++) {
        const elapsed = side
          ? cannon
            ? (i + 0.04 + (g - 2) * 0.25) / 12
            : (i + 0.12 + g * 0.5) * 0.075
          : (i + (g + 0.1) / 8) * 0.075;
        const tick = Math.ceil(elapsed * 10) / 10;
        // Fixed lanes with repeatable dispersion, independent of units and battle RNG.
        const lane = lateral * 0.53 + (((i * 37 + g * 17) % 53) / 26 - 1) * 1.35;
        rounds.push({
          due: round(launch + 2.1 + elapsed),
          x: center + dir * (elapsed - 1.5) * SPEED,
          z: cap(z - dir * lane, 0, size),
          shot: {
            gun: g,
            model,
            cannon,
            tracer: cannon ? (i + g) % 3 === 0 : (i + g * 3) % 5 === 0,
            x: center + dir * ((tick - 1.5) * SPEED - 20 + ((264 - y) * 18) / 528),
            z: z - dir * lateral
          },
          resolved: false
        });
      }
    }
    return rounds;
  }
  function create({
    size,
    epoch,
    clock,
    ended,
    forceSide,
    impact,
    cue,
    support,
    denied,
    overflight,
    bombing = true,
    bearings = false,
    battery = false,
    dropStagger = false,
    reserveDrop,
    strafe
  }) {
    let current = epoch(),
      missions = [],
      mirror = null;
    function sync() {
      if (current === epoch()) return;
      for (const m of missions) if (m.drop && !m.terminal) m.drop.release();
      current = epoch();
      missions = [];
      mirror = null;
    }
    function request(force, req) {
      sync();
      const side = forceSide(force);
      if (
        ended() ||
        (side !== 0 && side !== 1) ||
        !req ||
        req.epoch !== current ||
        !(
          (req.kind === 'bomb' && bombing) ||
          (req.kind === 'drop' && reserveDrop) ||
          (req.kind === 'strafe' && typeof strafe === 'function')
        ) ||
        typeof req.id !== 'string' ||
        !/^[A-Za-z0-9_-]{1,64}$/.test(req.id) ||
        !Number.isFinite(req.x) ||
        !Number.isFinite(req.z) ||
        req.x < 0 ||
        req.z < 0 ||
        req.x > size ||
        req.z > size
      )
        return null;
      const bearing = req.bearing;
      if (
        bearing !== undefined &&
        (bearings !== true ||
          req.kind !== 'strafe' ||
          !Number.isFinite(bearing) ||
          Math.abs(bearing) > Math.PI)
      )
        return null;
      const altitudeFt =
        req.kind === 'drop' ? (req.altitudeFt === undefined ? STANDARD_FT : req.altitudeFt) : undefined;
      if (req.kind === 'drop' && (!Number.isFinite(altitudeFt) || altitudeFt < 300 || altitudeFt > 1000))
        return null;
      // sizedDrop (spec 023): how many squads he asked for. reserveDrop has the last word.
      const { squads } = req;
      if (squads !== undefined && (req.kind !== 'drop' || !Number.isSafeInteger(squads) || squads < 1))
        return null;
      const previous = missions.find(m => m.side === side && m.id === req.id);
      if (previous)
        return previous.receipt.kind === req.kind &&
          previous.x === req.x &&
          previous.z === req.z &&
          previous.bearing === bearing &&
          previous.altitudeFt === altitudeFt &&
          previous.squads === squads
          ? copy(previous.receipt)
          : null;
      if (denied && denied(side, req.x, req.z)) return null;
      if (
        support ? !support.available(side, req.kind) : missions.filter(m => m.side === side).length >= LIMIT
      )
        return null;
      const now = clock();
      if (!Number.isFinite(now) || now < 0) return null;
      const launch = round(now + 2),
        exit = round(now + 12);
      const dir = side === 0 ? 1 : -1;
      // Authored game effect pattern; not a target search. Clamp near the map edges.
      const fighter = req.kind === 'strafe';
      const dense = fighter && battery;
      const margin = dense ? Math.min(size / 2, 1.5 * SPEED) : fighter ? 20 : 12;
      let center = cap(req.x, margin, size - margin),
        track = req.z;
      // A bearing rotates the authored pass about the requested map point.
      // Generate it in local coordinates first, before any map-edge clipping.
      const line = bearing === undefined ? null : fighterLine(req.x, req.z, bearing, size, dense);
      const origin = line ? size / 2 : center,
        lateral = line ? size / 2 : req.z;
      const drop = req.kind === 'drop' ? reserveDrop(side, squads) : null;
      if (req.kind === 'drop' && !drop) return null;
      // A sized flight goes to the nearest clear ground. With none there it is refused, and costs nothing.
      if (squads !== undefined) {
        const field = drop.field(center, track, dir);
        if (!field) {
          drop.release();
          return null;
        }
        [center, track] = field;
      }
      const bombs =
        req.kind === 'bomb'
          ? [-12, 0, 12].map((offset, i) => ({
              x: center + dir * offset,
              z: req.z,
              release: round(now + 5 + i * 0.6),
              due: round(now + 7 + i * 0.6),
              resolved: false
            }))
          : [];
      // Three authored game bursts. The ground marks advance with the fighter
      // and never track units. Any intervening cover is resolved by the world.
      const rounds = dense ? batteryRounds(side, dir, launch, origin, lateral, size) : [];
      if (fighter && !dense)
        for (const offset of [-16, 0, 16])
          for (const [i, lane] of [-0.8, 0.4, 0, -0.4, 0.8].entries()) {
            const dx = offset + (i - 2) * 2;
            rounds.push({
              due: round(now + 5.6 + dx / 20),
              first: i === 0,
              x: origin + dir * dx,
              z: cap(lateral + lane, 0, size),
              resolved: false
            });
          }
      if (line) {
        const { ux, uz } = line;
        for (const r of rounds) {
          const d = dir * (r.x - origin),
            sideways = dir * (lateral - r.z);
          const muzzle = r.shot || { x: r.x - dir * 20, z: r.z };
          const forward = dir * (muzzle.x - origin),
            across = dir * (lateral - muzzle.z);
          r.x = cap(line.x + d * ux + sideways * uz, 0, size);
          r.z = cap(line.z + d * uz - sideways * ux, 0, size);
          r.shot = {
            ...muzzle,
            x: line.x + forward * ux + across * uz,
            z: line.z + forward * uz - across * ux
          };
        }
      }
      const receipt = { id: req.id, kind: req.kind, epoch: current, accepted: true, launch, end: exit };
      // A transport clears the map with the other aircraft, while the
      // passengers and their reservation remain active until they land.
      if (drop) {
        const airborne = Math.round((altitudeFt * 10) / DESCENT_FT_PER_SECOND) / 10;
        receipt.end = round(launch + FIRST_EXIT + airborne + FLARE_TIME);
      }
      if (support && !support.pay(side, req.kind)) {
        if (drop) drop.release();
        return null;
      }
      missions.push({
        id: req.id,
        side,
        x: req.x,
        z: req.z,
        track,
        squads,
        center,
        bearing,
        line,
        altitudeFt,
        launch,
        exit,
        dir,
        bombs,
        drop,
        dense,
        rounds,
        receipt,
        terminal: null,
        aborted: false
      });
      return copy(receipt);
    }
    function result(force, id, requestEpoch) {
      sync();
      if (requestEpoch !== current) return null;
      const side = forceSide(force);
      const m = missions.find(m => m.side === side && m.id === id);
      return m && m.terminal ? copy(m.terminal) : null;
    }
    function cancel(m) {
      if (m.drop) m.drop.release();
      m.aborted = true;
      m.terminal = { id: m.id, epoch: current, status: 'aborted', time: clock() };
    }
    function abort() {
      sync();
      for (const m of missions) if (!m.terminal) cancel(m);
    }
    // Held movement is sampled once per world tick, independent of the render rate.
    function steerDrop(x, z, leave) {
      sync();
      const m = missions.find(v => v.pilot && !v.terminal);
      if (!m || ended()) return false;
      if (leave === true) {
        m.pilot = null;
        return true;
      }
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      const length = Math.max(1, Math.hypot(x, z));
      m.pilot.x = x / length;
      m.pilot.z = z / length;
      return true;
    }
    function playerGlide(m, now, touch) {
      const path = m.glide[0];
      if (now < path.at) return;
      // Offer this seat only at exit. Giving it up never triggers a second takeover.
      if (m.pilot === undefined && now < touch) {
        m.pilot = m.drop.available() ? { at: now, x: 0, z: 0 } : null;
      }
      if (!m.pilot) return;
      if (!m.drop.available()) {
        m.pilot = null;
        return;
      }
      const p = m.pilot;
      const dt = cap(now - p.at, 0, 0.2);
      p.at = now;
      // The harness takes load as the canopy opens. Ease off for the flare.
      const speed = 2 * cap((now - path.at) / OPEN_TIME, 0, 1) * cap((touch - now) / 0.8, 0, 1);
      if (!dt || !speed || (!p.x && !p.z)) return;
      const old = m.points[0];
      const target = m.drop.guide(m.points, p.x * speed * dt, p.z * speed * dt);
      if (!target) return;
      // Translate the remaining arc with the canopy. The same displacement
      // reaches both the visible jumper this tick and the final arrival site.
      const from = path.turn || path;
      from.x += target[0] - old[0];
      from.z += target[1] - old[1];
      m.points[0] = target;
    }
    // A shared cue per formation keeps simultaneous canopies from stacking.
    // Never replay events that a time jump, cancellation or reset skipped.
    function once(m, key, at, x, now) {
      if (!cue || m[key] || now < at || now - at > 0.4) return;
      m[key] = true;
      cue(key, x, m.line ? fighterAt(m, now).z : m.track, m.side);
    }
    function step() {
      sync();
      if (ended()) {
        abort();
        return;
      }
      const now = clock(),
        due = [];
      for (const m of missions) {
        if (m.aborted || m.terminal) continue;
        // Actual presentation track only. A booking, replay or skipped pass
        // supplies no observation. Never rely on a renderer sampling a frame.
        if (overflight && now >= m.launch && now < m.exit) {
          const p = positionOfPlane(m, now);
          overflight(m.side, p.x, p.z);
        }
        // Emit only on the first active tick. A skipped flight never plays on catch-up.
        if (cue && m.receipt.kind === 'bomb' && !m.passSent && now >= m.launch && now < m.exit) {
          m.passSent = true;
          cue('bomberPass', flightX(m, now), m.track, m.side);
        }
        if (m.rounds.length && cue && now >= m.launch && now < m.exit) {
          const x = fighterAt(m, now).x;
          once(m, 'fighterPass', m.launch, x, now);
          once(m, 'dive', round(m.launch + 1.6), x, now);
          if (m.dense)
            for (const key of m.side ? ['mg131', 'mg151'] : ['anM2'])
              once(m, key, round(m.launch + 2.1), x, now);
        }
        for (const r of m.rounds) if (!r.resolved && r.due <= now) due.push({ m, b: r });
        for (const b of m.bombs) {
          if (b.resolved) continue;
          if (b.due <= now) due.push({ m, b });
          else if (cue && !b.released && now >= b.release) {
            b.released = true;
            cue('bombDrop', b.x, b.z, m.side);
          }
        }
      }
      due.sort((a, b) => a.b.due - b.b.due || a.m.side - b.m.side);
      for (const { m, b } of due) {
        // Mark first; a renderer, retry, or snapshot cannot replay the damage.
        b.resolved = true;
        if (m.rounds.length) {
          if (cue && b.first && now - b.due <= 0.4)
            cue('strafing', m.line ? b.shot.x : b.x - m.dir * 20, m.line ? b.shot.z : m.z, m.side);
          strafe(b.x, b.z, m.side, m.dir, b.shot);
        } else impact(b.x, b.z, m.side);
      }
      for (const m of missions) {
        if (m.terminal || now < m.launch) continue;
        // Choose a complete formation before release. Flight paths stay private
        // to the world; rendering a snapshot never changes the landing plan.
        if (m.drop && !m.points) {
          if (m.squads !== undefined) {
            // Somebody may stand there since the request. The field beside it does as well.
            const field = m.drop.field(m.center, m.track, m.dir);
            if (field) [m.center, m.track] = field;
          }
          m.points = m.drop.sites(m.center, m.track, m.dir);
          if (!m.points) {
            cancel(m);
            continue;
          }
          m.glide = m.points.map((_, k) => {
            const i = m.squads === undefined ? k : k % PER_PLANE;
            // Distinct world ticks at each moving door. Offset the second
            // transport by one tick. Keep the final opening inside its pass.
            const gap = m.points.length <= 8 ? 0.4 : 0.2;
            const delay = dropStagger
              ? i * gap + (k >= PER_PLANE ? 0.1 : 0)
              : 0.4 * (i % 4) + 0.1 * Math.floor(i / 4);
            const at = round(m.launch + FIRST_EXIT + delay);
            return {
              at,
              lead: 0,
              side: m.side,
              dir: m.dir,
              x: flightX(m, at) - m.dir * 5,
              z: laneOf(m, k) + DOOR_SIDE[m.side] * m.dir
            };
          });
          if (dropStagger) {
            // Keep the flight roster and handoff time intact. Preserve the
            // steering window by letting the controlled seat flare last.
            const order = m.glide.slice().sort((a, b) => a.at - b.at);
            const last = order[order.length - 1].at;
            const first = m.drop.available() ? 1 : 0;
            order.forEach((path, k) => {
              path.lead = round(last - order[(k + order.length - first) % order.length].at);
            });
          }
          m.nextCheck = round(m.launch + 6.5); // keep the existing ground check schedule
        }
        if (m.drop && now < m.receipt.end) {
          const touch = round(m.receipt.end - FLARE_TIME);
          playerGlide(m, now, touch);
          if (m.squads !== undefined) {
            // Somebody may have stepped in the way since the last look. A squad that still has no clear ground when it touches
            // down does not land (land()), the others do.
            if (now >= touch) m.points = m.drop.steer(m.points, 4);
          } else if (now >= touch && !m.drop.clear(m.points)) {
            cancel(m);
            continue;
          }
          if (now >= m.nextCheck && touch - now >= 0.8) {
            const next = m.drop.steer(m.points, Math.min(12, Math.floor(2 * (touch - now))));
            next.forEach((point, i) => {
              if (point === m.points[i]) return;
              // Start the new glide at the current position, never at a new door.
              const path = m.glide[i];
              const [x, z] = position(path, m.points[i], now, touch - m.glide[i].lead);
              path.turn = { at: now, x, z };
            });
            m.points = next;
            m.nextCheck = round(now + 0.5);
          }
        }
        if (now < m.receipt.end) {
          if (m.drop && cue) {
            once(m, 'transportPass', m.launch, flightX(m, now), now);
            once(m, 'canopyOpen', round(m.launch + FIRST_EXIT + EXIT_TIME), m.center, now);
            once(m, 'canopyCloth', round(m.launch + FIRST_EXIT + OPEN_TIME), m.center, now);
          }
          continue;
        }
        if (m.squads !== undefined) m.points = m.drop.steer(m.points, 4);
        const landed = m.drop && m.drop.land(m.points, !!m.pilot);
        if (m.drop && !landed) {
          cancel(m);
          continue;
        }
        m.terminal = {
          id: m.id,
          epoch: current,
          status: 'completed',
          time: m.receipt.end,
          // Who jumped. The one who sent them may know it, whatever became of them.
          ...(m.squads !== undefined ? { squads: landed } : {})
        };
        if (m.drop) once(m, 'touchdown', m.receipt.end, m.center, now);
      }
    }
    function positionOfPlane(m, t) {
      return m.receipt.kind === 'strafe' ? fighterAt(m, t) : { x: flightX(m, t), z: m.track };
    }
    // Where the plane that man k jumps from flies. One plane flies over the middle.
    function laneOf(m, k) {
      if (m.squads === undefined || m.drop.men <= PER_PLANE) return m.track;
      return m.track + (k < PER_PLANE ? -WING / 2 : WING / 2);
    }
    function fighterAt(m, t) {
      if (!m.line) return { x: flightX(m, t) - m.dir * 20, z: m.z };
      const d = (t - m.launch - 3.6) * (m.dense ? SPEED : 20) - 20;
      return { x: m.line.x + d * m.line.ux, z: m.line.z + d * m.line.uz };
    }
    function flightX(m, t) {
      return m.center + m.dir * (t - m.launch - 3.6) * (m.dense ? SPEED : 20);
    }
    // Carry forward out of the door, then ease out to zero lateral speed
    // at the start of the collapse clip. The last frame is the exact spawn.
    function position(path, point, t, touch) {
      const from = path.turn || path;
      if (t <= from.at) return [from.x, from.z];
      if (t >= touch) return point;
      const drift = ((touch - t) / (touch - from.at)) ** 2;
      // Initial forward momentum dies away as the static line extends.
      // A correction under canopy starts at the current point without a second launch.
      const carry = path.turn ? 0 : path.dir * 6 * (1 - Math.exp(-2.75 * (t - path.at)));
      // Push away from the port door before gliding toward the assigned
      // slot. Reference the actual door, never the center of the fuselage.
      // Hold the port offset through the tail crossing before steering
      // toward the designated row, including for a full 16-person flight.
      const clear = path.turn ? 0 : 0.58;
      const step = path.turn
        ? 0
        : path.dir * TAIL_CLEARANCE[path.side] * (1 - (1 - cap((t - path.at) / 0.3, 0, 1)) ** 2);
      const lateral = Math.min(1, (touch - t) / (touch - from.at - clear)) ** 2;
      // A visual coordinate repeats in four draw layers. Keep in-flight packets
      // compact without rounding either the exit or the exact landing point.
      return [
        round(point[0] + (from.x + carry - point[0]) * drift),
        round(point[1] + (from.z + step - point[1]) * lateral)
      ];
    }
    function passengers(m, t, heading, out) {
      m.points.forEach((point, i) => {
        const touch = round(m.receipt.end - FLARE_TIME - m.glide[i].lead);
        const release = m.glide[i].at;
        if (t < release) return;
        const age = round(t - release),
          settled = t >= touch;
        const phase = settled
          ? 'touchdown'
          : age < EXIT_TIME
            ? 'exit'
            : age < OPEN_TIME
              ? 'deploy'
              : 'descent';
        const progress = settled
          ? (t - touch) / FLARE_TIME
          : age < EXIT_TIME
            ? age / EXIT_TIME
            : age < OPEN_TIME
              ? (age - EXIT_TIME) / (OPEN_TIME - EXIT_TIME)
              : (age - OPEN_TIME) % 1;
        // Ease into the opening drop, then coast at the suspended rate.
        const h =
          age < EXIT_TIME
            ? 1
            : age < OPEN_TIME
              ? 1 - 0.11 * progress ** 2 * (2 - progress)
              : 0.89 * cap((touch - t) / (touch - release - OPEN_TIME), 0, 1);
        const [x, z] = position(m.glide[i], point, t, touch);
        out.push({
          side: m.side,
          x,
          z,
          heading,
          age,
          ...(age < OPEN_TIME
            ? { doorX: flightX(m, t) - m.dir * 5, doorZ: laneOf(m, i) + DOOR_SIDE[m.side] * m.dir }
            : {}),
          phase,
          progress: settled ? Math.min(1, progress) : progress,
          ...(settled && progress > 1 ? { fold: round(t - touch) } : {}),
          h
        });
      });
    }
    function snapshot() {
      // A stale view sees an empty queue. Only the world may release a reservation.
      const fresh = current === epoch();
      const visible = fresh ? missions : [];
      if (fresh && mirror) return copy(mirror);
      const t = clock(),
        jumpers = reserveDrop ? [] : null,
        planes = [],
        falling = [],
        blasts = [],
        silks = [];
      let playerDrop, landedPlayer;
      for (const m of visible) {
        const heading = m.bearing ?? (m.dir * Math.PI) / 2;
        // Fictional visual movement only. No aircraft collision/ground unit.
        if (!m.aborted && t >= m.launch && t < m.exit) {
          const fighter = m.receipt.kind === 'strafe';
          const plane = {
            side: m.side,
            ...(m.receipt.kind !== 'bomb' ? { kind: m.receipt.kind } : {}),
            ...positionOfPlane(m, t),
            heading,
            altitude: fighter ? 0.5 : 1,
            alpha: Math.min(1, (t - m.launch) * 2, (m.exit - t) * 2)
          };
          if (m.squads !== undefined && m.drop.men > PER_PLANE)
            for (const k of [0, PER_PLANE]) planes.push({ ...plane, z: laneOf(m, k) });
          else planes.push(plane);
        }
        if (!m.aborted && m.points && t < m.receipt.end) {
          const start = jumpers.length;
          passengers(m, t, heading, jumpers);
          if (m.pilot && jumpers[start]) {
            const { x, z, side, phase, h } = jumpers[start];
            playerDrop = { x, z, side, phase, h };
          }
        }
        if (m.drop && m.terminal && !m.aborted) {
          landedPlayer = landedPlayer || m.drop.playing();
          // Only detached fabric outlives the roster handoff.
          if (t >= m.receipt.end && t < round(m.receipt.end + SILK_TIME)) {
            m.points.forEach(([x, z], i) => {
              const progress = round((t - m.receipt.end + m.glide[i].lead) / SILK_TIME);
              if (progress < 1) silks.push({ side: m.side, x, z, heading, progress });
            });
          }
        }
        for (const b of m.bombs) {
          if (!m.aborted && !b.resolved && t >= b.release && t < b.due)
            falling.push({ x: b.x, z: b.z, h: cap((b.due - t) / (b.due - b.release), 0, 1), heading });
          if (b.resolved && t >= b.due && t < b.due + BLAST_LIFE)
            blasts.push({ x: b.x, z: b.z, progress: (t - b.due) / BLAST_LIFE });
        }
      }
      // Only visible active events, and bounded accounting; no future target coordinates.
      return {
        time: t,
        planes,
        falling,
        blasts,
        ...(silks.length ? { silks } : {}),
        ...(playerDrop ? { playerDrop } : {}),
        ...(landedPlayer ? { landedPlayer } : {}),
        ...(jumpers ? { jumpers } : {}),
        budget: [0, 1].map(side =>
          support ? support.balance(side) : LIMIT - visible.filter(m => m.side === side).length
        ),
        ...(support ? { requested: visible.length > 0 } : {}),
        ...(strafe
          ? { strafeRounds: visible.reduce((n, m) => n + m.rounds.filter(r => r.resolved).length, 0) }
          : {}),
        impacts: visible.reduce((n, m) => n + m.bombs.filter(b => b.resolved).length, 0),
        aborted: visible.filter(m => m.aborted).length
      };
    }
    return {
      request,
      remaining(side) {
        sync();
        if (side !== 0 && side !== 1) return 0;
        return mirror
          ? mirror.budget[side]
          : support
            ? support.balance(side)
            : LIMIT - missions.filter(m => m.side === side).length;
      },
      // The worker mirror has only the public budget. A reservation consumes a slot until reset.
      requested: () =>
        current === epoch() &&
        (mirror ? (mirror.requested ?? mirror.budget.some(n => n < LIMIT)) : missions.length > 0),
      steerDrop,
      sync,
      result,
      step,
      abort,
      snapshot,
      mirror: v => {
        sync();
        mirror = v ? copy(v) : null;
      }
    };
  }
  return { create, fighterLine };
});
