// Shared authoring catalog. A sprite choice is a variation of an object,
// never a second tool or a new mission type.
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./hinterland-game.cjs'));
  else root.BraidScenery = factory(root.BraidHinterlandGame);
})(globalThis, function (game) {
  'use strict';
  const trees = { oak: [0, 0, 414, 417], ash: [418, 0, 411, 417], spruce: [840, 0, 414, 417] };
  const shrubs = { thorn: [0, 418, 414, 412], bramble: [418, 418, 418, 412] };
  const atlasFrames = [...Object.values(trees), ...Object.values(shrubs)];
  // Keep the existing painter's sprite order and facade-inclusive building crops.
  const missionFrames = [...atlasFrames, [842, 424, 412, 406], [0, 835, 415, 419], [432, 875, 380, 358]];
  const facades = { clay: [20, 23], slate: [644, 23], tin: [644, 425], broken: [20, 425] };
  const gardenFrames = { flowers: [619, 416, 307, 318] };
  const setts = [0, 0, 512, 512];
  // Campaign source rectangles: terrain-art.js, woodland.js and climate.js.
  // Keep the original sheet pixels, not approximated whole-quadrant crops.
  const roofFrames = { clay: [277, 24, 332, 367], slate: [893, 24, 341, 367], tin: [646, 426, 588, 367] };
  const villageFrames = {
    ...roofFrames,
    limestone: [20, 840, 1214, 83],
    rail: [86, 986, 314, 33],
    post: [413, 969, 49, 50]
  };
  const detailFrames = {
    steeple: [850, 16, 381, 375],
    awning: [845, 850, 395, 382],
    hatch: [19, 849, 374, 384],
    skylight: [439, 432, 369, 380]
  };
  const crossingFrames = {
    shingle: [4, 631, 619, 619],
    reeds: [631, 4, 619, 619],
    soil: [631, 631, 619, 619]
  };
  const spanFrames = { stone: [3, 627, 623, 616], timber: [633, 3, 623, 616] };
  const woodlandFrames = {
    leaves: [240, 4, 230, 228],
    logs: [0, 282, 237, 134],
    moss: [478, 481, 238, 237],
    fern: [4, 4, 223, 233]
  };
  const waterFrames = {
    water: [4, 4, 619, 619],
    current: [631, 4, 619, 619],
    pavers: [643, 649, 588, 508],
    foam: [4, 631, 619, 619]
  };
  const laneFrame = [0, 36, 512, 440];
  // Plan views from climate.js (town and port) and street-life.js.
  // A cart's cargo and a bale's binding are variations, not object IDs.
  const props = {
    bale: { label: 'Hay bale', variants: { bound: ['normandy-port', [22, 689, 279, 280], 3.2, 4.4] } },
    cart: {
      label: 'Cart',
      variants: {
        straw: ['normandy-town', [330, 625, 274, 298], 3.9, 4.6],
        produce: ['normandy-life', [0, 639, 312, 288], 4.6, 3.9]
      }
    },
    crates: { label: 'Crates', variants: { wood: ['normandy-town', [646, 24, 278, 277], 2.6, 2.6] } },
    barrels: { label: 'Barrels', variants: { oak: ['normandy-life', [334, 644, 277, 288], 2.4, 2.5] } },
    firewood: { label: 'Firewood', variants: { split: ['normandy-life', [937, 345, 316, 247], 3.5, 2.6] } }
  };
  const sheetFrames = {
    'terrain-normandy': [...missionFrames],
    'normandy-gardens': Object.values(gardenFrames),
    'normandy-setts': [setts],
    'normandy-details': Object.values(detailFrames),
    'normandy-village': Object.values(villageFrames),
    'normandy-grass': [[0, 0, 1254, 1254]],
    'normandy-earth': [[0, 0, 1254, 1254]],
    'normandy-wheat': [[0, 0, 1254, 1254]],
    'normandy-woodland': Object.values(woodlandFrames),
    'normandy-crossings': Object.values(crossingFrames),
    'normandy-spans': Object.values(spanFrames),
    'normandy-lanes': [laneFrame],
    'normandy-seasons': [waterFrames.water],
    'normandy-tide': [waterFrames.current, waterFrames.foam, waterFrames.pavers]
  };
  for (const prop of Object.values(props))
    for (const [sheet, rect] of Object.values(prop.variants)) (sheetFrames[sheet] ??= []).push(rect);
  // Additional landscape variants use the same approved campaign sheets.
  const landscapeFrames = {
    sand: ['normandy-seasons', [632, 6, 614, 614]],
    pier: ['normandy-port', [16, 371, 280, 315]],
    lighthouse: ['normandy-port', [321, 30, 302, 332]],
    skiff: ['normandy-port', [708, 0, 168, 360]],
    dinghy: ['normandy-port', [1008, 32, 170, 317]],
    nets: ['normandy-port', [308, 370, 326, 302]],
    van: ['normandy-port', [1011, 935, 176, 319]],
    townhouse: ['normandy-blocks', [128, 5, 364, 617]],
    terrace: ['normandy-blocks', [750, 5, 490, 617]],
    tent: ['camp', [1, 1, 380, 367]],
    stores: ['camp', [386, 1, 380, 369]],
    bay: ['camp', [1, 376, 380, 390]],
    radio: ['camp', [387, 375, 379, 391]],
    umbrella: ['normandy-port', [320, 967, 279, 287]],
    mill: ['normandy-port', [604, 962, 340, 285]],
    ruin: ['normandy-town', [930, 934, 324, 320]],
    rubble: ['normandy-town', [940, 12, 307, 286]],
    stump: ['normandy-town', [10, 333, 295, 282]],
    crater: ['terrain-normandy', missionFrames[6]],
    fountain: ['normandy-town', [627, 941, 298, 307]],
    cart: props.cart.variants.straw,
    crates: props.crates.variants.wood,
    barrels: props.barrels.variants.oak
  };
  for (const [key, rect] of Object.values(landscapeFrames))
    if (!(sheetFrames[key] ??= []).includes(rect)) sheetFrames[key].push(rect);
  // The editor uses only its original mission sheets. The optional authoring
  // bundle provides parked truck parts and the exact Defold stamp coordinates.
  if (game) {
    sheetFrames.trucks = Object.values(game.truck.parts).map(p => p.rect);
    for (const q of game.stamps) {
      const frame = q.slice(5);
      if (!sheetFrames['terrain-normandy'].some(r => r.every((v, i) => v === frame[i])))
        sheetFrames['terrain-normandy'].push(frame);
    }
  }
  const sheetSizes = Object.fromEntries(Object.keys(sheetFrames).map(k => [k, [1254, 1254]]));
  Object.assign(sheetSizes, {
    camp: [768, 768],
    ...(game ? { trucks: [game.truck.width, game.truck.height] } : {}),
    'normandy-setts': [512, 512],
    'normandy-woodland': [720, 720],
    'normandy-lanes': [1536, 1024],
    'normandy-spans': [1261, 1247]
  });
  function validSheet(k, image) {
    const size = sheetSizes[k];
    return !!(
      size &&
      image &&
      image.width === size[0] &&
      image.height === size[1] &&
      sheetFrames[k].every(
        ([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= image.width && y + h <= image.height
      )
    );
  }

  const missionSheets = [
    'terrain-normandy',
    'normandy-village',
    'normandy-grass',
    'normandy-earth',
    'normandy-wheat',
    'normandy-woodland'
  ];
  function sheetUrl(k) {
    if (!Object.hasOwn(sheetFrames, k)) throw Error('Unknown terrain sheet ' + k);
    if (k === 'camp' || k === 'trucks') return 'sprites/' + k + '.webp?v=1';
    return 'sprites/terrain/' + k + '.webp?v=1';
  }
  const water = { waterFrames, crossingFrames };
  // Only objects already supported by the mission schema are placeable there.
  const objects = {
    ...props,
    block: { label: 'City block' },
    truck: {
      label: 'Truck',
      variants: {
        civilian: landscapeFrames.van,
        ...(game ? { allies: game.truck.parts['us body'], axis: game.truck.parts['ge body'] } : {})
      }
    },
    dock: { label: 'Pier' },
    coast: { label: 'Shore' },
    base: {
      label: 'Spawn base',
      variants: { tent: landscapeFrames.tent, stores: landscapeFrames.stores, radio: landscapeFrames.radio }
    },
    defenses: { label: 'Field defenses' },
    tree: { label: 'Tree', mission: true, variants: trees },
    field: { label: 'Field', mission: true },
    road: { label: 'Road', mission: true },
    house: { label: 'House', mission: true, variants: roofFrames, facades, detailFrames },
    hedge: { label: 'Hedgerow', mission: true, variants: shrubs },
    wall: { label: 'Wall', mission: true, frame: villageFrames.limestone },
    trench: { label: 'Trench', mission: true, stamps: game?.stamps, bay: landscapeFrames.bay },
    foxhole: { label: 'Foxhole', mission: true },
    crater: { label: 'Crater', mission: true, frame: missionFrames[6] },
    pond: { label: 'Pond', surface: water },
    river: { label: 'River', surface: water },
    stream: { label: 'Stream', surface: water },
    bridge: { label: 'Bridge', variants: spanFrames },
    lane: { label: 'Sunken lane', frame: laneFrame },
    fence: { label: 'Fence', rail: villageFrames.rail, post: villageFrames.post },
    ditch: { label: 'Ditch' },
    garden: { label: 'Garden', gardenFrames, setts }
  };
  const missionTypes = Object.keys(objects).filter(k => objects[k].mission);
  return {
    objects,
    game,
    props,
    missionTypes,
    missionSheets,
    missionFrames,
    sheetFrames,
    landscapeFrames,
    sheetSizes,
    sheetUrl,
    validSheet,
    atlasFrames,
    woodlandFrames
  };
});
