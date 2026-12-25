(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidTerrainIntel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* Read-only G3 assessment. One scoped approach from the issued brief and the
   * received terrain reports for it. A traversal covers the whole approach,
   * including both endpoints. A closure may be anywhere along it. Reports
   * carry original source and observation IDs through every relay. Supply
   * the last unresolved closure even after it ages out. No world or orders. */
  const AGE = 30;
  const fields = ['side', 'axis', 'approach', 'direction', 'mobility'];
  const valid = x => typeof x === 'string' && x.trim().length > 0;
  const seconds = n => (Number.isFinite(n) && n >= 0 ? n : null);

  function assess(options, now, scope, reports) {
    if (options?.terrainIntel !== true) return undefined;
    const unknown = {
      access: 'unknown',
      cover: null,
      exposedSeconds: null,
      travelSeconds: null,
      observedAt: null
    };
    if (
      seconds(now) === null ||
      !fields.every(k => valid(scope?.[k])) ||
      !['foot', 'truck', 'armor'].includes(scope.mobility)
    )
      return unknown;

    let closed = -1,
      open = -1,
      facts = null,
      disputed = false;
    const seen = new Map();
    for (const r of Array.isArray(reports) ? reports : []) {
      if (
        !r ||
        !fields.every(k => r[k] === scope[k]) ||
        !valid(r.source) ||
        !valid(r.observation) ||
        seconds(r.observedAt) === null ||
        !Number.isFinite(r.receivedAt) ||
        r.observedAt > r.receivedAt ||
        r.receivedAt > now
      )
        continue;
      const blocked = r.kind === 'blocked';
      if (!blocked && (r.kind !== 'traversed' || r.complete !== true)) continue;
      const travel = seconds(r.travelSeconds),
        exposure = seconds(r.exposedSeconds);
      const summary = blocked
        ? null
        : {
            cover: ['none', 'partial', 'continuous'].includes(r.cover) ? r.cover : null,
            exposedSeconds: travel !== null && exposure > travel ? null : exposure,
            travelSeconds: travel
          };
      const key = JSON.stringify([r.source, r.observation]);
      const value = JSON.stringify([r.observedAt, summary]);
      if (seen.has(key)) {
        if (seen.get(key) !== value) return unknown;
        continue;
      }
      seen.set(key, value);
      if (blocked) {
        closed = Math.max(closed, r.observedAt);
        continue;
      }
      if (r.observedAt > open) {
        open = r.observedAt;
        facts = summary;
        disputed = false;
      } else if (r.observedAt === open && JSON.stringify(facts) !== JSON.stringify(summary)) disputed = true;
    }
    // A dated complete traversal supersedes an older closure for this class.
    // Concurrent contradictory evidence cannot certify passage.
    if (closed > open) return { ...unknown, access: 'blocked', observedAt: closed };
    if (open <= closed || disputed || now - open > AGE) return unknown;
    return { ...facts, access: 'reported-passable', observedAt: open };
  }
  return Object.freeze({ assess });
});
