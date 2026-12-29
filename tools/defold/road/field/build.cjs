// The released HTML5 project runs retained terrain passes after live.install.
// Derive the campaign from that final factory as well as supporting a plain
// local export. Keep the standard factory byte-for-byte unchanged.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crew = require('./crew.cjs');
const adapt = require('./worker.cjs');

function derive(source) {
  const result = crew(adapt(source));
  new vm.Script(result, { filename: 'road-battle.js' });
  return result;
}
module.exports = derive;
if (require.main === module) {
  const dir = path.resolve(process.argv[2], 'data');
  const game = fs.readFileSync(path.join(dir, 'battle.js'), 'utf8');
  const sheets = JSON.parse(fs.readFileSync(path.join(dir, 'sheets.json'), 'utf8'));
  for (const entry of crew.sheets) {
    if (!sheets.some(s => s.png === entry.png) || !fs.existsSync(path.join(dir, '..', entry.png)))
      throw Error('Missing campaign crew sheet ' + entry.png);
  }
  const worker = derive(game);
  fs.writeFileSync(path.join(dir, 'road-battle.js'), worker);
  console.log('Campaign exported from the installed battle and ground painter.');
}
