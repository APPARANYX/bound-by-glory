// Offline camera checks. Optional preview from landscape-art-check.cjs LIFE_SAMPLE.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const read = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
const buffers = [];
const env = vm.createContext({
  location: { search: '' }, // the lab's flags (view75, adsOut, lbAhead) at their defaults
  document: {
    createElement: () => {
      const c = createCanvas(1, 1);
      buffers.push(c);
      return c;
    }
  }
});
vm.runInContext(read('camera'), env);
const lab = read('lab');
const start = lab.indexOf('function playerCamera(');
const battle = Object.freeze({
  dt: 0.1,
  rt: { player: 0, ext: ['a'] },
  bodies: { a: { alive: true, x: 42, z: 99, heading: 0.4 } }
});
const viewer = Object.freeze({ m: battle.bodies.a, face: 0.4 });
const state = { a: battle, view: 'A', playerView: {} };
Object.assign(env, { state, BraidPresentation: require('./presentation.js'), PLAYER_CAM: true, MAX_PPM: 20 });
vm.runInContext(
  'var ' +
    lab.slice(lab.indexOf('FPS_ANCHOR ='), lab.indexOf('// playerCone')) +
    ' unused=0;' +
    lab.slice(start, lab.indexOf('/* Does he see', start)),
  env
);
assert.ok(lab.indexOf('lens.paint(') > lab.indexOf('if (CONE_BLUR) drawBlindSoft()'));
assert.ok(lab.indexOf('lens.paint(') < lab.indexOf('if (HIT_FEEL) drawFeel()'));
const capture = g => Buffer.from(g.canvas.data());
function frame(lens, t, view = viewer, aim = false, scene = battle, w = 400, h = 240, shade = 95) {
  const g = createCanvas(w, h).getContext('2d');
  g.fillStyle = 'rgb(' + [shade, shade, shade].join(',') + ')';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f8e4bc';
  for (let i = 0; i < 8; i++) g.fillRect((w * i) / 8, 0, 5, h);
  g.setTransform(1.2, 0.2, -0.2, 1.2, 8, 9);
  g.globalAlpha = 0.75;
  const transform = g.getTransform().toString(),
    alpha = g.globalAlpha;
  lens.paint(g, scene, view, t, aim);
  assert.equal(g.getTransform().toString(), transform);
  assert.equal(g.globalAlpha, alpha);
  assert.equal(g.globalCompositeOperation, 'source-over');
  return capture(g);
}
// Exercise the actual selector and draw gate without the rest of the Lab DOM.
function modes(search) {
  const control = {};
  let calls = 0;
  const scope = vm.createContext({
    el: () => control,
    location: { search },
    URLSearchParams,
    scenery: null,
    BraidCamera: () => ({ paint: () => calls++, reset: () => {} }),
    b: battle,
    sceneryTime: 0,
    state,
    ctx: null
  });
  // lab.html loads the grenade renderer before lab.js. Its load() is inert here
  // because the harness has no Image; the lens slice only needs the global.
  vm.runInContext(read('grenade-art'), scope);
  vm.runInContext(lab.slice(lab.indexOf('var lensMode ='), lab.indexOf('var combatArt =')), scope);
  const gate = lab.slice(lab.indexOf('if (lens && lensMode'), lab.indexOf('if (HIT_FEEL) drawFeel()'));
  return {
    control,
    draw(view) {
      scope.fps = view;
      const before = calls;
      vm.runInContext(gate, scope);
      return calls > before;
    }
  };
}
// Off by default (Ivan 2026-12-18); ?bodycam=player (or 1) is the player view only.
assert.ok(!modes('').draw(viewer));
const auto = modes('?bodycam=player');
assert.ok(auto.draw(viewer) && !auto.draw(null));
assert.ok(modes('?bodycam=1').draw(viewer));
assert.ok(!modes('?bodycam=0').draw(viewer));
assert.ok(modes('?bodycam=all').draw(null));
auto.control.value = 'off';
auto.control.onchange();
assert.ok(!auto.draw(viewer));
async function run() {
  const lens = env.BraidCamera();
  const first = frame(lens, 1);
  assert.ok(first.equals(frame(lens, 1)), 'pause');
  const turn = { ...viewer, face: 1.1 };
  const turning = frame(lens, 1.1, turn);
  assert.ok(!turning.equals(frame(env.BraidCamera(), 1.1, turn)), 'inertial edges');
  assert.ok(turning.equals(frame(lens, 1.1, turn)), 'no drift while paused');
  assert.ok(first.equals(frame(lens, 1)), 'rewind');
  const steady = env.BraidCamera();
  frame(steady, 1);
  assert.ok(frame(steady, 1.1, turn, true).equals(frame(env.BraidCamera(), 1.1, turn, true)), 'no aim roll');
  const reduced = env.BraidCamera({ still: true });
  assert.ok(frame(reduced, 0).equals(frame(reduced, 0.5, turn)), 'reduced motion');
  const mobile = env.BraidCamera({ mobile: true });
  buffers.length = 0;
  frame(mobile, 1, viewer, false, battle, 460, 940);
  assert.ok(buffers.every(c => Math.max(c.width, c.height) <= 384));
  const count = buffers.length;
  frame(mobile, 1.1, viewer, false, battle, 460, 940);
  assert.equal(buffers.length, count, 'reuse buffers');
  const meter = env.BraidCamera({ film: 'grain' });
  frame(meter, 0, viewer, false, battle, 400, 240, 15);
  const light = t => frame(meter, t, viewer, false, battle, 400, 240, 220);
  assert.ok(!light(0.3).equals(light(0.7)), 'exposure adapts');
  assert.ok(first.equals(frame(lens, 1, { ...viewer, m: {} }, false, {})), 'observer reset');
  for (const [w, h] of [
    [320, 640],
    [1280, 720],
    [936, 432]
  ]) {
    env.VW = w;
    env.VH = h;
    /* Reach in metres at the defaults: the unzoomed view looks FPS_AHEAD[ahead] (view75: 75, 90, 130 for
       indexes 2 to 4); LT's steady (long) keeps the weapon's absolute reach, 90 m / 0.72 for a rifle (adsOut);
       LB's steady (long and close) shows 35 m (lbAhead), whatever the view. */
    for (const ahead of [2, 3, 4])
      for (const steady of ['none', 'lt', 'lb']) {
        const aim = steady !== 'none';
        state.ahead = ahead;
        state.playerView.long = aim;
        state.playerView.close = steady === 'lb';
        const view = env.playerCamera(battle);
        assert.equal(view.ax, w / 2);
        assert.equal(view.ay, h * 0.8);
        const want = steady === 'lb' ? 35 : steady === 'lt' ? Math.round(90 / 0.72) : [75, 90, 130][ahead - 2];
        assert.ok(Math.abs(view.ay / view.ppm - want) < 1e-6, steady + ' ' + ahead + ': ' + view.ay / view.ppm);
        const before = JSON.stringify(view);
        frame(lens, 2, view, aim, battle, w, h);
        assert.equal(JSON.stringify(env.playerCamera(battle)), before);
      }
  }
  console.log(
    '18 camera checks, pause, turn, observer reset, exposure, reduced motion and mobile buffers passed'
  );
  if (process.env.CAMERA_SAMPLE) {
    const src = await loadImage(process.env.LIFE_INPUT);
    const w = src.width / 2,
      h = src.height / 3,
      out = createCanvas(2 * w, 3 * h),
      g = out.getContext('2d');
    for (const [row, index] of [0, 3, 5].entries()) {
      const tile = createCanvas(w, h),
        ctx = tile.getContext('2d');
      ctx.drawImage(src, (index % 2) * w, Math.floor(index / 2) * h, w, h, 0, 0, w, h);
      g.drawImage(tile, 0, row * h);
      env
        .BraidCamera({ mobile: index === 5, film: index === 5 ? 'grain' : 'off' })
        .paint(ctx, battle, null, 3, false);
      g.drawImage(tile, w, row * h);
    }
    fs.writeFileSync(process.env.CAMERA_SAMPLE, out.toBuffer('image/png'));
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
