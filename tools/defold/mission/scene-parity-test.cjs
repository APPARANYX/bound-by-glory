// Spec 024 M5. Offline contract, not live renderer acceptance. Pass the
// pinned #1418 tools/defold/mission/hinterland.js as the first argument.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { lua, lauxlib, lualib, to_luastring: bytes, to_jsstring: text } = require('fengari');
const { manifest, project, validate, save, load } = require('../../../braid/scenery/manifest.cjs');
const { readGeometry, profiles } = require('../../../braid/scenery/geometry.cjs');
const water = require('../../../braid/watercourse');
const planner = require('node:vm').runInNewContext(
  fs.readFileSync(__dirname + '/terrain-plan.js', 'utf8') + '\nmissionTerrainPlan'
);
const sources = require('./scene-sources.cjs')(process.argv[2]);

// Reviewed M2 assets. Pin both the source bytes and the catalog so a
// consistently wrong revision across all four adapters still fails.
validate(manifest);
assert.equal(manifest.schema, 1);
assert.equal(
  manifest.content,
  '9c3cdfa75c270b90a7394cd14d04cc4a2d5108893fdb2fd7b87fbf7145dceea1',
  'catalog revision'
);
assert.equal(
  manifest.assetRevision,
  'cc7d72671ab57f4ebc1060ecb7824fe3f0a1561d39e72a58094b8ebc8d4d5277',
  'asset revision'
);
assert.equal(manifest.hinterland, '8308aafefe9eb7ad2ba4b723b079eb83034738a0');
assert.deepEqual(Object.keys(sources), ['maps', 'campaign', 'builder', 'hinterland']);
const reference = {
  crop: ['field', 'wheat', 200, 200, 24, 18, 0],
  oak: ['tree', 'oak', 200, 200, 10, 10, 0],
  home: ['house', 'clay', 100, 100, 20, 12, Math.PI / 6],
  court: ['wall', null, 100, 88, 28, 1, 0],
  bed: ['trench', null, 90, 200, 20, 4, 0],
  rail: ['fence', null, 200, 197, 14, 1, 0],
  van: ['truck', 'allies', 130, 110, 4, 8, 0],
  bloom: ['flowers', null, 115, 110, 2, 2, 0],
  water: ['river', null, 250, 250, 500, 18, 0],
  span: ['bridge', 'stone', 250, 250, 8, 22, 0]
};
const crops = {
  oak: ['terrain-normandy', 0, 0, 414, 417],
  ash: ['terrain-normandy', 418, 0, 411, 417],
  spruce: ['terrain-normandy', 840, 0, 414, 417],
  'land/wheat': ['normandy-wheat', 0, 0, 1254, 1254],
  'land/water': ['normandy-seasons', 4, 4, 619, 619],
  'land/stone': ['normandy-spans', 3, 627, 623, 616],
  'land/setts': ['normandy-setts', 0, 0, 512, 512],
  'village/limestone': ['normandy-village', 20, 840, 1214, 83],
  'village/clay': ['normandy-village', 277, 24, 332, 367],
  'builder/clay': ['normandy-village', 20, 23, 588, 365],
  'builder/wall': ['normandy-village', 21, 840, 1212, 82],
  'builder/trench': ['terrain-normandy', 859, 942, 349, 221],
  trench: ['terrain-normandy', 848, 940, 382, 224],
  fence: ['normandy-gardens', 10, 1025, 1232, 197],
  flowers: ['normandy-gardens', 619, 416, 307, 318],
  'rear wheels': ['trucks', 1018, 1167, 160, 71],
  'front wheels': ['trucks', 342, 1167, 167, 71],
  'us body': ['trucks', 171, 2, 167, 398]
};
function art(builder, crown) {
  const end = [
    'threshold:land/setts',
    'return:village/limestone',
    'cap:land/setts',
    'return:village/limestone',
    'cap:land/setts'
  ];
  return {
    crop: ['field:land/wheat'],
    oak: ['shadow:', 'crown:' + crown],
    home: [builder ? 'roof:builder/clay' : 'roof:village/clay'],
    court: [builder ? 'single:builder/wall' : 'single:village/limestone'],
    bed: [builder ? 'single:builder/trench' : 'single:trench'],
    rail: ['single:fence'],
    van: ['shadow:', 'wheels:rear wheels', 'wheels:front wheels', 'body:us body'],
    bloom: ['single:flowers'],
    water: ['surface:land/water'],
    span: ['shadow:', ...Array(3).fill('deck:land/stone'), ...end, ...end]
  };
}

// Independent pass expectations. Bridge slots are numeric, even above 9.
const order = [
  ['water', 0, 'tile', 'water', 0.005],
  ['crop', 0, 'tile', 'ground', 0.03],
  ['span', 0, 'tile', 'ground', 0.03],
  ['bed', 0, 'tile', 'stamps', 0.032],
  ...Array.from({ length: 13 }, (_, i) => ['span', i + 1, 'tile', 'works', 0.035]),
  ...['oak', 'van'].map(id => [id, 0, 'tile', 'contact', 0.044]),
  ...['bloom', 'court', 'rail'].map(id => [id, 0, 'tile', 'over', 0.05]),
  ...[1, 2, 3].map(slot => ['van', slot, 'tile', 'scenery', 0.052]),
  ['oak', 1, 'roof', 'canopy', 0.26],
  ['home', 0, 'roof', 'roof', 0.3]
];
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(code) {
  if (lauxlib.luaL_dostring(L, bytes(code))) throw Error(text(lua.lua_tostring(L, -1)));
  const value = lua.lua_gettop(L) ? text(lua.lua_tostring(L, -1)) : '';
  lua.lua_settop(L, 0);
  return value;
}
run('D=(function()\n' + fs.readFileSync(__dirname + '/../scene_depth.lua', 'utf8') + '\nend)()');
function table(v) {
  if (Array.isArray(v)) return '{' + v.map(table).join(',') + '}';
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.entries(v)
        .map(([key, t]) => '[' + JSON.stringify(key) + ']=' + table(t))
        .join(',') +
      '}'
    );
  return JSON.stringify(v);
}
function depth(rows, zoom, inside) {
  const objects = rows.map(({ id, physical: p }) => ({
    type: id,
    instance: p.instance,
    x: p.x,
    z: p.z,
    w: p.size[0],
    h: p.size[1]
  }));
  const tiles = planner({ size: 500, seed: 107, objects }, 500 * zoom, 500 * zoom, { a: zoom, d: zoom })
    .tiles.map(t => t.objects.map(o => o.instance))
    .filter(t => t.length);
  if (inside) tiles.reverse();
  const input = rows.map(({ id, physical, parts }) => ({
    id,
    physical: { instance: physical.instance },
    parts: parts.map(({ role, id }) => ({ role, id }))
  }));
  const result = run(`
    local out={}
    for _,r in ipairs(D.resolve(${table(input)},${table(tiles)},{home={inside=${inside}}})) do
      out[#out+1]=table.concat({r.instance,r.slot,r.pass,r.layer,r.z,r.alpha},"|")
    end
    return table.concat(out,";")
  `);
  return result.split(';').map(line => {
    const [instance, slot, pass, layer, z, alpha] = line.split('|');
    return [instance, +slot, pass, layer, +z, +alpha];
  });
}

// Test-owned physical carriers for a garden fence and a static parked prop.
// The watercourse owns both river and deck. It registers once, never as a wall.
function terrain(rows) {
  const bindings = new Map();
  for (const [instance, x, z, hw, hd, h] of [
    ['rail', 200, 197, 7, 0.5, 1.1],
    ['van', 130, 110, 2, 4, 1.8]
  ]) {
    const physical = {
      instance,
      profile: reference[instance][0],
      x,
      z,
      angle: 0,
      mirror: false,
      size: [2 * hw, 2 * hd]
    };
    bindings.set(instance, { physical, features: [{ type: 'cwall', x, z, hw, hd, a: 0, h }] });
  }
  return readGeometry(
    null,
    rows.filter(r => r.physical.instance !== 'water'),
    { sceneGeometry: 1, size: 500, watercourse: water('crossing', [250]), bindings }
  );
}
// x, z, origin z, movement, surface, cost, prone sight, prone cover
const probes = {
  oak: [200, 200, 195, false, 'land', 1, false, true],
  rail: [200, 198, 190, true, 'land', 1, false, true],
  court: [100, 88, 82, false, 'land', 1, false, true],
  yard: [100, 89, 82, true, 'land', 1, false, true],
  bed: [90, 200, 190, true, 'land', 0.78, false, true],
  bloom: [115, 110, 100, true, 'land', 1, true, false],
  van: [130, 110, 100, false, 'land', 1, false, true],
  span: [250, 250, 232, true, 'deck', 1.1, true, false],
  bank: [255, 250, 232, true, 'ford', 0.49, true, false],
  door: [103, 94.804, 91, true, 'land', 1, true, false],
  home: [100, 100, 80, true, 'land', 1, false, false]
};
function sample(t) {
  return Object.fromEntries(
    Object.entries(probes).map(([key, [x, z, from]]) => [
      key,
      [
        t.free(x, z, 0.1),
        t.watercourse.surface(x, z),
        t.moveCost(x, z),
        t.los(x, from, x, z, 1.55, t.eye(x, z, 'prone')),
        t.protectedAt(x, z, 'prone', x, from)
      ]
    ])
  );
}
function record(source, rows, zoom, inside) {
  const t = terrain(rows);
  const compiled = sources[source].compiled;
  if (compiled) {
    // The last two features are the explicitly supplied fence and parked prop.
    // Compare the native mission carriers before any damage or spatial queries.
    const features = t.features.slice(0, -2);
    assert.deepEqual(
      JSON.parse(JSON.stringify(features)),
      compiled.features,
      source + ' compiler vs projected geometry'
    );
  }
  const answers = sample(t);
  assert.deepEqual(
    sample(terrain(rows.map(({ id, variant, physical }) => ({ id, variant, physical })))),
    answers,
    source + ' unloaded geometry'
  );
  const door = t.buildingAt(100, 100).doors[0];
  assert(!t.segmentBlocked(door.ox, door.oz, door.ix, door.iz, 0.15), source + ' blocked opening');
  t.impact(100, 88, 1, 'shell');
  assert(t.free(100, 88, 0.1) && !t.free(90, 88, 0.1), source + ' damaged courtyard wall');
  const cover = Object.fromEntries(rows.map(({ physical: p }) => [p.instance, p.profile]));
  return structuredClone({ rows, answers, cover, order: depth(rows, zoom, inside), frames: manifest.frames });
}

function check(source, scene, crown, inside, season) {
  const expected = art(source === 'builder', crown);
  const seen = new Set();
  for (const { id, physical: p, variant, parts } of scene.rows) {
    const instance = p.instance,
      label = source + ' scene v1/' + instance + ' ';
    assert(!seen.has(instance), label + 'duplicate identity');
    seen.add(instance);
    assert(Object.hasOwn(reference, instance), label + 'unclassified instance');
    const [family, kind, x, z, w, h, angle] = reference[instance];
    assert.equal(id, family, label + 'identity');
    assert.equal(variant ?? null, instance === 'oak' ? crown : kind, label + 'variant');
    assert.equal(p.profile, profiles[id].profile, label + 'profile');
    assert.equal(scene.cover[instance], instance === 'bloom' ? null : family, label + 'cover association');
    assert.deepEqual([p.x, p.z, p.angle, p.mirror], [x, z, angle, false], label + 'anchor');
    assert.deepEqual(p.size, [w, h], label + 'footprint');
    assert.deepEqual(
      parts.map(part => part.role + ':' + (part.frame ?? '')),
      expected[instance],
      label + 'art parts'
    );
    for (const [slot, part] of parts.entries()) {
      const msg = label + slot + ' ';
      assert.equal(part.id, instance + '/' + part.role + '/' + slot, msg + 'part ID');
      assert.deepEqual(part.pivot, [0.5, 0.5], msg + 'pivot');
      assert.equal(part.season, season, msg + 'season');
      assert.equal(part.region, 'normandy', msg + 'region');
      assert(part.corners.flat().every(Number.isFinite), msg + 'bounds');
      if (parts.length === 1 || part.role === 'crown') {
        assert.deepEqual(part.centre, [x, z], msg + 'art anchor');
        assert.deepEqual(part.size, [w, h], msg + 'art dimensions');
      }
      if (part.frame !== null) {
        const frame = scene.frames[part.frame];
        assert(frame && crops[part.frame], msg + 'missing art');
        assert.deepEqual([frame.sheet, ...frame.rect], crops[part.frame], msg + 'atlas crop');
      }
    }
  }
  assert.equal(seen.size, Object.keys(reference).length, source + ' omitted placement');
  assert.equal(scene.order.length, order.length, source + ' ordered part count');
  for (const [i, entry] of order.entries())
    assert.deepEqual(
      scene.order[i],
      [...entry, inside && entry[0] === 'home' ? 0.14 : 1],
      source + ' ' + entry[0] + ' ordering key ' + i
    );
  for (const [key, p] of Object.entries(probes)) {
    assert.deepEqual(scene.answers[key].slice(0, 4), p.slice(3, 7), source + ' ' + key + ' physical queries');
    assert.equal(scene.answers[key][4], p[7], source + ' ' + key + ' cover association');
  }
}
const failures = [
  [
    'identity',
    s => {
      s.rows[1].id = 'field';
    }
  ],
  [
    'atlas crop',
    s => {
      s.frames.oak.rect[0]++;
    }
  ],
  [
    'pivot',
    s => {
      s.rows[1].parts[1].pivot[0] = 0.4;
    }
  ],
  [
    'ordering key',
    s => {
      s.order[1][4] = 0.31;
    }
  ],
  [
    'footprint',
    s => {
      s.rows[2].physical.size[0]++;
    }
  ],
  [
    'cover association',
    s => {
      s.cover.bed = s.cover.bloom;
    }
  ]
];
// Only the three explicit Builder frame names above may differ. Compare every
// remaining field, including all composite corners, pivots and contact shadows.
const common = new Map();
let controls = 0,
  rejected = 0;
for (const [source, { rows: inputs, compiled }] of Object.entries(sources)) {
  if (compiled) {
    assert.deepEqual(compiled.features, sources.campaign.compiled.features, source + ' compiled carriers');
    assert.deepEqual(compiled.fields, sources.campaign.compiled.fields, source + ' compiled fields');
  }
  for (const [crown, season, zoom, inside] of [
    ['oak', 'summer', 1.28, false],
    ['ash', 'winter', 2.56, true],
    ['spruce', 'autumn', 5.12, false]
  ]) {
    const rows = inputs.map(input => {
      const p = { ...input, season };
      if (input.instance === 'oak' && crown !== 'oak') p.key = 'tree/' + crown;
      return project(load(save(p)));
    });
    const scene = record(source, rows, zoom, inside);
    check(source, scene, crown, inside, season);
    const transforms = scene.rows.map(r => ({
      ...r,
      parts: r.parts.map(({ frame, ...geometry }) => geometry)
    }));
    if (source === 'maps') common.set(crown, transforms);
    else assert.deepEqual(transforms, common.get(crown), source + ' transformed parts');
    controls++;
    if (crown !== 'oak') continue;
    for (const [reason, corrupt] of failures) {
      const bad = structuredClone(scene);
      corrupt(bad);
      assert.throws(
        () => check(source, bad, crown, inside, season),
        e => e.code === 'ERR_ASSERTION' && e.message.includes(reason),
        source + ' did not reject ' + reason
      );
      rejected++;
    }
    const duplicate = structuredClone(scene);
    duplicate.rows.push(duplicate.rows[0]);
    assert.throws(() => check(source, duplicate, crown, inside, season), /duplicate identity/);
    const missing = structuredClone(scene);
    delete missing.frames.oak;
    assert.throws(() => check(source, missing, crown, inside, season), /missing art/);
    assert.throws(() => project({ ...inputs[0], key: 'unclassified' }), /unknown key/);
    assert.throws(() => project({ ...inputs[0], size: [0, 1] }), /positive metre size/);
    check(source, scene, crown, inside, season);
  }
}
assert.equal(controls, 12);
assert.equal(rejected, 24);
console.log(
  'M5:',
  controls,
  'clean scenes,',
  order.length,
  'ordered parts each,',
  rejected,
  'targeted rejections, missions v1/v2 and landscapes v1–v5 passed'
);
