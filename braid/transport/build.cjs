// Build one offline document. Do not ship the demo or its firing positions inside a battle.
const fs = require('node:fs');
const path = require('node:path');
const { createSight } = require('../world.js');
const read = name => fs.readFileSync(path.join(__dirname, name));
const air = require('../sprites/air/air.json');
const clips = {
  air: air.drop.us,
  aircraft: air.aircraft['us-c47'],
  roles: ['sergeant', 'gunner', 'scout', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'medic'],
  sheets: {}
};
const assets = {};
// Pixel bounds relative to the original pivot, padded around all five US books.
// Repack transparent margins in the client without scaling or resampling the figures.
const crops = {
  idle: [-36, -100, 76, 132],
  run: [-40, -116, 84, 166],
  'crouch-idle': [-36, -110, 80, 156],
  'crouch-walk': [-36, -124, 80, 176],
  'prone-idle': [-36, -128, 96, 208],
  'prone-crawl': [-100, -118, 168, 216],
  'death-front': [-62, -86, 162, 166],
  'death-prone': [-72, -162, 136, 256]
};
for (const role of new Set(clips.roles)) {
  const book = require('../sprites/' + role + '/atlas.json');
  for (const [action, crop] of Object.entries(crops)) {
    const { file, rects, duration, strideM, root } = book.factions.us.clips[action];
    const key = role + '/' + action;
    clips.sheets[key] = { rects, duration, strideM, root, crop, ppm: book.pxPerMetre };
    assets[key] = 'data:image/webp;base64,' + read('../sprites/' + role + '/' + file).toString('base64');
  }
}
// The campaign already owns the exact Higgins sheet from the original preview.
assets.higgins = 'data:image/webp;base64,' + read('../../tools/defold/road/field/units/higgins.webp').toString('base64');
for (const name of ['plane', 'shore', 'fields', 'jumpers', 'parachutes']) {
  const file = ['shore', 'fields'].includes(name)
    ? 'assets/' + name
    : '../sprites/air/' + (name === 'plane' ? 'aircraft' : name);
  assets[name] = 'data:image/webp;base64,' + read(file + '.webp').toString('base64');
}
const script = [
  createSight.toString(),
  read('transport.js'),
  read('pack.js'),
  read('scene.js'),
  read('sound.js')
].join('\n');
const html = read('shell.html')
  .toString()
  .replace('CODE_HERE', () => script)
  .replace('ASSETS_HERE', JSON.stringify(assets))
  .replace('CLIPS_HERE', JSON.stringify(clips));
new (require('node:vm').Script)(html.split('<script>')[1].split('</script>')[0]);
fs.writeFileSync(process.argv[2] || 'transport-fire.html', html);
