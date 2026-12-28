// Install the live world mesh after install.cjs.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = process.argv[2];
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const save = (f, data) => fs.writeFileSync(path.join(root, f), data);
function swap(src, anchor, value) {
  assert.equal(src.split(anchor).length, 2, anchor);
  return src.replace(anchor, () => value);
}

// Match terrain-art.js stamp(), including alternating trench strips and end caps.
// Keep the order and indices of the painter's features intact for grain and seeded props.
function staticStamp(f) {
  return !f.hw && f.regional == null && (f.type === 'foxhole' || f.type === 'crater' || f.type === 'trench');
}
function stamps(features, custom) {
  const list = [];
  const pit = [432, 875, 380, 358],
    crater = [0, 835, 415, 419],
    strip = [848, 940, 382, 224];
  for (const f of features) {
    if (!staticStamp(f)) continue;
    const { x, z, x2, z2 } = f;
    if (f.type !== 'trench') {
      const d = 2.72 * (f.r || f.w);
      list.push([x, z, d, d, 0, ...(f.type === 'foxhole' ? pit : crater)]);
    } else if (!custom) {
      const len = Math.hypot(x2 - x, z2 - z);
      const span = 2 * ((f.r || f.w) + 2.3);
      const n = Math.max(1, Math.round(len / (span * 1.7)));
      list.push([x, z, span, span, 0, ...crater], [x2, z2, span, span, 0, ...crater]);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        list.push([
          x + t * (x2 - x),
          z + t * (z2 - z),
          (i % 2 ? -1 : 1) * (len / n + 0.02),
          span,
          Math.atan2(z2 - z, x2 - x),
          ...strip
        ]);
      }
    }
  }
  return list;
}
const original = read('data/battle.js');
let js = swap(
  original,
  'const globalThis={},module=undefined;',
  'const globalThis={},module=undefined; const fixedWorld=options.worldMesh===true;\n' +
    staticStamp +
    '\n' +
    stamps +
    '\n'
);
js = swap(
  js,
  'data.setup = {fieldworksActive,',
  'data.setup = {fieldworksActive,worldStamps:fixedWorld ? stamps(b.terrain.features, fieldworksActive) : undefined,'
);
// Low rubble can break. Paint it with the other walls on the damage-aware layer.
js = swap(
  js,
  'if (!overlaps(f) || (isGroundFeature(f) ? !GROUND : !OVER)) continue;',
  'if (fixedWorld && staticStamp(f)) continue;\n      if (!overlaps(f) || ((fixedWorld && f.type==="wall" ? false : isGroundFeature(f)) ? !GROUND : !OVER)) continue;'
);
// A campaign has authored roads and fields. Keep those on the standard
// detail tiles at player zoom. Quick Play retains its world mesh default.
// Both still honour an explicit worldMesh choice.
let view = swap(
  read('view.script'),
  '    opts.fieldworks =',
  '    opts.worldMesh = s.flag("worldMesh", opts.road == nil)\n    opts.fieldworks ='
);
view = swap(
  view,
  'ground.reset(setup.size, s.ppm)',
  'ground.reset(setup.size, s.ppm, require("world").reset(setup))'
);
const factory = src => vm.runInNewContext(src, { URLSearchParams });
const control = factory(original),
  candidate = factory(js);
for (const [scenario, seed, fieldworks] of [
  ['meeting', 7, true],
  ['meeting', 8, false],
  ['bocage', 7, false],
  ['trench', 7, false]
]) {
  const opts = { scenario, seed, fieldworks };
  const run = (fn, o) => JSON.parse(fn(JSON.stringify(o))('{"peek":true}'));
  const before = run(control, opts);
  assert.deepEqual(run(candidate, opts), before);
  const after = run(candidate, { ...opts, worldMesh: true });
  const list = after.setup.worldStamps;
  assert(list.every(a => a.length === 9 && a.every(Number.isFinite)));
  if (scenario === 'meeting') assert(list.length && list.some(a => a[6] === 940) === !fieldworks);
  delete after.setup.worldStamps;
  assert.deepEqual(after, before);
  console.log('World mesh parity', scenario, seed, list.length);
}
save('data/battle.js', js);
save('soil-placeholder.png', fs.readFileSync(path.join(root, 'blank.png')));
save('view.script', view);
for (const f of ['world.lua', 'soil.fp']) save(f, fs.readFileSync(path.join(__dirname, f)));
let collection = read('main.collection');
for (const [name, z] of [
  ['soil', 0.03],
  ['pits', 0.032]
]) {
  collection = swap(collection, '  children: "map"', '  children: "map"\n  children: "' + name + '"');
  collection +=
    '\ninstances { id: "' +
    name +
    '" prototype: "/' +
    name +
    '.go" position { x: 0 y: 0 z: ' +
    z +
    ' } rotation { x: 0 y: 0 z: 0 w: 1 } }\n';
  save(name + '.go', 'components { id: "mesh" component: "/' + name + '.mesh" }\n');
  save(
    name + '.buffer',
    JSON.stringify([
      {
        name: 'position',
        type: 'float32',
        count: 3,
        data: [-512, -512, 0, 512, -512, 0, 512, 512, 0, -512, -512, 0, 512, 512, 0, -512, 512, 0]
      },
      { name: 'texcoord0', type: 'float32', count: 2, data: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] }
    ])
  );
  save(
    name + '.mesh',
    read('works.mesh')
      .replace('/works.buffer', '/' + name + '.buffer')
      .replace('/works.material', name === 'soil' ? '/soil.material' : '/works.material')
      .replace(
        'textures: "/works.png"',
        name === 'soil'
          ? 'textures: "/soil-placeholder.png"\ntextures: "/data/terrain/normandy-grass.png"'
          : 'textures: "/data/terrain/terrain-normandy.png"'
      )
  );
}
save(
  'soil.material',
  read('works.material')
    .replace('"works"', '"soil"')
    .replace('/works.fp', '/soil.fp')
    .replace('"atlas"', '"terrain"') +
    'fragment_constants { name: "u_world" type: CONSTANT_TYPE_USER value { x: 500 y: 0 z: 0 w: 0 } }\n' +
    'samplers { name: "grain" wrap_u: WRAP_MODE_CLAMP_TO_EDGE wrap_v: WRAP_MODE_CLAMP_TO_EDGE filter_min: FILTER_MODE_MIN_LINEAR filter_mag: FILTER_MODE_MAG_LINEAR }\n'
);
save('main.collection', collection);
