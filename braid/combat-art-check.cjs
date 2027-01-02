// Offline, fixed-clock Lab render fixture. COMBAT_SAMPLE writes a comparison PNG.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const read = n => fs.readFileSync(require.resolve('./' + n + '.js'), 'utf8');
async function run() {
  const sheet = await loadImage(require.resolve('./sprites/terrain/combat-decals.webp'));
  const canvas = createCanvas(780, 410),
    ctx = canvas.getContext('2d');
  const env = vm.createContext({
    ctx,
    scale: 68,
    xy: (x, z) => [x, z],
    Image: function () {
      const image = createCanvas(1024, 1024);
      Object.defineProperty(image, 'src', {
        set(url) {
          assert.equal(url, 'sprites/terrain/combat-decals.webp?v=1');
          image.naturalWidth = sheet.width;
          image.naturalHeight = sheet.height;
          image.getContext('2d').drawImage(sheet, 0, 0);
          image.onload();
        }
      });
      return image;
    }
  });
  vm.runInContext(read('combat-art'), env);
  const make = (flags = '', mobile = false, still = false) =>
    env.BraidCombatArt(new URLSearchParams(flags), mobile, still);
  const art = make(),
    off = make('gore=0&impacts=0&tracers=0');
  vm.runInContext(read('ground-marks'), env);
  const { drawPool, drawMark } = env.BraidGroundMarks;
  const view = { ppm: 68, x0: 0, z1: 5, w: 780, h: 410 };
  const xy = (x, z) => [x * 68, (5 - z) * 68];
  const kinds = [null, null, 'bwall', 'cwall', 'floor', null];
  const sounds = kinds.map((_, i) =>
    Object.freeze({ kind: 'impact', seq: i + 1, x: 1 + i * 1.88, z: 0.32, t: 1 })
  );
  const index = x => Math.round((x - 1) / 1.88);
  const b = Object.freeze({
    time: 1.12,
    sounds: Object.freeze(sounds),
    terrain: {
      featureAt: x => ({ type: kinds[index(x)] }),
      watercourse: { surface: x => ['land', 'sand', 'land', 'land', 'deck', 'surf'][index(x)] }
    }
  });
  const draw = ctx.drawImage.bind(ctx),
    ids = [];
  ctx.drawImage = (image, ...args) => {
    if (args.length === 8) ids.push(args[0] / 256 + (4 * args[1]) / 256);
    return draw(image, ...args);
  };
  const strikes = (renderer, visible, world = b) => {
    for (const walls of [false, true]) renderer.strikes(ctx, world, xy, view, visible, walls);
  };
  strikes(art, () => false);
  strikes(off);
  strikes(art, null, { ...b, time: 26 });
  assert.equal(ids.length, 0);
  strikes(art);
  assert.deepEqual(
    [...new Set(ids)].sort((a, b) => a - b),
    [8, 9, 10, 11, 12, 13, 14, 15]
  );
  ids.length = 0;
  const world = { time: 0 },
    casualty = { id: 'one', helper: 'two', downed: true, x: 1, z: 2 };
  function drag(t, x, seen = true, viewer = 1) {
    world.time = t;
    casualty.x = x;
    art.drag(ctx, world, [casualty], xy, 68, viewer, () => seen);
  }
  drag(0, 1);
  drag(0.5, 1.5);
  assert.deepEqual(ids, [6]);
  ids.length = 0;
  drag(1, 2, false);
  drag(1.5, 2.5, true, 2);
  assert.equal(ids.length, 0);
  const hit = { part: 'torso', ang: 1.57, life: 0.2, max: 0.3 };
  assert.equal(off.hit(ctx, hit, [1, 2], 20), false);
  assert.equal(off.tracer(ctx, {}, [1, 2], [8, 4], 20), false);
  const shot = Object.freeze({ life: 0.09 });
  function streak(renderer, elapsed) {
    const c = createCanvas(240, 24);
    renderer.tracer(c.getContext('2d'), shot, [10, 12], [225, 12], 18, elapsed);
    return Buffer.from(c.data());
  }
  assert.ok(!streak(art, 0).equals(streak(art, 0.065)));
  assert.ok(streak(art, 0.03).equals(streak(art, 0.03)));
  assert.ok(streak(art, 0.095).every(v => v === 0));
  const reduced = make('', true, true);
  assert.ok(streak(reduced, 0).equals(streak(reduced, 0.065)));
  const unloaded = vm.createContext({});
  vm.runInContext(read('combat-art'), unloaded);
  assert.equal(unloaded.BraidCombatArt(new URLSearchParams()).pool(ctx, [0, 0], 20, {}), false);
  const grass = await loadImage(require.resolve('./sprites/terrain/normandy-grass.webp'));
  function frame(renderer, side = 0) {
    ctx.drawImage(grass, 0, 0, 1254, 660, 0, 0, 780, 410);
    const pool = (unit, now) => drawPool(ctx, renderer, env.scale, env.xy(unit.x, unit.z), unit, now);
    const mark = (m, age) => drawMark(ctx, renderer, env.scale, env.xy(m.x, m.z), m, age);
    pool({ x: 137, z: 125, downedAt: 0 }, 36);
    mark({ kind: 'blood', x: 283, z: 105, s: 1, h: 0.3, ang: 1.3 }, 2);
    for (let n = 0; n < 5; n++)
      mark({ kind: 'drip', x: 180 + n * 34, z: 205 - n * 7, s: 0.8, h: n * 0.21 }, 4);
    for (const [x, y, life] of [
      [382, 184, 0.038],
      [438, 242, 0.015],
      [475, 95, 0.066]
    ]) {
      if (!renderer.tracer(ctx, { life, side }, [x, y], [770, y - 70], 68)) {
        ctx.strokeStyle = 'rgba(115,175,255,.42)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(770, y - 70);
        ctx.stroke();
      }
    }
    strikes(renderer);
    return Buffer.from(canvas.data());
  }
  const sample = createCanvas(780, 820),
    out = sample.getContext('2d');
  const baseline = frame(off);
  out.drawImage(canvas, 0, 0);
  const current = frame(art);
  out.drawImage(canvas, 0, 410);
  assert.ok(!baseline.equals(current));
  assert.ok(current.equals(frame(art, 1)), 'pause and team neutral');
  assert.ok(!current.equals(frame(make('', true, true))));
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
  assert.ok(art.hit(ctx, hit, [30, 20], 20));
  assert.equal(ids.at(-1), 7);
  if (process.env.COMBAT_SAMPLE) fs.writeFileSync(process.env.COMBAT_SAMPLE, sample.toBuffer('image/png'));
  console.log(
    'Six impact materials, decay, visibility, drag isolation, blood, tracers, pause, fallback and flags passed'
  );
}
run().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
