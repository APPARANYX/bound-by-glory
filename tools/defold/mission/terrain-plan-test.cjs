const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { createCanvas, Path2D, DOMMatrix, loadImage } = require('@napi-rs/canvas');
const files = [
  'terrain-normandy',
  'normandy-village',
  'normandy-grass',
  'normandy-earth',
  'normandy-wheat',
  'normandy-woodland'
];
const art = {};
function load(file, plan) {
  const scope = {
    BraidScenery: require('./scenery-library.js'),
    Path2D,
    DOMMatrix,
    document: { createElement: () => createCanvas(1, 1) }
  };
  scope.window = scope;
  if (plan) vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'terrain-plan.js'), 'utf8'), scope);
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), scope);
  return scope.paintTerrain;
}
function surface() {
  const g = createCanvas(1024, 1024).getContext('2d', { alpha: false });
  g.setTransform(2.56, 0, 0, 2.56, 0, 0);
  return g;
}
function pixels(g) {
  return Buffer.from(g.getImageData(0, 0, 1024, 1024).data);
}
// No graphics host needed to plan an unchanged map or determine dirty tiles.
const [plan, meadow] = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, 'terrain-plan.js'), 'utf8') +
    '\n[missionTerrainPlan, missionMeadowPlan]'
);
// The five full layers use one continuous deterministic sequence.
function layers() {
  const samples = [];
  for (const { side, fill } of meadow(400, 107)) {
    const pixels = new Uint8ClampedArray(side * side * 4);
    fill(pixels);
    samples.push([side, ...pixels.slice(0, 4), ...pixels.slice(-4)]);
  }
  return samples;
}
assert.deepEqual(layers(), [
  [8, 243, 208, 121, 39, 243, 208, 121, 81],
  [23, 27, 59, 35, 45, 243, 208, 121, 25],
  [58, 27, 59, 35, 9, 243, 208, 121, 8],
  [200, 27, 59, 35, 10, 27, 59, 35, 18],
  [500, 243, 208, 121, 24, 243, 208, 121, 19]
]);
const scene = { size: 400, seed: 7, objects: [{ type: 'tree', x: 290, z: 114, r: 5 }] };
const matrix = { a: 2.56, d: 2.56 };
const first = plan(scene, 1024, 1024, matrix);
assert.equal(first.tiles.length, 4);
scene.objects.push({ type: 'objective', x: 23, z: 27 });
assert.equal(plan(scene, 1024, 1024, matrix, first.state).tiles.length, 0);
scene.objects[0].x++;
assert.equal(plan(scene, 1024, 1024, matrix, first.state).tiles.length, 1);
assert.equal(plan(scene, 1024, 1024, { ...matrix, e: 1 }, first.state).tiles, null);

async function run() {
  for (const file of files)
    art[file] = await loadImage(path.resolve(__dirname, '../../../braid/sprites/terrain', file + '.webp'));
  const candidate = load(path.join(__dirname, 'paint.js'), true);
  const reference = process.env.MISSION_CONTROL ? load(process.env.MISSION_CONTROL, false) : candidate;
  const tide = { type: 'road', skin: 'tide', x: 0, z: 325, x2: 80, z2: 325, w: 5 };
  const m = {
    size: 400,
    seed: 107,
    objects: [tide, { ...tide, x: 320, x2: 400 }, { type: 'tree', x: 290, z: 114, r: 5 }]
  };
  const target = surface();
  function check(reason) {
    const source = surface(),
      before = JSON.stringify(m);
    candidate(target, m, art, true);
    reference(source, m, art, false);
    assert.equal(JSON.stringify(m), before);
    const a = pixels(target),
      b = pixels(source);
    if (!a.equals(b)) {
      let count = 0;
      for (let i = 0; i < a.length; i += 4) if (a.readUInt32LE(i) !== b.readUInt32LE(i)) count++;
      assert.fail(reason + ' left ' + count + ' mismatched pixels');
    }
  }
  check('Initial');
  tide.z = tide.z2 = 260;
  check('Moved shore');
  m.objects.pop();
  check('Removed tree');
  m.objects.splice(0, 2);
  check('Removed shore');
  m.seed++;
  check('Reseeded');
  console.log('Incremental mission terrain matched five fresh paints');
}
run().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
