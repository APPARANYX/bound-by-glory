// Exercise the direct Defold mesh output in both wire formats without a drawing surface.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const cells = require('./cells.json');
const read = file => fs.readFileSync(require.resolve(file), 'utf8');
const create = vm.runInNewContext(read('../fx.js') + '\n' + read('./draw.js') + '\ncreateFx', {
  CREW_CELLS: cells
});
const render = require('../fx-host.cjs').game({}, ['u', 'w']);
const view = { s: 20, cx: 256, cz: 256, reach: 45 };
const site = Object.freeze({ row: 3, stage: 0, x: 256, z: 256, angle: 0 });
function frame(changes = {}, time = 0, sites = [], observer = true) {
  const terrain = Object.freeze({ size: 512 });
  const b = Object.freeze({
    rt: {},
    terrain,
    time,
    bodyList: () => [],
    order: [],
    objectives: [],
    effects: [],
    grenades: [],
    smokes: [],
    aaSites: () => sites
  });
  const look = {
    viewer: () => (observer ? null : { id: 7, side: 0 }),
    sees: () => false,
    memory: {},
    memo: () => null
  };
  return create(b, look).frame({ ...view, ...changes });
}
const plain = x => JSON.stringify(x);
const stationary = frame({}, 1, [site]).u;
assert.equal(stationary[0].length, 49);
assert.equal(plain(frame({ crewArt: false }, 1, [site]).u), plain(stationary));
assert.equal(frame({ crewArt: true }, 1, [site], false).u.length, 0, 'no hidden post');
assert.equal(frame({ crewDemo: -1 }, 1, [], false).w.length, 0, 'no gallery during player view');
assert.equal(frame({ crewDemo: -1, cx: 0, cz: 0 }, 1).w.length, 0, 'gallery culls off-screen');
assert.equal(frame({ crewArt: true, cx: 0, cz: 0 }, 1, [site]).u.length, 0);
for (let row = 0; row < 4; row++) {
  for (let stage = 1; stage < 4; stage++) {
    const list = [{ ...site, row, stage }];
    assert.equal(
      plain(frame({ crewArt: true }, 1, list).u),
      plain(frame({}, 1, list).u),
      'preserve damaged art'
    );
  }
  const live = frame({ crewArt: true }, 1, [{ ...site, row }]).u;
  assert(live[0].length > 49);
  assert(render({ u: live }, 1, 4, 2).tris.length > 2);
}
const samples = new Set();
let count = 0;
for (let pick = 1; pick <= 12; pick++) {
  const draw = (t, flags = {}) => frame({ crewDemo: pick, ...flags }, t).w;
  const start = draw(0),
    moving = draw(2.25);
  assert.equal(start.length, 1);
  assert.equal(start[0][0], 0);
  assert.equal(plain(start), plain(draw(5)), 'seamless cycle');
  assert.equal(plain(start), plain(draw(0, { pack: true })), 'pack parity');
  assert.equal(plain(start), plain(draw(0, { s: 10 })), 'zoom keeps world size');
  assert.equal(plain(start[0].slice(0, 289)), plain(moving[0].slice(0, 289)), 'fixed base and wheels');
  assert.notEqual(plain(start), plain(moving));
  const cue = [42, 57, 45][Math.floor((pick - 1) / 4)] / 24;
  assert(draw(cue)[0].length > start[0].length, 'gallery light and smoke');
  assert(render({ w: moving }, 2.25, 4, 2).tris.length > 2);
  samples.add(plain(start));
  for (let tick = 0; tick < 50; tick++) {
    const values = draw(tick / 10)[0];
    assert.equal((values.length - 1) % 48, 0);
    assert(values.every(Number.isFinite));
    for (let i = 1; i < values.length; i += 8) {
      const x = values[i + 2] * 1744,
        y = (1 - values[i + 3]) * 2048;
      assert(
        (x >= 1360 && x < 1696 && y >= 4 && y < 340) || (x >= 1216 && x < 1744 && y >= 1744 && y < 2048)
      );
    }
    count++;
  }
}
assert.equal(samples.size, 12);
const all = frame({ crewDemo: -1 }).w;
assert.equal(
  all[0].length - 1,
  [...samples].reduce((sum, s) => sum + JSON.parse(s)[0].length - 1, 0)
);

// Exercise the shipped bundle too, including the embedded cells, map size and observer selection.
const { bundle } = require('../live.cjs');
const opts = {
  scenario: 'meeting',
  seed: 4,
  squads: 1,
  enemySquads: 1,
  perSquad: 4,
  destruction: true,
  aaSites: true
};
for (const native of [false, true]) {
  const game = vm.runInNewContext(bundle(opts, {}, undefined, { native }))('{}');
  function packet(flags) {
    const camera = { ...view, s: 3, reach: 400, rot: 0, ax: 512, ay: 512, x0: 0, y0: 0, x1: 1024, y1: 1024 };
    return JSON.parse(game(JSON.stringify({ packet: 2, view: { ...camera, pack: true, ...flags } }))).fx;
  }
  const original = packet({});
  const vertices = layer => layer.filter(r => r[0] === 0).reduce((n, r) => n + r.length - 1, 0);
  assert.equal(vertices(packet({ crewDemo: -1 }).w) - vertices(original.w), all[0].length - 1);
  assert(vertices(packet({ crewArt: true }).u) > vertices(original.u));
}
console.log(
  'Crew gallery:',
  count,
  'frames, 12 variants, idle AA, rollback, visibility, stages and Lua mesh passed.'
);
