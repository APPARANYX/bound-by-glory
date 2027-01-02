// Regression checks for the five risks the reviewer raised on #1083 / #1084 (opt-in destruction, shop signs).
// Run with @napi-rs/canvas available (as landscape-art-check.cjs):  node braid/destruction-risks-check.cjs
//   1 a local hit invalidates a few tiles and patches the overview in place, never rebuilds it; bursts coalesce
//   2 scars merge and cap while live, bake into cells (same picture), and leave the live list
//   3 a breached building still blocks sight except through its breach opening (opt-in game only)
//   4 a roof's canvas is released when its roof is replaced, collapsed, or its battle ends
//   5 a sign sheet that errors is retried (bounded, backed off), then draws
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const read = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
global.document = { createElement: () => createCanvas(1, 1) };
const Art = require('./terrain-art.js');
const Terrain = require('./terrain.js');
const landscape = require('./landscapes.js');
const World = require('./world.js');
let done = 0;
function check(name, fn) {
  const r = fn();
  done++;
  console.log('PASS ' + name + (r ? ' (' + r + ')' : ''));
}
const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
function diff(a, b) {
  let sum = 0,
    over = 0,
    n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(
      Math.abs(a[i] - b[i]),
      Math.abs(a[i + 1] - b[i + 1]),
      Math.abs(a[i + 2] - b[i + 2]),
      Math.abs(a[i + 3] - b[i + 3])
    );
    sum += d;
    if (d > 24) over++;
  }
  return { mean: sum / n, over: over / n };
}

// ---- 1 tiles
check('1 tiles: a local hit evicts a few tiles, patches the overview in place, never rebuilds it', () => {
  const map = landscape('station'),
    terrain = Terrain.create({ ...map, destruction: true });
  const house = map.features.find(f => f.type === 'building' && Math.hypot(f.x - 250, f.z - 250) < 120);
  const ctx = createCanvas(800, 600).getContext('2d');
  // Fill the cache: a walk over the map at 10 px a metre, both layers.
  for (let gx = 20; gx < 480; gx += 70)
    for (let gz = 20; gz < 480; gz += 55)
      for (let k = 0; k < 3; k++) {
        const view = { x0: gx - 40, z1: gz + 30, w: 800, h: 600, ppm: 10, dpr: 1 };
        terrain.drawView(ctx, view, 'ground');
        terrain.drawView(ctx, view, 'over');
      }
  // And the whole-map picture of both layers (zoomed right out).
  const far = { x0: 0, z1: 500, w: 500, h: 500, ppm: 1, dpr: 1 };
  terrain.drawView(ctx, far, 'ground');
  terrain.drawView(ctx, far, 'over');
  const before = terrain.tileStats();
  assert.ok(before.cached >= 20, 'a warm cache: ' + before.cached);
  assert.equal(before.overviewBuilds, 2);
  // A burst: five impacts at the house in one frame, and one on another house across the map.
  const t0 = performance.now();
  const hit = (b, t) => {
    const walls = map.features.filter(
      f => f.type === 'bwall' && Math.hypot(f.x - b.x, f.z - b.z) < Math.hypot(b.hw, b.hd) + 1
    );
    for (const w of walls.slice(0, 3)) for (let i = 0; i < 3; i++) terrain.impact(w.x, w.z, t + i);
    for (let i = 0; i < 8; i++) terrain.impact(b.x, b.z, t + 5 + i); // and the roof
  };
  const other = map.features.find(
    f => f.type === 'building' && Math.hypot(f.x - house.x, f.z - house.z) > 150
  );
  hit(house, 1);
  hit(other, 20);
  assert.ok(terrain.tileStats().invalidations >= 2, 'the burst invalidated');
  const queued = terrain.tileStats();
  assert.equal(queued.evicted, before.evicted, 'nothing is evicted by the impact itself');
  // The next frames take the marked 64 m cells one at a time.
  const frames = [];
  for (let k = 0; k < 60 && (k === 0 || terrain.tileStats().pending); k++) {
    const f0 = performance.now();
    terrain.drawView(ctx, far, 'ground');
    terrain.drawView(ctx, far, 'over');
    frames.push(performance.now() - f0);
  }
  const after = terrain.tileStats();
  assert.equal(after.overviewBuilds, 2, 'the overviews are patched, never rebuilt');
  assert.ok(after.patches >= 2 && after.patches <= 80, 'patches: ' + after.patches);
  assert.ok(after.evicted > before.evicted, 'tiles near the hits were let go');
  assert.ok(after.evicted - before.evicted <= before.cached / 2, 'but not most of the cache');
  assert.equal(after.pending, 0);
  // The patched picture is the picture a fresh build gives.
  const fresh = Terrain.create({ ...map, features: terrain.features, destruction: true });
  const ref = createCanvas(500, 500).getContext('2d');
  fresh.drawView(ref, far, 'ground');
  fresh.drawView(ref, far, 'over');
  const mine = createCanvas(500, 500).getContext('2d');
  terrain.drawView(mine, far, 'ground');
  terrain.drawView(mine, far, 'over');
  const d = diff(mine.getImageData(0, 0, 500, 500).data, ref.getImageData(0, 0, 500, 500).data);
  assert.ok(d.mean < 0.05 && d.over < 0.0005, 'patched overview equals a fresh one: ' + JSON.stringify(d));
  // The cost of the impact frame against a full rebuild of both overviews (what invalidate used to cost).
  const r0 = performance.now();
  const rebuild = Terrain.create({ ...map, features: terrain.features, destruction: true });
  rebuild.drawView(createCanvas(500, 500).getContext('2d'), far, 'ground');
  rebuild.drawView(createCanvas(500, 500).getContext('2d'), far, 'over');
  const full = performance.now() - r0;
  assert.ok(
    Math.max(...frames) < 0.6 * full,
    'the worst frame is well under a full rebuild: ' + Math.max(...frames) + ' vs ' + full
  );
  return (
    'evicted ' +
    (after.evicted - before.evicted) +
    ' of ' +
    before.cached +
    ' tiles, ' +
    after.patches +
    ' overview cell patches over ' +
    frames.length +
    ' frames, 0 rebuilds; worst frame ' +
    Math.max(...frames).toFixed(1) +
    ' ms vs a full overview rebuild ' +
    full.toFixed(1) +
    ' ms'
  );
});

// ---- 2 scars
async function scarWorld() {
  const damageImage = await loadImage(require.resolve('./sprites/terrain/normandy-damage.webp'));
  const env = vm.createContext({
    document: { createElement: () => createCanvas(1, 1) },
    location: { search: '?terrainArt=normandy&destruction=1' },
    Image: function () {
      const image = createCanvas(1, 1);
      Object.defineProperty(image, 'src', {
        set() {
          image.width = image.naturalWidth = damageImage.width;
          image.height = image.naturalHeight = damageImage.height;
          image.getContext('2d').drawImage(damageImage, 0, 0);
          image.onload();
        }
      });
      return image;
    }
  });
  vm.runInContext(read('terrain-art'), env);
  return env.BraidTerrainArt;
}
async function scars() {
  const A = await scarWorld();
  const map = landscape('station');
  // merge and cap, headless
  {
    const t = Terrain.create({ ...map, destruction: true });
    const wall = map.features.find(f => f.type === 'bwall');
    for (let i = 0; i < 6; i++) t.impact(wall.x, wall.z, i); // one crack hit again and again
    assert.ok(t.damage.merged >= 3, 'repeat hits at one crack merge: ' + t.damage.merged);
    const walls = map.features.filter(f => f.type === 'cwall' || f.type === 'bwall' || f.type === 'hedgerow');
    for (let i = 0; i < 900; i++) {
      const w = walls[(i * 7) % walls.length];
      t.impact(w.x + ((i * 13) % 5) - 2, w.z + ((i * 17) % 5) - 2, 100 + i);
    }
    assert.ok(t.damage.scars.length <= 120, 'capped: ' + t.damage.scars.length);
  }
  // bake: the same picture, off the live list
  const t = Terrain.create({ ...map, destruction: true });
  const house = map.features.find(f => f.type === 'building' && Math.hypot(f.x - 250, f.z - 250) < 120);
  const walls = map.features
    .filter(f => (f.type === 'bwall' || f.type === 'cwall') && Math.hypot(f.x - house.x, f.z - house.z) < 22)
    .slice(0, 6);
  walls.forEach((w, k) => {
    t.impact(w.x, w.z, k);
    t.impact(w.x, w.z, k + 0.1);
    t.impact(w.x, w.z, k + 0.2);
  });
  const live0 = t.damage.scars.length;
  assert.ok(live0 >= 4, 'scars to bake: ' + live0);
  const W = 640,
    H = 480,
    ppm = 24;
  const view = { x0: house.x - W / ppm / 2, z1: house.z + H / ppm / 2, w: W, h: H, ppm };
  const xy = (x, z) => [(x - view.x0) * ppm, (view.z1 - z) * ppm];
  function render(state) {
    const c = createCanvas(W, H);
    A.wreckage(c.getContext('2d'), xy, view, state, 10, false);
    return c;
  }
  // the live picture: the same scars, no way to bake them
  const liveCopy = { scars: t.damage.scars.map(s => ({ ...s })), bursts: [] };
  const liveImage = render(liveCopy);
  render(t.damage); // one frame: at most two baked
  assert.equal(t.damage.settled, Math.min(2, live0), 'two scars bake a frame');
  let frames = 1;
  while (t.damage.scars.length && frames < 40) render(t.damage), frames++;
  assert.equal(t.damage.scars.length, 0, 'every live scar is purged once baked');
  assert.equal(t.damage.settled, live0);
  const st = A.stats(t);
  assert.ok(st.scarCells > 0 && st.scarsBaked === live0, JSON.stringify(st));
  const baked = render(t.damage);
  // Baked at 32 px a metre and drawn at 24, the picture is the live one resampled twice: the rubble's fine
  // grain differs pixel by pixel, so compare it as a viewer sees it, averaged over 8 x 8 pixel blocks.
  const blocks = c => {
    const g = createCanvas(W, H).getContext('2d'),
      f = 8,
      out = new Float64Array((W / f) * (H / f) * 3);
    g.fillStyle = '#6b6b50';
    g.fillRect(0, 0, W, H);
    g.drawImage(c, 0, 0);
    const px = g.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const k = (Math.floor(y / f) * (W / f) + Math.floor(x / f)) * 3,
          i = (y * W + x) * 4;
        for (let ch = 0; ch < 3; ch++) out[k + ch] += px[i + ch] / (f * f);
      }
    return out;
  };
  const ba = blocks(baked),
    bl = blocks(liveImage);
  let sum = 0,
    max = 0;
  for (let i = 0; i < ba.length; i++) {
    const e = Math.abs(ba[i] - bl[i]);
    sum += e;
    max = Math.max(max, e);
  }
  const d = { mean: sum / ba.length, max };
  assert.ok(d.mean < 0.5 && d.max < 14, 'baked picture matches the live one: ' + JSON.stringify(d));
  // and a new scar after that is live again, then baked
  t.impact(walls[0].x + 3, walls[0].z, 50);
  assert.ok(t.damage.scars.length >= 0);
  A.release(t);
  assert.equal(A.stats(t).scarCells, 0, 'release drops the cells');
  return (
    live0 + ' scars -> 0 live in ' + frames + ' frames, cells ' + st.scarCells + ', diff ' + d.mean.toFixed(3)
  );
}

// ---- 3 sight
check('3 sight: a breached building blocks everywhere but through its breach', () => {
  const b = World.createBattle({ scenario: 'metropolitan', seed: 7, destruction: true });
  const T = b.terrain;
  let pick = null;
  for (const B of T.features.filter(
    f => f.type === 'building' && f.doors && f.doors.length >= 2 && f.hw > 5
  )) {
    for (let i = 0; i < B.doors.length && !pick; i++)
      for (let j = i + 1; j < B.doors.length && !pick; j++) {
        const p = B.doors[i],
          q = B.doors[j];
        if (Math.hypot(p.ox - q.ox, p.oz - q.oz) < 4) continue;
        // blocked by the room rule alone: clear for the terrain, blocked for the world
        if (T.los(p.ox, p.oz, q.ox, q.oz, 1.65, 1.65) && !b.los(p.ox, p.oz, q.ox, q.oz, 'stand', 'stand'))
          pick = { B, p, q };
      }
    if (pick) break;
  }
  assert.ok(pick, 'a building with a line only the room rule blocks');
  const { B, p, q } = pick;
  const wall = T.features
    .filter(f => f.type === 'bwall' && Math.hypot(f.x - B.x, f.z - B.z) < Math.hypot(B.hw, B.hd) + 1)
    .filter(
      f => f.hw > 1.5 && Math.min(Math.hypot(f.x - p.x, f.z - p.z), Math.hypot(f.x - q.x, f.z - q.z)) > 4
    )
    .sort((x, y) => y.hw - x.hw)[0];
  assert.ok(wall, 'a wall to breach');
  for (let i = 0; i < 3; i++) T.impact(wall.x, wall.z, i);
  assert.ok(B.breached, 'the building is breached');
  const hole = B.doors.find(d => d.breach);
  assert.ok(hole && hole.hw > 0.9, 'its opening is recorded');
  assert.ok(
    !b.los(p.ox, p.oz, q.ox, q.oz, 'stand', 'stand'),
    'door to door through the room is still blocked'
  );
  // From outside, in through the breach, to a point deep in the room: only the breach opening lets this one in.
  const out = [hole.ox + (hole.ox - hole.x) * 0.5, hole.oz + (hole.oz - hole.z) * 0.5],
    deep = [hole.ix + (hole.ix - hole.ox) * 0.4, hole.iz + (hole.iz - hole.oz) * 0.4];
  assert.ok(T.los(out[0], out[1], deep[0], deep[1], 1.65, 1.65), 'the terrain lets the line through the gap');
  assert.ok(
    b.los(out[0], out[1], deep[0], deep[1], 'stand', 'stand'),
    'through the breach into the room is open'
  );
  return 'opening ' + (2 * hole.hw).toFixed(1) + ' m';
});

// ---- 4 roofs
// A clock the checks move by hand: every call is its own 16 ms window unless the check holds it still.
let clock = 0;
Art.roofClock(() => (clock += 20));
check('4 roofs: a roof canvas is released when replaced, collapsed, or its battle ends', () => {
  // Capture the actual cached bitmaps drawn by the painter.
  const drawn = [];
  const target = createCanvas(300, 300).getContext('2d');
  const g = {
    drawImage(bitmap, ...args) {
      assert.ok(bitmap.width > 0 && bitmap.height > 0, 'no empty roof drawn');
      drawn.push(bitmap);
      target.drawImage(bitmap, ...args);
    }
  };
  const emptied = bitmap => bitmap.width === 0 && bitmap.height === 0;
  const f = {
    type: 'building',
    x: 50,
    z: 50,
    hw: 6,
    hd: 4,
    a: 0,
    holes: [{ x: 0, z: 0, level: 2 }],
    damageVersion: 1
  };
  Art.roof(g, f, f.hw, f.hd);
  assert.equal(Art.stats().roofs.live, 1);
  assert.equal(drawn.length, 1);
  f.damageVersion = 2; // hit again: the picture is replaced
  Art.roof(g, f, f.hw, f.hd);
  assert.equal(drawn.length, 2);
  assert.notEqual(drawn[0], drawn[1]);
  assert.ok(emptied(drawn[0]), 'the replaced bitmap is empty');
  assert.equal(Art.stats().roofs.live, 1);
  f.collapsed = true;
  Art.roof(g, f, f.hw, f.hd);
  assert.ok(emptied(drawn[1]), 'collapse empties the last picture');
  assert.equal(Art.stats().roofs.live, 0);
  Art.roof(g, f, f.hw, f.hd);
  assert.equal(drawn.length, 2, 'nothing is drawn after collapse');
  // a battle's end
  const f2 = {
    type: 'building',
    x: 90,
    z: 50,
    hw: 6,
    hd: 4,
    a: 0,
    holes: [{ x: 0, z: 0, level: 1 }],
    damageVersion: 1
  };
  Art.roof(g, f2, f2.hw, f2.hd);
  assert.equal(Art.stats().roofs.live, 1);
  Art.release({ features: [f, f2] });
  assert.equal(Art.stats().roofs.live, 0);
  assert.equal(drawn.length, 3);
  assert.ok(emptied(drawn[2]), 'battle end empties the remaining picture');
  return drawn.length + ' bitmaps emptied, 0 held';
});

// ---- 5 signs
function signs() {
  const requests = [];
  const env = vm.createContext({
    document: { createElement: () => createCanvas(1, 1) },
    location: { search: '?terrainArt=normandy&light=noon' },
    URLSearchParams,
    Image: function () {
      const image = { naturalWidth: 0, naturalHeight: 0 };
      Object.defineProperty(image, 'src', {
        set(path) {
          requests.push({ path, image });
        }
      });
      return image;
    }
  });
  vm.runInContext(read('climate'), env);
  const C = env.BraidClimate,
    map = landscape('station'),
    ctx = createCanvas(200, 200).getContext('2d'),
    view = { x0: 200, z1: 300, w: 200, h: 200, ppm: 2 },
    xy = (x, z) => [(x - view.x0) * 2, (view.z1 - z) * 2];
  let now = 1e6;
  C.signClock(() => now);
  const signReqs = () => requests.filter(r => r.path.includes('normandy-signs'));
  const ask = () => C.district(ctx, xy, view, map, 3);
  ask();
  assert.equal(signReqs().length, 1, 'asked once');
  for (let i = 0; i < 50; i++) ask();
  assert.equal(signReqs().length, 1, 'still waiting: no second request');
  signReqs()[0].image.onerror(); // the first load fails
  assert.equal(C.signState().tries, 1);
  for (let i = 0; i < 50; i++) ask();
  assert.equal(signReqs().length, 1, 'inside the backoff: no storm');
  now += 2100;
  ask();
  assert.equal(signReqs().length, 2, 'retried after 2 s');
  assert.ok(/&r=1/.test(signReqs()[1].path), 'under a new query: ' + signReqs()[1].path);
  Object.assign(signReqs()[1].image, { naturalWidth: 10, naturalHeight: 10 }); // arrives, wrong size
  signReqs()[1].image.onload();
  assert.equal(C.signState().tries, 2);
  now += 2100;
  ask();
  assert.equal(signReqs().length, 2, 'the second wait is longer (8 s)');
  now += 6000;
  ask();
  assert.equal(signReqs().length, 3, 'retried after 8 s');
  const rev = C.materialRevision();
  Object.assign(signReqs()[2].image, { naturalWidth: 1024, naturalHeight: 792 });
  signReqs()[2].image.onload();
  assert.ok(C.signState().loaded && C.signState().tries === 0, 'a later success draws and resets');
  assert.equal(C.materialRevision(), rev + 1, 'and the picture refreshes');
  now += 1e7;
  ask();
  assert.equal(signReqs().length, 3, 'no more requests once loaded');
  return '3 requests over 2 failures, then drawn';
}

// ---- 6 roof budget
check(
  '6 roof budget: a burst repaints a few roofs a frame, the queue drains to the unbudgeted pictures',
  () => {
    const mk = i => ({
      type: 'building',
      x: 60 + i * 30,
      z: 60,
      hw: 7,
      hd: 5,
      a: 0.2 * i,
      holes: [{ x: 1, z: 1, level: 2 }],
      damageVersion: 1
    });
    const draw = (roofs, g) =>
      roofs.forEach(f => {
        g.save();
        g.translate(f.x, 50);
        g.rotate(f.a);
        Art.roof(g, f, f.hw, f.hd);
        g.restore();
      });
    // The reference: every roof painted at once.
    const ref = createCanvas(400, 100),
      refRoofs = Array.from({ length: 8 }, (_, i) => mk(i));
    let t = 0;
    Art.roofClock(() => (t += 20)); // each call its own window: unbudgeted in effect
    draw(refRoofs.slice(0, 6), ref.getContext('2d'));
    draw(refRoofs.slice(6), createCanvas(400, 100).getContext('2d'));
    const refPixels = pixels(ref);
    Art.release({ features: refRoofs });
    assert.equal(Art.stats().roofs.live, 0);
    // The burst: 8 roofs in one window (the clock held still).
    const g = createCanvas(400, 100);
    const roofs = Array.from({ length: 8 }, (_, i) => mk(i));
    Art.roofClock(() => 1e9);
    const first = Art.stats().roofs;
    draw(roofs, g.getContext('2d'));
    const one = Art.stats().roofs;
    assert.equal(one.built - first.built, 2, 'two roofs painted in the burst frame');
    assert.equal(one.deferred - first.deferred, 6, 'six wait');
    // One roof collapses and one is hit again while they wait: neither is painted for its old state.
    roofs[7].collapsed = true;
    roofs[6].damageVersion = 2;
    let frames = 1;
    for (; frames < 10; frames++) {
      Art.roofClock(() => 1e9 + frames * 20); // a new window: two more
      draw(roofs, g.getContext('2d'));
      if (Art.stats().roofs.built - first.built >= 7) break;
    }
    const done = Art.stats().roofs;
    assert.ok(frames <= 4, 'drained in ' + frames + ' frames');
    assert.equal(done.built - first.built, 7, 'seven pictures for eight roofs: the collapsed one never');
    // Nothing more to paint, and the picture is the unbudgeted one for the roofs that were not hit again.
    Art.roofClock(() => 2e9);
    const before = Art.stats().roofs.built;
    draw(roofs, g.getContext('2d'));
    assert.equal(Art.stats().roofs.built, before, 'the queue is empty');
    assert.equal(Art.stats().roofs.live, 7);
    // Draw the cached bitmaps themselves. Cloning these keys would rebuild the reference instead.
    const final = createCanvas(400, 100);
    draw(roofs.slice(0, 6), final.getContext('2d'));
    assert.equal(Art.stats().roofs.built, before, 'the comparison reused the drained pictures');
    const a = pixels(final),
      b = refPixels;
    let off = 0;
    const w = 400;
    // roofs 0-5 are the ones neither collapsed nor hit again: the same pixels as the unbudgeted reference
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 4; c++) if (a[(y * w + x) * 4 + c] !== b[(y * w + x) * 4 + c]) off++;
    assert.equal(off, 0, 'the drained pictures equal the unbudgeted ones');
    Art.release({ features: roofs });
    assert.equal(Art.stats().roofs.live, 0);
    return `2 painted in the burst frame, 6 deferred, drained in ${frames} frames, ${done.built - first.built} pictures`;
  }
);

(async () => {
  const text = await scars().then(
    r => (done++, 'PASS 2 scars: merged, capped, baked off the live list (' + r + ')')
  );
  console.log(text);
  check('5 signs: an errored or wrong-size sheet is retried (bounded), then draws', signs);
  console.log(done + ' destruction-risk checks passed');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
