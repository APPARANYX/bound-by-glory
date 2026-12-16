// Hand-built Lab maps. No simulation state or URL reads.
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./terrain.js'), require('./watercourse.js'));
  else root.BraidLandscapes = factory(root.BraidTerrain, root.BraidWatercourse);
})(globalThis, function (Terrain, watercourse) {
  'use strict';
  return function landscape(kind) {
    if (!['crossing', 'landing', 'station'].includes(kind)) return null;
    const city = kind === 'station', sea = kind === 'landing';
    const features = [], roads = [], litter = [], smoke = [];
    const water = watercourse(kind);
    const lanes = [120, 250, 380];
    function block(skin, x, z, w, d, h, a = 0) {
      features.push({ type: 'cwall', x, z, hw: w / 2, hd: d / 2, a, h, skin });
    }
    function house(x, z, w, d, damaged) {
      const parts = Terrain.building({ x, z, w, d, a: 0 });
      if (damaged) parts.find(f => f.type === 'building').ruin = true;
      features.push(...parts);
    }
    function decal(sprite, x, z, size, a = 0) {
      litter.push({ sprite, x, z, size, a });
    }
    function wreck(x, z, a) {
      block(8, x, z, 2.6, 6, 1.7, a);
      smoke.push([x, z]);
      decal(0, x + 2.5, z + 1, 0.42);
      decal(3, x + 3, z - 2, 1.9);
      decal(1, x - 2.6, z + 1, 1.2);
    }
    function grove(x, z) {
      for (let i = 0; i < 4; i++) {
        features.push({ type: 'hedge', x: x + i * 6, z: z + 2 * Math.sin(i * 2), h: i === 1 ? 2 : 6, r: i === 1 ? 2 : 3.5 });
      }
      decal(4, x - 2, z - 5, 1.4);
      decal(5, x + 6, z - 7, 7, 0.36);
      for (let i = 0; i < 34; i++)
        decal(i % 4 ? 6 : 7, x - 4 + i * 0.82, z - 3 + Math.sin(2.75 * i) * 2, 1.3 + 0.6 * Math.cos(i), i);
    }
    for (const x of lanes) {
      roads.push({ pts: [[x, sea ? 60 : 15], [x, 485]], w: city ? 10 : 6 });
      for (const z of city ? [102, 164, 334, 397] : sea ? [100, 159, 237, 324] : [110, 185, 307, 390]) {
        grove(x - 48, z);
        house(x + 26, z, city ? 29 : 17, city ? 20 : 12, z === 164 || z === 159);
        features.push({ type: 'crater', x: x - 10, z: z + 6, r: 3, depth: 0.7 });
      }
      if (city) {
        for (const z of [210, 290]) {
          house(x - 27, z, 27, 18, z === 210);
          house(x + 24, z, 22, 18, false);
        }
        block(11, x - 16, 227, 7, 6, 0.9);
        block(10, x + 3, 264, 2.1, 4.7, 1.25, 0.31);
        wreck(x - 9, 247, 1.18);
      } else {
        wreck(x - 8, sea ? 61 : 231, 0.51);
        block(9, x + 8, sea ? 57 : 271, 3, 3, 1, -0.5);
        block(2, x + 8, sea ? 53 : 267, 2.2, 2, 1);
        if (sea) grove(x + 8, 78);
        else grove(x + 13, 275);
      }
    }
    if (city) {
      for (const z of [137, 250, 365]) roads.push({ pts: [[15, z], [485, z]], w: 10 });
      // The train straddles the central street. Platforms are walkable.
      block(12, 192, 277, 3.6, 12, 4);
      for (let i = 0; i < 3; i++) block(13, 192, 264 - i * 13, 3.5, 12.6, 3.5);
      house(212, 267, 18, 19, false);
      house(212, 232, 18, 17, false);
      features.push({ type: 'wall', x: 250, z: 250, r: 3.8, h: 1.05, skin: 14 });
      block(9, 238, 257, 3, 3, 1, 0.32);
      block(2, 202, 254, 2.2, 2, 1);
      smoke.push([192, 281]);
    }
    return {
      size: 500, roads, features, watercourse: water, scenery: { city, litter, smoke },
      spawn: { usZ: sea ? 28 : 54, geZ: sea ? 298 : 446, hqUsZ: sea ? 13 : 24, hqGeZ: sea ? 320 : 476, spacing: 130 },
      objectives: lanes.map((x, i) => ({
        id: 'ABC'[i], x, z: sea ? 141 : city ? 240 : water.bridges[i].z, r: 24
      }))
    };
  };
});
