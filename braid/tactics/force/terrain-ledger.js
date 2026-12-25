(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./terrain-intel.js'));
  else root.BraidTerrainLedger = factory(root.BraidTerrainIntel);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (intel) {
  'use strict';
  // The arbiter supplies the current epoch's delivered sitrep and up to
  // three preselected issued-map approaches per axis/class/direction.
  // No retained reports: rebuilding from L.last after reset clears the view.
  function view(flags, ledger, now, input) {
    if (flags?.terrainIntel !== true || flags.axisLedger !== true) return ledger;
    const { side, axis, direction, mobility, position, approaches } = input;
    if (!Object.hasOwn(ledger.last, axis)) return ledger;
    if (!Array.isArray(approaches) || approaches.length > 3)
      throw RangeError('expected up to three approaches');
    const terrain = approaches.map(({ approach, origin, reports }) => {
      const scope = { side, axis, direction, mobility, approach };
      const { assessment, reason } = intel.explain(flags, now, scope, reports);
      // Access from a reported origin is distinct from passage on the approach.
      // Being outside the origin does not establish a blocked route.
      const fresh =
        Number.isFinite(now) &&
        Number.isFinite(position?.receivedAt) &&
        position.receivedAt <= now &&
        position.side === side &&
        Number.isFinite(position.observedAt) &&
        position.observedAt >= 0 &&
        position.observedAt <= position.receivedAt &&
        now - position.observedAt <= 30 &&
        Number.isFinite(position.x) &&
        Number.isFinite(position.z);
      const located =
        fresh &&
        Number.isFinite(origin?.x) &&
        Number.isFinite(origin.z) &&
        Number.isFinite(origin.radius) &&
        origin.radius >= 0 &&
        Math.hypot(position.x - origin.x, position.z - origin.z) <= origin.radius;
      return {
        ...scope,
        assessment,
        reason,
        originAge: fresh ? now - position.observedAt : null,
        fromReportedPosition: located ? assessment.access : 'unknown'
      };
    });
    // Overlay exactly one existing axis. Never pass the overlay back as source.
    return { ...ledger, last: { ...ledger.last, [axis]: { ...ledger.last[axis], terrain } } };
  }
  return Object.freeze({ view });
});
