/* The tanks and their commanders (braid/sprites/tanks: armor.json's parts and tracks, commander.json's crews,
   hatches, mounts and blood pool), packed for tanks.lua: one picture a side, each frame in a cell of its own, and
   data/tanks.json, where everything is already measured the way the game draws it: source px, x right, y UP,
   from what a part turns about to its picture's centre. So the packs' top-left, y-down pixels are converted
   here, once, and nowhere else. */
const fs = require('node:fs');
const path = require('node:path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const dir = path.resolve(__dirname, '../../braid/sprites/tanks');
const SIDES = { US: 'us', DE: 'ge' };
/* The hulls' real lengths in metres: what puts each tank on the map at its size (the art is wider than life, and
   by these its commanders come out as broad as BRAID's soldiers). */
const LENGTH = {
  'M5A1 Stuart': 4.84,
  'M4A3 Sherman': 5.9,
  'M4A3E2 Jumbo': 6.27,
  'Panzer II Luchs': 4.63,
  'Panzer IV H': 5.92,
  'Tiger I': 6.32
};
const WIDTH = 1024, // a side's picture
  LAP = 4, // source px of the barrel under the turret's front, so no line shows where they were parted
  GAP = 2; // clear px round a cell, for the texture's filtering

// From a picture's pivot to its centre.
const off = ([, , w, h], [px, py], k = 1) => [(w / 2 - px) * k, (py - h / 2) * k];

/* The hedgerow kit (bocage.webp, bocage.json): a machine gun's nest and the gun itself, each side's, and the steel
   prongs on the American tanks' noses, all 80 px a metre. */
const kitPart = ({ rect, pivot }) => ({ centre: off(rect, pivot), size: rect.slice(2) });

// The packs' own numbers, y down, to the game's.
function measure(armor, commander) {
  const names = Object.keys(commander.mounts);
  if (names.join() !== Object.keys(armor).join() || names.join() !== Object.keys(LENGTH).join())
    throw Error('armor.json and commander.json do not name the same tanks');
  return names.map(name => {
    const { parts, pitch, class: size } = armor[name],
      m = commander.mounts[name],
      side = SIDES[m.side],
      hull = parts.hull.rect;
    const track = p => ({
      at: [p.offset[0], -p.offset[1]],
      centre: off(p.frames[0], p.pivot),
      size: p.frames[0].slice(2)
    });
    const tank = {
      name,
      side,
      class: size,
      metre: hull[3] / LENGTH[name], // source px
      pitch,
      left: track(parts.left),
      right: track(parts.right),
      hull: { centre: off(hull, parts.hull.pivot), size: hull.slice(2) },
      hatch: [m.center[0] - parts.turret.pivot[0], parts.turret.pivot[1] - m.center[1]],
      radius: m.radius,
      crew: m.crewWidth,
      lid: m.hatchWidth,
      pool: m.crewWidth * commander.pool.widthInCrewUnits
    };
    if (m.roof) {
      if (!parts.roof) throw Error(name + ' has a mount but no roof gun picture');
      const { grip, hand, scale, muzzle, defaultOn } = m.roof;
      tank.roof = {
        hand: [hand[0], -hand[1]],
        // From the grip, at the gun's scale.
        centre: off(parts.roof.rect, grip, scale),
        muzzle: [(muzzle[0] - grip[0]) * scale, (grip[1] - muzzle[1]) * scale],
        size: parts.roof.rect.slice(2).map(v => v * scale),
        on: defaultOn
      };
    }
    return tank;
  });
}

/* The main gun, to recoil: the turret's picture parted (tank.barrel, tank.turret, and their rects) at the first row
   three times as broad as the barrel is, its mantlet. And its muzzle: the middle of the barrel's top rows. */
function part(tank, parts, { rect, pivot }) {
  const [x, y, w, h] = rect,
    g = createCanvas(w, h).getContext('2d');
  g.drawImage(parts, x, y, w, h, 0, 0, w, h);
  const { data } = g.getImageData(0, 0, w, h);
  const row = r => Array.from({ length: w }, (_, i) => i).filter(i => data[(r * w + i) * 4 + 3] > 128);
  const top = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(row);
  if (!top.length) throw Error(tank.name + ': no barrel at the top of its turret');
  const broad = row(48).length;
  let cut = 48;
  while (cut < pivot[1] && row(cut).length < 3 * broad) cut++;
  if (cut >= pivot[1]) throw Error(tank.name + ': no mantlet between its muzzle and its ring');
  cut += cut % 2; // a whole px at half scale
  tank.muzzle = [top.reduce((a, b) => a + b + 0.5, 0) / top.length - pivot[0], pivot[1]];
  tank.barrel = { centre: off([0, 0, w, cut + LAP], pivot), size: [w, cut + LAP] };
  tank.turret = { centre: off([0, 0, w, h - cut], [pivot[0], pivot[1] - cut]), size: [w, h - cut] };
  return { barrel: [x, y, w, cut + LAP], turret: [x, y + cut, w, h - cut] };
}

// Bake the blast once at export. No particles or canvas work in the frame loop.
// The flash is rooted at the bottom centre. The two clouds are centred.
function cannonArt() {
  const size = 160,
    image = createCanvas(size * 3, size),
    g = image.getContext('2d');
  let seed = 1105;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function puff(x, y, r, rgb, alpha) {
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    glow.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = glow;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  puff(80, 105, 72, '255,127,25', 0.72);
  for (let i = 0; i < 240; i++) {
    const side = i % 3 === 0,
      sign = random() < 0.5 ? -1 : 1;
    const d = random(),
      spread = (random() - 0.5) * (10 + 43 * Math.sin(d * Math.PI));
    const x = 80 + (side ? sign * d * 64 : spread);
    const y = side ? 137 - 20 * d + spread * 0.43 : 151 - 132 * d;
    puff(x, y, 5 + random() * 10, '255,96,12', 0.8 - d * 0.45);
  }
  for (let i = 0; i < 70; i++) {
    const d = i / 70;
    puff(
      80 + (random() - 0.5) * 12,
      154 - d * 105,
      7 + 12 * Math.sin(d * Math.PI),
      d < 0.7 ? '255,255,212' : '255,216,81',
      1 - d
    );
  }
  for (let col = 1; col <= 2; col++) {
    for (let i = 0; i < 420; i++) {
      const a = random() * Math.PI * 2,
        r = Math.sqrt(random()) * (44 + 9 * Math.sin(5 * a));
      const x = col * size + 80 + r * Math.cos(a),
        y = 80 + r * Math.sin(a);
      const light = random() > 0.48;
      puff(
        x,
        y,
        3 + 22 * random(),
        col === 1 ? (light ? '234,229,211' : '117,117,110') : light ? '224,192,145' : '131,97,61',
        0.24
      );
    }
  }
  // Clods ride the outer edge of the dust.
  g.fillStyle = 'rgba(70,44,23,.85)';
  for (let i = 0; i < 105; i++) {
    const a = random() * Math.PI * 2,
      r = 32 + 43 * random();
    g.fillRect(400 + r * Math.cos(a), 80 + r * Math.sin(a), 1 + random() * 3, 1 + random() * 2);
  }
  return Object.fromEntries(
    ['fireball', 'smoke', 'dirt'].map((name, i) => [name, { image, rects: [[size * i, 0, size, size]] }])
  );
}

// The source flame and smoke contain a pale matte inside the silhouette. Treat neutral
// fire pixels as thin heat, and give the non-emissive part of blasts a soot/dust ramp.
// The white-hot centre, steel, ground marks and white smoke screens are separate.
function gradeDestruction(g, frames) {
  const clamp = x => Math.max(0, Math.min(1, x));
  for (const name of ['flame', 'soot', 'cookoff', 'he', 'frag', 'ap']) {
    for (const rect of frames[name]) {
      const image = g.getImageData(...rect);
      const p = image.data;
      for (let i = 0; i < p.length; i += 4) {
        if (!p[i + 3]) continue;
        const r = p[i],
          green = p[i + 1],
          b = p[i + 2],
          a = p[i + 3] / 255;
        const heat = clamp((r - b - 12) / 98);
        if (name === 'flame') {
          p[i] = r * 1.12;
          p[i + 1] = green * (0.23 + 0.76 * heat);
          p[i + 2] = b * (0.03 + 0.38 * heat);
          p[i + 3] *= 0.05 + 0.95 * Math.sqrt(heat);
        } else if (name === 'soot') {
          const ash = 10 + green * 0.38;
          p[i] = ash * 1.07;
          p[i + 1] = ash;
          p[i + 2] = ash * 0.94;
          p[i + 3] *= 0.54 + 0.46 * a;
        } else {
          const ash = name === 'cookoff' ? 0.56 : 0.74;
          const core = clamp((r - 208) / 36) * clamp((a - 0.65) / 0.31);
          const hot = Math.max(heat, core);
          p[i] *= ash + (1.12 - ash) * hot;
          p[i + 1] *= ash * 0.87 + (1 - ash * 0.87) * hot;
          p[i + 2] *= 0.53 + 0.21 * core;
          p[i + 3] *= 0.57 + 0.43 * Math.max(a, heat);
        }
      }
      g.putImageData(image, rect[0], rect[1]);
    }
  }
}

// Four vacant cells after the wrecks. Bake the particles into sheets at export:
// each layer moves as one sprite, independent of the game's random streams.
function cookoffArt(g, frames) {
  let seed = 1729;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cell = 128;
  for (const [index, name] of ['heat', 'pressure', 'sparks', 'embers'].entries()) {
    const x = (4 + index) * cell,
      y = 7 * cell;
    for (const list of Object.values(frames))
      if (list.some(([u, v]) => u === x && v === y)) throw Error('Occupied destruction cell: ' + name);
    frames[name] = [[x, y, cell, cell]];
    g.save();
    g.clearRect(x, y, cell, cell);
    g.translate(x + 64, y + 64);
    if (name === 'heat') {
      const light = g.createRadialGradient(0, 0, 0, 0, 0, 62);
      light.addColorStop(0, '#ffba44ed');
      light.addColorStop(0.32, '#ff700c92');
      light.addColorStop(0.68, '#ff4c041f');
      light.addColorStop(1, '#ff4c0400');
      g.fillStyle = light;
      g.fillRect(-63, -63, 126, 126);
    } else if (name === 'pressure') {
      for (let i = 0; i < 500; i++) {
        const a = rand() * Math.PI * 2,
          r = 39 + 10 * rand() + 2 * Math.sin(a * 7);
        const u = r * Math.cos(a),
          v = r * Math.sin(a);
        const dust = g.createRadialGradient(u, v, 0, u, v, 3 + 7 * rand());
        dust.addColorStop(0, i % 3 ? '#e2ad6c34' : '#81573737');
        dust.addColorStop(1, '#d4975100');
        g.fillStyle = dust;
        g.fillRect(u - 10, v - 10, 20, 20);
      }
    } else {
      const fast = name === 'sparks';
      for (let i = 0; i < (fast ? 95 : 38); i++) {
        const a = rand() * Math.PI * 2,
          r = fast ? 18 + rand() * 42 : Math.sqrt(rand()) * 53;
        const u = Math.cos(a),
          v = Math.sin(a),
          tail = fast ? 1 + 9 * rand() : 1;
        g.strokeStyle = i % 3 ? '#ff6a0cf0' : '#ffe998';
        g.lineWidth = 0.35 + rand() * (fast ? 0.65 : 1.25);
        g.beginPath();
        g.moveTo(u * (r - tail), v * (r - tail));
        g.lineTo(u * r, v * r);
        g.stroke();
      }
    }
    g.restore();
  }
}

async function pack(write, scale = 0.5) {
  const json = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')),
    picture = f => loadImage(fs.readFileSync(path.join(dir, f + '.webp')));
  const armor = json('armor.json'),
    commander = json('commander.json');
  const tanks = measure(armor, commander),
    C = commander.crewCell,
    H = commander.hatchCell,
    P = commander.pool.cell;
  const [hatches, pool, kit] = await Promise.all([picture('hatches'), picture('pool'), picture('bocage')]);
  const bocage = json('bocage.json'),
    nests = {};
  for (const side of Object.values(SIDES))
    nests[side] = { nest: kitPart(bocage.nest[side]), gun: kitPart(bocage.gun[side]) };
  for (const [name, p] of Object.entries(bocage.prongs)) {
    const { centre, size } = kitPart(p);
    tanks.find(t => t.name === name).prongs = {
      centre: [centre[0] + p.offset[0], centre[1] - p.offset[1]],
      size
    };
  }
  const sheets = {},
    fx = cannonArt();
  for (const [from, side] of Object.entries(SIDES)) {
    const [parts, tracks, crew] = await Promise.all([
      picture(side),
      picture(side + '-tracks'),
      picture(side + '-crew')
    ]);
    // Each animation: its picture and its frames' rects in it.
    const anims = { ...fx };
    for (const p of ['nest', 'gun']) anims[p] = { image: kit, rects: [bocage[p][side].rect] };
    const grid = (image, cell, row, count) => ({
      image,
      rects: Array.from({ length: count }, (_, i) => [i * cell, row * cell, cell, cell])
    });
    for (const [name, m] of Object.entries(commander.mounts)) {
      if (m.side !== from) continue;
      const q = armor[name].parts;
      for (const p of ['left', 'right']) anims[name + ' ' + p] = { image: tracks, rects: q[p].frames };
      anims[name + ' hull'] = { image: parts, rects: [q.hull.rect] };
      const cut = part(
        tanks.find(t => t.name === name),
        parts,
        q.turret
      );
      for (const p of ['barrel', 'turret']) anims[name + ' ' + p] = { image: parts, rects: [cut[p]] };
      if (bocage.prongs[name]) anims[name + ' prongs'] = { image: kit, rects: [bocage.prongs[name].rect] };
      if (m.roof) anims[name + ' roof'] = { image: parts, rects: [q.roof.rect] };
      anims[name + ' hatch'] = grid(hatches, H, m.hatchRow, commander.open.frames.length);
    }
    for (const [name, c] of Object.entries(commander.clips)) anims[name] = grid(crew, C, c.row, c.count);
    anims.pool = {
      image: pool,
      rects: Array.from({ length: commander.pool.count }, (_, i) => [
        (i % commander.pool.columns) * P,
        Math.floor(i / commander.pool.columns) * P,
        P,
        P
      ])
    };
    // Shelves, tallest first.
    const cells = [];
    for (const [name, a] of Object.entries(anims))
      a.rects.forEach((r, i) => {
        if (r[0] + r[2] > a.image.width || r[1] + r[3] > a.image.height)
          throw Error(`${name} frame ${i} is off its sheet`);
        cells.push({ name, i, r, image: a.image, w: Math.ceil(r[2] * scale), h: Math.ceil(r[3] * scale) });
      });
    cells.sort((a, b) => b.h - a.h);
    let x = GAP,
      y = GAP,
      tall = 0;
    for (const c of cells) {
      if (x + c.w + GAP > WIDTH) {
        x = GAP;
        y += tall + GAP;
        tall = 0;
      }
      c.x = x;
      c.y = y;
      x += c.w + GAP;
      tall = Math.max(tall, c.h);
    }
    const height = Math.ceil((y + tall + GAP) / 4) * 4;
    const out = createCanvas(WIDTH, height),
      g = out.getContext('2d');
    g.imageSmoothingQuality = 'high';
    const frames = {};
    for (const name of Object.keys(anims)) frames[name] = [];
    for (const c of cells) {
      g.drawImage(c.image, ...c.r, c.x, c.y, c.w, c.h);
      frames[c.name][c.i] = [c.x, c.y, c.w, c.h];
    }
    write(`data/tanks-${side}.png`, out.toBuffer('image/png'));
    sheets[side] = { png: `/data/tanks-${side}.png`, width: WIDTH, height, frames };
  }
  const { delay, fps, count } = commander.pool;
  const clips = {};
  for (const [name, c] of Object.entries(commander.clips)) clips[name] = { count: c.count, fps: c.fps };
  const folder = path.join(dir, '../destruction');
  const destruction = JSON.parse(fs.readFileSync(path.join(folder, 'destruction.json'), 'utf8'));
  const master = await loadImage(fs.readFileSync(path.join(folder, 'destruction.webp')));
  const half = createCanvas(1024, 1024);
  const context = half.getContext('2d');
  context.drawImage(master, 0, 0, 1024, 1024);
  destruction.width = destruction.height = 1024;
  for (const frames of Object.values(destruction.frames))
    for (const rect of frames) for (let i = 0; i < 4; i++) rect[i] /= 2;
  gradeDestruction(context, destruction.frames);
  cookoffArt(context, destruction.frames);
  write('data/destruction.png', half.toBuffer('image/png'));
  const data = {
    destruction,
    sheets,
    nests,
    tanks,
    clips,
    hatch: { count: commander.open.frames.length, fps: commander.open.fps },
    pool: { count, fps, delay },
    // The crew's recoil on the gun, in his cell's px toward him, a frame of the recoil clip each.
    recoil: [0, 5, 2, 0].map(v => v / C)
  };
  write('data/tanks.json', JSON.stringify(data));
  return data;
}
module.exports = { pack, measure, LENGTH };
