// This page is loaded by the HTML5 menu on demand. Bundle resources live
// alongside index.html, including the terrain sheets exported for Defold.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function missionBuilder(write) {
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  // Validation uses the same collision and route queries as the game.
  // BraidTerrain.create asks for a painter even for a geometry-only map.
  // The editor draws from the draft so it can show incomplete maps too.
  const code = [
    'globalThis.BraidTerrainArt = { painter() {} };',
    require('../road/field/shared.cjs').source('terrain'),
    require('../road/field/shared.cjs').source('nests'),
    read('../road/field/studio/engine.js'),
    read('../../../braid/braid.js'),
    require('../road/field/shingle.cjs').adaptArmor(read('../../../braid/armor.js')),
    read('orders.js'),
    read('terrain-plan.js'),
    read('scenery-library.js'),
    read('paint.js'),
    read('templates.js'),
    "(() => { 'use strict';",
    read('editor.js'),
    read('view-plan.js'),
    read('viewport.js'),
    'const crossingsExample=' + JSON.stringify(require('./crossings.json')) + ';',
    read('orders-ui.js'),
    read('init.js'),
    '})();'
  ].join('\n');
  const page = read('shell.html')
    .replace('<!-- BRAID_STYLE -->', () => '<style>' + read('style.css') + '</style>')
    .replace(
      '<!-- BRAID_EDITOR -->',
      () => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>'
    );
  write('bundle/web/mission-builder.html', page);
  // Separate map-only landscape preview; existing mission validation and
  // executable scenario formats stay unchanged.
  write('bundle/web/hinterland.html', read('hinterland-preview.html'));
  write('bundle/web/hinterland-game.js', require('./hinterland-game.cjs').source());
  for (const [name, file] of Object.entries({
    trucks: '../../../braid/sprites/trucks/trucks.webp',
    camp: '../fieldworks/camp.webp'
  }))
    write('bundle/web/sprites/' + name + '.webp', fs.readFileSync(path.join(__dirname, file)));
  for (const file of ['scenery-library.js', 'hinterland.js', 'hinterland-paint.js', 'hinterland-preview.js'])
    write('bundle/web/' + file, read(file));
};
