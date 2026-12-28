// BRAID air support: finite, world-owned missions. No AI orders, targeting,
// RNG, renderer callbacks, or autonomous contact queries. All times are game seconds.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAirSupport = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const BLAST_LIFE = 3.6,
    LIMIT = 1;
  const copy = v => JSON.parse(JSON.stringify(v));
  const cap = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = t => +t.toFixed(6);
  function create({
    size,
    epoch,
    clock,
    ended,
    forceSide,
    impact,
    cue,
    bombing = true,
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
      const previous = missions.find(m => m.side === side && m.id === req.id);
      if (previous)
        return previous.receipt.kind === req.kind && previous.x === req.x && previous.z === req.z
          ? copy(previous.receipt)
          : null;
      if (missions.filter(m => m.side === side).length >= LIMIT) return null;
      const now = clock();
      if (!Number.isFinite(now) || now < 0) return null;
      const launch = round(now + 2),
        exit = round(now + 12);
      const dir = side === 0 ? 1 : -1;
      // Authored game effect pattern; not a target search. Clamp near the map edges.
      const fighter = req.kind === 'strafe';
      const center = fighter ? cap(req.x, 20, size - 20) : cap(req.x, 12, size - 12);
      const drop = req.kind === 'drop' ? reserveDrop(side) : null;
      if (req.kind === 'drop' && !drop) return null;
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
      const rounds = [];
      if (fighter)
        for (const offset of [-16, 0, 16])
          for (const [i, lane] of [-0.8, 0.4, 0, -0.4, 0.8].entries()) {
            const dx = offset + (i - 2) * 2;
            rounds.push({
              due: round(now + 5.6 + dx / 20),
              first: i === 0,
              x: center + dir * dx,
              z: cap(req.z + lane, 0, size),
              resolved: false
            });
          }
      const receipt = { id: req.id, kind: req.kind, epoch: current, accepted: true, launch, end: exit };
      missions.push({
        id: req.id,
        side,
        x: req.x,
        z: req.z,
        center,
        launch,
        exit,
        dir,
        bombs,
        drop,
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
    // A shared cue per formation keeps simultaneous canopies from stacking.
    // Never replay events that a time jump, cancellation or reset skipped.
    function once(m, key, at, x, now) {
      if (!cue || m[key] || now < at || now - at > 0.4) return;
      m[key] = true;
      cue(key, x, m.z, m.side);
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
        // Emit only on the first active tick. A skipped flight never plays on catch-up.
        if (cue && m.receipt.kind === 'bomb' && !m.passSent && now >= m.launch && now < m.exit) {
          m.passSent = true;
          cue('bomberPass', flightX(m, now), m.z, m.side);
        }
        if (m.rounds.length && cue && now >= m.launch && now < m.exit) {
          const x = flightX(m, now) - m.dir * 20;
          once(m, 'fighterPass', m.launch, x, now);
          once(m, 'dive', round(m.launch + 1.6), x, now);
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
          if (cue && b.first && now - b.due <= 0.4) cue('strafing', b.x - m.dir * 20, m.z, m.side);
          strafe(b.x, b.z, m.side, m.dir);
        } else impact(b.x, b.z, m.side);
      }
      for (const m of missions) {
        if (m.terminal || now < m.launch) continue;
        // Choose one complete formation before release. Recheck the same points at
        // touchdown or cancel atomically. No body, capture, or order while in flight.
        if (m.drop && !m.points) {
          m.points = m.drop.sites(m.center, m.z, m.dir);
          if (!m.points) {
            cancel(m);
            continue;
          }
        }
        if (now < m.exit) {
          if (m.drop && cue) {
            once(m, 'transportPass', m.launch, flightX(m, now), now);
            once(m, 'canopyOpen', round(m.launch + 3.2), m.center, now);
            once(m, 'canopyCloth', round(m.launch + 4), m.center, now);
          }
          continue;
        }
        if (m.drop && !m.drop.land(m.points)) {
          cancel(m);
          continue;
        }
        m.terminal = { id: m.id, epoch: current, status: 'completed', time: m.exit };
        if (m.drop) once(m, 'touchdown', m.exit, m.center, now);
      }
    }
    function flightX(m, t) {
      return m.center + m.dir * (t - m.launch - 3.6) * 20;
    }
    // Timed art only. All passengers finish the touchdown clip together at activation.
    function passengers(m, t, heading, out) {
      const touch = round(m.exit - 0.6);
      m.points.forEach(([x, z], i) => {
        const release = round(m.launch + 2.8 + 0.4 * (i % 4) + 0.1 * Math.floor(i / 4));
        if (t < release) return;
        const age = round(t - release),
          settled = t >= touch;
        const phase = settled ? 'touchdown' : age < 0.4 ? 'exit' : age < 1.2 ? 'deploy' : 'descent';
        const progress = settled
          ? (t - touch) / 0.6
          : age < 0.4
            ? age / 0.4
            : age < 1.2
              ? (age - 0.4) / 0.8
              : (age - 1.2) % 1;
        const h = cap((touch - t) / (touch - release - 1.2), 0, 1);
        const drift = Math.max(0, 1 - age / 3);
        out.push({
          side: m.side,
          x: x + (flightX(m, release) - m.dir * 5 - x) * drift,
          // Both transports have a visible side exit three art units off centre.
          // Fade the door offset into the assigned landing as the canopy deploys.
          z: z + (m.z - 3 * m.dir - z) * drift,
          heading,
          phase,
          progress,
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
        blasts = [];
      for (const m of visible) {
        const heading = (m.dir * Math.PI) / 2;
        // Fictional visual movement only. No aircraft collision/ground unit.
        if (!m.aborted && t >= m.launch && t < m.exit) {
          const fighter = m.receipt.kind === 'strafe';
          planes.push({
            side: m.side,
            ...(m.receipt.kind !== 'bomb' ? { kind: m.receipt.kind } : {}),
            x: flightX(m, t) - (fighter ? m.dir * 20 : 0),
            z: m.z,
            heading,
            altitude: fighter ? 0.5 : 1,
            alpha: Math.min(1, (t - m.launch) * 2, (m.exit - t) * 2)
          });
          if (m.points) passengers(m, t, heading, jumpers);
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
        ...(jumpers ? { jumpers } : {}),
        budget: [0, 1].map(side => LIMIT - visible.filter(m => m.side === side).length),
        ...(strafe
          ? { strafeRounds: visible.reduce((n, m) => n + m.rounds.filter(r => r.resolved).length, 0) }
          : {}),
        impacts: visible.reduce((n, m) => n + m.bombs.filter(b => b.resolved).length, 0),
        aborted: visible.filter(m => m.aborted).length
      };
    }
    return {
      request,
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
  return { create };
});
