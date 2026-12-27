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
  function create({ size, epoch, clock, ended, forceSide, impact, cue }) {
    let current = epoch(),
      missions = [],
      mirror = null;
    function sync() {
      if (current === epoch()) return;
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
        req.kind !== 'bomb' ||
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
      if (previous) return previous.x === req.x && previous.z === req.z ? copy(previous.receipt) : null;
      if (missions.filter(m => m.side === side).length >= LIMIT) return null;
      const now = clock();
      if (!Number.isFinite(now) || now < 0) return null;
      const launch = round(now + 2),
        exit = round(now + 12);
      const dir = side === 0 ? 1 : -1;
      // Authored game effect pattern; not a target search. Clamp near the map edges.
      const center = cap(req.x, 12, size - 12);
      const bombs = [-12, 0, 12].map((offset, i) => ({
        x: center + dir * offset,
        z: req.z,
        release: round(now + 5 + i * 0.6),
        due: round(now + 7 + i * 0.6),
        resolved: false
      }));
      const receipt = { id: req.id, kind: 'bomb', epoch: current, accepted: true, launch, end: exit };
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
    function abort() {
      sync();
      for (const m of missions) {
        if (m.terminal) continue;
        m.aborted = true;
        m.terminal = { id: m.id, epoch: current, status: 'aborted', time: clock() };
      }
    }
    const flightX = (m, t) => m.center + m.dir * (t - m.launch - 3.6) * 20;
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
        if (cue && !m.passSent && now >= m.launch && now < m.exit) {
          m.passSent = true;
          cue('bomberPass', flightX(m, now), m.z, m.side);
        }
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
        impact(b.x, b.z, m.side);
      }
      for (const m of missions)
        if (!m.terminal && now >= m.exit)
          m.terminal = { id: m.id, epoch: current, status: 'completed', time: m.exit };
    }
    function snapshot() {
      sync();
      if (mirror) return copy(mirror);
      const t = clock(),
        planes = [],
        falling = [],
        blasts = [];
      for (const m of missions) {
        const heading = (m.dir * Math.PI) / 2;
        // Fictional visual movement only. No aircraft collision/ground unit.
        if (!m.aborted && t >= m.launch && t < m.exit) {
          planes.push({
            side: m.side,
            x: flightX(m, t),
            z: m.z,
            heading,
            altitude: 1,
            alpha: Math.min(1, (t - m.launch) * 2, (m.exit - t) * 2)
          });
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
        budget: [0, 1].map(side => LIMIT - missions.filter(m => m.side === side).length),
        impacts: missions.reduce((n, m) => n + m.bombs.filter(b => b.resolved).length, 0),
        aborted: missions.filter(m => m.aborted).length
      };
    }
    return {
      request,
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
