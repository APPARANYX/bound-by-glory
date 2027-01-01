'use strict';
// M1 is a read-only crosswalk. Keep source namespaces distinct, especially
// geometry carriers, atlas slots, live actors and the author's variant names.
const definitions = [],
  aliases = [],
  exclusions = [];
function family(id, label, kind, keys = []) {
  definitions.push({ id, label, kind });
  for (const key of keys) aliases.push([key, id]);
}
function variants(id, names) {
  for (const name of names) aliases.push([id + '/' + name, id, name]);
}
function exclude(owner, reason, keys) {
  for (const key of keys) exclusions.push({ key, owner, reason });
}

family('tree', 'Tree', 'physical', ['terrain/hedge']);
for (const name of ['oak', 'ash', 'spruce']) aliases.push([name, 'tree', name], ['tree/' + name, name]);
family('shrub', 'Shrub', 'physical', ['terrain/shrub']);
family('hedge', 'Hedgerow', 'physical', ['terrain/hedgerow']);
for (const name of ['thorn', 'bramble'])
  aliases.push([name, 'shrub', name], ['hedge/' + name, 'hedge', name]);
family('field', 'Field', 'composite');
variants('field', ['green', 'wheat', 'plough']);
for (const crop of ['pasture', 'meadow', 'wheat', 'soil']) aliases.push(['parcel/' + crop, 'field', crop]);
family('woodland', 'Woodland', 'composite', ['parcel/wood']);
family('road', 'Road', 'physical');
family('lane', 'Sunken lane', 'physical');
family('ditch', 'Ditch', 'physical');
family('bridge', 'Bridge', 'composite');
variants('bridge', ['stone', 'timber']);
family('coast', 'Shore', 'composite', ['sand']);
family('river', 'River', 'physical');
family('stream', 'Stream', 'physical');
family('pond', 'Pond', 'physical');
family('dock', 'Pier', 'composite', ['pier']);
family('wall', 'Wall', 'physical', ['terrain/cwall', 'kind/stone', 'stone', 'site/wall', 'coping']);
family('rock', 'Rock pile', 'physical', ['terrain/wall']);
family('fence', 'Fence', 'physical');
family('house', 'House', 'composite', [
  'kind/house',
  'terrain/building',
  'terrain/floor',
  'terrain/bwall',
  'terrain/sill',
  'door',
  'opening',
  'shop',
  'townhouse',
  'terrace',
  'mill',
  'role/cottage',
  'role/market',
  'role/church'
]);
variants('house', ['clay', 'slate', 'tin']);
for (let i = 0; i < 4; i++) aliases.push(['roof/' + i, 'house', 'block-' + i]);
family('shed', 'Shed', 'composite', ['kind/shed']);
family('garden', 'Garden', 'composite', ['role/garden']);
family('block', 'City block', 'composite');
variants('block', ['housing', 'square', 'park', 'camp', 'warehouse']);
family('settlement', 'Settlement', 'composite', ['site/farm', 'site/hamlet', 'site/village']);
family('landmark', 'Landmark group', 'reference');
family('ruin', 'Ruin', 'physical');
family('rubble', 'Rubble', 'physical', ['site/rubble']);
family('bank', 'Bank', 'physical', ['site/bank']);
family('trench', 'Trench', 'composite', [
  'terrain/trench',
  'stamp/trench',
  'trench/stamp',
  'trench/bay',
  'bay'
]);
family('foxhole', 'Foxhole', 'physical', ['terrain/foxhole', 'stamp/foxhole', 'pit']);
family('crater', 'Crater', 'physical', ['terrain/crater', 'stamp/crater']);
family('nest', 'Emplacement', 'composite', ['kind/nest']);
family('pillbox', 'Pillbox', 'composite', ['house/pillbox']);
family('defenses', 'Field defenses', 'composite');
family('base', 'Spawn base', 'composite');
for (const key of ['tent', 'stores', 'radio']) aliases.push([key, 'base', key], ['base/' + key, key]);
// The wall tool carries distinct authored works. Never infer shared collision
// from that serialization detail or from a shared picture.
for (const [name, label] of Object.entries({
  tide: 'Tide line',
  craft: 'Landing craft',
  hedgehog: 'Hedgehog',
  shingle: 'Shingle',
  supplies: 'Supplies',
  stakes: 'Stakes',
  gate: 'Gate',
  sandbags: 'Sandbags',
  teeth: 'Dragon teeth',
  wire: 'Wire',
  breach: 'Breach',
  logs: 'Logs'
})) {
  family(name, label, 'physical', ['wall/' + name, 'works/' + name]);
}
aliases.push(['site/wire', 'wire'], ['site/teeth', 'teeth'], ['terrain/breach', 'breach']);
family('objective', 'Objective', 'reference');
family('spawn', 'Spawn', 'reference');
family('squad', 'Squad', 'reference');
aliases.push(['us', 'squad', 'us'], ['ge', 'squad', 'ge']);

family('truck', 'Truck', 'composite', ['truck/rear wheels', 'truck/front wheels']);
variants('truck', ['civilian', 'allies', 'axis']);
aliases.push(['van', 'truck/civilian'], ['truck/us body', 'truck/allies'], ['truck/ge body', 'truck/axis']);
family('car', 'Parked car', 'physical');
variants('car', ['1', '2', '3', '4']);
family('wreck', 'Wreck', 'physical');
family('train', 'Train', 'composite');
family('bale', 'Hay bale', 'physical');
family('cart', 'Cart', 'physical');
family('crates', 'Crates', 'physical');
family('barrels', 'Barrels', 'decorative');
family('firewood', 'Firewood', 'decorative');
variants('bale', ['bound']);
variants('cart', ['straw', 'produce']);
variants('crates', ['wood']);
variants('barrels', ['oak']);
variants('firewood', ['split']);
for (const [id, label] of Object.entries({
  lighthouse: 'Lighthouse',
  skiff: 'Skiff',
  dinghy: 'Dinghy',
  nets: 'Nets',
  post: 'Port post',
  fountain: 'Fountain',
  umbrella: 'Umbrella',
  'port-prop': 'Port obstacle',
  bench: 'Bench'
}))
  family(id, label, 'physical');
for (const [id, label] of Object.entries({
  stump: 'Stump',
  lamp: 'Lamp',
  bollard: 'Bollard',
  grille: 'Grille',
  flowers: 'Flowers',
  laundry: 'Laundry',
  awning: 'Awning'
}))
  family(id, label, 'decorative');
aliases.push(['seat', 'bench'], ['street/line', 'laundry']);
for (const k of ['bench', 'seat', 'lamp', 'bollard', 'flowers', 'grille']) aliases.push(['street/' + k, k]);

// Slots with no independent placement contract remain atlas references.
// A new slot must be classified here and cannot inherit a catch-all ID.
family('ground-detail', 'Ground detail frame', 'reference');
family('street-detail', 'Street detail frame', 'reference');
family('woodland-detail', 'Woodland detail frame', 'reference');
function slots(prefix, targets) {
  targets.forEach((target, i) => aliases.push([prefix + '/' + i, target]));
}
const ground = 'ground-detail',
  street = 'street-detail';
slots('prop', [
  ground,
  ground,
  'crates/wood',
  'rubble',
  'stump',
  ground,
  ground,
  ground,
  'wreck',
  'cart/straw',
  'wreck',
  'rubble',
  'train',
  'train',
  'fountain',
  'ruin',
  'role/church',
  'lighthouse',
  'skiff',
  'dinghy',
  'pier',
  'nets',
  ground,
  'tree',
  'bale/bound',
  'port-prop',
  'fence',
  'post',
  'awning',
  'umbrella',
  'mill',
  'van'
]);
slots('street', [
  street,
  street,
  street,
  street,
  street,
  street,
  street,
  'firewood/split',
  'cart/produce',
  street,
  'barrels/oak',
  street,
  'flowers',
  street,
  street,
  street
]);
slots('woodland', Array(9).fill('woodland-detail'));
slots('regional', ['tree', 'tree', 'tree', 'mill', 'house', 'house', 'house', 'rock', 'tree']);
for (const material of ['clay', 'slate', 'tin']) aliases.push(['village/' + material, 'house/' + material]);
aliases.push(
  ['village/broken', 'ruin'],
  ['village/limestone', 'wall'],
  ['village/rail', 'fence'],
  ['village/post', 'fence'],
  ['village/oakFloor', 'house']
);

exclude('Mission engine', 'Scenario instructions and annotations have no independent scenery placement.', [
  'orders',
  'groups',
  'zones',
  'site/marker'
]);
exclude('Hinterland', 'Preview markers do not create campaign objectives.', ['landscape-marker']);
exclude('Battle world', 'Live units and their collision proxies are owned by simulation.', [
  'vehicle/M5A1 Stuart',
  'vehicle/M4A3 Sherman',
  'vehicle/M4A3E2 Jumbo',
  'vehicle/Panzer II Luchs',
  'vehicle/Panzer IV H',
  'vehicle/Tiger I',
  'terrain/hull',
  'packet/trucks',
  'packet/armor',
  'packet/men',
  'packet/squads',
  'packet/air'
]);
exclude('Defold actor renderer', 'Actor clips and settled poses are presentation records.', [
  'actor',
  'settled-body',
  'crew/us/gunner.webp',
  'crew/us/assistant.webp',
  'crew/ge/gunner.webp',
  'crew/ge/assistant.webp'
]);
exclude(
  'Defold battle packet',
  'Transient view, simulation, damage or HUD data cannot instantiate scenery.',
  [
    'time',
    'ended',
    'winner',
    'player',
    'living',
    'shots',
    'thrown',
    'explosions',
    'revision',
    'demolition',
    'effects',
    'objectives',
    'joined',
    'mortars',
    'fx',
    'posts',
    'pools',
    'symbols',
    'lost',
    'impacts',
    'inside',
    'scars',
    'ruins',
    'roofs',
    'line',
    'hud',
    'pv',
    'dial',
    'feel',
    'toast',
    'sound',
    'views',
    'fogGeo',
    'drop',
    'supportPoints',
    'airAudit',
    'setup'
  ].map(k => 'packet/' + k)
);
exclude('Climate painter', 'Animated atmosphere belongs to the scene.', ['smoke']);
exclude(
  'Scenery library',
  'Sheet containers hold parts, not additional placements.',
  [
    'terrain-normandy',
    'normandy-gardens',
    'normandy-setts',
    'normandy-details',
    'normandy-village',
    'normandy-grass',
    'normandy-earth',
    'normandy-wheat',
    'normandy-woodland',
    'normandy-crossings',
    'normandy-spans',
    'normandy-lanes',
    'normandy-seasons',
    'normandy-tide',
    'normandy-port',
    'normandy-town',
    'normandy-life',
    'normandy-blocks',
    'camp',
    'trucks'
  ].map(k => 'sheet/' + k)
);
exclude(
  'Defold exporter',
  'Generated entry points and atlas containers have no standalone object identity.',
  [
    'mission-builder.html',
    'battle.js',
    'road-battle.js',
    'sheets.json',
    'sheets/settled.png',
    'ahead.json',
    'hinterland-game.js',
    'hinterland.js',
    'hinterland-paint.js',
    'scenery-library.js',
    'hinterland-preview.js',
    'hinterland.html'
  ].map(k => 'package/' + k)
);
module.exports = { definitions, aliases, exclusions };
