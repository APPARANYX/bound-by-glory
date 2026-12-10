/* Read-only render poses between fixed simulation ticks. No render clock feeds AI. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidPresentation = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function angle(a, b, t) {
    return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  }
  function pose(body, alpha) {
    var p = body.previous || body;
    var t = Math.max(0, Math.min(1, alpha));
    var out = Object.assign({}, body);
    out.x = p.x + (body.x - p.x) * t;
    out.z = p.z + (body.z - p.z) * t;
    out.heading = angle(p.heading, body.heading, t);
    out.aimHeading = angle(
      p.aimHeading == null ? p.heading : p.aimHeading,
      body.aimHeading == null ? body.heading : body.aimHeading,
      t
    );
    out.travel = (p.travel || 0) + ((body.travel || 0) - (p.travel || 0)) * t;
    return out;
  }
  return { pose: pose, angle: angle };
});
