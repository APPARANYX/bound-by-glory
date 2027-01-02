// Offline authoring contract. Run with --hinterland <checkout> to compare #1418.
'use strict';
const assert = require('node:assert/strict');
const { manifest, project, readCatalog, validate, save, load } = require('./manifest.cjs');
const truck = require('../sprites/trucks/trucks.json');
const { checkSheets } = require('./art-sheets.cjs');
const base = { instance: 'a', key: 'tree', x: 10, z: 25, angle: 0, size: [8, 8] };
const at = (key, options) => ({ ...base, key, ...options });
const draw = (key, options) => project(at(key, options));
const close = (n, expected) => assert(Math.abs(n - expected) < 1e-9, n + ' != ' + expected);

async function check() {
  const legacy = {};
  assert.equal(readCatalog(legacy), legacy);
  assert.equal(readCatalog(legacy, 0), legacy);
  assert.equal(readCatalog(legacy, 1), manifest);
  assert.throws(() => readCatalog(legacy, '1'));
  const defs = Object.values(manifest.definitions);
  assert.equal(defs.length, 76);
  assert.equal(defs.filter(d => d.label === 'Tree').length, 1);
  validate(manifest);
  validate(JSON.parse(JSON.stringify(manifest)));
  let aliases = 0;
  for (const [key, alias] of Object.entries(manifest.aliases)) {
    const d = manifest.definitions[alias.id];
    if (d.kind === 'reference') {
      assert.throws(() => draw(key), /non-placeable/);
      continue;
    }
    const view = draw(key);
    assert.equal(view.id, alias.id);
    assert.equal(view.physical.profile, d.profile);
    assert.deepEqual(load(save(at(key))), at(key));
    if (alias.variant) assert.equal(view.variant, alias.variant);
    if (d.owner) assert.equal(view.parts[0].owner, d.owner);
    else
      assert(
        view.parts.some(p => p.frame && manifest.frames[p.frame]),
        key
      );
    aliases++;
  }
  console.log(aliases, 'placeable keys,', defs.filter(d => d.owner).length, 'external visual owners');
  const clay = draw('house/clay'),
    facade = draw('house/clay', { source: 'builder' });
  assert.deepEqual(manifest.frames[clay.parts[0].frame].rect, [277, 24, 332, 367]);
  assert.deepEqual(manifest.frames[facade.parts[0].frame].rect, [20, 23, 588, 365]);
  assert.deepEqual(clay.physical, facade.physical);
  assert.equal(draw('trench/bay').parts[0].frame, 'land/bay');
  assert.equal(draw('prop/17').parts[0].frame, 'prop/17');
  assert.equal(draw('ruin', { source: 'landscape' }).parts[0].frame, 'land/ruin');
  assert.throws(() => load(JSON.stringify({ schema: manifest.schema, content: 'old', placement: base })));
  const mutate = change => {
    const copy = structuredClone(manifest);
    change(copy);
    assert.throws(() => validate(copy));
  };
  mutate(m => delete m.frames.oak);
  mutate(m => (m.frames['front wheels'].packed.sequence[3][2] = 5000));
  mutate(m => (m.frames.oak.rect[0] = -1));
  mutate(m => (m.frames.oak.rect[2] = 0));
  mutate(m => (m.frames.crater.packed.rect[0] = 1000));
  mutate(m => (m.definitions.tree.profile = 'house'));
  const cart = draw('cart/straw', { angle: Math.PI / 2, size: undefined }).parts[0];
  assert.deepEqual(cart.size, [3.9, 4.6]);
  assert.deepEqual(cart.pivot, [0.5, 0.5]);
  close(cart.corners[0][0], 10 - 2.3);
  close(cart.corners[0][1], 25 - 1.95);
  const mirrored = draw('cart/straw', { angle: Math.PI / 2, mirror: true, size: undefined });
  close(mirrored.parts[0].corners[0][1], 25 + 1.95);
  const north = draw('oak', { space: 'northwest', y: 75, z: undefined, height: 100, angle: 0.8 });
  assert.deepEqual(north.parts.at(-1).centre, [10, 25]);
  close(north.parts.at(-1).angle, -0.8);
  for (const variant of ['oak', 'ash', 'spruce']) {
    const winter = at('tree', { variant, season: 'winter', region: 'ardennes' });
    assert.deepEqual(load(save(winter)), winter);
    const { parts, physical } = project(winter);
    assert.deepEqual(physical, draw('oak').physical);
    assert.equal(parts.filter(p => p.role === 'shadow').length, 1);
    assert.equal(parts.at(-1).animation, 'wind');
    assert.equal(parts.at(-1).frame, variant);
    assert.equal(parts.at(-1).season, 'winter');
  }
  for (const [variant, body] of [
    ['allies', 'us body'],
    ['axis', 'ge body']
  ]) {
    const pose = draw('truck/' + variant, { size: undefined, angle: Math.PI / 2 });
    const layers = pose.parts.filter(p => p.role !== 'shadow');
    assert.deepEqual(
      layers.map(p => p.frame),
      ['rear wheels', 'front wheels', body]
    );
    for (const part of layers) {
      const source = truck.frames[part.frame];
      assert.deepEqual(part.size, source.size);
      close(part.centre[0], 10 - source.centre[1]);
      close(part.centre[1], 25 + source.centre[0]);
    }
    assert.equal(pose.physical.profile, 'truck');
  }
  assert.equal(draw('van').parts.length, 1);
  for (const frame of ['rear wheels', 'front wheels']) {
    const axle = draw('truck/' + frame, { size: undefined });
    assert.deepEqual(
      axle.parts.map(p => p.frame),
      [frame]
    );
    assert.equal(axle.variant, undefined);
    close(axle.parts[0].centre[1], 25 + truck.frames[frame].centre[1]);
  }
  for (const type of ['stone', 'timber']) {
    const b = draw('bridge/' + type, { size: [30, 6], angle: Math.PI / 2 });
    const deck = b.parts.filter(p => p.role === 'deck');
    assert.equal(deck.length, 3);
    assert.equal(deck[0].size[0], 6);
    close(deck[0].size[1], 10.01);
    close(deck[0].angle, 0);
    close(deck[0].centre[1], 34.995);
    assert.equal(b.parts.filter(p => p.role === 'threshold').length, 2);
    assert.equal(b.parts.filter(p => p.role === 'shadow').length, 1);
    for (const p of b.parts.filter(p => p.role === 'threshold')) assert.deepEqual(p.uv, [0, 0, 0.21, 1]);
    assert.equal(b.parts.filter(p => p.role === 'cap').length, 4);
    assert.equal(b.parts[0].centre[0], 11.65);
    assert.equal(b.parts[0].centre[1], 22.85);
    assert.equal(new Set(b.parts.map(p => p.id)).size, b.parts.length);
  }
  assert.deepEqual(manifest.frames.crater.rect, [0, 835, 415, 419]);
  assert.deepEqual(manifest.frames.crater.packed.rect, [775, 256, 242, 242]);
  for (const bad of [
    { source: 'unknown' },
    { key: 'missing' },
    { key: 'spawn' },
    { key: 'oak', variant: 'ash' },
    { variant: 'unknown' },
    { season: 'icy' },
    { region: 'elsewhere' },
    { x: NaN },
    { angle: Infinity },
    { size: [-1, 2] },
    { size: [0, 1] },
    { size: [1] },
    { space: 'northwest' },
    { mirror: 1 },
    { profile: 'house' },
    { instance: '' }
  ])
    assert.throws(() => save({ ...base, ...bad }), JSON.stringify(bad));
  assert.throws(() => load('{"schema":0}'));
  const i = process.argv.indexOf('--hinterland');
  if (i >= 0) assert(process.argv[i + 1], 'expected pinned checkout');
  await checkSheets(manifest, i >= 0 ? process.argv[i + 1] : null);
  console.log('M2 artwork, packed crops, transforms, variants, save/load and rollback passed');
}
check().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
