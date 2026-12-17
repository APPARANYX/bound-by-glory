// Node only. Use the shipped Pixi classes. No browser, battle, or timing assertions.
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const read = name => fs.readFileSync(__dirname + '/' + name, 'utf8');
const P = Function(read('vendor/pixi-braid.min.js') + '\nreturn PIXI;')();
P.DOMAdapter.set({ ...P.DOMAdapter.get(), createCanvas: () => ({ getContext: () => null }) });
require('./pixi-painters.js');
function mount(flags) {
  const source = read('gl-layer.js').replace(
    '    ON: ON,',
    `
   testMount(lib) {
    P=lib;
    app={renderer:{resize(){},render(){}}};
    host={width:128,height:128,style:{}};
    glCanvas={style:{}};
    stats.ready=true;
    rootC=new P.Container();
    WHITE=P.Texture.WHITE;
    ctxGL=new Ctx(rootC,null);
    initPainters();
    return rootC;
   },
    ON: ON,`
  );
  const mod = { exports: {} };
  Function('module', 'location', source)(mod, { search: flags });
  const api = mod.exports;
  const stage = api.testMount(P);
  return { api, stage, ctx: api.ctx() };
}
for (const flags of ['', '?webgl=0', '?webgl=1&webglNative=0', '?webgl=1&webglRetained=0'])
  assert(!mount(flags).ctx.painters);
const { api, stage, ctx } = mount('?webgl=1');
const gfx = ctx.painters;
assert(gfx);
const layer = name => api.layer(name, 64, 64);
const view = { ppm: 10, x0: 1, z1: 12, w: 320, h: 256 };
api.begin();
const art = layer('sheet'),
  left = layer('a'),
  right = layer('b');
api.end();
const seed = { x: 5, z: 1, a: 0.5, phase: 0.3, soil: 0 };
function paint(order, ids) {
  api.begin();
  ctx.setTransform(2, 0, 0, 2, 3, 7);
  const terrain = gfx.terrain(ctx, 'ground', view, art, 32, 2);
  for (const src of order) terrain.tile(src, [0, 0, 64, 64], src === left ? 0 : 6.4, 6.4, 6.4, 6.4, 0.25);
  terrain.done();
  const wood = gfx.woodland(ctx, 0, 0, 10, art, [[0, 0, 16, 16]], [art], art, false);
  wood.plant(seed, 0, true, 1, 1, 0.2, 0.05, 1);
  wood.done();
  for (const id of ids)
    gfx.soldier(ctx, id, false, art, [16, 0, 16, 16], 10, 20, 8, Math.PI / 2, -4, -4, 0.7);
  gfx.weather(ctx, 320, 256, 2, 1, true, false, 6, () => 0.3);
  gfx.daylight(ctx, art, 0, 0, 64, 32, 1, 2);
  const fog = layer('clouds');
  gfx.fog(fog.ctx, art, [1, 0, 0, 1, 2, 3], 1, 1, [{ tile: 20, vx: 1, vz: 0, alpha: 0.3 }]);
  fog.entry();
  api.end();
  return stage.children.slice();
}
const first = paint([left, right], [1, 2]);
const [ground, grove, a, b, rain, sun] = first;
assert.equal(ground.children.length, 4);
const tile = ground.children[3],
  fern = grove.children[0];
assert.equal(a.x, 31);
assert.equal(a.y, 39);
assert.equal(a.alpha, 0.7);
assert.equal(api.stats().nativePainters.fog, 1);
view.x0 = 2;
const second = paint([right], [2, 1]);
assert.equal(second[0], ground);
assert.equal(ground.x, -37);
assert.equal(ground.children.length, 3);
assert.equal(ground.children[2], tile);
assert.equal(second[1].children[0], fern);
assert.equal(second[2], b);
assert.equal(second[3], a);
assert.equal(second[4], rain);
assert.equal(second[5], sun);
assert.equal(api.stats().nativePainters.created, 0);
paint([], []);
assert(a.destroyed && b.destroyed && tile.destroyed);
assert(!art.rt.destroyed);
api.begin();
api.end();
assert(ground.destroyed && fern.destroyed && rain.destroyed);
console.log(
  'PASS native terrain pan, keyed culling, actor pivot/order, woodland, weather, fog, daylight, retirement, rollback'
);
const feature = {};
api.begin();
ctx.alpha = 0.14;
gfx.roof(ctx, feature, art, 32, 16);
const roofSprite = stage.children[0];
assert.equal(roofSprite.alpha, 0.14);
api.end();
api.begin();
gfx.roof(ctx, feature, art, 32, 16);
assert.equal(stage.children[0], roofSprite);
assert.equal(roofSprite.alpha, 1);
api.end();
// Stand in for a baked road source. An unchanged view must never repaint it.
let baked = 0,
  released = 0;
const map = {};
const street = BraidPixiPainters(
  P,
  () => art.rt,
  (ctx, node) => ctx.place(node)
);
global.document = { createElement: () => ({ getContext: () => ({ setTransform() {} }) }) };
for (const revision of [1, 1, 2]) {
  api.begin();
  street.begin();
  assert(
    street.roads(
      ctx,
      map,
      1,
      1,
      50,
      1,
      50,
      revision,
      () => baked++,
      () => released++
    )
  );
  street.end();
  api.end();
}
assert.equal(baked, 2);
assert.equal(released, 1);
street.begin();
street.end();
assert.equal(released, 2);
delete global.document;
console.log('PASS roof fading, road reuse, material invalidation, tile eviction');
// Exercise the actual tile selector, including a clipped edge tile and overview LOD.
// Only the offline bake is stubbed. A per-frame Canvas operation here must fail.
const terrainSource = read('terrain-art.js').replace(
  '  function paintRegion(g, xy, scale, region, features, roads, w, h, layer, scenery) {',
  '  function paintRegion(g, xy, scale, region, features, roads, w, h, layer, scenery) { return;'
);
const mod = { exports: {} };
Function('module', terrainSource)(mod);
global.document = { createElement: () => ({ getContext: () => ({}) }) };
const tiled = mod.exports.tiles([], 83, [], null);
let tileCalls = [];
const target = {
  painters: {
    terrain(_ctx, layer) {
      const batch = {
        tile(...args) {
          tileCalls.push(args);
        },
        done() {
          tileCalls.push(layer);
        }
      };
      return batch;
    }
  }
};
const edgeView = { x0: 64, z1: 83, w: 152, h: 152, ppm: 8, dpr: 1 };
tiled.draw(target, edgeView, 'ground');
assert.equal(tileCalls.length, 2);
assert.deepEqual(tileCalls[0][1], [0, 360, 152, 152]);
assert.deepEqual(tileCalls[0].slice(2), [64, 83, 19, 19, 0.25]);
tileCalls = [];
tiled.draw(target, { ...edgeView, ppm: 1 }, 'over');
assert.deepEqual(tileCalls, ['over']);
delete global.document;
console.log('PASS terrain selector bypasses Canvas for cropped and overview tiles');
// Compare pivot, heading, sprite size and shadow composition against the prior translation.
const atlasMod = { exports: {} };
Function(
  'module',
  read('atlas.js').replace('  load(); // fetch the atlas', '  return {blit,drawShadow}; // fetch the atlas')
)(atlasMod);
const legacy = mount('?webgl=1&webglNative=0');
function poseTest(renderer, shadow) {
  const { ctx, api, stage } = renderer;
  api.begin();
  ctx.setTransform(0, 1.25, -1.25, 0, 140, 80);
  ctx.globalAlpha = 0.63;
  const sheet = {
    img: api.layer('testArt', 64, 64),
    clip: { rects: [[16, 16, 16, 16]], root: [[2, -1]] },
    px: 8
  };
  if (shadow)
    atlasMod.exports.drawShadow(
      ctx,
      { s: sheet, k: 0, stance: 'stand', facing: 0.37, mul: 0.9 },
      20,
      23,
      14,
      false,
      null,
      1
    );
  else atlasMod.exports.blit(ctx, sheet, 0, 20, 23, 14, 0.37, 0.9, 1, false);
  const obj = stage.children[0];
  obj.updateLocalTransform();
  const values = [...obj.localTransform.toArray(), obj.alpha, obj.tint];
  api.end();
  return values;
}
for (const shadow of [false, true]) {
  const control = poseTest(legacy, shadow),
    candidate = poseTest({ api, ctx, stage }, shadow);
  control.forEach((x, i) => assert(Math.abs(x - candidate[i]) < 0.0001));
}
console.log('PASS rotated atlas body and shadow match translated transforms, tint and alpha');
