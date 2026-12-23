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
  GAP = 2; // clear px round a cell, for the texture's filtering

// The packs' own numbers, y down, to the game's.
function measure(armor, commander) {
  const names = Object.keys(commander.mounts);
  if (names.join() !== Object.keys(armor).join() || names.join() !== Object.keys(LENGTH).join())
    throw Error('armor.json and commander.json do not name the same tanks');
  // From a picture's pivot to its centre.
  const off = ([, , w, h], [px, py], k = 1) => [(w / 2 - px) * k, (py - h / 2) * k];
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
      turret: { centre: off(parts.turret.rect, parts.turret.pivot), size: parts.turret.rect.slice(2) },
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

async function pack(write, scale = 0.5) {
  const json = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')),
    picture = f => loadImage(fs.readFileSync(path.join(dir, f + '.webp')));
  const armor = json('armor.json'),
    commander = json('commander.json');
  const tanks = measure(armor, commander),
    C = commander.crewCell,
    H = commander.hatchCell,
    P = commander.pool.cell;
  const [hatches, pool] = await Promise.all([picture('hatches'), picture('pool')]);
  const sheets = {};
  for (const [from, side] of Object.entries(SIDES)) {
    const [parts, tracks, crew] = await Promise.all([
      picture(side),
      picture(side + '-tracks'),
      picture(side + '-crew')
    ]);
    // Each animation: its picture and its frames' rects in it.
    const anims = {};
    const grid = (image, cell, row, count) => ({
      image,
      rects: Array.from({ length: count }, (_, i) => [i * cell, row * cell, cell, cell])
    });
    for (const [name, m] of Object.entries(commander.mounts)) {
      if (m.side !== from) continue;
      const q = armor[name].parts;
      for (const p of ['left', 'right']) anims[name + ' ' + p] = { image: tracks, rects: q[p].frames };
      anims[name + ' hull'] = { image: parts, rects: [q.hull.rect] };
      anims[name + ' turret'] = { image: parts, rects: [q.turret.rect] };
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
    // Each main gun's muzzle: the middle of the barrel's top rows, from the turret's ring.
    for (const t of tanks.filter(t => t.side === side)) {
      const { rect, pivot } = armor[t.name].parts.turret,
        c = createCanvas(rect[2], 8),
        q = c.getContext('2d');
      q.drawImage(parts, rect[0], rect[1], rect[2], 8, 0, 0, rect[2], 8);
      const xs = [];
      q.getImageData(0, 0, rect[2], 8).data.forEach((v, i) => {
        if (i % 4 === 3 && v > 128) xs.push(((i - 3) / 4) % rect[2]);
      });
      if (!xs.length) throw Error(t.name + ': no barrel at the top of its turret');
      t.muzzle = [xs.reduce((a, b) => a + b + 0.5, 0) / xs.length - pivot[0], pivot[1]];
    }
    write(`data/tanks-${side}.png`, out.toBuffer('image/png'));
    sheets[side] = { png: `/data/tanks-${side}.png`, width: WIDTH, height, frames };
  }
  const { delay, fps, count } = commander.pool;
  const clips = {};
  for (const [name, c] of Object.entries(commander.clips)) clips[name] = { count: c.count, fps: c.fps };
  const data = {
    sheets,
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
