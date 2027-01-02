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
    require('../road/field/scenery.cjs').engine(),
    read('../../../braid/braid.js'),
    require('../road/field/shingle.cjs').adaptArmor(read('../../../braid/armor.js')),
    read('orders.js'),
    read('terrain-plan.js'),
    read('paint.js'),
    read('templates.js'),
    "(() => { 'use strict';",
    read('editor.js'),
    read('view-plan.js'),
    require('./builder-view.cjs')(read),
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
};
