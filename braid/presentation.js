/* Read-only render poses between fixed simulation ticks. No render clock feeds AI. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidPresentation = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function angle(a, b, t) {
    return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  }
  /* `out` is an optional adapter-owned scratch object. The Lab omits it and keeps the original fresh-copy
     contract. A scratch user passes `clean` on the first sample of a tick, removing body fields that disappeared;
     the fixed pose fields and the only consumer-added fields are reset on every sample. */
  function pose(body, alpha, out, clean) {
    var p = body.previous || body;
    var t = Math.max(0, Math.min(1, alpha));
    if (out) {
      if (clean) for (var key in out) if (!Object.prototype.hasOwnProperty.call(body, key)) delete out[key];
      // holeLook is the only pose consumer that adds fields. Clear them between samples; Object.assign restores
      // either one when it belongs to the authoritative body itself.
      delete out.inTrench;
      delete out.climb;
      Object.assign(out, body);
    } else out = Object.assign({}, body);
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
