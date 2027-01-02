// Use the Defold web export's static terrain pass. Never load the live
// battle, start a controller or admit a draft just to make a thumbnail.
'use strict';
const scenery = require('../road/field/scenery.cjs');
function sharedTerrain(read) {
  const modules = Object.fromEntries(
    ['terrain-art', 'climate', 'woodland', 'street-life'].map(f => [f, read('../../../braid/' + f + '.js')])
  );
  const view = require('./game-view.cjs').assemble(modules);
  let terrain = modules['terrain-art'];
  function replace(key, value) {
    if (terrain.split(key).length !== 2) throw Error('Review Builder terrain hook at ' + key.slice(0, 70));
    terrain = terrain.replace(key, () => value);
  }
  scenery.terrain({ replace, after: (key, code) => replace(key, key + '\n' + code) });
  return read('shared-terrain.js').replace('/* DEFOLD_TERRAIN */', () =>
    [
      view,
      modules.climate,
      'const BraidClimate=globalThis.BraidClimate;',
      terrain,
      read('../road/field/studio/defenses.js'),
      read('../road/field/studio/field-art.js'),
      read('../road/field/render.js')
    ].join('\n;\n')
  );
}
module.exports = read => read('builder-view.js').replace('/* SHARED_TERRAIN */', () => sharedTerrain(read));
module.exports.sharedTerrain = sharedTerrain;
