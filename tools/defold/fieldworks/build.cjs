// node fieldworks/build.cjs NEW_DIRECTORY
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { labOptions, scenarios, paint } = require('../export.cjs');
const { createBattle } = require('../../../braid/world.js');
const layout = require('./layout.cjs');
const out = process.argv[2];
if (!out || fs.existsSync(out)) throw Error('Specify a new output directory');
const write = (f, s) => fs.writeFileSync(path.join(out, f), s);
const png = c => c.toBuffer('image/png');
async function build() {
  const battle = createBattle({
    ...labOptions(),
    ...scenarios().get('meeting'),
    scenario: 'meeting',
    seed: 7,
    destruction: true,
    trueFlight: true
  });
  const before = JSON.stringify(battle.covers);
  const plan = layout(battle);
  assert.deepEqual(plan, layout(battle));
  const props = ['wall', 'foxhole', 'crater', 'cwall'];
  const original = await paint({ ...battle, covers: JSON.parse(before) }, 1456, {
    x0: 88,
    z1: 204 + 390 / 14,
    ppm: 14,
    height: 780
  });
  const map = await loadImage(
    await paint(
      { ...battle, covers: JSON.parse(before).filter(f => f.type !== 'trench' && !props.includes(f.type)) },
      2048
    )
  );
  const terrain = await loadImage(
    path.resolve(__dirname, '../../../braid/sprites/terrain/terrain-normandy.webp')
  );
  const kit = await loadImage(path.join(__dirname, 'camp.webp'));
  const atlas = createCanvas(1024, 1024),
    ctx = atlas.getContext('2d');
  ctx.drawImage(kit, 0, 0);
  ctx.drawImage(terrain, 848, 940, 382, 224, 0, 784, 382, 224);
  const village = await loadImage(
    path.resolve(__dirname, '../../../braid/sprites/terrain/normandy-village.webp')
  );
  ctx.drawImage(village, 20, 840, 1214, 83, 400, 800, 600, 41);
  ctx.drawImage(terrain, 842, 424, 412, 406, 774, 5, 244, 240);
  ctx.drawImage(terrain, 0, 835, 415, 419, 774, 255, 244, 244);
  ctx.drawImage(terrain, 432, 875, 380, 358, 774, 514, 244, 239);
  const smudge = ctx.createRadialGradient(495, 930, 0, 495, 930, 76);
  smudge.addColorStop(0, 'rgba(29,20,9,.58)');
  smudge.addColorStop(0.62, 'rgba(43,28,12,.32)');
  smudge.addColorStop(1, 'rgba(58,46,21,0)');
  ctx.fillStyle = smudge;
  ctx.fillRect(419, 854, 152, 152);
  const frames = {
    tent: [1, 1, 380, 367],
    stores: [386, 1, 380, 369],
    bay: [1, 376, 380, 390],
    radio: [387, 375, 379, 391],
    wall: [775, 6, 242, 238],
    crater: [775, 256, 242, 242],
    foxhole: [775, 515, 242, 237],
    cwall: [401, 801, 598, 39],
    shadow: [420, 855, 150, 150],
    floor: [92, 870, 108, 55],
    earth: [4, 870, 70, 55],
    bank: [2, 785, 378, 84]
  };
  // One vertex stream per layer. The offline reference draws the very same quads.
  const quads = [];
  const add = (type, x, z, w, h, angle = 0) => quads.push({ type, x, z, w, h, angle });
  add('ground', 250, 250, 500, 500);
  for (const f of battle.covers.filter(f => props.includes(f.type))) {
    const d = f.r * (f.type === 'wall' ? 2.2 : 2.72);
    if (f.type === 'cwall') {
      add('shadow', f.x + 0.4, f.z - 0.7, f.hw * 2.6, 4, f.a);
      add('cwall', f.x, f.z, f.hw * 2, f.hd * 2, f.a);
    } else {
      if (f.type === 'wall') add('shadow', f.x + 0.75, f.z - 0.75, d * 1.15, d * 1.15);
      add(f.type, f.x, f.z, d, d, (((f.x + f.z) % 4) * Math.PI) / 2);
    }
  }
  const fieldStart = quads.length;
  for (const c of plan.cells) add('shadow', c.x, c.z, 11, 11);
  for (const p of plan.props) add('shadow', p.x + 0.4, p.z - 0.5, p.size * 1.8, p.size * 1.8);
  for (const c of plan.cells) {
    const turn = c.open.some((v, i) => v && c.open[(i + 1) % 4]);
    const a = c.open[0] || c.open[2] ? 0 : Math.PI / 2;
    add(turn ? 'earth' : 'floor', c.x, c.z, 4.015, 4.015, a);
  }
  for (const c of plan.cells) {
    c.open.forEach((open, d) => {
      if (open) return;
      const a = (d * Math.PI) / 2;
      const end = plan.props.find(p => p.kind === 'bay' && Math.hypot(p.x - c.x, p.z - c.z) < 1);
      if (end && Math.cos(a - Math.PI / 2 - end.angle) > 0.99) return;
      if (c.open[(d + 2) % 4] && c.open.filter(Boolean).length === 1 && !end) return;
      const drift = 0.09 * Math.sin(c.x * 8 + c.z * 17 + d);
      add(
        'bank',
        c.x + (2.46 + drift) * Math.cos(a),
        c.z + (2.46 + drift) * Math.sin(a),
        4.64,
        1.85,
        a - Math.PI / 2 + drift * 0.34
      );
    });
  }
  for (const p of plan.props) add(p.kind, p.x, p.z, p.size, p.size, p.angle);
  function reference(x, z, ppm, w, h) {
    const canvas = createCanvas(w, h),
      g = canvas.getContext('2d');
    g.fillStyle = '#252a1d';
    g.fillRect(0, 0, w, h);
    for (const q of quads) {
      const base = q.type === 'ground',
        rect = base ? [0, 0, 2048, 2048] : frames[q.type];
      g.save();
      g.translate(w / 2 + (q.x - x) * ppm, h / 2 - (q.z - z) * ppm);
      g.rotate(-q.angle);
      g.drawImage(base ? map : atlas, ...rect, (-q.w * ppm) / 2, (-q.h * ppm) / 2, q.w * ppm, q.h * ppm);
      g.restore();
    }
    return png(canvas);
  }
  function mesh(name, list) {
    const pos = [],
      uv = [];
    for (const q of list) {
      const [x, y, w, h] = frames[q.type] || [0, 0, 1024, 1024];
      const a = Math.cos(q.angle),
        b = Math.sin(q.angle);
      for (const [s, t] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1]
      ]) {
        const u = (s - 0.5) * q.w,
          v = (t - 0.5) * q.h;
        pos.push(q.x + u * a - v * b, q.z + u * b + v * a, 0);
        uv.push((x + s * w) / 1024, 1 - (y + (1 - t) * h) / 1024);
      }
    }
    assert(pos.every(Number.isFinite) && uv.every(n => n >= 0 && n <= 1));
    write(
      name + '.buffer',
      JSON.stringify([
        { name: 'position', type: 'float32', count: 3, data: pos },
        { name: 'texcoord0', type: 'float32', count: 2, data: uv }
      ])
    );
    write(
      name + '.mesh',
      `material: "/${name}.material"
vertices: "/${name}.buffer"
textures: "/${name}.png"
primitive_type: PRIMITIVE_TRIANGLES
position_stream: "position"
normal_stream: ""
`
    );
    write(
      name + '.material',
      `name: "${name}"
tags: "tile"
vertex_program: "/field.vp"
fragment_program: "/${name}.fp"
vertex_space: VERTEX_SPACE_LOCAL
vertex_constants { name: "world_view_proj" type: CONSTANT_TYPE_WORLDVIEWPROJ }
samplers { name: "atlas" wrap_u: WRAP_MODE_CLAMP_TO_EDGE wrap_v: WRAP_MODE_CLAMP_TO_EDGE filter_min: FILTER_MODE_MIN_LINEAR filter_mag: FILTER_MODE_MAG_LINEAR }
`
    );
  }
  assert.equal(JSON.stringify(battle.covers), before);
  fs.mkdirSync(out);
  for (const name of fs.readdirSync(path.join(__dirname, 'project')))
    fs.copyFileSync(path.join(__dirname, 'project', name), path.join(out, name));
  const base = createCanvas(2048, 2048);
  base.getContext('2d').drawImage(map, 0, 0);
  write('ground.png', png(base));
  write('works.png', png(atlas));
  mesh('ground', quads.slice(0, 1));
  mesh('works', quads.slice(process.argv[3] === '--overlay' ? fieldStart : 1));
  write('layout.json', JSON.stringify(plan));
  write('Original.png', original);
  write('Meeting.png', reference(250, 250, 3, 1500, 1500));
  write('Detail.png', reference(140, 204, 14, 1456, 780));
  write('Camp.png', reference(143, 188, 39, 1200, 800));
  console.log({
    cells: plan.cells.length,
    loops: plan.loops,
    bays: plan.props.filter(p => p.kind === 'bay').length,
    triangles: quads.length * 2
  });
}
build().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
