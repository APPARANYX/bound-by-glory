/* The troop trucks (braid/sprites/trucks: trucks.webp and trucks.json, made by tools/sprite-baker/truck.mjs from main's
   truck and the seated takes), packed for trucks.lua: data/trucks.png at the game's sprite scale, and data/trucks.json,
   with the benches' seats from braid/trucks.js (the rules' own numbers, so the men sit where the battle put them).
   Everything stays in metres from the truck's middle, x right and y forward; only the frames' rects are px. */
const fs = require('node:fs');
const path = require('node:path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const Trucks = require('../../braid/trucks.js');
const { weather } = require('./truck-weather.cjs');
const dir = path.resolve(__dirname, '../../braid/sprites/trucks');

async function pack(write, scale = 0.5) {
  const art = JSON.parse(fs.readFileSync(path.join(dir, 'trucks.json'), 'utf8')),
    picture = await loadImage(fs.readFileSync(path.join(dir, 'trucks.webp')));
  const W = Math.round(art.width * scale),
    H = Math.round(art.height * scale),
    out = createCanvas(W, H),
    g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const original = createCanvas(art.width, art.height);
  const source = original.getContext('2d');
  source.drawImage(picture, 0, 0);
  weather(source, art.frames);
  g.drawImage(original, 0, 0, W, H);
  const frames = {};
  for (const [name, f] of Object.entries(art.frames))
    frames[name] = {
      centre: f.centre,
      size: f.size,
      rects: f.rects.map(r => r.map(v => Math.round(v * scale)))
    };
  write('data/trucks.png', out.toBuffer('image/png'));
  const data = {
    png: '/data/trucks.png',
    length: art.length,
    axles: art.axles,
    // right, forward (m from its middle) and facing (radians clockwise from its own heading)
    seats: Trucks.SEATS.map(s => s.map(v => Math.round(v * 1000) / 1000)),
    frames
  };
  write('data/trucks.json', JSON.stringify(data));
  return data;
}
module.exports = { pack };
