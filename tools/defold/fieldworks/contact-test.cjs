const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

// Count the triangles covering a sample. Avoid triangle edges in overlap checks.
function coverage(list, x, z) {
  let count = 0;
  assert(list.every(Number.isFinite) && list.length % 6 === 0);
  for (let i = 0; i < list.length; i += 6) {
    const side = [];
    for (let j = 0; j < 6; j += 2) {
      const k = i + ((j + 2) % 6),
        a = list[i + j],
        b = list[i + j + 1];
      side.push((list[k] - a) * (z - b) - (list[k + 1] - b) * (x - a));
    }
    if (side.some(v => Math.abs(v) > 1e-8) && (side.every(v => v <= 1e-8) || side.every(v => v >= -1e-8)))
      count++;
  }
  return count;
}

module.exports = (js, run, table) => {
  // Put impacts directly into the test copy of the exported simulation only.
  const factory = vm.runInNewContext(
    js.replace(
      'const data = frame(input);',
      'if(input.hit)for(let i=0;i<input.n;i++)b.terrain.impact(...input.hit);const data = frame(input);'
    ),
    { URLSearchParams }
  );
  const opts = { scenario: 'meeting', seed: 7, worldMesh: true, fieldworks: true, breakableMesh: true };
  const control = factory(JSON.stringify(opts)),
    candidate = factory(JSON.stringify({ ...opts, contactShadows: true }));
  function step(hit, n = 1) {
    const input = JSON.stringify({ peek: true, hit, n }),
      before = JSON.parse(control(input)),
      after = JSON.parse(candidate(input));
    const contact = after.contact;
    delete after.contact;
    if (after.breakables)
      for (const row of after.breakables)
        if (row[1] === 4) {
          const old = before.breakables.find(r => r[0] === row[0]);
          assert.equal(old[11], 1.6);
          assert.equal(old[12], -1.6);
          assert.equal(row[11], 0);
          assert.equal(row[12], 0);
          old[11] = old[12] = 0;
        }
    assert.deepEqual(after, before);
    return contact;
  }
  const first = step();
  for (const z of [234, 266]) {
    for (let d = 0.55; d < 2.15; d += 0.025) assert(coverage(first, 249.87, z - d) > 0);
    assert.equal(coverage(first, 249.87, z - 2.16), 0);
  }
  assert.equal(coverage(first, 120.11, 240.1), 1);
  assert.equal(step(), undefined);
  run(
    'package.preload.fogmesh=function() ' + fs.readFileSync(__dirname + '/../fogmesh.lua', 'utf8') + '\nend'
  );
  run(
    'M.reset({contact=' +
      table(first) +
      '},2.048); assert(shown["contact#mesh"]=="enable");local b=meshes["contact#mesh"];assert(math.abs(b.position[1]-(108.45*2.048-512))<.001)'
  );
  const breach = step([250, 234, 0, 'shell']);
  assert.equal(coverage(breach, 250, 233), 0);
  assert.equal(coverage(breach, 244, 233), 1);
  const open = step([110.725, 243, 1, 'shell']);
  assert.equal(coverage(open, 120.11, 240.1), 0);
  assert.equal(coverage(open, 118.15, 241.3), 1);
  const fallen = step([380, 250, 2, 'shell'], 8);
  assert.equal(coverage(fallen, 380.11, 240.1), 0);
  assert.equal(coverage(fallen, 380.11, 250), 0);
  run('M.apply(nil,' + table(fallen) + ');M.reset({},2.048);assert(shown["contact#mesh"]=="disable")');
  const test = vm.runInNewContext(
    js.replace('const b = BraidWorld.createBattle(options);', 'return {footprint,subtract};'),
    { URLSearchParams }
  )(JSON.stringify(opts));
  for (const a of [0, 0.63, Math.PI / 2])
    for (const cast of [
      [1, 1],
      [-3.1, 1.1],
      [3.9, 1.4],
      [0.32, 0.38]
    ]) {
      const poly = test.footprint({ type: 'cwall', x: 0, z: 0, hw: 12, hd: 0.55, a }, cast);
      const area = p =>
        Math.abs(
          p.reduce((sum, [x, y], i) => sum + x * p[(i + 1) % p.length][1] - y * p[(i + 1) % p.length][0], 0) /
            2
        );
      const dx = cast[0] * 1.6,
        dy = cast[1] * 1.6;
      assert(
        Math.abs(
          area(poly) -
            (24 * 1.1 +
              24 * Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) +
              1.1 * Math.abs(dx * Math.cos(a) - dy * Math.sin(a)))
        ) < 1e-6
      );
      assert.equal(test.subtract(poly, poly).length, 0);
    }
  console.log(
    'Contact shadows passed: two wall sweeps, split, house breach, collapse, reset and 12 light/angle pairs'
  );
};
