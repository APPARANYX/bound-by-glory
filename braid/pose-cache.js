// Only request a ground-cache slot after the last visible fall frame.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.BraidPoseCache = factory;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (bk, who, now, atlas, smooth, bakeSlot) {
  'use strict';
  if (now - (who.diedAt || 0) < 3 || bk.budget <= 0) return false;
  if (atlas && atlas.on) {
    if (!atlas.ready()) return false;
    // A fall can be longer than the map cache's minimum age. Only stamp its
    // settled pose and shadow into the ground, never a mid-fall frame.
    var fall = smooth && atlas.corpse(who, now);
    if (fall && fall.p < 1) return false;
  }
  return bakeSlot(bk, bk.dead, who.x, who.z);
});
