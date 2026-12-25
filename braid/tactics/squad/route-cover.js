(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidRouteCover = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.z);
  const hold = reason => ({ procedure: 'defendObserve', reason });

  // Squad-local veto before publication and on each recheck. No task writer.
  // proofAt is a local cover query with its actual sampled origin and threat.
  function stationaryCover(m, now, threat, proofAt) {
    if (!point(m) || m.moving !== false) return false;
    const p = proofAt(m.id, m.x, m.z, threat);
    return (
      p?.sheltered === true &&
      p.x === m.x &&
      p.z === m.z &&
      p.threat === threat &&
      Number.isFinite(p.t) &&
      p.t <= now &&
      now - p.t < 2
    );
  }

  function review(flags, local) {
    if (flags?.routeCover !== true) return undefined;
    const { now, threat, movers, support, proofAt, coveredLeg, phase } = local;
    if (!Number.isFinite(now) || threat == null || local.track !== true) return hold('lost-track');
    if (local.timeout === true || local.abort === true) return hold('abort');
    if (!Array.isArray(movers) || !movers.length || !Array.isArray(support) || !support.length)
      return hold('lost-element');
    const all = movers.concat(support);
    if (
      all.some(m => m?.id == null || !point(m) || m.available !== true) ||
      new Set(all.map(m => m.id)).size !== all.length
    )
      return hold('unavailable');
    if (typeof proofAt !== 'function' || !support.every(m => stationaryCover(m, now, threat, proofAt)))
      return hold('unsupported');
    if (phase === 'end') {
      if (!movers.every(m => stationaryCover(m, now, threat, proofAt))) return hold('bare-end');
      return { procedure: 'covered-end' };
    }
    if (!['start', 'moving'].includes(phase) || typeof coveredLeg !== 'function') return hold('unverified');
    // Each proposal comes from squad tactics. Check the whole remaining leg,
    // including the origin. Do not substitute a team anchor for a missing spot.
    for (let i = 0; i < movers.length; i++) {
      const m = movers[i],
        d = m.destination;
      if (!point(d)) return hold('no-cover');
      for (let j = 0; j < i; j++) {
        const other = movers[j].destination;
        if (Math.hypot(d.x - other.x, d.z - other.z) < 2.5) return hold('crowded');
      }
      const leg = coveredLeg(m.id, m.x, m.z, d.x, d.z, threat);
      if (leg?.complete !== true || leg.supported !== true || leg.coveredEnd !== true)
        return hold('no-cover');
    }
    return { procedure: 'supported-bound' };
  }
  return Object.freeze({ review });
});
