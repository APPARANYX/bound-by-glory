// fx.js pack (the game's default, ?fxPack=0 off): the same effects as unpacked, in shorter text. Two
// identical battles, one asked for packed effects; their layers must match once the packed flat-colour
// records (kind 4) get the white block's u, v back (as fx.lua gives them) and other u, v are within 1e-5.
const assert = require('node:assert/strict');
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
const plain = vm.runInNewContext(script)('{}'),
  packed = vm.runInNewContext(script)('{}');
const WHITE = [1384 / 1744, 1 - 512 / 1744];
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
