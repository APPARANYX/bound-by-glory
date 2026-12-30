// Defold terrain records in world metres, with signed widths for mirrored UVs.
const assert = require('node:assert/strict');
const { worldStamps } = require('../../../braid/terrain-art.js');
const pit = [432, 875, 380, 358],
  crater = [0, 835, 415, 419],
  strip = [848, 940, 382, 224];
const records = Object.freeze(
  [
    { type: 'foxhole', x: 20, z: 50, r: 2 },
    { type: 'wall', x: 20, z: 35, r: 1 },
    { type: 'crater', x: 12, z: 13, r: 1, regional: 0 },
    { type: 'trench', x: 5, z: 6, x2: 17, z2: 22, w: 1 },
    { type: 'crater', x: 20, z: 40, r: 1 },
    { type: 'floor', x: 12, z: 15, hw: 1, hd: 2 }
  ].map(Object.freeze)
);
const first = [20, 50, 5.44, 5.44, 0, ...pit],
  last = [20, 40, 2.72, 2.72, 0, ...crater];
const angle = Math.atan2(16, 12);
const expected = [
  first,
  [5, 6, 6.6, 6.6, 0, ...crater],
  [17, 22, 6.6, 6.6, 0, ...crater],
  [8, 10, 10.02, 6.6, angle, ...strip],
  [14, 18, -10.02, 6.6, angle, ...strip],
  last
];
assert.deepEqual(worldStamps(records, false), expected);
assert.deepEqual(worldStamps(records, true), [first, last]);
assert.deepEqual(worldStamps([], false), []);
console.log('Retained caps, mirrored strip, atlas crops, custom overlay and feature order passed');

// Optional paired check of two real installed exports after the world pass.
if (require.main === module && process.argv[2]) {
  const vm = require('node:vm'),
    fs = require('node:fs');
  const factory = file => vm.runInNewContext(fs.readFileSync(file, 'utf8'), { URLSearchParams });
  const before = factory(process.argv[2]),
    after = factory(process.argv[3]);
  let count = 0,
    stamps = 0;
  for (const [scenario, seed, fieldworks] of [
    ['meeting', 7, true],
    ['meeting', 7, false],
    ['meeting', 8, false],
    ['bocage', 7, false],
    ['trench', 7, false],
    ['ardennes', 7, false]
  ]) {
    for (const worldMesh of [true, false]) {
      const options = JSON.stringify({ scenario, seed, fieldworks, worldMesh });
      const peek = f => f(options)('{"peek":true,"views":2}');
      const current = peek(after);
      assert(current === peek(before), scenario + ' ' + seed + ' ' + worldMesh);
      const list = JSON.parse(current).setup.worldStamps;
      assert.equal(Array.isArray(list), worldMesh);
      if (worldMesh) stamps += list.length;
      count++;
    }
  }
  console.log(count, 'paired starts,', stamps, 'stamps matched');
}
