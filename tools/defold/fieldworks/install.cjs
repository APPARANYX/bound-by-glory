// Preview export only. Bind the same Meeting 7 map to the battle and painter before
// Terrain.create indexes the features. Leave the source simulation and other maps alone.
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const [game, art] = process.argv.slice(2);
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
const save = (f, data) => fs.writeFileSync(path.join(game, f), data);
const plan = JSON.parse(read(art, 'layout.json'));
const world = JSON.parse(read(game, 'data/world.json'));
assert.equal(world.scenario, 'meeting');
assert.equal(world.seed, 7);
assert.equal(world.size, 500);
assert.deepEqual(require('./layout.cjs')({ covers: world.features }), plan);
const segments = plan.paths.flatMap(points =>
  points.slice(1).map(([x2, z2], i) => {
    const [x, z] = points[i];
    return { type: 'trench', x, z, x2, z2, w: 2, depth: 1.5 };
  })
);
function replace(src, anchor, replacement) {
  assert.equal(src.split(anchor).length, 2, 'Expected one export anchor ' + anchor);
  return src.replace(anchor, () => replacement);
}
const original = read(game, 'data/battle.js');
// Both workers receive the same options. Apply the variant only at the map definition,
// retaining the original source literals for the rollback path.
const first = original.indexOf("{ type: 'trench', x: 95, z: 215,");
const last = original.indexOf("{ type: 'foxhole', x: 90, z: 215,", first);
assert(first > 0 && last > first);
const straight = original.slice(first, last);
assert.equal(straight.match(/type: 'trench'/g).length, 5);
let js = replace(
  original,
  'const globalThis={},module=undefined;',
  `
const globalThis={},module=undefined;
const fieldworksActive=options.fieldworks===true && options.scenario==='meeting' && options.seed===7;
`
);
js = replace(
  js,
  straight,
  `...(fieldworksActive ? ${JSON.stringify(segments)} : [${straight}]),\n              `
);
js = replace(js, 'data.setup = {', 'data.setup = {fieldworksActive,');
// Keep terrain damage, walls and craters in their original painter. Only the trench
// pixels are supplied by the mesh. Destruction can change T.features between calls.
js = replace(
  js,
  'Art.paintRegion(g, xy, L, region, T.features,',
  `Art.paintRegion(g, xy, L, region,
      fieldworksActive ? T.features.filter(f=>f.type!=='trench') : T.features,`
);
const factory = src => vm.runInNewContext(src, { URLSearchParams });
const start = factory(js);
const peek = JSON.stringify({ peek: true, views: 2 });
for (const opts of [{}, { scenario: 'meeting', seed: 8 }, { scenario: 'bocage', seed: 7 }]) {
  const control = JSON.parse(factory(original)(JSON.stringify(opts))(peek));
  const test = JSON.parse(start(JSON.stringify({ ...opts, fieldworks: !!opts.scenario }))(peek));
  assert.equal(test.setup.fieldworksActive, false);
  delete test.setup.fieldworksActive;
  assert.deepEqual(test, control);
}
const active = start('{"fieldworks":true}');
const frame = JSON.parse(active(peek));
assert(frame.setup.fieldworksActive && frame.men.length === 80);
// Probe the real bundle's feature queries without exporting probes in the game.
const inspect = factory(
  replace(
    js,
    'const b = BraidWorld.createBattle(options);',
    'const b = BraidWorld.createBattle(options); return b.terrain;'
  )
);
const terrain = inspect('{"fieldworks":true}');
for (const { x, z } of plan.cells) {
  assert.equal(terrain.featureAt(x, z)?.type, 'trench', x + ',' + z);
}
assert.equal(terrain.featureAt(250, 250)?.type, 'trench');
assert.notEqual(terrain.featureAt(140, 215)?.type, 'trench');
for (const p of plan.props.filter(p => p.kind === 'bay'))
  assert.equal(terrain.featureAt(p.x, p.z)?.type, 'trench');
let lastFrame;
for (let i = 0; i < 20; i++) lastFrame = JSON.parse(active('{"views":2}'));
assert(lastFrame.time > 1.9 && lastFrame.men.length === 80);
console.log('Live Meeting checks', segments.length, plan.cells.length, lastFrame.time);
let view = read(game, 'view.script');
view = replace(
  view,
  '    opts = json.encode(opts)',
  '    opts.fieldworks = s.option("fieldworks") == "1"\n    opts = json.encode(opts)'
);
view = replace(
  view,
  'function init(self)',
  'function init(self)\n    msg.post("fieldworks#mesh", "disable")'
);
view = replace(
  view,
  '    local setup = s.frame.setup',
  '    local setup = s.frame.setup\n    msg.post("fieldworks#mesh", setup.fieldworksActive and "enable" or "disable")'
);
view = replace(
  view,
  's.ground_shown = not (setup.scenario',
  's.ground_shown = setup.fieldworksActive or not (setup.scenario'
);
const collection = replace(
  read(game, 'main.collection'),
  '  children: "map"',
  '  children: "map"\n  children: "fieldworks"'
);
// Same centred 1024-unit map coordinates and view parent as the terrain and actors.
// Above opaque ground (.03), below walls (.045), men, smoke and fog.
save(
  'main.collection',
  collection +
    `
instances {
  id: "fieldworks" prototype: "/fieldworks.go"
  position { x: -512 y: -512 z: 0.035 }
  rotation { x: 0 y: 0 z: 0 w: 1 }
  scale3 { x: 2.048 y: 2.048 z: 1 }
}
`
);
save('fieldworks.go', 'components { id: "mesh" component: "/works.mesh" }\n');
for (const file of ['works.mesh', 'works.buffer', 'works.material', 'works.fp', 'field.vp', 'works.png']) {
  assert(!fs.existsSync(path.join(game, file)));
  save(file, fs.readFileSync(path.join(art, file)));
}
save('view.script', view);
save('data/battle.js', js);
