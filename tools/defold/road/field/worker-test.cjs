// node road/field/worker-test.cjs [path/to/exported/braid/data/battle.js]
// Run both instances of the exported factory. Only the worker's platform
// services are supplied by Node. The terrain, art host and tile code are live.
'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createCanvas, loadImage, Path2D, DOMMatrix } = require('@napi-rs/canvas');
const { bundle, roleBooks } = require('../../live.cjs');
const read = file => fs.readFileSync(file, 'utf8');
const mission = i => require('./examples/m0' + i + '.braid.json');
const plans = {};
vm.compileFunction(read(require.resolve('./studio/engineers.js')), ['globalThis'])(plans);
function raw() {
  const sheets = [],
    atlases = {};
  for (const book of roleBooks) {
    const atlas = (atlases[book] = require('../../../../braid/sprites/' + book + '/atlas.json'));
    for (const side of ['us', 'ge'])
      for (const clip of Object.values(atlas.factions[side].clips)) sheets.push({ book, file: clip.file });
  }
  return bundle({ seed: 7 }, { sheets, atlases }, { 'terrain-normandy': [1254, 1254] });
}
const stock = process.argv[2] ? read(process.argv[2]) : raw();
const source = require('./build.cjs')(stock);
const options = road => ({
  road,
  scenario: 'mission',
  worldMesh: false,
  breakableMesh: true,
  contactShadows: true,
  destruction: true
});
const factory = vm.compileFunction('return ' + source)();
function start(make, road, overrides) {
  const tick = make(JSON.stringify({ ...options(road), ...overrides }));
  const packet = o => JSON.parse(tick(JSON.stringify(o)));
  let time = 0;
  return {
    menu: (request = {}) => packet({ field: { side: 0, ...request } }),
    peek: () => packet({ peek: true, views: 2 }),
    step: pl => packet({ pl: { ...pl, now: time++ * 100 }, packet: 2, views: 2 })
  };
}
// Use the release worker with its atlas metadata. The coarse pollen bounds
// used to send hundreds of off-screen particles on the walk up the beach.
function checkBeachView() {
  const view = {
    cx: 106,
    cz: 206,
    s: 10.92,
    reach: 110,
    rot: 0,
    ax: 512,
    ay: 205,
    x0: -307,
    y0: 0,
    x1: 1331,
    y1: 1024,
    pack: true,
    airGpu: true,
    dustGpu: true,
    keepCrowns: true,
    keepTraces: 2,
    keepSame: true,
    keepWoods: 2
  };
  function run(beachPollen) {
    const tick = factory(
      JSON.stringify({ ...options(1), beachArmor: true, beachWaypoints: true, worldMesh: true, beachPollen })
    );
    return (peek, v = view) => JSON.parse(tick(JSON.stringify({ peek, views: 2, view: v })));
  }
  const play = run(),
    first = play(true),
    control = run(true)(true);
  assert(!first.fx.j?.length && control.fx.j.length > 0);
  assert.deepEqual(first.views, control.views);
  assert.deepEqual(first.armor, control.armor);
  const trees = mission(1).objects.filter(o => o.type === 'tree');
  const crowns = first.fx.fc.n;
  assert(crowns.length > 0);
  for (const [, x, z, radius, leaves, wind, , , records] of crowns) {
    const tree = trees.find(t => t.x === x && t.z === z);
    assert(tree && tree.r === radius && wind > 0 && leaves === 0);
    assert(records.some(r => r[0] === 3 && r[1].startsWith('terrain-normandy')));
    if (stock.includes('const useBreakables=')) {
      const base = first.breakables.find(r => r[1] === 2 && r[2] === x && r[3] === z);
      assert(base && Math.abs(base[4] - 2.2 * radius) < 1e-6);
    }
  }
  const next = play(false);
  assert(!next.fx.fc?.n?.length, 'stationary camera resent crowns');
  assert(!next.fx.j?.length);
  console.log(
    'Shingle first lane:',
    crowns.length,
    'retained tree pictures, ambient layer',
    JSON.stringify(control.fx.j).length,
    'bytes to zero'
  );
}

function checkChapter(i) {
  const raw = mission(i);
  const byType = t => raw.objects.filter(o => o.type === t);
  const { menu, peek, step } = start(factory, i);
  const m = menu(),
    sites = plans.BraidEngineers.sites(i);
  assert.equal(m.groups.length, byType('us').length);
  assert.equal(m.groups.flatMap(g => g.men).length, m.groups.length * raw.perSquad);
  assert.equal(m.jobs.length, sites.length);
  assert.equal(m.side, 0);
  assert(m.locked && menu({ side: 1 }).error);
  assert.deepEqual(
    m.objectives.map(o => [o.id, o.x, o.z]),
    byType('objective').map(({ x, z }, j) => ['ABCDEF'[j], x, z])
  );
  const p = peek();
  assert.equal(p.setup.scenario, 'mission');
  assert.equal(p.setup.houses.length, byType('house').length);
  assert.equal(p.setup.seed, raw.seed);
  assert.equal(p.armor.n.length, byType('nest').length);
  for (const [j, o] of byType('nest').entries()) {
    const [_, x, z] = p.armor.n[j];
    assert(Math.hypot(o.x - x, o.z - z) < 0.01);
  }
  for (const [j, o] of byType('us').entries()) {
    const [x, z] = m.groups[j].at;
    assert(Math.hypot(o.x - x, o.z - z) < 9);
  }
  for (const [side, type] of ['us', 'ge'].entries())
    assert.equal(p.setup.sides.filter(n => n === side).length, byType(type).length * raw.perSquad);
  if (stock.includes('const useBreakables=')) {
    assert.equal(p.setup.worldStamps, undefined);
    assert.equal(p.breakables, undefined);
    const mesh = start(factory, i, { worldMesh: true }).peek();
    assert(mesh.setup.worldStamps.length && mesh.breakables.length);
    assert(!p.setup.fieldworksActive);
  }
  const group = m.groups[0],
    id = group.men[0].id;
  assert(menu({ group: group.id, id }).ok);
  const frame = step({ engineer: true });
  assert(frame.player > 0);
  assert.equal(menu().groups[0].men[0].state, 'you');
  if (sites.length) {
    assert(!frame.road.ready && !frame.road.working);
    assert(frame.road.distance > frame.road.reach);
  } else assert.equal(frame.road, undefined);
  console.log(
    'M' + i,
    m.groups.length,
    'US squads,',
    m.objectives.length,
    'objectives,',
    m.jobs.length,
    'work orders'
  );
}

// Supply a controlled approach to the actual worksite. Only starts and
// obstructions in this test instance differ from the exported mission.
function work(i, site) {
  const d = site.skin === 'marker' ? 0.82 : 1.06;
  const x = site.x + d * Math.sin(site.a),
    z = site.z - d * Math.cos(site.a);
  const fixture = {
    perSquad: 4,
    objects: [
      { type: 'us', x: x + 4.5, z: z - 2.25 },
      { type: 'ge', x: 40, z: 70 },
      { type: 'objective', x: x + 4.5, z: z + 14, initial: 'ge' }
    ]
  };
  const make = vm.compileFunction(
    'return ' +
      source.replace(
        '...roadChapter,campaign:true',
        '...roadChapter,...' + JSON.stringify(fixture) + ',campaign:true'
      )
  )();
  const { step, menu } = start(make, i);
  const near = step({ next: true, id: 'us-s0-m0' }).road;
  assert(near.ready && near.distance <= near.reach);
  const hold = () => step({ engineer: true });
  for (let j = 0; j < 9; j++) hold();
  assert(hold().road.working);
  assert.equal(step({}).road.fraction, 0);
  const demo = site.kind === 'demo',
    frames = new Set(),
    updates = [];
  let state;
  for (let j = 0; j < 65; j++) {
    state = hold();
    if (state.road.working) {
      const p = state.views.at(-1).m.find(v => v[0] === state.player);
      assert.equal(p[4], demo ? 120 : 792);
      frames.add(p[5]);
      const offset = Math.atan2(site.x - p[2], site.z - p[3]) - p[6];
      assert(demo ? Math.abs(offset - 0.045) < 1e-6 : offset >= 0.09999 && offset <= 0.26001);
    }
    for (const hit of state.impacts || [])
      if (hit[3]?.road === site.id || hit[3]?.placed === site.id) updates.push(hit);
  }
  assert(frames.size > 5);
  assert.equal(state.road.done, 1);
  assert.equal(menu().jobs.find(j => j.flag === site.flag).done, true);
  assert.equal(updates.length, demo ? 2 : 1);
  assert(updates.every(row => row[3].extent === site.length / 2 + 3));
  if (demo) assert.equal(updates[0][3].placed, site.id);
  assert.equal(updates.at(-1)[3].road, site.id);
  return updates;
}
function OffscreenCanvas(w, h) {
  const canvas = createCanvas(w, h);
  canvas.convertToBlob = undefined;
  return canvas;
}
async function paint(i, sites, beachArmor = false) {
  const loaded = new Set(),
    failures = [];
  const host = {
    URLSearchParams,
    async fetch(url) {
      const name = path.basename(url.pathname);
      const file =
        name.startsWith('shore-') || name === 'higgins.webp'
          ? path.join(__dirname, 'units', name)
          : path.join(__dirname, '../../../../braid/sprites/terrain', name);
      loaded.add(name);
      return { ok: true, blob: () => fs.readFileSync(file) };
    },
    async createImageBitmap(bytes) {
      const bitmap = await loadImage(bytes);
      bitmap.close = () => {};
      return bitmap;
    }
  };
  const make = vm.compileFunction('return ' + source, [
    'self',
    'OffscreenCanvas',
    'DOMMatrix',
    'Path2D',
    'console'
  ])(host, OffscreenCanvas, DOMMatrix, Path2D, { ...console, warn: s => failures.push(s) });
  const tick = make(
    JSON.stringify({
      ...options(i),
      worldMesh: true,
      beachArmor,
      higgins: i === 1,
      __paint: true,
      __base: 'https://local.invalid/'
    })
  );
  async function request(q) {
    for (let n = 0; n < 200; n++) {
      const out = JSON.parse(tick.paint(JSON.stringify(q)));
      assert.deepEqual(failures, []);
      if (out.url) {
        if (q.layer) {
          assert.equal(out.w, 512);
          assert.equal(out.h, 512);
        }
        assert(out.url.length > 5000, 'expected painted PNG ' + JSON.stringify(q));
        return out.url;
      }
      assert(out.need);
      await new Promise(r => setTimeout(r, 20));
    }
    assert.fail('tile dependencies not ready');
  }
  const tile = ({ x, z }, layer, L = 32) => ({
    layer,
    L,
    tx: Math.floor((x * L) / 512),
    tz: Math.floor((z * L) / 512)
  });
  const objects = mission(i).objects;
  const field = objects.find(o => o.crop === 'wheat') || objects.find(o => o.type === 'field');
  const low = await request(tile(field, 'ground', 8)),
    high = await request(tile(field, 'ground'));
  assert(low !== high, 'ground tile failed to change at higher L');
  assert(loaded.has('normandy-grass.webp') && loaded.has('normandy-wheat.webp'));
  if (i <= 2) {
    assert(loaded.has('shore-' + i + '.webp'));
    await request(tile({ x: 230, z: 410 }, 'ground'));
  }
  if (i === 1) {
    await request({ art: { name: 'higgins', size: 512 } });
    assert(loaded.has('higgins.webp'));
  }
  const room = objects.filter(o => o.type === 'house').findIndex(o => o.skin === 'pillbox');
  if (room >= 0) await request({ roof: room, L: 32 });
  if (i <= 2) {
    const tested = new Set(['tide']);
    for (const o of objects) {
      // Shore craft now travel on the dynamic layer. Test a remaining offshore stamp here.
      if (i === 1 && o.skin === 'craft' && o.z < 350) continue;
      if (o.skin && !tested.has(o.skin)) {
        tested.add(o.skin);
        const center = o.type === 'wall' ? { x: (o.x + o.x2) / 2, z: (o.z + o.z2) / 2 } : o;
        const q = tile(center, o.skin === 'pillbox' ? 'ground' : 'over');
        await request(q);
      }
    }
  }
  for (const site of sites) {
    const updates = beachArmor ? [[site.x, site.z, 1, { road: site.id }]] : work(i, site);
    const q = tile(site, 'over');
    let before = await request(q);
    const road = tile(site, 'ground');
    const base = await request(road);
    for (const impact of updates) {
      // ground.lua posts this event before re-requesting the invalidated
      // layers. The work disappears, and the road underneath is preserved.
      assert.deepEqual(JSON.parse(tick.paint(JSON.stringify({ impacts: [impact] }))), {});
      const after = await request(q);
      assert(before !== after, 'work event failed to update obstacle layer');
      assert((await request(road)) === base, 'work event changed ground layer');
      before = after;
    }
  }
  console.log(
    'M' + i,
    'native ground tiles,',
    loaded.size,
    'terrain sheets' + (room >= 0 ? ', detached pillbox roof' : '')
  );
}

// Shorten the clock on otherwise unmodified starts. The rear guard (M3)
// wins by holding until relief. The assault (M1) still needs its work order.
function checkResults() {
  const short = vm.compileFunction(
    'return ' +
      source.replace(
        'beachArt.init(roadChapter,options);',
        'beachArt.init(roadChapter,options); options.duration=.05;'
      )
  )();
  for (const [i, winner] of [
    [1, 'ge'],
    [3, 'us']
  ]) {
    const { step, menu } = start(short, i);
    step({ next: true, id: 'us-s0-m0' });
    const frame = step({});
    assert(frame.ended && menu().ended);
    assert.equal(frame.winner, winner);
    assert.equal(menu().winner, winner);
  }
}
async function main() {
  checkBeachView();
  checkResults();
  await paint(1, plans.BraidEngineers.sites(1, true), true);
  assert.throws(() => start(factory, 7), /Invalid campaign chapter/);
  for (let i = 1; i <= 6; i++) {
    checkChapter(i);
    await paint(i, plans.BraidEngineers.sites(i));
  }
}
main().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
