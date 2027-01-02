// Metres, north positive. Shared by the terrain queries and the overhead renderer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.BraidWatercourse = factory;
})(globalThis, function watercourse(kind, lanes, shift) {
  'use strict';
  shift = shift || 0;
  var sea = kind === 'landing' || kind === 'port';
  var piers =
    kind === 'port'
      ? [221, 273].map(function (x) {
          return { x: x + shift, hw: 2.8, start: 14, end: 70 };
        })
      : [];
  const canal = kind === 'polders';
  if (!sea && !canal && kind !== 'crossing') return null;
  function centre(x) {
    return canal ? 250 : 250 + 6 * Math.sin((x - 250) / 31) + 2 * Math.sin((x - 250) / 11);
  }
  function north(x) {
    return sea
      ? 49 + 3.4 * Math.sin(x / 19) + 1.1 * Math.sin(x / 4) + 0.28 * Math.cos(2 * x)
      : canal
        ? 257
        : centre(x) + 6 + 0.86 * Math.cos(x / 6) + 0.19 * Math.sin(2 * x);
  }
  function south(x) {
    return canal ? 243 : centre(x) - 6 + 0.82 * Math.sin(x / 8) + 0.2 * Math.cos(1.8 * x);
  }
  var bridges = sea
    ? []
    : (lanes || [120, 250, 380]).map(function (x) {
        return { x: x, z: centre(x), hw: 4, hd: 11 };
      });
  function surface(x, z) {
    if (sea) {
      if (z < 10) return 'deep';
      for (var k = 0; k < piers.length; k++) {
        var p = piers[k];
        if (Math.abs(x - p.x) <= p.hw && z >= p.start && z <= p.end) return 'deck';
      }
      if (z <= north(x)) return 'surf';
      return z < north(x) + 21 ? 'sand' : 'land';
    }
    if (z < 230 || z > 270) return 'land';
    for (var i = 0; i < bridges.length; i++) {
      var b = bridges[i];
      if (Math.abs(x - b.x) <= b.hw && Math.abs(z - b.z) <= b.hd) return 'deck';
    }
    return z >= south(x) && z <= north(x) ? 'ford' : 'land';
  }
  return {
    piers: piers,
    sea: sea,
    bridges: bridges,
    north: north,
    south: south,
    surface: surface,
    deepEdge: sea ? 10 : 0
  };
});
