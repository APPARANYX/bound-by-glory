// BRAID truck baker (Ivan 2026-12-25, troop trucks in the Defold game): main's truck (Assets/vehicles/german_transport.fbx,
// an Opel Blitz, 6.2 m long as on main) seen straight down, in parts the game moves: the body, each axle's wheels
// rolling (they steer and turn in the game), and the riders on its benches, from the sprite baker's seated clips.
//
//   1. for each role (rifleman, scout, sergeant, gunner, medic):
//      node tools/sprite-baker/bake.mjs --role <role> --factions us,ge --clips truck-sit-1,truck-sit-2,truck-sit-3 \
//        --out <sit-role>
//   2. PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node tools/sprite-baker/truck.mjs \
//        --sit rifleman=<sit-rifleman>,scout=<sit-scout>,sergeant=<sit-sergeant>,gunner=<sit-gunner>,medic=<sit-medic>
//
// Each man rides as his own class (Ivan 2026-12-25): a seated take of every role, both sides.
//
// Writes braid/sprites/trucks/trucks.webp (one picture) and trucks.json (where each frame is, and what it measures,
// in metres from the truck's middle, x right and y forward: tools/defold/truck-pack.cjs and trucks.lua read it).
// The truck is the same for both sides, as on main; the American one is painted olive drab, with the white star.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
// The riders are cut in Node (@napi-rs/canvas, tools/defold's).
const { createCanvas, loadImage } = createRequire(path.join(repo, 'tools/defold/package.json'))(
  '@napi-rs/canvas'
);
const SIT = arg('sit', null);
if (!SIT) throw new Error('--sit role=<the sprite baker out dir with truck-sit-1..3 for us and ge>,...');
const ROLES = ['rifleman', 'scout', 'sergeant', 'gunner', 'medic'];
const SITS = Object.fromEntries(SIT.split(',').map(p => p.split('=')));
for (const role of ROLES) if (!SITS[role]) throw new Error('--sit has no ' + role);
const OUT = path.resolve(arg('out', path.join(repo, 'braid/sprites/trucks')));
const PIN = '9.27.1',
  LENGTH = 6.2, // m, as main's (59-strategic-truck-visual.js TRUCK_LENGTH)
  PXM = 64, // px a metre in the picture
  MASTER = 2, // rendered at twice that and drawn down
  SPAN = [2.6, 6.6], // m the body's frame covers, across and along
  ROLL = 4, // frames of a wheel's roll, over one tread lug (an eighth of a turn)
  RIDER_FRAMES = 8, // of the 24 each seated clip was baked with
  RIDER_SPAN = 1.3; // m of the baker's 3.2 m frame round a seated man

for (const [file, url] of [
  ['babylon.js', `https://cdn.jsdelivr.net/npm/babylonjs@${PIN}/babylon.js`],
  ['loaders.js', `https://cdn.jsdelivr.net/npm/babylonjs-loaders@${PIN}/babylonjs.loaders.min.js`]
]) {
  const f = path.join(here, 'spike', file);
  if (!fs.existsSync(f)) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer()));
  }
}

/* The page: the FBX imported as main imports it, scaled to LENGTH, its middle at the origin, front +z; lit lower than
   the soldiers' bake (its paint is pale, and from straight above a soldier's light turned it white). */
const page = `<!doctype html><html><body style="margin:0;background:transparent"><canvas id="c"></canvas>
<script src="/spike/babylon.js"></script><script src="/spike/loaders.js"></script>
<script>
(async function () {
  try {
    var L = ${LENGTH}, PXM = ${PXM * MASTER};
    var c = document.getElementById('c');
    var engine = new BABYLON.Engine(c, true, { preserveDrawingBuffer: true, alpha: true, antialias: true });
    var scene = new BABYLON.Scene(engine);
    scene.clearColor = new BABYLON.Color4(0, 0, 0, 0);
    var sky = new BABYLON.HemisphericLight('sky', new BABYLON.Vector3(0, 1, 0), scene);
    sky.intensity = 0.32;
    sky.groundColor = new BABYLON.Color3(0.25, 0.26, 0.24);
    var sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.5, -1, -0.35), scene);
    sun.intensity = 0.5;
    var r = await BABYLON.SceneLoader.ImportMeshAsync('', '/Assets/vehicles/', 'german_transport.fbx', scene);
    var root = scene.getTransformNodeByName('__fbx_root__');
    var meshes = r.meshes.filter(function (m) { return m.getTotalVertices() > 0; });
    meshes.forEach(function (m) {
      ((m.material && (m.material.subMaterials || [m.material])) || []).forEach(function (x) {
        if (!x) return;
        x.backFaceCulling = false;
        if ('twoSidedLighting' in x) x.twoSidedLighting = true;
      });
    });
    function bounds(list) {
      var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      list.forEach(function (m) {
        m.computeWorldMatrix(true);
        var b = m.getBoundingInfo().boundingBox;
        ['x', 'y', 'z'].forEach(function (a, i) {
          lo[i] = Math.min(lo[i], b.minimumWorld[a]);
          hi[i] = Math.max(hi[i], b.maximumWorld[a]);
        });
      });
      return { lo: lo, hi: hi };
    }
    var B = bounds(meshes), sc = L / (B.hi[2] - B.lo[2]);
    var holder = new BABYLON.TransformNode('holder', scene);
    root.parent = holder;
    holder.scaling.setAll(sc);
    holder.position.set(-(B.lo[0] + B.hi[0]) / 2 * sc, -B.lo[1] * sc, -(B.lo[2] + B.hi[2]) / 2 * sc);
    // Each axle's wheels on a pivot of their own, at their middle (the FBX keeps Blender's FrontWheels / RearWheels).
    function under(name) {
      var n = scene.getTransformNodeByName(name);
      return meshes.filter(function (m) { return m.isDescendantOf(n); });
    }
    var axles = {};
    ['FrontWheels', 'RearWheels'].forEach(function (name) {
      var list = under(name), b = bounds(list),
        p = new BABYLON.TransformNode(name + '-pivot', scene);
      p.position.set((b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2);
      list.forEach(function (m) { m.setParent(p); });
      axles[name] = { list: list, pivot: p, at: [p.position.x, p.position.z], radius: (b.hi[1] - b.lo[1]) / 2 };
    });
    var cam = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, 0.00001, 60, BABYLON.Vector3.Zero(), scene);
    cam.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
    cam.minZ = 0.1;
    cam.maxZ = 200;
    await scene.whenReadyAsync();
    window.INFO = { axles: { front: { at: axles.FrontWheels.at, radius: axles.FrontWheels.radius },
      rear: { at: axles.RearWheels.at, radius: axles.RearWheels.radius } } };
    // A picture straight down of the body, or of one axle's wheels turned by angle; w by h metres round the middle.
    window.shot = function (what, angle, w, h) {
      meshes.forEach(function (m) {
        var f = axles.FrontWheels.list.indexOf(m) >= 0, q = axles.RearWheels.list.indexOf(m) >= 0;
        m.setEnabled(what === 'body' ? !f && !q : what === 'front' ? f : q);
      });
      ['FrontWheels', 'RearWheels'].forEach(function (n) {
        axles[n].pivot.rotationQuaternion = BABYLON.Quaternion.RotationAxis(BABYLON.Axis.X, angle || 0);
      });
      c.width = Math.round(w * PXM);
      c.height = Math.round(h * PXM);
      engine.resize();
      cam.orthoLeft = -w / 2; cam.orthoRight = w / 2; cam.orthoTop = h / 2; cam.orthoBottom = -h / 2;
      scene.render();
      scene.render();
      return c.toDataURL('image/png');
    };
    window.READY = 1;
  } catch (e) {
    window.ERR = String((e && e.stack) || e);
  }
})();
</script></body></html>`;

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const tab = await browser.newPage();
await tab.route('http://truck.local/**', async r => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname);
  if (p === '/truck.html') return r.fulfill({ body: page, contentType: 'text/html' });
  const file = p.startsWith('/spike/') ? path.join(here, 'spike', p.slice(7)) : path.join(repo, p);
  try {
    await r.fulfill({ body: fs.readFileSync(file) });
  } catch (e) {
    await r.fulfill({ status: 404, body: '' });
  }
});
await tab.goto('http://truck.local/truck.html');
await tab.waitForFunction('window.READY || window.ERR', null, { timeout: 300000 });
const err = await tab.evaluate('window.ERR');
if (err) throw new Error(err);
const info = await tab.evaluate('window.INFO');
const shots = { body: await tab.evaluate(`shot('body', 0, ${SPAN[0]}, ${SPAN[1]})`) };
for (const axle of ['front', 'rear'])
  for (let i = 0; i < ROLL; i++)
    shots[axle + i] = await tab.evaluate(
      `shot('${axle}', ${(i / ROLL) * ((2 * Math.PI) / 8)}, ${SPAN[0]}, ${SPAN[1]})`
    );

/* The riders: each seated clip's master sheet (the baker's: 320 px a metre, 3.2 m frames, the man's root at a frame's
   middle), RIDER_FRAMES of its frames, cut to RIDER_SPAN round the middle. */
const riders = {};
for (const role of ROLES) {
  const dir = SITS[role],
    manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  if ((manifest.role || 'rifleman') !== role)
    throw new Error(`${dir} is the ${manifest.role}'s, not the ${role}'s`);
  for (const side of ['us', 'ge'])
    for (const clip of ['truck-sit-1', 'truck-sit-2', 'truck-sit-3']) {
      const c = manifest.factions[side].clips[clip];
      if (!c) throw new Error(`no ${side} ${clip} in ${dir}`);
      /* Cut here to what is drawn (RIDER_SPAN round each picked frame's middle), in one strip: the whole master sheets
       of every role are too much for the page to hold at once. */
      const sheet = c.sheets.master,
        pxm = manifest.render.pxPerMetreMaster,
        cut = Math.round(RIDER_SPAN * pxm),
        whole = await loadImage(fs.readFileSync(path.join(dir, sheet.file))),
        strip = createCanvas(cut * RIDER_FRAMES, cut),
        g = strip.getContext('2d'),
        rects = [];
      for (let i = 0; i < RIDER_FRAMES; i++) {
        const q = sheet.rects[Math.floor((i * c.frames) / RIDER_FRAMES)];
        g.drawImage(whole, q[0] + (q[2] - cut) / 2, q[1] + (q[3] - cut) / 2, cut, cut, i * cut, 0, cut, cut);
        rects.push([i * cut, 0, cut, cut]);
      }
      riders[side + ' ' + role + ' ' + clip.slice(6)] = {
        png: 'data:image/png;base64,' + strip.toBuffer('image/png').toString('base64'),
        rects,
        pxm
      };
    }
}

/* Composed in the page's 2D canvas: everything drawn down to PXM, cut to what shows, shelved into one picture;
   the American body repainted olive drab (its grey paint by its own light), with a star on the bonnet. */
const out = await tab.evaluate(
  async ([shots, riders, P]) => {
    const img = src =>
      new Promise((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = src;
      });
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    // What shows of a picture: its box of pixels with any alpha.
    function crop(cv) {
      const g = cv.getContext('2d'),
        d = g.getImageData(0, 0, cv.width, cv.height).data;
      let x0 = cv.width,
        y0 = cv.height,
        x1 = -1,
        y1 = -1;
      for (let y = 0; y < cv.height; y++)
        for (let x = 0; x < cv.width; x++)
          if (d[(y * cv.width + x) * 4 + 3] > 4) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      return x1 < 0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    }
    function down(i, k) {
      const cv = canvas(Math.round(i.width * k), Math.round(i.height * k)),
        g = cv.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(i, 0, 0, cv.width, cv.height);
      return cv;
    }
    function olive(cv) {
      const g = cv.getContext('2d'),
        im = g.getImageData(0, 0, cv.width, cv.height),
        d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        const l = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255,
          sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
        if (sat > 40) continue; // glass, lamps, rust: kept
        // Olive drab (a little lighter than #4B5320, for the sun on it) where the paint is at its usual grey, by its light.
        const k = Math.min(1.5, l / 0.6);
        d[i] = Math.min(255, 84 * k);
        d[i + 1] = Math.min(255, 89 * k);
        d[i + 2] = Math.min(255, 50 * k);
      }
      g.putImageData(im, 0, 0);
      return cv;
    }
    function star(cv, cx, cy, r) {
      const g = cv.getContext('2d');
      g.save();
      g.globalAlpha = 0.85;
      g.fillStyle = '#e8e6da';
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5,
          q = i % 2 ? r * 0.382 : r;
        g[i ? 'lineTo' : 'moveTo'](cx + q * Math.cos(a), cy + q * Math.sin(a));
      }
      g.closePath();
      g.fill();
      g.restore();
    }
    const parts = []; // {name, cv, cx, cy: m from the truck's middle to the picture's centre (x right, y forward), w, h m}
    const k = 1 / P.MASTER,
      W = P.SPAN[0] * P.PXM,
      H = P.SPAN[1] * P.PXM;
    function addFull(name, cv) {
      const r = crop(cv),
        cut = canvas(r[2], r[3]);
      cut.getContext('2d').drawImage(cv, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
      parts.push({
        name,
        cv: cut,
        cx: (r[0] + r[2] / 2 - W / 2) / P.PXM,
        cy: (H / 2 - (r[1] + r[3] / 2)) / P.PXM,
        w: r[2] / P.PXM,
        h: r[3] / P.PXM
      });
    }
    const body = down(await img(shots.body), k);
    addFull('ge body', body);
    const us = olive(down(await img(shots.body), k));
    // On the bonnet, between the front wings.
    star(us, W / 2, P.PXM * (P.SPAN[1] / 2 - P.LENGTH / 2 + 0.85), P.PXM * 0.33);
    addFull('us body', us);
    // The wheels: every frame cut to the box of all of them, so they keep their place frame to frame.
    for (const axle of ['front', 'rear']) {
      const cvs = [];
      for (let i = 0; i < P.ROLL; i++) cvs.push(down(await img(shots[axle + i]), k));
      let box = null;
      for (const cv of cvs) {
        const r = crop(cv);
        box = box
          ? [
              Math.min(box[0], r[0]),
              Math.min(box[1], r[1]),
              Math.max(box[0] + box[2], r[0] + r[2]) - Math.min(box[0], r[0]),
              Math.max(box[1] + box[3], r[1] + r[3]) - Math.min(box[1], r[1])
            ]
          : r;
      }
      cvs.forEach((cv, i) => {
        const cut = canvas(box[2], box[3]);
        cut.getContext('2d').drawImage(cv, box[0], box[1], box[2], box[3], 0, 0, box[2], box[3]);
        parts.push({
          name: axle + ' wheels',
          i,
          cv: cut,
          cx: (box[0] + box[2] / 2 - W / 2) / P.PXM,
          cy: (H / 2 - (box[1] + box[3] / 2)) / P.PXM,
          w: box[2] / P.PXM,
          h: box[3] / P.PXM
        });
      });
    }
    // The riders: RIDER_SPAN m round each frame's middle (his root), at PXM.
    for (const [name, r] of Object.entries(riders)) {
      const sheet = await img(r.png),
        side = Math.round(P.RIDER_SPAN * r.pxm),
        to = Math.round(P.RIDER_SPAN * P.PXM);
      r.rects.forEach((q, i) => {
        const cv = canvas(to, to),
          g = cv.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(sheet, q[0] + (q[2] - side) / 2, q[1] + (q[3] - side) / 2, side, side, 0, 0, to, to);
        parts.push({ name: 'rider ' + name, i, cv, cx: 0, cy: 0, w: P.RIDER_SPAN, h: P.RIDER_SPAN });
      });
    }
    // Shelves, tallest first, 2 px apart.
    const GAP = 2,
      WIDTH = 2048;
    const cells = parts.slice().sort((a, b) => b.cv.height - a.cv.height);
    let x = GAP,
      y = GAP,
      tall = 0;
    for (const c of cells) {
      if (x + c.cv.width + GAP > WIDTH) {
        x = GAP;
        y += tall + GAP;
        tall = 0;
      }
      c.x = x;
      c.y = y;
      x += c.cv.width + GAP;
      tall = Math.max(tall, c.cv.height);
    }
    const height = Math.ceil((y + tall + GAP) / 4) * 4,
      sheet = canvas(WIDTH, height),
      g = sheet.getContext('2d');
    const frames = {};
    for (const c of cells) {
      g.drawImage(c.cv, c.x, c.y);
      const f = (frames[c.name] = frames[c.name] || { centre: [c.cx, c.cy], size: [c.w, c.h], rects: [] });
      f.rects[c.i || 0] = [c.x, c.y, c.cv.width, c.cv.height];
    }
    // A contact picture to look at (not kept in the repo): everything on grass, a truck put together.
    const look = canvas(WIDTH, height + 520),
      lg = look.getContext('2d');
    lg.fillStyle = '#5b6e45';
    lg.fillRect(0, 0, look.width, look.height);
    lg.drawImage(sheet, 0, 0);
    return {
      webp: sheet.toDataURL('image/webp', 0.92),
      look: look.toDataURL('image/png'),
      width: WIDTH,
      height,
      frames
    };
  },
  [shots, riders, { PXM, MASTER, SPAN, ROLL, RIDER_SPAN, LENGTH }]
);
await browser.close();

fs.mkdirSync(OUT, { recursive: true });
const webp = Buffer.from(out.webp.split(',')[1], 'base64');
fs.writeFileSync(path.join(OUT, 'trucks.webp'), webp);
const data = {
  source: 'Assets/vehicles/german_transport.fbx',
  length: LENGTH,
  metre: PXM,
  width: out.width,
  height: out.height,
  axles: info.axles,
  frames: out.frames,
  sha256: {
    fbx: crypto
      .createHash('sha256')
      .update(fs.readFileSync(path.join(repo, 'Assets/vehicles/german_transport.fbx')))
      .digest('hex'),
    webp: crypto.createHash('sha256').update(webp).digest('hex')
  }
};
fs.writeFileSync(path.join(OUT, 'trucks.json'), JSON.stringify(data, null, 1) + '\n');
if (arg('look', null)) fs.writeFileSync(arg('look'), Buffer.from(out.look.split(',')[1], 'base64'));
console.log('trucks:', OUT, out.width + 'x' + out.height, Object.keys(out.frames).length, 'animations');
