// fx.js pack (the game's default, ?fxPack=0 off): the same effects as unpacked, in shorter text. Two
// identical battles, one asked for packed effects; their layers must match once the packed flat-colour
// records (kind 4) get the white block's u, v back (as fx.lua gives them) and other u, v are within 1e-5.
const assert = require('node:assert/strict');
require('./fx-quad-test.cjs');
require('./fx-birds-test.cjs');
require('./fx-wreckage-test.cjs');
require('./fx-overlay-test.cjs');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get('meeting'),
  scenario: 'meeting',
  seed: 7,
  destruction: true,
  trueFlight: true
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const script = bundle(opts, { sheets, atlases });
// An optional archived fx.js lets the release check compare complete serialized
// frames, including ring placement relative to other effects and cached layers.
const fs = require('node:fs');
const current = fs.readFileSync(require.resolve('./fx.js'), 'utf8');
const clouds = [
  { x: 0, z: 3.321, r: 0.2, life: 1, age: 0.1 },
  { x: 120.125, z: 21.5, r: 12, life: 10, age: 12 }
];
const smoke = vm.runInNewContext(current + '\nfxSmoke');
let control, previous;
if (process.env.FX_CONTROL) {
  previous = fs.readFileSync(process.env.FX_CONTROL, 'utf8');
  assert.equal(script.split(current).length, 2);
  control = vm.runInNewContext(script.replace(current, () => previous))('{}');
}
for (const scale of [0.25, 1, 8, 13.6, 32]) {
  const list = [];
  smoke(list, clouds, scale);
  assert.equal(list.length, 14);
  for (const r of list) {
    assert.equal(r.length, 21);
    assert.equal(r[0], 1);
    assert.equal(r[3], r[4]);
    assert(r[6] < r[11] && r[11] < r[16]);
    assert(r[10] > r[15] && r[15] > r[20] && r[20] === 0);
  }
  if (previous && previous.includes('function fxSmoke(')) {
    const old = [];
    vm.runInNewContext(previous + '\nfxSmoke')(old, clouds, scale);
    assert.deepEqual(JSON.stringify(list), JSON.stringify(old));
  } else if (previous) {
    const draw = previous.match(/  function drawSmokes\(\) \{[\s\S]*?\n  \}/)[0];
    const reference = vm.runInNewContext(
      previous +
        '\n' +
        draw +
        `
      const xy = (x,z) => [x*scale,-z*scale], g = createRecorder(false,true);
      g.metre=scale; g.layer='s'; drawSmokes(); JSON.stringify(g.lists.s)
    `,
      { scale, b: { smokes: clouds } }
    );
    assert.equal(JSON.stringify(list), reference);
  }
}
// Exercise direct packets between the existing effects, with no DOM, game or sprite sheets.
function sample(make, scale, pack, t) {
  const effect = { x: -12.375, z: 0.005, max: 1, life: 1 - t };
  const battle = {
    rt: {},
    time: 5,
    terrain: {},
    bodyList: () => [],
    order: [],
    objectives: [],
    grenades: [],
    smokes: [],
    effects: [
      { ...effect, kind: 'smokePuff' },
      { ...effect, kind: 'dust' },
      { ...effect, kind: 'explosion', r: 6.2 }
    ]
  };
  const look = { viewer: () => null, sees: () => false, memory: {}, memo: () => null };
  return JSON.parse(JSON.stringify(make(battle, look).frame({ s: scale, pack }).e));
}
const makeFx = vm.runInNewContext(current + '\ncreateFx');
const priorFx = previous && vm.runInNewContext(previous + '\ncreateFx');
for (const s of [0.25, 1, 8, 13.6, 32])
  for (const t of [0, 0.001, 0.25, 0.5, 0.77, 0.999, 1]) {
    const a = sample(makeFx, s, false, t);
    assert.deepEqual(
      a.map(r => r[0]),
      [1, 1, 1, 2]
    );
    assert.equal(a[0][3], 10);
    assert.equal(a[1][3], Math.round((Math.max(3, (0.6 + t * 1.2) * s) / s) * 1000) / 1000);
    assert.equal(a[2][10], Number((0.45 * (1 - t)).toFixed(3)));
    assert.equal(a[3][4], Math.round((2 / s) * 1000) / 1000);
    for (const pack of [false, true]) {
      assert.deepEqual(sample(makeFx, s, pack, t), a);
      if (priorFx) assert.deepEqual(sample(priorFx, s, pack, t), a);
    }
  }
const plain = vm.runInNewContext(script)('{}'),
  packed = vm.runInNewContext(script)('{}');
const WHITE = [1384 / 1744, 1 - 512 / 2048];
function unpack(list) {
  return list.map(r => {
    if (r[0] !== 4) return r;
    const out = [0];
    for (let i = 1; i < r.length; i += 6)
      out.push(r[i], r[i + 1], WHITE[0], WHITE[1], ...r.slice(i + 2, i + 6));
    return out;
  });
}
function same(a, b, where) {
  assert.equal(a.length, b.length, where + ' records');
  a.forEach((r, k) => {
    assert.equal(r.length, b[k].length, where + ' record ' + k);
    r.forEach((x, i) =>
      typeof x === 'number'
        ? assert.ok(Math.abs(x - b[k][i]) <= 1e-5, where + ' ' + k + ':' + i)
        : assert.equal(x, b[k][i])
    );
  });
}
let cam = [0, 0, 0],
  plainKB = 0,
  packedKB = 0,
  flat = 0;
for (let i = 0; i < 40; i++) {
  const pl = { now: i * 100, mz: i > 3 ? 1 : 0, turn: i % 7 === 0 ? 0.05 : 0 };
  if (i === 0) Object.assign(pl, { next: true, id: 'us-s0-m1' });
  const view = {
    cx: cam[0],
    cz: cam[1],
    s: 13.6,
    rot: cam[2],
    ax: 512,
    ay: 205,
    x0: -200,
    y0: 0,
    x1: 1224,
    y1: 1024,
    reach: 90
  };
  const a = plain(JSON.stringify({ pl, views: 2, fog: 110, view })),
    b = packed(JSON.stringify({ pl, views: 2, fog: 110, view: { ...view, pack: true } }));
  const fa = JSON.parse(a),
    fb = JSON.parse(b);
  if (control) {
    const prior = control(JSON.stringify({ pl, views: 2, fog: 110, view }));
    assert(a === prior, 'Serialized frame differs from archived effects at tick ' + i);
  }
  assert(fa.fx.ob.length > 0);
  for (const [id, x, z, color] of fa.fx.ob) {
    const rgb = color
      .slice(1)
      .match(/../g)
      .map(c => Math.round((parseInt(c, 16) / 255) * 1000) / 1000);
    const ring = fa.fx.e.find(r => r[0] === 2 && r[1] === x && r[2] === z);
    assert(ring && ring[3] > 0, 'Missing objective ring ' + id);
    assert.equal(ring[4], Math.round((2 / view.s) * 1000) / 1000);
    assert.deepEqual(ring.slice(5), [...rgb, 1]);
  }
  plainKB += a.length / 1024;
  packedKB += b.length / 1024;
  for (const k of ['u', 'e', 's', 'w', 'a', 'x', 'y']) {
    flat += fb.fx[k].filter(r => r[0] === 4).length;
    same(unpack(fb.fx[k]), fa.fx[k], 'tick ' + i + ' layer ' + k);
  }
  const c = fa.views[fa.views.length - 1].c;
  if (c) cam = [c[0], c[1], c[2]];
}
assert.ok(flat > 0, 'no flat-colour records packed');
assert.ok(packedKB < plainKB * 0.8, 'packed ' + packedKB + ' KB vs ' + plainKB);
console.log('fx pack: 40 ticks match; tick text', plainKB.toFixed(0), '->', packedKB.toFixed(0), 'KB');

// Exercise sustained overlapping clouds through the actual Lua mesh uploader.
{
  const host = require('./fx-host.cjs').game({}, ['s']);
  const batch = Array.from({length:12},(_,i)=>({x:5+i,z:8,r:10,life:14,age:7}));
  const list=[];
  smoke(list,batch,13.75);
  const tris=host({s:list},7,6.875,2).tris;
  console.log('12 clouds', list.length, 'discs', tris.length, 'triangles');
  assert.equal(tris.length,12*7*2);
  assert.equal(host({s:[]},8,6.875,2).tris.length,0);

  const tagged = batch.map((item, i) => Object.freeze({
    ...item, look: ['M15', 'AN-M8', undefined, 'Nb 39B'][i % 4],
    still: i % 4 === 2, grow: 6.5, max: 32.12 + i, alpha: 0.72
  }));
  const draw = (items, art, scale = 13.75) => {
    const records = [];
    smoke(records, items, scale, art);
    return records;
  };
  const art = draw(tagged, true), fallback = draw(tagged, false);
  assert.equal(art.length, tagged.length);
  art.forEach((r, i) => {
    assert.equal(r.length, 10);
    assert.equal(r[0], 10);
    assert.equal(r[4], 1 + i % 4);
    assert(r.every(Number.isFinite));
  });
  const mature = draw(tagged.map(c => ({ ...c, age: 32 })), true);
  assert(mature[1][3] > mature[3][3] && mature[3][3] > mature[0][3]);
  assert(art[0][3] > art[2][3] && art[2][3] > art[1][3] && art[1][3] > art[3][3]);
  const north = [];
  smoke(north, tagged, 1, true, Math.PI / 2);
  assert.equal(north[1][1], tagged[1].x);
  assert(north[1][2] > tagged[1].z);
  assert.deepEqual(north[2], art[2]);
  assert.deepEqual(draw(tagged.slice(1), true, 0.25), art.slice(1));
  assert.deepEqual(draw(batch, true), list);
  assert.equal(draw([{ ...tagged[0], life: 0 }], true)[0][7], 0);
  assert.equal(host({s: art}, 9, 6.875, 2).tris.length, 24);
  assert.equal(host({s: fallback}, 10, 6.875, 2).tris.length, 168);
  assert.equal(host({s: []}, 11, 6.875, 2).tris.length, 0);
  const bytes = JSON.stringify(art).length, oldBytes = JSON.stringify(fallback).length;
  assert(bytes < oldBytes / 4);
  console.log('12 hand clouds: 168 -> 24 triangles,', oldBytes, '->', bytes, 'bytes');
}
