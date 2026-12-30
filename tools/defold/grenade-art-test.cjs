// Exercise the real FX recorder with world.js launch records isolated from other effects.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const context = {};
vm.runInNewContext(read('../../braid/grenade-art.js'), context);
vm.runInNewContext(read('fx.js'), context);
const launch = {
  side: 0,
  from: 'us-1',
  sx: 1,
  sz: 5,
  tx: 14,
  tz: 6,
  x: 8,
  z: 5.5,
  t: 0.6,
  flight: 1.2,
  h: 3,
  fuse: 4.5
};
function record(change = {}, view = {}, viewer = null) {
  const grenade = Object.freeze({ ...launch, ...change });
  const battle = {
    rt: {},
    time: 5,
    terrain: {},
    bodyList: () => [],
    order: [],
    objectives: [],
    effects: [],
    grenades: [grenade],
    smokes: []
  };
  const look = { viewer: () => viewer, sees: () => false, memory: {}, memo: () => null };
  return context.createFx(battle, look).frame({ s: 30, pack: false, grenadeArt: true, ...view });
}
assert.notDeepEqual(record().e, record({ side: 1 }).e, 'frag silhouettes are faction-specific');
assert.notDeepEqual(
  record({ kind: 'smoke' }).e,
  record({ side: 1, kind: 'smoke' }).e,
  'smoke silhouettes are faction-specific'
);
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { bundle, fxAtlas } = require('./live.cjs');
const { game } = require('./fx-host.cjs');
const render = game({}, ['e', 'f']);
// Exercise the actual Lua decoder, both before and after the tree-crown layer split.
function checkMesh(args, s, split) {
  const plain = record(args, { s }).e;
  const packed = record(args, { s, pack: true }).e;
  assert.ok(JSON.stringify(packed).length < JSON.stringify(plain).length / 2, 'compact grenade geometry');
  const draw = list => render({ e: split ? [[6], ...list] : list }, 5, 1, 2.048).tris;
  const expected = draw(plain);
  assert.ok(expected.length >= 4, 'body and shadow reached the mesh');
  assert.deepEqual(draw(packed), expected, 'same triangles, texture and opacity after packing');
}
const vertex = (r, n) => r.slice(1 + 8 * n, 9 + 8 * n);
for (let column = 0; column < 4; column++) {
  const args = { side: column % 2, kind: column >= 2 ? 'smoke' : undefined };
  const air = record(args).e;
  const sprite = air[0];
  assert.equal(sprite.length, 97, 'shadow and body each take one quad');
  checkMesh(args, 30, false);
  assert.notDeepEqual(air, record({ ...args, t: 0.7 }).e, 'rotates during flight');
  const shade = vertex(sprite, 0),
    body = vertex(sprite, 6);
  assert.ok(body[7] === 1 && shade[7] > 0 && shade[7] < 1 && body[1] > shade[1] + 1, 'lift over shadow');
  assert.ok(Math.abs(1744 * body[2] - (1064 + 160 * column + 24)) < 1, 'sprite column');
  assert.ok(
    Math.abs(1744 * (1 - body[3]) - 352) < 1 && Math.abs(1744 * (1 - shade[3]) - 512) < 1,
    'sprite rows'
  );

  const land = { ...args, h: 0, landed: true, t: launch.flight };
  checkMesh({ ...land, t: 1.6 }, 10.9, true);
  checkMesh({ ...land, t: 2.3 }, 250, false);
  // Recover the silhouette length from the mesh, excluding its six-pixel top and bottom padding.
  const pixels = s => {
    const quad = record(land, { s }).e.find(r => r[0] === 0);
    const a = vertex(quad, 6),
      b = vertex(quad, 11);
    return Math.hypot(a[0] - b[0], a[1] - b[1]) * s * (148 / 160);
  };
  assert.ok(Math.abs(pixels(1) - [8, 13, 9, 13][column]) < 0.03, 'readable at map zoom');
  assert.ok(Math.abs(pixels(250) - [38, 106, 48, 106][column]) < 3, 'distinct close-up scale');
  const on = record(land).e,
    off = record(land, { pack: true, grenadeArt: false }).e;
  assert.ok(!off.some(r => r[0] === 0 || r[0] === 8), 'rollback uses plain geometry');
  assert.deepEqual(
    render({ e: off }, 5, 1, 2.048).tris,
    render({ e: record(land, { grenadeArt: false }).e }, 5, 1, 2.048).tris,
    'packed fallback'
  );
  if (column < 2) {
    assert.deepEqual(
      on.find(r => r[0] === 2),
      off.find(r => r[0] === 2),
      'same danger ring'
    );
  } else {
    assert.ok(
      off.some(r => r[0] === 1),
      'old smoke marker'
    );
    const puff = vertex(record({ ...land, t: 1.6 }).e[0], 12);
    assert.ok(Math.abs(1744 * puff[2] - (1064 + 140)) < 1 && puff[7] > 0 && puff[7] < 1, 'soft smoke');
  }
  // The first two quads (the shadow and the item) stay still as the ring or wisps animate.
  const pose = list => list.find(r => r[0] === 0).slice(0, 97);
  assert.deepEqual(pose(on), pose(record({ ...land, t: 2 }).e), 'settles at touchdown');
  assert.equal(record(args, {}, { id: 'other', side: 0, x: 100, z: 100 }).e.length, 0, 'hidden grenade');
  assert.deepEqual(record(args, {}, { id: launch.from }).e, air, 'own grenade');
}
assert.deepEqual(
  record({ kind: 'satchel' }),
  record({ kind: 'satchel' }, { grenadeArt: false }),
  'satchels unchanged'
);

// Drive both factions in the actual exported battle on the same seed as live-test.cjs.
// Both the airborne and grounded grenade must use the thrower's column in the packed FX mesh.
const script = bundle({
  ...require('./export.cjs').labOptions(),
  scenario: 'trench',
  seed: 7,
  squads: 2,
  enemySquads: 2,
  perSquad: 8,
  destruction: true,
  trueFlight: true
});
for (const [column, side] of ['us', 'ge'].entries()) {
  const tick = vm.runInNewContext(script)('{}');
  const view = {
    s: 15,
    rot: 0,
    ax: 512,
    ay: 205,
    x0: 0,
    x1: 1024,
    y0: 0,
    y1: 1024,
    cx: 100,
    cz: 100,
    reach: 120,
    pack: true,
    grenadeArt: true
  };
  const poses = new Set();
  for (let i = 0; i < 35 && poses.size < 2; i++) {
    const pl = { now: i * 100 };
    if (!i) Object.assign(pl, { next: true, id: side + '-s0-m1' });
    if (i === 2) pl.grenade = true;
    if (i >= 1 && i <= 4) pl.turn = 0.12;
    if (i === 4) pl.firing = true;
    const f = JSON.parse(tick(JSON.stringify({ pl, view })));
    const grenade = f.effects.find(r => r[0] === 3);
    if (!grenade) continue;
    for (const rec of f.fx.e) {
      if (rec[0] !== 8) continue;
      const u = 1744 * rec[1],
        v = 1744 * (1 - rec[2]);
      if (Math.abs(u - (1088 + column * 160)) < 1 && Math.abs(v - 352) < 1)
        poses.add(grenade[3] > 0 ? 'air' : 'land');
    }
  }
  assert.equal(poses.size, 2, side + ' exported flight and landing');
}

(async () => {
  const packedAtlas = await fxAtlas();
  require('./fx-pixels-test.cjs')(packedAtlas);
  const atlas = await loadImage(packedAtlas);
  const sheet = await loadImage(require.resolve('../../braid/sprites/grenades/hand.webp'));
  // The Lab runs the same draw code on Canvas. Its textured paths must leave
  // the caller's transform and alpha alone, including the new smoke wisps.
  const { draw } = require('../../braid/grenade-art.js');
  const lab = createCanvas(320, 320);
  const ctx = lab.getContext('2d');
  ctx.translate(151, 161);
  ctx.globalAlpha = 0.8;
  const alpha = ctx.globalAlpha;
  const sample = (side, kind, picture) => {
    ctx.clearRect(-151, -161, 320, 320);
    const gr = Object.freeze({ ...launch, side, kind, t: 1.6, landed: true, h: 0 });
    draw(ctx, picture, gr, 0, 0, 120);
    assert.equal(ctx.globalAlpha, alpha);
    const { a, b, c, d, e, f } = ctx.getTransform();
    assert.deepEqual([a, b, c, d, e, f], [1, 0, 0, 1, 151, 161]);
    return lab.toBuffer('image/png');
  };
  for (const kind of [undefined, 'smoke']) {
    assert.deepEqual(sample(0, kind, null), sample(1, kind, null), 'same fallback before loading');
    assert.notDeepEqual(sample(0, kind, sheet), sample(1, kind, sheet), 'different Lab artwork');
  }
  const canvas = createCanvas(atlas.width, atlas.height);
  const g = canvas.getContext('2d');
  g.drawImage(atlas, 0, 0);
  const at = (x, y, w, h) => g.getImageData(x, y, w, h).data;
  assert.ok(
    at(1378, 506, 12, 12).every(n => n === 255),
    'flat color sample'
  );
  g.clearRect(0, 0, 640, 320);
  g.drawImage(sheet, 0, 0);
  assert.deepEqual(at(140, 60, 40, 40), at(1204, 412, 40, 40), 'smoke between cells');
  assert.ok(
    at(140, 60, 40, 40).some((value, index) => index % 4 === 3 && value > 120),
    'visible smoke'
  );
  for (let col = 0; col < 4; col++) {
    const x = col * 160 + 24;
    assert.deepEqual(at(x, 0, 112, 320), at(1064 + x, 352, 112, 320), 'atlas cells ' + col);
    const body = at(x, 0, 112, 160),
      shadow = at(x, 160, 112, 160);
    assert.ok(
      body.some((n, i) => i % 4 === 3 && n > 220),
      'visible cell'
    );
    // The body has a one-pixel dark outline, omitted on the thrown shadow.
    let solid = 0,
      covered = 0;
    for (let i = 3; i < body.length; i += 4) {
      if (body[i] > 127) solid++;
      if (shadow[i] <= 127) continue;
      assert.ok(body[i] > 127, 'shadow inside body');
      covered++;
    }
    assert.ok(covered > 0.8 * solid, 'shadow covers the silhouette');
  }
  console.log(
    'Grenades: four hand sprites, shadows, clean atlas, packed UVs, visibility and markers. Both sides threw and landed in the exported battle.'
  );
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
