'use strict';
// Compile a small, data-only view of the existing artwork and parked poses.
// Only the pure polygon planner runs in the landscape page.
const { urbanGeometry } = require('../../../braid/landscapes.js');
const { worldStamps } = require('../../../braid/terrain-art.js');
const trucks = require('../../../braid/trucks.js');
const sheet = require('../../../braid/sprites/trucks/trucks.json');
const layout = require('../fieldworks/layout.cjs');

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
