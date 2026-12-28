// Build one offline document. Do not ship the demo or its firing positions inside a battle.
const fs = require('node:fs');
const path = require('node:path');
const { createSight } = require('../world.js');
const read = name => fs.readFileSync(path.join(__dirname, name));
const clips = {
  men: require('./assets/poses.json').unit0_0.clips,
  air: require('../sprites/air/air.json').drop.us
};
const assets = {};
for (const name of ['plane', 'shore', 'fields', 'men', 'jumpers', 'parachutes']) {
  const file = ['shore', 'fields', 'men'].includes(name)
    ? 'assets/' + name
    : '../sprites/air/' + (name === 'plane' ? 'aircraft' : name);
  assets[name] = 'data:image/webp;base64,' + read(file + '.webp').toString('base64');
}
const script = [createSight.toString(), read('transport.js'), read('scene.js'), read('sound.js')].join('\n');
const html = read('shell.html')
  .toString()
  .replace('CODE_HERE', () => script)
  .replace('ASSETS_HERE', JSON.stringify(assets))
  .replace('CLIPS_HERE', JSON.stringify(clips));
new (require('node:vm').Script)(html.split('<script>')[1].split('</script>')[0]);
fs.writeFileSync(process.argv[2] || 'transport-fire.html', html);
