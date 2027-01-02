'use strict';

// Package the Explorer as a static, opt-in page. It shares the versioned
// scenery catalog and source geometry, but never starts a battle or mutates a
// mission draft. The main title links to it only when sharedExplorerView=1.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function hinterlandPreview(write) {
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const game = require('./hinterland-game.cjs').source();
  const shared = require('./builder-view.cjs').sharedTerrain(read);
  const inline = code => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>';
  const page = read('hinterland-preview.html')
    .replace('<script src="hinterland-game.js"></script>', () => inline(game))
    .replace('<script src="scenery-library.js"></script>', () => inline(read('scenery-library.js')))
    .replace('<!-- EXPLORER_VIEW -->', () => inline(shared + '\n' + read('explorer-view.js')));
  for (const file of ['hinterland.js', 'hinterland-paint.js', 'hinterland-preview.js'])
    write('bundle/web/' + file, fs.readFileSync(path.join(__dirname, file)));
  write('bundle/web/sprites/camp.webp', fs.readFileSync(path.join(__dirname, '../fieldworks/camp.webp')));
  write('bundle/web/sprites/trucks.webp', fs.readFileSync(path.join(__dirname, '../../../braid/sprites/trucks/trucks.webp')));
  write('bundle/web/hinterland-preview.html', page);
};
