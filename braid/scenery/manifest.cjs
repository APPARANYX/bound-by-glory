// Spec 024 M2. Compile the existing identities and crops offline. Only a data manifest
// crosses the authoring boundary. No gameplay module loads this file.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { catalog, audit } = require('./inventory.cjs');
const { artwork } = require('./art-sheets.cjs');
const { projectParts } = require('./art-transform.cjs');
const schema = 1;
const seasons = ['summer', 'spring', 'autumn', 'winter'];
const regions = ['normandy', 'ardennes', 'tuscany', 'polders', 'desert'];
const profile = d => (['reference', 'decorative'].includes(d.kind) ? null : d.id);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function compile() {
  const art = artwork();
  const definitions = Object.fromEntries(
    catalog.definitions.map(d => [
      d.id,
      {
        ...d,
        profile: profile(d),
        variants: [],
        frames: [],
        pivot: [0.5, 0.5],
        sizing: 'authored-metres',
        animation: 'static',
        shadow: 'owner',
        recipe: d.kind === 'reference' ? 'reference' : 'owner'
      }
    ])
  );
  const keys = [...Object.keys(definitions), ...catalog.aliases.map(([key]) => key)];
  const { resolved } = audit(
    catalog,
    keys.map(key => ({ source: 'catalog', key, count: 1 }))
  );
  const aliases = Object.create(null);
  for (const { key, id, variant } of resolved) {
    aliases[key] = variant ? { id, variant } : { id };
    const list = definitions[id].variants;
    if (variant && !list.includes(variant)) list.push(variant);
  }
  // Preserve specific crops (e.g. port vs landscape pier) even if identity is shared.
  for (const key of Object.keys(art.frames)) {
    if (key.startsWith('builder/') || key.startsWith('land/') || key.includes(' ')) continue;
    definitions[aliases[key].id].frames.push(key);
  }
  function recipe(id, name, frames, options = {}) {
    const d = definitions[id];
    d.frames = [...new Set([...d.frames, ...frames])];
    Object.assign(d, { recipe: name }, options);
  }
  for (const id of ['tree', 'shrub']) recipe(id, 'crown', [], { animation: 'wind', shadow: 'canopy' });
  recipe('hedge', 'crown', ['thorn', 'bramble'], { shadow: 'canopy' });
  recipe('truck', 'parked', ['land/van', 'rear wheels', 'front wheels', 'us body', 'ge body'], {
    shadow: 'contact',
    sizing: 'atlas-metres'
  });
  recipe('bridge', 'span', ['land/stone', 'land/timber', 'land/setts', 'land/earth', 'village/limestone'], {
    shadow: 'world-offset'
  });
  for (const id of ['bale', 'cart', 'crates', 'barrels', 'firewood'])
    recipe(
      id,
      'variant',
      definitions[id].variants.map(v => 'land/' + id + '/' + v),
      { sizing: 'atlas-metres' }
    );
  recipe('house', 'roof', [
    'land/townhouse',
    'land/terrace',
    'land/mill',
    'land/steeple',
    'land/hatch',
    'land/skylight'
  ]);
  recipe('base', 'variant', ['land/tent', 'land/stores', 'land/radio']);
  recipe('field', 'field', ['land/grass', 'land/earth', 'land/wheat']);
  recipe('car', 'variant', []);
  for (const id of ['river', 'stream', 'pond'])
    recipe(
      id,
      'surface',
      ['land/water', 'land/current', 'land/foam', 'land/reeds', 'land/soil', 'land/shingle'],
      { animation: 'water' }
    );
  for (const [id, key] of Object.entries({
    lane: 'land/lane',
    coast: 'land/sand',
    dock: 'land/pier',
    wall: 'village/limestone',
    rock: 'rubble',
    fence: 'fence',
    trench: 'trench',
    foxhole: 'pit',
    crater: 'crater',
    rubble: 'rubble',
    ruin: 'village/broken',
    train: 'prop/12',
    wreck: 'prop/8',
    post: 'prop/27',
    'port-prop': 'prop/25',
    awning: 'prop/28',
    garden: 'land/setts',
    lighthouse: 'land/lighthouse',
    skiff: 'land/skiff',
    dinghy: 'land/dinghy',
    nets: 'land/nets',
    fountain: 'land/fountain',
    umbrella: 'land/umbrella',
    stump: 'land/stump',
    bench: 'bench',
    lamp: 'lamp',
    bollard: 'bollard',
    grille: 'grille',
    flowers: 'flowers'
  }))
    recipe(id, 'single', [key], { primary: key });
  // Procedural geometry, groups and live-state drawings need their original owner.
  // Do not replace them with a guessed frame or infer a collision box from art.
  const owners = {
    'braid/terrain-art.js': ['road', 'bank', 'shed'],
    'braid/nests.js': ['nest'],
    'braid/street-life.js': ['laundry'],
    'braid/woodland.js': ['woodland'],
    'braid/climate.js': ['block'],
    'tools/defold/road/field/render.js': ['tide', 'shingle', 'stakes', 'gate', 'sandbags', 'breach', 'logs'],
    'tools/defold/road/field/props.js': ['hedgehog', 'teeth'],
    'tools/defold/road/field/studio/defenses.js': ['craft', 'supplies', 'wire', 'pillbox'],
    '#1418/hinterland-paint.js': ['settlement', 'ditch', 'defenses']
  };
  for (const [owner, ids] of Object.entries(owners)) for (const id of ids) definitions[id].owner = owner;
  for (const key of Object.keys(art.frames).filter(k => k.startsWith('builder/'))) {
    const type = key.split('/')[1];
    const id = ['woodland', 'wall', 'trench'].includes(type) ? type : type === 'broken' ? 'ruin' : 'house';
    definitions[id].frames.push(key);
  }
  for (const id of ['crater', 'rubble', 'ruin']) definitions[id].frames.push('land/' + id);
  definitions.trench.frames.push('land/bay');
  definitions.woodland.frames.push(...['leaves', 'logs', 'moss', 'fern'].map(k => 'land/' + k));
  definitions.road.frames.push('land/pavers');
  for (const id of ['cart', 'crates', 'barrels', 'awning']) definitions[id].frames.push('land/' + id);
  const body = {
    schema,
    ...art,
    hinterland: require('./hinterland-pin.json').revision,
    definitions,
    aliases,
    seasons,
    regions,
    migrations: [],
    reserved: []
  };
  return { ...body, content: digest(body) };
}

function validate({ content, ...m }) {
  assert.equal(m.schema, schema, 'scenery schema');
  for (const row of catalog.definitions) {
    const d = m.definitions[row.id];
    assert(d && d.id === row.id && d.profile === profile(row), row.id + ' physical identity');
    if (d.recipe === 'owner') assert(d.owner, row.id + ' owner');
    else if (d.recipe !== 'reference') assert(d.frames.length, row.id + ' missing artwork');
    for (const key of d.frames) assert(Object.hasOwn(m.frames, key), row.id + ' missing ' + key);
  }
  const referenced = new Set(Object.values(m.definitions).flatMap(d => d.frames));
  for (const [key, frame] of Object.entries(m.frames)) {
    assert(referenced.has(key), 'unassigned crop ' + key);
    for (const f of [frame, frame.packed].filter(Boolean)) {
      const [width, height] = m.sheets[f.sheet] || [];
      if (f.sequence) assert.deepEqual(f.rect, f.sequence[0], key + ' parked frame');
      for (const rect of f.sequence || [f.rect]) {
        const [x, y, w, h] = rect;
        assert(
          rect.length === 4 &&
            rect.every(Number.isSafeInteger) &&
            x >= 0 &&
            y >= 0 &&
            w > 0 &&
            h > 0 &&
            x + w <= width &&
            y + h <= height,
          key + ' crop on ' + f.sheet
        );
      }
    }
  }
  assert.equal(digest(m), content, 'scenery content revision');
  assert.equal(content, manifest.content, 'unapproved revision');
}
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) freeze(item);
  }
  return value;
}
const manifest = freeze(compile());
validate(manifest);
function readCatalog(previous, sceneCatalog = 0) {
  assert(sceneCatalog === 0 || sceneCatalog === 1, 'invalid sceneCatalog');
  return sceneCatalog ? manifest : previous;
}
function project(input) {
  const { key, instance, season = 'summer', region = 'normandy' } = input;
  const label = 'scenery v' + schema + ' ' + instance + '/' + key;
  assert(typeof instance === 'string' && instance.trim(), label + ' instance');
  assert(typeof key === 'string' && Object.hasOwn(manifest.aliases, key), label + ' unknown key');
  const alias = manifest.aliases[key],
    d = manifest.definitions[alias.id];
  assert(d.recipe !== 'reference', label + ' non-placeable');
  assert(
    ['world', 'builder', 'landscape'].includes(input.source === undefined ? 'world' : input.source),
    label + ' source'
  );
  const allowed = [
    'instance',
    'key',
    'variant',
    'season',
    'region',
    'source',
    'x',
    'y',
    'z',
    'height',
    'space',
    'angle',
    'mirror',
    'size'
  ];
  for (const field of Object.keys(input)) assert(allowed.includes(field), label + ' unsupported ' + field);
  assert(seasons.includes(season) && regions.includes(region), label + ' environment');
  const variant = input.variant === undefined ? alias.variant : input.variant;
  assert(!alias.variant || variant === alias.variant, label + ' conflicting variant');
  if (variant !== undefined) assert(d.variants.includes(variant), label + ' variant');
  return projectParts(manifest, d, { ...input, variant, season, region }, label);
}

// Version only this offline placement envelope. Leave existing mission and v1–v5 files alone.
function save(placement) {
  project(placement);
  return JSON.stringify({ schema, content: manifest.content, placement });
}
function load(text) {
  const data = JSON.parse(text);
  assert(data.schema === schema && data.content === manifest.content, 'unsupported scenery revision');
  project(data.placement);
  return data.placement;
}
module.exports = { manifest, readCatalog, validate, project, save, load };
