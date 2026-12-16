// Seeded Lab maps. No simulation state or URL reads.
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./terrain.js'), require('./watercourse.js'));
  else root.BraidLandscapes = factory(root.BraidTerrain, root.BraidWatercourse);
})(globalThis, function (Terrain, watercourse) {
  'use strict';
  return function landscape(kind, seed = 7) {
    const forest = kind === 'ardennes', dutch = kind === 'polders';
    const hills = kind === 'tuscany', desert = kind === 'desert';
    const regional = forest || dutch || hills || desert;
    if (!regional && !['crossing', 'landing', 'station', 'port'].includes(kind)) return null;
    // Layout stream stays independent of the battle and presentation streams.
    let state = (seed ^ 0xa67f35d1) >>> 0;
    function jitter(range) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.round((state / 2147483648 - 1) * range);
    }
    jitter(1); jitter(1);
    const reference = !regional && seed === 7;
    const port = kind === 'port', city = kind === 'station', sea = kind === 'landing' || port;
    const dx = port && !reference ? jitter(26) : 0;
    const dz = city && !reference ? jitter(21) : 0;
    const posts = port ? [198, 216, 234, 252, 270, 288, 306].map(x => x + dx) : [];
    const features = [], roads = [], litter = [], smoke = [];
    const lanes = [120, 250, 380].map(x => city || reference ? x : x + (port && x === 250 ? dx : jitter(port ? 6 : regional ? 8 : 18)));
    const water = watercourse(kind, lanes, dx);
    function block(skin, x, z, w, d, h, a = 0) {
      features.push({ type: 'cwall', x, z: z + dz, hw: w / 2, hd: d / 2, a, h, skin });
    }
    function house(x, z, w, d, damaged, roof) {
      const parts = Terrain.building({ x, z: z + dz, w, d, a: 0, doors: ['front', 'back'] });
      if (roof) parts.find(f => f.type === 'building').roofSkin = roof;
      if (damaged) parts.find(f => f.type === 'building').ruin = true;
      features.push(...parts);
      return parts.find(f => f.type === 'building');
    }
    function decal(sprite, x, z, size, a = 0) {
      litter.push({ sprite, x, z: z + dz, size, a });
    }
    function wreck(x, z, a) {
      block(8, x, z, 2.6, 6, 1.7, a);
      smoke.push([x, z + dz]);
      decal(0, x + 2.5, z + 1, 0.42);
      decal(3, x + 3, z - 2, 1.9);
      decal(1, x - 2.6, z + 1, 1.2);
    }
    function grove(x, z) {
      for (let i = 0; i < 4; i++) {
        features.push({ type: 'hedge', x: x + i * 6, z: z + dz + 2 * Math.sin(i * 2), h: i === 1 ? 2 : 6, r: i === 1 ? 2 : 3.5 });
      }
      decal(4, x - 2, z - 5, 1.4);
      decal(5, x + 6, z - 7, 7, 0.36);
      for (let i = 0; i < 34; i++)
        decal(i % 4 ? 6 : 7, x - 4 + i * 0.82, z - 3 + Math.sin(2.75 * i) * 2, 1.3 + 0.6 * Math.cos(i), i);
    }
    // Reserve a corridor through every parcel and both deployment strips.
    // Landmark parcels move with the road, including their walls and doors.
    if (regional) {
      const landmarks = [];
      for (const x of lanes) {
        const bend = jitter(forest ? 6 : 12);
        const row = 245 + jitter(22);
        const side = jitter(10) < 0 ? -1 : 1;
        roads.push({ region: kind, pts: [[x, 15], [x + bend, 137], [x, 224], [x, 276],
          [x - bend, 363], [x, 485]], w: desert ? 4 : 6 });
        function crown(cx, cz, rock = false) {
          const r = (rock ? 3 : forest ? 4 : 2.8) + jitter(6) / 10;
          features.push({ type: rock ? 'wall' : 'hedge', x: cx, z: cz, r,
            h: rock ? 2 : forest ? 9 : 5, regional: rock ? 7 : forest ? 0 : desert ? 2 : 8 });
        }
        function home(cx, cz) {
          const b = house(cx, cz, 15 + jitter(2), 12 + jitter(2), false);
          if (desert || hills) b.regional = desert ? 5 : 4;
          return b;
        }
        if (dutch) {
          const mx = x + side * 21;
          features.push({ type: 'wall', x: mx, z: 270, r: 6, h: 10, regional: 3 });
          landmarks.push([mx, 270]);
          home(x - side * 23, 226);
        } else {
          const hx = x + side * 26;
          home(hx, row);
          landmarks.push([hx, row]);
          if (hills) {
            for (const step of [-1, 1]) home(hx + step * (4+jitter(3)), row + step * 22);
            for (const offset of [-21, 0, 21]) home(x - side * (29+jitter(4)), row + offset+jitter(2));
          }
        }
        // Plant irregular clumps between dwellings, clear of their through paths.
        for (const sign of [-1, 1]) {
          if (hills || desert || dutch) {
            const cz = dutch ? 273 : row;
            if (!dutch || sign !== side) {
              for (const d of [-8,-2,5,12]) crown(x + sign*(12+jitter(2)), cz+d+jitter(1));
            }
          }
          if (forest) {
            for (let i=0;i<58;i++) {
              const cx = x + sign*(31+jitter(11)), cz = 96 + i*5 + jitter(2);
              if ([107,167,333,393].some(z => Math.abs(z-cz)<22) || Math.abs(row-cz)<15) continue;
              crown(cx,cz);
            }
          }
          for (const z of [107, 167, 333, 393]) {
            const cx = x + sign * (30 + jitter(4)), cz = z + jitter(9);
            if (hills || jitter(9) > (forest ? 6 : 2)) home(cx, cz);
            else crown(cx, cz, desert && jitter(3) >= 0);
          }
          for (let j = 0; j < 32; j++) {
            const z = 90 + j * 10 + jitter(2);
            if (!forest && (jitter(10) < 1 || (dutch && Math.abs(z - 250) < 13))) continue;
            crown(x + sign * (48 + jitter(3)), z, desert && jitter(8) > -3);
            if (forest && jitter(8)>-6) crown(x + sign * (13 + jitter(3)), z+jitter(3));
          }
        }
      }
      const houses = features.filter(f => f.type === 'building');
      const clear = features.filter(f => f.r == null || !houses.some(b =>
        Math.abs(b.x-f.x) < b.hw + f.r + 1 && Math.abs(b.z-f.z) < b.hd + f.r + 3.2));
      return {
        size: 500, roads, features: clear, watercourse: water, scenery: { region: kind, landmarks, litter, smoke },
        spawn: { usZ: 54, geZ: 446, hqUsZ: 24, hqGeZ: 476, spacing: 130 },
        objectives: lanes.map((x, i) => ({ id: 'ABC'[i], x, z: dutch ? 250 : landmarks[i][1], r: 24 }))
      };
    }
    for (const x of lanes) {
      roads.push({ pts: [[x, sea ? 60 : 15], [x, 485]], w: city ? 10 : 6 });
      for (const z of port && x === 250 + dx ? [237, 324] : city ? [102, 164, 334, 397] : sea ? [100, 159, 237, 324] : [110, 185, 307, 390]) {
        grove(x - 48, z);
        house(x + 26 + (reference || city || port ? 0 : jitter(3)), z, city ? 29 : 17, city ? 20 : 12, z === 164 || z === 159);
        features.push({ type: 'crater', x: x - 10, z: z + dz + 6, r: 3, depth: 0.7 });
      }
      if (port && x === 250 + dx) continue;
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
      for (const z of [137, 250, 365]) roads.push({ pts: [[15, z + dz], [485, z + dz]], w: 10 });
      // The train straddles the central street. Platforms are walkable.
      block(12, 192, 277, 3.6, 12, 4);
      for (let i = 0; i < 3; i++) block(13, 192, 264 - i * 13, 3.5, 12.6, 3.5);
      house(212, 267, 18, 19, false);
      house(212, 232, 18, 17, false);
      features.push({ type: 'wall', x: 250, z: 250 + dz, r: 3.8, h: 1.05, skin: 14 });
      block(9, 238, 257, 3, 3, 1, 0.32);
      block(2, 202, 254, 2.2, 2, 1);
      smoke.push([192, 281 + dz]);
      // Two facing rows on the east shopping street, with alleys and rear courts.
      const signs = ['BOULANGERIE', 'ÉPICERIE', 'CAFÉ DU MARCHÉ', 'LIBRAIRIE', 'PHARMACIE',
        'HÔTEL DU NORD', 'BOUCHERIE', 'MERCERIE', 'POSTES', 'LE PETIT JOURNAL'];
      for (let i = 0; i < signs.length; i++) {
        const side = i < 5 ? 1 : -1;
        const b = house(274 + 17 * (i % 5), 250 + side * 16, 14, 13 + i % 3, false);
        Object.assign(b, { shop: signs[i], shopSide: side, shopColor: i % 4, blockRoof: i % 2 });
      }
      for (const z of [210, 290]) {
        house(298, z, 17, 19, false).blockRoof = 0;
        house(320, z, 18, 17, false).blockRoof = 1;
      }
      // Mill yard west of the railway. Smoke origins match both flues in the roof tile.
      roads.push({ pts: [[57, 184 + dz], [57, 316 + dz]], w: 8 });
      for (const z of [209, 233, 268, 292]) {
        house(35, z, 26, 18, false).blockRoof = 2;
        const mill = house(70, z, 13, 18, false);
        mill.blockRoof = z === 233 || z === 268 ? 3 : 2;
        if (mill.blockRoof === 3) smoke.push([69, z + dz + 6.9], [69, z + dz - 2.3]);
      }
    }
    if (port) {
      roads.push({ pts: [[85, 86], [405, 86]], w: 6 }, { pts: [[187 + dx, 129], [329 + dx, 129]], w: 5 });
      for (const pier of water.piers) {
        block(18, pier.x - 6, 31, 4.9, 12, 2.4, -0.06);
        block(19, pier.x + 5, 39, 2.3, 5.3, 0.66, 0.17);
        block(21, pier.x + 5, 61, 3, 2.6, 1.2);
      }
      features.push({ type: 'wall', x: 238 + dx, z: 48, r: 5, h: 8, skin: 17 });
      for (const x of [222 + dx, 231 + dx, 254 + dx, 281 + dx]) {
        features.push({ type: 'hedge', x, z: 119, h: 5.8, r: 2.7 });
        for (let i = 0; i < 14; i++) decal(i % 4 ? 6 : 7, x + Math.sin(i) * 3, 116 + Math.cos(2 * i), 1.5, i);
      }
      for (const x of [226 + dx, 232 + dx]) block(26, x, 104, 5.8, 0.6, 1);
      // The long nave and short transept share a single roof image.
      house(242 + dx, 112, 12, 25, false, 16);
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 4; col++) decal(22, 225 + dx + 2.6 * col, 108 + row * 3.4, 2.15);
      Object.assign(house(264 + dx, 105, 17, 10, false), {
        shop: 'CAFÉ DU PORT', shopSide: 1, shopColor: 1
      });
      block(29, 260 + dx, 95, 2.6, 2.6, 1.5);
      block(29, 266 + dx, 95, 2.6, 2.6, 1.5);
      block(31, 275 + dx, 92, 2.2, 4.4, 1.9, -0.14);
      house(294 + dx, 101, 19, 14, false, 30);
      smoke.push([297 + dx, 105]);
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 4; j++) {
          features.push({ type: 'hedge', x: 265 + dx + i * 6, z: 137 + j * 5, r: 2, h: 4, skin: 23 });
        }
        block(26, 264 + dx + i * 6, 133, 5.9, 0.65, 1.1);
        if (i % 2 === 0) block(24, 219 + dx + i * 4, 139, 4, 4, 2);
      }
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) block(25, 301 + dx + i * 4, 136 + j * 5, 2.1, 4.8, 1.4);
      for (const x of posts) features.push({ type: 'wall', x, z: 82, r: 0.32, h: 5, skin: 27 });
    }
    return {
      size: 500, roads, features, watercourse: water, scenery: { city, litter, smoke, port, posts, dx, dz },
      spawn: { usZ: sea ? 28 : 54, geZ: sea ? 298 : 446, hqUsZ: sea ? 13 : 24, hqGeZ: sea ? 320 : 476, spacing: 130 },
      objectives: lanes.map((x, i) => ({
        id: 'ABC'[i], x, z: sea ? 141 : city ? 240 + dz : water.bridges[i].z, r: 24
      }))
    };
  };
});
