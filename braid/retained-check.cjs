// Node only. Exercise the actual vendored display objects with a recording renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(__dirname + '/' + file, 'utf8');
const P = Function(read('vendor/pixi-braid.min.js') + '\nreturn PIXI;')();
P.DOMAdapter.set({ ...P.DOMAdapter.get(), createCanvas: () => ({ getContext: () => null }) });
function setup(search, touch = false) {
  const source = read('gl-layer.js').replace(
    '    ON: ON,',
    `
    mount: function (pixi, renderer) {
      P = pixi;
      app = { renderer };
      host = { width: 64, height: 64, style: {} };
      glCanvas = { style: {} };
      stats.ready = true;
      rootC = new P.Container();
      WHITE = P.Texture.WHITE;
      ctxGL = new Ctx(rootC, null);
      return rootC;
    },
    ON: ON,`
  );
  const mod = { exports: {} };
  Function('module', 'location', 'matchMedia', source)(mod, { search }, () => ({ matches: touch }));
  return mod.exports;
}
const gl = setup('?webgl=1'),
  draws = [];
const root = gl.mount(P, {
  resize() {},
  render(o) {
    draws.push(o.container || o);
  }
});
const c = gl.ctx();
assert.equal(setup('').ON, false);
assert.equal(setup('?webgl=0').ON, false);
assert.equal(setup('?webgl=1&webglHalf=1').HALF, true);
assert.equal(setup('?webgl=1&webglRetained=0').stats().shaders, false);
assert.equal(gl.HALF, false);
function actor(id, x) {
  c.braidPhase('actor:' + id);
  return c.sprite(P.Texture.WHITE, [1, 0, 0, 1, x, 1], 1);
}
gl.begin();
const a = actor(1, 3),
  b = actor(2, 4);
gl.end();
gl.begin();
assert.equal(b, actor(2, 5));
assert.equal(a, actor(1, 3));
gl.end();
assert.equal(root.children[0].children[0], b);
assert.equal(b.x, 5);
assert.equal(gl.stats().unchangedTransforms, 1);
assert.equal(gl.stats().reusedSprites, 2);
gl.begin();
actor(1, 4);
c.braidPhase('ground');
c.fillRect(0, 0, 1, 1);
c.fillRect(1, 0, 1, 1);
gl.end();
assert(b.destroyed);
gl.begin();
c.braidPhase('ground');
c.fillRect(0, 0, 1, 1);
const ground = root.children[0];
const snap = gl.snapshot(1, 0, 0, 32, 32);
assert.equal(ground.children.length, 1);
assert.equal(gl.stats().sceneCached, true);
const base = root.children[0];
gl.snapshot(1, 1, 1, 32, 32);
assert.equal(root.children[0], base);
assert.equal(gl.stats().scenePixels, 4096);
const tmp = gl.layer('tmp', 32, 32),
  out = gl.layer('out', 32, 32);
assert(gl.shaderBlur(snap, tmp, out, 3));
// A later shade or mask must replay the vertical pass below the overlay.
const pristine = out.entry().tex;
const overlay = out.getContext('2d');
overlay.fillStyle = '#0000ff';
overlay.fillRect(0, 0, 4, 4);
out.entry();
assert.equal(out.cont.children.length, 2, 'blur should survive drawing into its destination');
const backing = out.cont.children[0].texture;
assert.equal(backing, pristine);
assert.notEqual(backing, out.rt);
assert.equal(backing.width, 32);
overlay.clearRect(0, 0, 32, 32);
assert.equal(out.cont.children.length, 0);
gl.shaderBlur(snap, tmp, out, 3);
assert.equal(out.cont.children[0].texture, backing);
out.entry();
gl.layer('out', 16, 16);
assert(backing.destroyed);
assert.equal(out.cont.children.length, 0);
assert(gl.shaderWarp(snap, 12, 14, 16, [0.3, 0.5, 0.2, 1], [0.5, 0, 0, 0]));
assert(gl.shaderWarp(snap, 16, 17, 16, [0.5, 1, 0, 0], [0.5, 1.1, 0.18, 12]));
assert.notEqual(root.children[1], root.children[2]);
assert.equal(root.children[1].shader.resources.uTexture, snap.rt.source);
gl.end();
assert.equal(gl.stats().warpPasses, 2);
assert.equal(gl.stats().blurPasses, 4);
for (let i = 0; i < 2; i++) {
  gl.begin();
  gl.end();
}
assert.equal(gl.stats().snapshotTextures, 0);
assert.equal(gl.stats().runs, 0);
assert.equal(gl.stats().scenePixels, 0);
[10, 20, 36, 68].forEach(t => gl.time(1, t));
assert.equal(gl.stats().medianFrameMs, 16);
assert.equal(gl.stats(true).p95FrameMs, 32);
assert.equal(gl.stats().p95FrameMs, 0);
assert.equal(gl.stats().antialias, true);
const phone = setup('?webgl=1', true);
// Phones: half-size sheets, antialiasing on (Ivan 2026-12-17); ?webglAA=0 turns it off.
assert(phone.HALF && phone.stats().antialias);
assert(!setup('?webgl=1&webglAA=0', true).stats().antialias);
// Default antialiasing is one FXAA pass (Ivan 2026-12-17); ?webglAA=msaa is the multisampling of before.
assert.equal(phone.stats().aaMode, 'fxaa');
assert.equal(setup('?webgl=1&webglAA=msaa', false).stats().aaMode, 'msaa');
assert.equal(setup('?webgl=1&webglAA=1', false).stats().aaMode, 'fxaa');
// Under FXAA fine detail is drawn heavier (FINE) and text skips the pass; MSAA and AA off as before.
assert.equal(phone.stats().fine, 1.5);
assert.equal(phone.stats().crispText, true);
assert.equal(setup('?webgl=1&webglAA=msaa', false).stats().fine, 1);
assert.equal(setup('?webgl=1&webglAA=0', false).stats().fine, 1);
assert.equal(setup('?webgl=1&webglFine=1', false).stats().fine, 1);
assert.equal(setup('?webgl=1&webglCrispText=0', false).stats().crispText, false);
// The line weight slider: live under FXAA, clamped 1-3; MSAA keeps 1.
const slid = setup('?webgl=1', false);
assert.equal(slid.setFine(2), 2);
assert.equal(slid.FINE, 2);
assert.equal(slid.setFine(9), 3);
assert.equal(setup('?webgl=1&webglAA=msaa', false).setFine(2), 1);
const full = setup('?webgl=1&webglHalf=0&webglAA=1', true);
assert(!full.HALF && full.stats().antialias);
console.log(
  'PASS Pixi',
  P.VERSION,
  'retention, ordering, retirement, shaders, snapshot cleanup, timing and flags'
);
