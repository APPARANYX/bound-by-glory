/* BRAID tactics fire support — physical fire and smoke coverage gates. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/tactics.js'));
  else root.BraidTacticsFire = factory(root.BraidTacticsCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';

  var clamp = Core.clamp;
  var dist = Core.dist;

  var RUSH_PAUSE = 2; // s of silence from the base before a man up in a rush gets down (boundOnFire): about a bolt-action cycle
  /* A bound is covered by shots that physically left a weapon, not by a
     support task or fire intention. One second spans a rifle cycle and the
     squad's contact heartbeat without turning this into another lease.
     (w: another window, in s.) */
  function teamFiring(rt, sq, team, t, w) {
    var kids = rt.children[sq];
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      if (
        rt.i.alive[j] &&
        rt.i.team[j] === team &&
        rt.f.lastFiredAt[j] > 0 &&
        t - rt.f.lastFiredAt[j] <= (w || 1)
      )
        return true;
    }
    return false;
  }
  function segmentDistance(ax, az, bx, bz, px, pz) {
    var dx = bx - ax,
      dz = bz - az,
      l2 = dx * dx + dz * dz || 1,
      u = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
    return dist(ax + dx * u, az + dz * u, px, pz);
  }
  /* Smoke execution and lifetime belong to the world. The squad may treat a
     delivered cloud as protection only when that cloud intersects this bound. */
  function smokeCovers(rt, sq, t, ax, az, bx, bz) {
    var result = rt.smokeResults[sq];
    return !!(
      result &&
      result.status === 'landed' &&
      t >= result.readyAt &&
      t < result.expiresAt &&
      segmentDistance(ax, az, bx, bz, result.x, result.z) <= 8
    );
  }

  return {
    RUSH_PAUSE: RUSH_PAUSE,
    teamFiring: teamFiring,
    smokeCovers: smokeCovers
  };
});
