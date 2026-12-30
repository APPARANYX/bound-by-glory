// Offline Canvas2D check. Supply @napi-rs/canvas (tested with 0.1.100) via NODE_PATH.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');
const src = require('node:fs').readFileSync(require.resolve('../../braid/lab.js'), 'utf8');
const part = (from, to) => {
  const start = src.indexOf(from);
  const end = src.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return src.slice(start, end);
};
function run(enabled) {
  const canvas = createCanvas(400, 320);
  const ctx = canvas.getContext('2d');
  const fps = { ax: 200, ay: 256, rot: 0, x: 0, z: 0, ppm: 8, m: {} };
  const battle = { terrain: { features: [] } };
  let ms = 0;
  const env = vm.createContext({
    BraidDaylight: require('../../braid/daylight.js'),
    fogHouses: null, FOG_SHADE: true, DESATURATE: true, FOCUS_HALF: 80 * Math.PI / 180,
    canvas, ctx, fps, cam: fps, scale: 8, VW: 400, VH: 320, RATIO: 1, SIGHT: 112,
    performance: { now: () => ms }, document: { createElement: () => createCanvas(1, 1) },
    SHADE_LOOK: true, SHADE_FOG: true, SHADE_WISP: true, CLOUD_EDGE: enabled,
    SHADE_HEIGHT: false, SHADE_TAIL: false, HOUSE_SHADOW: false, SHADE_BLACK: 0.9,
    MIST_ALPHA: true, MIST_BLUR: true, MIST_GAP: 0.5, MIST_OPACITY: 0.9,
    BraidFog: {
      houses: () => [], shadeCasters: () => [{ x: 5, z: 0 }],
      shade: () => [[5, -80], [80, -80], [80, 80], [5, 80]]
    }
  });
  vm.runInContext(part('function xy(', 'function color(') + part('function toScreen(', 'function applyView(')
    + part('var LOW = 0.25', 'var holes = null') + part('function sceneLow(', 'function drawBlind()'), env);
  function frame(angle) {
    fps.rot = angle;
    ms += 1000 / 60;
    ctx.fillStyle = '#eee';
    ctx.fillRect(0, 0, 400, 320);
    env.drawFogShade(battle);
    return ctx.getImageData(0, 0, 400, 320).data;
  }
  // The vertical boundary is x=240. Sample 6 px on its clear side.
  const mean = (data, x) => {
    let sum = 0;
    for (let y = 40; y < 280; y++) sum += data[(400 * y + x) * 4];
    return Math.round(sum / 240);
  };
  const first = mean(frame(0), 234);
  for (let i = 0; i < 59; i++) frame(0);
  const held = frame(0);
  if (process.env.FOG_SAMPLE) require('node:fs').writeFileSync(process.env.FOG_SAMPLE + enabled + '.png', canvas.toBuffer('image/png'));
  const after = mean(held, 234);
  assert.equal(mean(held, 80), 238);
  assert.ok(mean(held, 320) < 170);
  for (let i = 1; i <= 16; i++) frame(i * Math.PI / 32);
  const back = mean(frame(0), 234);
  if (enabled) assert.ok(Math.abs(back - after) < 18, 'Edge did not settle after turning');
  // Exercise both passes together. Reusing the shade buffers for the cone
  // would resize them every frame on mobile.
  const shade = env.lowCanvases.shadeFringe;
  env.drawBlindSoft();
  const center = ctx.getImageData(200, 256, 1, 1).data[0];
  if (enabled) {
    assert.ok(shade && env.lowCanvases.blindFringe !== shade);
    frame(0);
    assert.equal(env.lowCanvases.shadeFringe, shade);
  }
  console.log({ enabled, first, after, back });
  return { center, drift: Math.abs(first - after) };
}
const baseline = run(false);
const { center, drift } = run(true);
assert.equal(center, baseline.center);
assert.ok(drift < 20 && drift < baseline.drift / 2, 'Stationary feather builds up across frames');
