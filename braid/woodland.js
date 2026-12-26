// Woodland dressing is local to the Lab. Positions come from tree coordinates,
// never the battle RNG. Nothing here is a terrain feature or a collision shape.
(function (root) {
  'use strict';
  // 720 px sheet. Trim neighbouring fronds at cell boundaries.
  const frames = [
    [4, 4, 223, 233],
    [240, 4, 230, 228],
    [479, 2, 239, 239],
    [0, 282, 237, 134],
    [242, 238, 236, 239],
    [482, 279, 236, 144],
    [6, 481, 229, 235],
    [241, 480, 231, 236],
    [478, 481, 238, 237]
  ];
  const cell = (x, z) => Math.floor(x / 16) * 65536 + Math.floor(z / 16);
  const hash = n => {
    const a = Math.sin(n * 73.59 + 9.7) * 41938.91;
    return a - Math.floor(a);
  };
  function plan(map) {
    const trees = map.features.filter(f => f.type === 'hedge' && f.h >= 4 && f.r > 0);
    const density = new Map(),
      groups = new Map();
    for (const f of trees) {
      const k = cell(f.x, f.z);
      density.set(k, (density.get(k) || 0) + 1);
    }
    for (const f of trees) {
      const k = cell(f.x, f.z);
      let neighbours = 0;
      for (const i of [-65536, 0, 65536])
        for (const j of [-1, 0, 1]) neighbours += density.get(k + i + j) || 0;
      const count = Math.min(16, 3 + neighbours);
      for (let i = 0; i < count; i++) {
        const n = f.x * 19.2 + f.z * 87.7 + i * 11.1;
        const a = hash(n) * Math.PI * 2;
        const r = f.r + 0.6 + hash(n + 1) * 3.8;
        const x = f.x + Math.cos(a) * r,
          z = f.z + Math.sin(a) * r;
        if (map.onRoad(x, z) || !map.free(x, z, 0.38)) continue;
        if (map.watercourse && map.watercourse.surface(x, z) !== 'land') continue;
        const key = cell(x, z);
        if (!groups.has(key)) groups.set(key, []);
        const roll = hash(n + 2);
        const kind = roll < 0.04 ? 3 : roll < 0.08 ? 4 : roll < 0.21 ? 5 : roll < 0.52 ? 1 : 0;
        const width = (kind === 3 ? 2.4 : kind === 5 ? 1.15 : 1.45) * (0.73 + hash(n + 3) * 0.65);
        const soil = hash(n + 4) < 0.35 ? 8 : f.regional === 0 ? 7 : 6;
        groups.get(key).push({ x, z, kind, width, soil, a, phase: hash(n + 5) });
      }
    }
    return groups;
  }
  root.BraidWoodland = function (climate) {
    const { season, light, weather } = climate.options;
    const winter = season === 'winter',
      mobile = climate.mobile;
    const sunny = weather === 'clear' && light !== 'night' && light !== 'dusk';
    const layouts = new WeakMap();
    const image = new Image();
    let sheet, glow;
    const litter = [];
    // Feather the soil once. Overlapping leaves should blend into one floor.
    function feather(source, frame) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 160;
      const brush = tile.getContext('2d');
      brush.drawImage(source, ...frame, 0, 0, 160, 160);
      const mask = brush.createRadialGradient(80, 80, 12, 80, 80, 80);
      mask.addColorStop(0, '#000');
      mask.addColorStop(1, '#0000');
      brush.globalCompositeOperation = 'destination-in';
      brush.fillStyle = mask;
      brush.fillRect(0, 0, 160, 160);
      return tile;
    }
    image.onload = () => {
      if (image.naturalWidth !== 720 || image.naturalHeight !== 720) return;
      sheet = winter ? climate.seasonalProps(image, false) : image;
      for (let i = 6; i < 9; i++) litter[i] = feather(sheet, frames[i]);
      if (!sunny) return;
      glow = document.createElement('canvas');
      glow.width = glow.height = 64;
      const g = glow.getContext('2d');
      const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, light === 'noon' ? '#fff6ae55' : '#ffbe694d');
      gradient.addColorStop(1, '#ffcf7400');
      g.fillStyle = gradient;
      g.fillRect(0, 0, 64, 64);
    };
    image.src = 'sprites/terrain/normandy-woodland.webp?v=1';
    const pressure = new Map();
    const foot = (x, z, weight) => {
      const key = Math.floor(x) * 65536 + Math.floor(z);
      pressure.set(key, Math.max(weight, pressure.get(key) || 0));
    };
    // One plant at its place (metres, y down, under the caller's transform); part: only its litter (0), its
    // plant (1) or its glow (2), for the game (plantRest), else all three.
    function drawPlant(g, p, k, plant, w, h, bend, breeze, part) {
      const { x, z, a, phase, soil } = p;
      g.save();
      g.translate(x, -z);
      g.rotate(a);
      const size = 3.1 + phase * 2.8;
      g.globalAlpha = winter ? 0.21 : 0.67;
      if (part == null || part === 0) g.drawImage(litter[soil], -size / 2, -size * 0.34, size, size * 0.68);
      if (plant) g.rotate(breeze * (weather === 'storm' ? 0.13 : 0.055) + bend * 0.32);
      g.globalAlpha = (winter && plant ? 0.41 : 0.96) * (1 - bend * 0.45);
      g.scale(1 + 0.12 * bend, 1 - 0.57 * bend);
      if (part == null || part === 1) g.drawImage(sheet, ...frames[k], -w / 2, -h / 2, w, h);
      if (glow && phase < 0.42 && !winter && (part == null || part === 2)) {
        g.globalAlpha = 0.72 + breeze * 0.18;
        g.drawImage(glow, -1.4 + breeze * 0.09, -0.66, 2.3, 1.26);
      }
      g.restore();
    }
    // A plant's drawn kind, whether it bends and sways, and its size.
    function look(p) {
      let k = p.kind;
      const plant = k < 3;
      if (plant && (winter || (season === 'autumn' && p.phase < 0.74))) k = 2;
      const w = p.width * (plant && season === 'spring' ? 0.82 : 1);
      return { k, plant, w, h: (w * frames[k][3]) / frames[k][2] };
    }
    /* pick (the game's fx.js, optional): a plant is drawn only if pick(p) is true; the game keeps the others
       (plantRest once, swayed and bent by its shader). */
    function paint(g, xy, view, map, time, traces, pick) {
      const s = view.ppm;
      if (!sheet || s < (mobile ? 10 : 5) || map.scenery?.urban || map.scenery?.region === 'desert') return;
      if (!layouts.has(map)) layouts.set(map, plan(map));
      const groups = layouts.get(map);
      if (!groups.size) return;
      const left = view.x0 - 3,
        right = view.x0 + view.w / s + 3,
        top = view.z1 + 3,
        bottom = view.z1 - view.h / s - 3;
      pressure.clear();
      if (traces && !climate.still) traces.recentSteps(time, foot);
      const [ox, oy] = xy(0, 0);
      const grove = g.painters && g.painters.woodland(g, ox, oy, s, sheet, frames, litter, glow, winter);
      if (!grove) {
        g.save();
        g.translate(ox, oy);
        g.scale(s, s);
      }
      for (let i = Math.floor(left / 16); i <= Math.floor(right / 16); i++) {
        for (let j = Math.floor(bottom / 16); j <= Math.floor(top / 16); j++) {
          const group = groups.get(i * 65536 + j);
          if (!group) continue;
          for (const p of group) {
            const { x, z } = p;
            if (x < left || x > right || z < bottom || z > top || (mobile && p.phase > 0.58)) continue;
            if (pick && !pick(p)) continue;
            const { k, plant, w, h } = look(p);
            const bend = plant ? pressure.get(Math.floor(x) * 65536 + Math.floor(z)) || 0 : 0;
            const breeze = climate.still ? 0 : Math.sin(time * 2.2 - x * 0.41 - z * 0.17);
            if (grove) {
              grove.plant(
                p,
                k,
                plant,
                w,
                h,
                bend,
                breeze * (weather === 'storm' ? 0.13 : 0.055) + bend * 0.32,
                breeze
              );
              continue;
            }
            drawPlant(g, p, k, plant, w, h, bend, breeze, null);
          }
        }
      }
      if (grove) grove.done();
      else g.restore();
    }
    // One plant's part at rest (no breeze, no bend), for the game to keep; and the sway's numbers for it.
    function plantRest(g, xy, view, p, part) {
      if (!sheet) return;
      const [ox, oy] = xy(0, 0);
      const { k, plant, w, h } = look(p);
      g.save();
      g.translate(ox, oy);
      g.scale(view.ppm, view.ppm);
      drawPlant(g, p, k, plant, w, h, 0, 0, part);
      g.restore();
    }
    function plantSway(p) {
      return { plant: look(p).plant, amp: weather === 'storm' ? 0.13 : 0.055, still: !!climate.still };
    }
    // The bends this tick (paint fills them): cell (floor x * 65536 + floor z) -> 0-1.
    return { paint, plantRest, plantSway, pressure: () => pressure, ready: () => !!sheet };
  };
})(globalThis);
