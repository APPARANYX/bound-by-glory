// Reuse the same drawing routines at a fixed scale, including the
// small fragments that disappear below four px/m in the tiled painter.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { createCanvas } = require('@napi-rs/canvas');
const { png } = require('../../terrain-bake/png.js');
const readPng = require('../read-png.cjs');
const readback = require('../pixel-readback.cjs');
const { terrainPainter } = require('../export.cjs');
const root = process.argv[2];
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const write = (f, v) => fs.writeFileSync(path.join(root, f), v);
function swap(s, a, b) {
  assert.equal(s.split(a).length, 2, a);
  return s.replace(a, () => b);
}
async function atlas() {
  const art = await terrainPainter();
  const size = 2048;
  const pixels = Buffer.alloc(size * size * 4);
  const cells = [];
  function put(x, y, w, h, scale, f, index) {
    const features = Array.from({ length: index }, () => ({
      type: 'breach',
      x: 2000,
      z: 2000,
      hw: 1,
      hd: 1
    }));
    features.push({ ...f, x: 0, z: 0, a: 0 });
    const tmp = createCanvas(w, h),
      ctx = tmp.getContext('2d');
    art.paintRegion(
      ctx,
      (u, v) => [w / 2 + u * scale, h / 2 - v * scale],
      scale,
      { x0: -50, x1: 50, z0: -50, z1: 50 },
      features,
      [],
      w,
      h,
      'stamp'
    );
    // These stamps never overlap. Preserve the painter's PNG alpha rounding,
    // then place rows without a second drawing surface or sampling the gutters.
    assert(x >= 0 && y >= 0 && x + w <= size && y + h <= size, 'Stamp outside atlas');
    for (const cell of cells)
      assert(x >= cell.right || y >= cell.bottom || x + w <= cell.x || y + h <= cell.y, 'Stamp overlap');
    cells.push({ x, y, right: x + w, bottom: y + h });
    const stamp = readback({ rgba: tmp.data() }, { premultiplied: true });
    assert.equal(stamp.length, w * h * 4, 'Invalid stamp');
    assert(
      stamp.some((v, k) => k % 4 === 3 && v > 0),
      f.type
    );
    for (let row = 0; row < h; row++) {
      const start = row * w * 4;
      stamp.copy(pixels, ((y + row) * size + x) * 4, start, start + w * 4);
    }
  }
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 5; col++) {
      const r = [3, 3.5, 5][row];
      put(
        2 + 400 * col,
        2 + 400 * row,
        396,
        396,
        396 / (r * 2.4 + 7),
        { type: 'wall', r, h: 1.15 },
        row * 5 + col + 8
      );
    }
  for (let i = 0; i < 5; i++)
    put(2 + i * 400, 1202, 396, 396, 396 / 11, { type: 'hedge', r: 5, h: i < 2 ? 2 : 5 }, i);
  for (let i = 0; i < 2; i++)
    put(2 + 1024 * i, 1602, 1020, 220, 220 / 4.2, { type: 'hedgerow', hw: 8, hd: 1.6, h: 2 }, i);
  put(2, 1830, 1400, 100, 100, { type: 'bwall', hw: 7, hd: 0.5, h: 3.5 }, 0);
  put(1410, 1830, 240, 100, 100, { type: 'sill', hw: 1.2, hd: 0.5, h: 0.95 }, 0);
  put(2, 1940, 1400, 100, 100, { type: 'cwall', hw: 7, hd: 0.5, h: 1 }, 1);

  const packed = png(size, size, pixels, 4, { average: true });
  assert(readPng(packed).rgba.equals(pixels), 'Breakable atlas did not round trip');
  write('breakables.png', packed);
}

// Sent once and on structural revisions only. A breach keeps its old feature
// index. Surviving ends are new features, so the retired slot never moves.
function breakableKind(f) {
  if (
    !useBreakables ||
    f.skin != null ||
    f.regional != null ||
    f.lane != null ||
    f.kind === 'nest' ||
    f.bench ||
    f.parked ||
    f.frontage
  )
    return 0;
  if (f.type === 'wall' && f.r > 0 && f.hw == null) return 1;
  if (f.type === 'hedge' && f.r > 0 && f.hw == null && (summer || f.canopy)) return 2;
  if (!(f.hw > 0 && f.hd > 0)) return 0;
  if (f.type === 'hedgerow' && summer) return 3;
  if (f.type === 'cwall') return 4;
  if (f.type === 'bwall') return 5;
  if (f.type === 'sill') return 6;
  return 0;
}
function makeChanges(b) {
  let revision = -1;
  const active = new Set();
  return function (data) {
    if (!useBreakables || data.revision === revision) return;
    revision = data.revision;
    const delta = [];
    b.terrain.features.forEach((f, i) => {
      const kind = breakableKind(f);
      if (!kind) {
        if (active.delete(i)) delta.push([i + 1]);
        return;
      }
      if (active.has(i)) return;
      active.add(i);
      const a = f.a || 0,
        h = f.h || 1;
      let w = f.hw * 2,
        d = f.hd * 2,
        uv;
      if (kind === 1) {
        const row = f.r < 3.25 ? 0 : f.r < 4.25 ? 1 : 2;
        const ref = [3, 3.5, 5][row];
        w = d = ((ref * 2.4 + 7) * f.r) / ref;
        uv = [2 + 400 * (i % 5), 2 + 400 * row, 396, 396];
      } else if (kind === 2) {
        w = d = 2.2 * f.r;
        uv = [2 + 400 * (h >= 4 ? 2 + (i % 3) : i % 2), 1202, 396, 396];
      } else if (kind === 3) {
        w += 0.18 * d;
        d *= 4.2 / 3.2;
        uv = [2 + 1024 * (i % 2), 1602, 1020, 220];
      } else if (kind === 6) uv = [1410, 1830, 240, 100];
      else uv = [2, kind === 4 && h <= 1.1 ? 1940 : 1830, Math.min(1400, Math.max(2, (100 * w) / d)), 100];
      const fall =
        useContact && kind === 4
          ? 0
          : kind === 1
            ? h < 1
              ? 0
              : Math.min(h, 2)
            : kind === 2
              ? 1
              : kind === 3
                ? 1.35
                : kind === 4
                  ? f.kind === 'stone'
                    ? 1.1
                    : 1.6
                  : 0;
      const cast = BraidClimate.cast;
      const row = [i + 1, kind, f.x, f.z, w, d, a, ...uv, fall * cast[0], -fall * cast[1]];
      if (kind === 2 && h >= 4) row.push(f.canopy || f.r);
      delta.push(row);
    });
    if (delta.length) data.breakables = delta;
  };
}

async function install() {
  await atlas();
  const original = read('data/battle.js');
  let js = original;
  js = swap(
    js,
    'const fixedWorld=options.worldMesh===true;',
    `const fixedWorld=options.worldMesh===true;
    const useBreakables=fixedWorld && options.breakableMesh===true;
    const summer=(options.scenery?.season || (options.scenario==='ardennes'?'winter':'summer'))==='summer';
    ${breakableKind}
    ${makeChanges}
    ${require('./contact.cjs')()}`
  );
  js = swap(
    js,
    'const b = BraidWorld.createBattle(options);',
    'const b = BraidWorld.createBattle(options); const updateBreakables=makeChanges(b), updateContact=makeContact(b);'
  );
  js = swap(
    js,
    'const data = frame(input);',
    'const data = frame(input); updateBreakables(data); updateContact(data);'
  );
  // The roof pass now moves each tall crown itself. Never leave a second,
  // opaque copy underneath soldiers when the top fades.
  js = swap(
    js,
    "if (f.type !== 'hedge') continue;\n      if (\n        f.x + f.r < view.x0",
    "if (f.type !== 'hedge' || (f.h >= 4 && breakableKind(f) === 2)) continue;\n      if (\n        f.x + f.r < view.x0"
  );
  // Retained hedges already have their chosen picture in the damage mesh.
  js = swap(js, 'Art.prepareCrowns(b.terrain);', 'Art.prepareCrowns(b.terrain, breakableKind);');
  for (const [anchor, key] of [
    ['if (fixedWorld && staticStamp(f)) continue;', 'f'],
    ['var fs = features[m0];', 'fs'],
    ['var fm = features[m];', 'fm'],
    ['for (const f of b.terrain.features) {', 'f']
  ])
    js = swap(js, anchor, anchor + ' if(breakableKind(' + key + ')) continue;');
  js = swap(
    js,
    'var fs = features[m0];',
    'var fs = features[m0]; if(useContact && fs.type==="building") continue;'
  );
  const view = swap(
    swap(
      read('view.script'),
      '    ground.update({world_at(0, 0)',
      '    require("breakables").update(now, s.frame.men)\n    ground.update({world_at(0, 0)'
    ),
    '    opts.worldMesh =',
    '    opts.contactShadows = s.flag("contactShadows", true)\n    opts.breakableMesh = s.flag("breakableMesh", true)\n    opts.worldMesh ='
  );
  write(
    'view.script',
    swap(
      swap(
        view,
        '    ground.frame(s.frame)',
        '    require("breakables").reset(s.frame, s.ppm, ground.depth)\n    ground.frame(s.frame)'
      ),
      '    ground.frame(f)',
      '    require("breakables").apply(f.breakables,f.contact)\n    ground.frame(f)'
    )
  );
  for (const f of ['canopies.vp', 'canopies.fp']) write(f, fs.readFileSync(path.join(__dirname, f)));
  write('contact.fp', fs.readFileSync(path.join(__dirname, 'contact.fp')));
  write('breakables.fp', fs.readFileSync(path.join(__dirname, 'breakables.fp')));
  write('breakables.lua', fs.readFileSync(path.join(__dirname, 'breakables.lua')));
  let collection = read('main.collection');
  for (const [id, z] of [
    ['contact', 0.044],
    ['remnants', 0.048],
    ['caps', 0.252],
    ['canopies', 0.26]
  ]) {
    collection = swap(collection, '  children: "map"', '  children: "map"\n  children: "' + id + '"');
    collection +=
      '\ninstances { id: "' +
      id +
      '" prototype: "/' +
      id +
      '.go" position { x: 0 y: 0 z: ' +
      z +
      ' } rotation { x: 0 y: 0 z: 0 w: 1 } }\n';
    write(id + '.go', 'components { id: "mesh" component: "/' + id + '.mesh" }\n');
    const streams = JSON.parse(read('pits.buffer'));
    if (id === 'canopies')
      streams.push({ name: 'foliage', type: 'float32', count: 4, data: Array(24).fill(0) });
    write(id + '.buffer', JSON.stringify(streams));
    write(
      id + '.mesh',
      read('pits.mesh')
        .replace('pits.buffer', id + '.buffer')
        .replace(
          'textures: "/data/terrain/terrain-normandy.png"',
          id === 'contact' ? '' : 'textures: "/breakables.png"'
        )
        .replace('works.material', id + '.material')
    );
    write(
      id + '.material',
      read('works.material')
        .replace(/^samplers .*$/m, s => (id === 'contact' ? '' : s))
        .replace('works.fp', id === 'contact' || id === 'canopies' ? id + '.fp' : 'breakables.fp')
        .replace('field.vp', id === 'canopies' ? 'canopies.vp' : 'field.vp')
        .replace('"works"', '"' + id + '"')
        .replace('"tile"', id === 'caps' || id === 'canopies' ? '"roof"' : '"tile"') +
        (id === 'canopies'
          ? 'vertex_constants { name: "u_motion" type: CONSTANT_TYPE_USER value { x: 0 y: 1 z: 0 w: 0 } }\n'
          : '')
    );
  }
  write('main.collection', collection);
  write('data/battle.js', js);
  require('./breakable-test.cjs')(original, js);
}
install().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
