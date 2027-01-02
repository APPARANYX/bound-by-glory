'use strict';
// Compile a small, data-only view of the existing artwork and parked poses.
// Only the pure polygon planner runs in the landscape page.
const { worldStamps } = require('../../../braid/terrain-art.js');
const trucks = require('../../../braid/trucks.js');
const sheet = require('../../../braid/sprites/trucks/trucks.json');
const layout = require('../fieldworks/layout.cjs');

// The current landscape module intentionally exposes only its public map
// factory.  The Explorer needs the same compact lot planner for authoring
// blocks, without importing a battle or inventing a second scenery catalog.
// Keep this geometry-only adapter deterministic and side-effect free.
function urbanGeometry() {
  const delta = (a, b) => [a[0] - b[0], a[1] - b[1]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1],
    length = a => Math.hypot(a[0], a[1]),
    area = points => Math.abs(
      points.reduce((sum, p, i) => {
        const q = points[(i + 1) % points.length];
        return sum + p[0] * q[1] - q[0] * p[1];
      }, 0) / 2
    );
  function plan(polygons, target, street, rng, int) {
    const p = polygons[0],
      x0 = Math.min(...p.map(q => q[0])),
      x1 = Math.max(...p.map(q => q[0])),
      z0 = Math.min(...p.map(q => q[1])),
      z1 = Math.max(...p.map(q => q[1])),
      cols = Math.max(1, Math.ceil(Math.sqrt(target))),
      rows = Math.max(1, Math.ceil(target / cols)),
      blocks = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const left = x0 + (x1 - x0) * col / cols,
        right = x0 + (x1 - x0) * (col + 1) / cols,
        top = z0 + (z1 - z0) * row / rows,
        bottom = z0 + (z1 - z0) * (row + 1) / rows,
        pad = Math.min(8, (right - left) * 0.12, (bottom - top) * 0.12),
        cx = (left + right) / 2,
        cz = (top + bottom) / 2,
        points = [[left, top], [right, top], [right, bottom], [left, bottom]],
        lots = [];
      const contains = (x, z) => {
        let hit = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const a = p[i], b = p[j];
          if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
        }
        return hit;
      };
      for (let i = 0; i < 2; i++) {
        const lx = left + pad + (right - left - 2 * pad) * (i + 0.5) / 2;
        let hw = Math.min(4, (right - left - 2 * pad) / 8),
          hd = Math.min(4, (bottom - top - 2 * pad) / 8);
        while (hw > 0.5 && hd > 0.5 && ![[lx - hw, cz - hd], [lx + hw, cz - hd], [lx + hw, cz + hd], [lx - hw, cz + hd]].every(([x, z]) => contains(x, z))) {
          hw *= 0.7;
          hd *= 0.7;
        }
        if (hw > 0.5 && hd > 0.5)
          lots.push({ p: [lx, cz], u: [1, 0], n: [0, 1], hw, hd });
      }
      const sides = points.map((q, i) => ({ p: q, n: [i === 1 || i === 2 ? -1 : 1, i >= 2 ? -1 : 1], inset: pad }));
      blocks.push({ x: cx, z: cz, lots, lanes: [], sides });
      if (col) street([left, top], [left, bottom], 3);
      if (row && col === 0) street([left, top], [right, top], 3);
      void rng; void int;
    }
    return { blocks };
  }
  return { area, delta, dot, length, plan };
}

function parked() {
  // Two independent, empty, local parking courts. Read just the initial
  // poses. No battle, ticking, missions or world state in the browser.
  const centres = [130, 370];
  const { trucks: fleet } = trucks.create({
    seed: 0,
    size: 500,
    option: true,
    sideName: side => (side ? 'ge' : 'us'),
    start: side => ({
      x: centres[side],
      z: centres[side] + (side ? -1 : 1) * trucks.MISSION.BACK,
      north: !!side
    }),
    terrain: { free: () => true }
  });
  return Object.fromEntries(
    ['allies', 'axis'].map((key, side) => {
      const poses = fleet
        .filter(k => k.side === side)
        .map(k => [k.x - centres[side], centres[side] - k.z, k.heading]);
      if (poses.length !== trucks.count(true)) throw Error('Review parked truck artwork');
      return [key, poses];
    })
  );
}

function trenchStamps() {
  const lines = [],
    bays = [];
  function path(...points) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [x2, z2] = points[i];
      lines.push({ type: 'trench', x: 4 * x, z: 4 * z, x2: 4 * x2, z2: 4 * z2, w: 2.4 });
    }
  }
  layout.central(path, (x, z) => {
    path([x, z], [x, z + 1]);
    bays.push([4 * x, 4 * (z + 1.18)]);
  });
  // Junctions share a single end cap. Keep all strips above the caps.
  const caps = new Map(),
    strips = [];
  for (const q of worldStamps(lines, false)) {
    if (q[2] === q[3]) caps.set(q[0] + ',' + q[1], q);
    else strips.push(q);
  }
  return { stamps: [...caps.values(), ...strips], bays };
}

const parts = Object.fromEntries(
  ['rear wheels', 'front wheels', 'us body', 'ge body'].map(key => {
    const { rects, centre, size } = sheet.frames[key];
    return [key, { rect: rects[0], centre, size }];
  })
);
const data = {
  truck: { width: sheet.width, height: sheet.height, parts, poses: parked() },
  ...trenchStamps()
};
module.exports = {
  ...data,
  urbanGeometry,
  source: () =>
    'globalThis.BraidHinterlandGame = Object.assign(' +
    JSON.stringify(data) +
    ',{urbanGeometry:' +
    urbanGeometry.toString() +
    '});'
};
