// Spec 024 M4. Offline scene adapter. No image, tile, camera or animation
// inputs. Query and damage state belong to one ordinary Terrain per revision.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const terrain = require('../terrain');
const { definitions } = require('./families.cjs');

// Keep the Builder's sanitization, dimensions, openings and surface rules.
// Use the actual portable factory, as the campaign worker does.
const host = { BraidTerrain: terrain, BraidNests: require('../nests') };
const engine = path.resolve(__dirname, '../../tools/defold/road/field/studio/engine.js');
vm.runInNewContext(fs.readFileSync(engine, 'utf8'), host, { filename: engine });
function compileMission(size, objects) {
  return structuredClone(host.MissionEngine.compile({ format: 'braid-mission', version: 1, size, objects }));
}

// Declare every family. Stateful groups and skinned carriers need the source
// compiler's rows. A missing binding must not turn them into decorations.
const profiles = Object.create(null);
function declare(owner, ids) {
  for (const id of ids.split(' ')) {
    assert(!Object.hasOwn(profiles, id), 'duplicate definition ' + id);
    const profile = owner === 'empty' || owner === 'reference' ? null : id;
    profiles[id] = Object.freeze({ profile, owner });
  }
}
declare('empty', 'barrels firewood stump lamp bollard grille flowers laundry awning');
declare('reference', 'landmark objective spawn squad ground-detail street-detail woodland-detail');
declare('rectangle', 'house pillbox field');
declare('circle', 'tree crater foxhole');
declare('line', 'road hedge trench wall');
declare('works', 'tide craft hedgehog shingle supplies stakes gate sandbags teeth wire breach logs');
declare('deck', 'bridge');
declare(
  'source',
  'shrub lane ditch river stream pond rock fence ruin rubble bank car wreck bale cart crates lighthouse skiff dinghy nets post fountain umbrella port-prop bench woodland coast dock shed garden block settlement nest defenses base truck train'
);
Object.freeze(profiles);
assert.equal(Object.keys(profiles).length, definitions.length);
for (const d of definitions) {
  const route = profiles[d.id];
  assert(route, 'unbound definition ' + d.id);
  assert.equal(route.owner === 'empty', d.kind === 'decorative');
  assert.equal(route.owner === 'reference', d.kind === 'reference');
}

function builderObject(id, owner, p, variant) {
  const { x, z, angle, size } = p;
  assert(
    Array.isArray(size) && size.length === 2 && size.every(n => Number.isFinite(n) && n > 0),
    p.instance + ' size'
  );
  const [w, h] = size;
  if (owner === 'circle') {
    assert(w === h, p.instance + ' circular size');
    return { type: id, x, z, r: w / 2 };
  }
  if (owner === 'rectangle') {
    // Preserve authored metadata when available. It never determines extents.
    const box = {
      type: id === 'field' ? 'field' : 'house',
      x,
      z,
      w,
      h,
      angle: ((angle % (Math.PI * 2)) * 180) / Math.PI
    };
    if (id === 'pillbox') box.skin = id;
    if (id === 'house' && ['clay', 'slate', 'tin'].includes(variant)) box.roof = variant;
    if (id === 'field' && ['wheat', 'plough', 'green'].includes(variant)) box.crop = variant;
    return box;
  }
  // The Builder stores endpoints. Only the mission compiler converts full
  // width into a half width and splits long rows.
  const dx = (Math.cos(angle) * w) / 2,
    dz = (Math.sin(angle) * w) / 2;
  return {
    type: owner === 'works' ? 'wall' : id,
    x: x - dx,
    z: z - dz,
    x2: x + dx,
    z2: z + dz,
    w: h,
    ...(owner === 'works' ? { skin: id } : {})
  };
}

function readGeometry(
  previous,
  rows,
  { sceneGeometry = 0, size = 500, watercourse = null, bindings = new Map() } = {}
) {
  assert(sceneGeometry === 0 || sceneGeometry === 1, 'invalid sceneGeometry');
  if (!sceneGeometry) return previous;
  const seen = new Set(),
    used = new Set(),
    objects = [],
    carriers = [];
  const positive = n => Number.isFinite(n) && n > 0;
  function claim(object) {
    assert(object && !used.has(object), 'duplicate geometry carrier');
    used.add(object);
  }
  for (const { id, physical: p, variant } of rows) {
    const route = profiles[id];
    assert(route && route.owner !== 'reference', 'unknown geometry definition ' + id);
    assert(p && p.profile === route.profile, 'wrong profile ' + id);
    assert(
      typeof p.instance === 'string' && p.instance.trim() && !seen.has(p.instance),
      'duplicate or invalid instance'
    );
    seen.add(p.instance);
    assert(
      [p.x, p.z, p.angle].every(Number.isFinite) && typeof p.mirror === 'boolean',
      p.instance + ' transform'
    );
    if (route.owner === 'empty') continue;
    assert(p.x >= 0 && p.z >= 0 && p.x <= size && p.z <= size, 'out of bounds ' + p.instance);
    if (route.owner === 'deck') {
      // Bridge parts are already included in the world's surface query.
      const deck = watercourse?.bridges?.find(b => b.x === p.x && b.z === p.z);
      assert(
        deck && p.angle === (deck.a || 0) && p.size?.[0] === 2 * deck.hw && p.size[1] === 2 * deck.hd,
        'unmatched deck ' + p.instance
      );
      claim(deck);
    } else if (route.owner === 'source' || bindings.has(p.instance)) {
      // Explicit projection supplied by the original generator, keyed by
      // stable instance. Never approximate a carrier from an atlas rectangle.
      const source = bindings.get(p.instance);
      assert(source, 'missing source geometry ' + p.instance);
      assert.deepEqual(source.physical, p, 'stale source geometry ' + p.instance);
      assert(
        Array.isArray(source.features) && source.features.length,
        'missing source features ' + p.instance
      );
      for (const f of source.features) {
        assert(
          f && typeof f.type === 'string' && Number.isFinite(f.x) && Number.isFinite(f.z),
          'invalid source feature'
        );
        if (f.type === 'trench')
          assert([f.x2, f.z2].every(Number.isFinite) && positive(f.w), 'trench extent');
        else if (f.hw != null)
          assert(positive(f.hw) && positive(f.hd) && Number.isFinite(f.a ?? 0), 'rectangle extent');
        else assert(positive(f.r), 'circle extent');
        if (f.h != null) assert(Number.isFinite(f.h), 'feature height');
        claim(f);
        carriers.push({ before: objects.length, feature: f });
      }
    } else objects.push(builderObject(id, route.owner, p, variant));
  }
  const map = compileMission(size, objects);
  if (carriers.length) {
    // Query tie breaks and damage IDs depend on feature order. Validate the
    // whole Builder budget above, then interleave runs with source groups.
    const ordered = [];
    let start = 0;
    for (const { before, feature } of structuredClone(carriers)) {
      if (before > start) ordered.push(...compileMission(size, objects.slice(start, before)).features);
      ordered.push(feature);
      start = before;
    }
    if (start < objects.length) ordered.push(...compileMission(size, objects.slice(start)).features);
    map.features = ordered;
  }
  return terrain.create({ ...map, watercourse, destruction: true });
}
module.exports = { profiles, readGeometry, compileMission };
