// Standalone Meeting art study. Metres, +z north. No write-back to the battle.
const assert = require('node:assert/strict');
function central(path, bay) {
  // The central trench network is shared by the fieldworks art package and
  // the Hinterland preview's parked-defenses sample.
  path([-7, 0], [-5, 0], [-5, 1], [-2, 1], [-2, 0], [2, 0], [2, -1], [5, -1], [5, 0], [7, 0]);
  path([-6, 0], [-6, -2], [-2, -2], [-2, 0]);
  path([2, 0], [2, 2], [6, 2], [6, 0]);
  bay(-4, 1);
  bay(0, 0);
  bay(6, 2);
}
function layout(battle) {
  const lines = battle.covers.filter(f => f.type === 'trench');
  assert.equal(lines.length, 5);
  const cells = new Map(),
    props = [],
    paths = [];
  const key = (x, z) => x + ',' + z;
  for (const [i, line] of lines.entries()) {
    const x0 = (line.x + line.x2) / 2,
      z0 = line.z,
      sign = z0 > 250 ? -1 : 1;
    const pos = (a, b) => [x0 + a * 4, z0 + b * 4 * sign];
    const path = (...points) => {
      paths.push(points.map(p => pos(...p)));
      let [x, z] = points[0];
      for (const [a, b] of points) {
        assert(a === x || b === z);
        const dx = Math.sign(a - x),
          dz = Math.sign(b - z);
        for (;;) {
          const [u, v] = pos(x, z);
          cells.set(key(u, v), { x: u, z: v, axis: dx ? 0 : 1, line: i });
          if (x === a && z === b) break;
          x += dx;
          z += dz;
        }
      }
    };
    function prop(kind, a, b, size, angle = 0) {
      const [x, z] = pos(a, b);
      props.push({ kind, x, z, size, angle: angle + (sign < 0 ? Math.PI : 0), line: i });
    }
    function bay(a, b) {
      path([a, b], [a, b + 1]);
      prop('bay', a, b + 1.18, 4.9);
    }
    if (z0 === 250) {
      // Keep the two original stone walls clear of the return paths.
      path([-7, 0], [-5, 0], [-5, 1], [-2, 1], [-2, 0], [2, 0], [2, -1], [5, -1], [5, 0], [7, 0]);
      path([-6, 0], [-6, -2], [-2, -2], [-2, 0]);
      path([2, 0], [2, 2], [6, 2], [6, 0]);
      bay(-4, 1);
      bay(0, 0);
      bay(6, 2);
      continue;
    }
    // Mirrored outer works, returning lanes and a stepped communications spur.
    path(
      [-11, 0],
      [-8, 0],
      [-8, 1],
      [-5, 1],
      [-5, 0],
      [-2, 0],
      [-2, 1],
      [2, 1],
      [2, 0],
      [5, 0],
      [5, 1],
      [8, 1],
      [8, 0],
      [11, 0]
    );
    const westDepth = sign === 1 ? -5 : -6,
      eastDepth = x0 < 250 ? -5 : -6;
    path(
      [-10, 0],
      [-10, -3],
      [-8, -3],
      [-8, westDepth],
      [-2, westDepth],
      [-2, -3],
      [2, -3],
      [2, eastDepth],
      [8, eastDepth],
      [8, -2],
      [10, -2],
      [10, 0]
    );
    path([-2, 0], [-2, -3]);
    path([2, 0], [2, -3]);
    path([0, -3], [0, -6], [1, -6], [1, -8]);
    bay(-10, 0);
    bay(-6, 1);
    bay(x0 < 250 ? 0 : 1, 1);
    bay(6, 1);
    bay(10, 0);
    prop('tent', -0.6, -8, 6.7, -0.13);
    prop('stores', 3.8, -8.3, 3.5, 0.2);
    prop('radio', 2.6, -7.2, 3.6, -0.18);
  }
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];
  let edges = 0,
    components = 0;
  const seen = new Set();
  for (const cell of cells.values()) {
    cell.open = dirs.map(([a, b]) => cells.has(key(cell.x + 4 * a, cell.z + 4 * b)));
    edges += cell.open.filter(Boolean).length;
    if (seen.has(cell)) continue;
    components++;
    const todo = [cell];
    while (todo.length) {
      const c = todo.pop();
      if (seen.has(c)) continue;
      seen.add(c);
      for (const [a, b] of dirs) {
        const n = cells.get(key(c.x + 4 * a, c.z + 4 * b));
        if (n) todo.push(n);
      }
    }
  }
  for (const c of cells.values())
    assert(
      ![key(c.x + 4, c.z), key(c.x, c.z + 4), key(c.x + 4, c.z + 4)].every(k => cells.has(k)),
      JSON.stringify(c)
    );
  const loops = edges / 2 - cells.size + components;
  assert.equal(components, 5);
  assert(loops >= 10);
  for (const p of props) {
    if (p.kind === 'bay') {
      const sign = p.z > 270 ? -1 : 1;
      assert(cells.has(key(p.x, Math.round(p.z - sign * 0.72) - 4 * sign)));
    } else
      for (const c of cells.values()) {
        assert(Math.hypot(p.x - c.x, p.z - c.z) > p.size / 2 + 2, 'camp overlaps walking surface');
      }
  }
  return { cells: [...cells.values()], paths, props, components, loops };
}
module.exports = layout;
module.exports.central = central;
